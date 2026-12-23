"""
Haber toplama modulu (Kisi 2).

RSS kaynaklarindan ve NewsData.io API'den haberleri ceker, hepsini ayni formata
cevirir ve tekrar eden haberleri ayiklar. Flask'tan bagimsiz calisir.

Test etmek icin proje klasorunde:
    python -m app.services.fetcher
"""
import hashlib
import html
import os
import re
import sys
import unicodedata
from calendar import timegm
from datetime import datetime, timezone
from urllib.parse import unquote, urlsplit
from zoneinfo import ZoneInfo

import feedparser
import requests
from bs4 import BeautifulSoup
from dotenv import load_dotenv

load_dotenv()  # .env dosyasindaki key'leri okur

HEADERS = {"User-Agent": "Mozilla/5.0 (SENG461 student project news reader)"}
TIMEOUT = 10  # saniye, cevap vermeyen site tum isi durdurmasin

# Haber kaynaklari (hepsi 12.12.2026'da denendi, calisiyor)
# "name": okurun gordugu yayinci adi, veritabaninda da bu adla tutuluyor. Degistirirken migration da gerekir.
# "category": tek konulu sitelerin kategorisi. Linkte kategori yazmiyorsa bu kullanilir.
# "local_time": site Turkiye saatini "GMT" diye yaziyor, saati Turkiye saati olarak okuyoruz.
RSS_SOURCES = [
    # Gundem
    {"name": "Anadolu Ajansı", "url": "https://www.aa.com.tr/tr/rss/default?cat=guncel"},
    {"name": "TRT Haber", "url": "https://www.trthaber.com/manset_articles.rss"},
    {"name": "NTV", "url": "https://www.ntv.com.tr/gundem.rss"},
    {"name": "Hürriyet", "url": "https://www.hurriyet.com.tr/rss/anasayfa"},
    {"name": "Habertürk", "url": "https://www.haberturk.com/rss"},
    {"name": "Sözcü", "url": "https://www.sozcu.com.tr/rss/tum-haberler.xml"},
    {"name": "Cumhuriyet", "url": "https://www.cumhuriyet.com.tr/rss/son_dakika.xml"},
    {"name": "Sabah", "url": "https://www.sabah.com.tr/rss/anasayfa.xml"},
    {"name": "Milliyet", "url": "https://www.milliyet.com.tr/rss/rssnew/sondakikarss.xml"},
    {"name": "CNN Türk", "url": "https://www.cnnturk.com/feed/rss/all/news", "local_time": True},
    # Dunya
    {"name": "BBC Türkçe", "url": "https://feeds.bbci.co.uk/turkce/rss.xml"},
    {"name": "Euronews Türkçe", "url": "https://tr.euronews.com/rss", "category": "dunya"},
    {"name": "DW Türkçe", "url": "https://rss.dw.com/rdf/rss-tur-all"},
    # Ekonomi
    {"name": "Bloomberg HT", "url": "https://www.bloomberght.com/rss", "category": "ekonomi"},
    {"name": "Dünya", "url": "https://www.dunya.com/rss", "category": "ekonomi"},
    # Spor
    {"name": "TRT Haber Spor", "url": "https://www.trthaber.com/spor_articles.rss", "category": "spor"},
    # Saglik
    {"name": "NTV Sağlık", "url": "https://www.ntv.com.tr/saglik.rss", "category": "saglik"},
    # Bilim
    {"name": "Evrim Ağacı", "url": "https://evrimagaci.org/rss.xml", "category": "bilim"},
    {"name": "Arkeofili", "url": "https://arkeofili.com/feed/", "category": "bilim"},
    # Kultur-Sanat
    {"name": "TRT Haber", "url": "https://www.trthaber.com/kultur_sanat_articles.rss", "category": "kultur-sanat"},
    {"name": "Anadolu Ajansı", "url": "https://www.aa.com.tr/tr/rss/default?cat=kultur", "category": "kultur-sanat"},
    {"name": "Cumhuriyet", "url": "https://www.cumhuriyet.com.tr/rss/kultur-sanat", "category": "kultur-sanat"},
    # Teknoloji
    {"name": "Webtekno", "url": "https://www.webtekno.com/rss.xml", "category": "teknoloji"},
    {"name": "ShiftDelete.Net", "url": "https://shiftdelete.net/feed", "category": "teknoloji"},
    {"name": "DonanımHaber", "url": "https://www.donanimhaber.com/rss/tum/", "category": "teknoloji"},
    {"name": "Webrazzi", "url": "https://webrazzi.com/feed", "category": "teknoloji"},
]

# Sitemizdeki kategoriler: gundem, dunya, ekonomi, spor, saglik, teknoloji, bilim, kultur-sanat
# Linkin icindeki klasor adi -> bizim kategorimiz.
# Ornek: aa.com.tr/tr/ekonomi/... -> ekonomi, trthaber.com/haber/spor/... -> spor
URL_CATEGORIES = {
    "gundem": "gundem", "turkiye": "gundem", "siyaset": "gundem", "politika": "gundem",
    "yerel-haberler": "gundem",
    "dunya": "dunya",
    "ekonomi": "ekonomi", "finans": "ekonomi", "sektorler": "ekonomi",
    "spor": "spor", "sporarena": "spor",
    "saglik": "saglik",
    "teknoloji": "teknoloji", "bilim-teknoloji": "teknoloji",
    "bilim": "bilim",
    "kultur-sanat": "kultur-sanat", "magazin": "kultur-sanat", "kelebek": "kultur-sanat",
}

# Linkinde bu klasorler olan kayitlar haber degil (reklam, resmi ilan), hic almiyoruz
SKIP_SECTIONS = {"advertorial", "resmi-ilanlar"}

# NewsData.io'nun kategorileri -> bizim kategorimiz ("top" gibi genel olanlar yok)
NEWSDATA_CATEGORIES = {
    "politics": "gundem", "domestic": "gundem", "crime": "gundem",
    "world": "dunya",
    "business": "ekonomi",
    "sports": "spor",
    "health": "saglik",
    "technology": "teknoloji",
    "science": "bilim",
    "entertainment": "kultur-sanat",
}

TURKEY = ZoneInfo("Europe/Istanbul")
DESCRIPTION_LIMIT = 500  # haberin tamamini degil, sadece kisa aciklamasini tutuyoruz


# ---------- yardimci fonksiyonlar ----------

def clean_html(text):
    """Aciklamadaki HTML etiketlerini temizleyip duz metin dondurur."""
    if not text:
        return ""
    # Bazi sitelerde (ornek: Dunya) etiketler silinince de &#039; gibi kodlar kaliyor
    return html.unescape(BeautifulSoup(text, "html.parser").get_text(" ", strip=True))


def struct_to_datetime(struct, local=False):
    """feedparser'in verdigi tarihi (UTC) datetime'a cevirir.
    local=True: sitenin yazdigi saat aslinda Turkiye saati (ornek: CNN Turk 21:00'i "18:00" degil "21:00 GMT" yaziyor)."""
    if not struct:
        return None
    if local:
        return datetime(*struct[:6], tzinfo=TURKEY).astimezone(timezone.utc)
    return datetime.fromtimestamp(timegm(struct), tz=timezone.utc)


def find_image(entry):
    """Haberin gorselini bulur. Her site farkli alanda gonderiyor."""
    for key in ("media_content", "media_thumbnail"):
        if entry.get(key) and entry[key][0].get("url"):
            return entry[key][0]["url"]
    for link in entry.get("links", []):
        if link.get("rel") == "enclosure" and link.get("type", "").startswith("image"):
            return link.get("href")
    # Bazi siteler gorseli aciklamanin icine <img> olarak koyuyor
    img = BeautifulSoup(entry.get("summary", ""), "html.parser").find("img")
    if img and img.get("src"):
        return img["src"]
    return entry.get("photo", "").strip() or None  # fetch_rss'teki <image> etiketi


def shorten(text, limit=DESCRIPTION_LIMIT):
    """Uzun aciklamayi kelime ortasindan bolmeden kisaltir."""
    if len(text) <= limit:
        return text
    return text[:limit].rsplit(" ", 1)[0] + "…"


def url_sections(url):
    """Linkin klasorlerini dondurur. Ornek: .../tr/ekonomi/haber-adi -> ["tr", "ekonomi", "haber-adi"]"""
    return [unquote(part).lower() for part in urlsplit(url).path.split("/") if part]


def category_from_url(url):
    """Linkte bilinen bir kategori klasoru varsa onu dondurur, yoksa None."""
    for part in url_sections(url):
        if part in URL_CATEGORIES:
            return URL_CATEGORIES[part]
    return None


def make_article(title, url, source, published_at, description, image_url, category):
    """Tum kaynaklar icin ortak haber formati.
    category None ise kaynak kategori vermiyor demek, yapay zeka basliga gore secer."""
    return {
        "title": html.unescape(title or "").strip(),
        "url": url,
        "source": source,
        "published_at": published_at,
        "description": description,
        "image_url": image_url,
        "category": category,
        "language": "tr",
    }


# ---------- kaynaklardan cekme ----------

def fetch_rss(source):
    """Tek bir RSS kaynagindan haberleri ceker."""
    response = requests.get(source["url"], headers=HEADERS, timeout=TIMEOUT)
    response.raise_for_status()
    # Anadolu Ajansi ve CNN Turk gorseli <image>https://...</image> diye gonderiyor. feedparser haberin
    # icindeki <image> etiketini atiyor, o yuzden adini degistiriyoruz. Sitenin logosu bu kalipta degil.
    content = re.sub(rb"<image>(\s*https?://[^<]+)</image>", rb"<photo>\1</photo>", response.content)
    feed = feedparser.parse(content)

    articles = []
    for entry in feed.entries:
        if not entry.get("title") or not entry.get("link"):
            continue
        if SKIP_SECTIONS & set(url_sections(entry.link)):
            continue  # reklam ya da resmi ilan
        articles.append(make_article(
            title=entry.title,
            url=entry.link,
            source=source["name"],
            # Bazi siteler (ornek: DW) tarihi "published" yerine "updated" alaninda gonderiyor
            published_at=struct_to_datetime(entry.get("published_parsed") or entry.get("updated_parsed"),
                                            source.get("local_time")),
            description=shorten(clean_html(entry.get("summary"))),
            image_url=find_image(entry),
            # Once linke bakiyoruz, linkte yoksa kaynagin kendi kategorisi (o da yoksa None)
            category=category_from_url(entry.link) or source.get("category"),
        ))
    return articles


def name_key(name):
    """Yayinci adini karsilastirmak icin: "Habertürk" ve "Haberturk", "Dünya" ve "Dünya Gazetesi" ayni sonucu verir."""
    letters = unicodedata.normalize("NFKD", name.casefold().replace("ı", "i"))  # "ü" -> "u" ve ayri bir isaret
    return "".join(letter for letter in letters if letter.isalnum()).removesuffix("gazetesi")


# NewsData.io bazi adlari baska yaziyor. RSS'teki adi kullaniyoruz ki ayni yayinci iki kez gorunmesin.
PUBLISHER_NAMES = {name_key(source["name"]): source["name"] for source in RSS_SOURCES}


def fetch_newsdata():
    """NewsData.io API'den Turkce haberleri ceker. Key yoksa bos liste dondurur.
    Ucretsiz planda istek basina 10 haber gelir, haber metni (content) gelmez."""
    api_key = os.getenv("NEWS_API_KEY")
    if not api_key:
        return []

    url = "https://newsdata.io/api/1/latest"
    params = {"apikey": api_key, "country": "tr", "language": "tr"}
    response = requests.get(url, params=params, headers=HEADERS, timeout=TIMEOUT)
    data = response.json()

    # Hata mesajinda URL (ve icindeki key) gorunmesin diye kendi mesajimizi yaziyoruz
    if response.status_code != 200 or data.get("status") != "success":
        message = (data.get("results") or {}).get("message", "") if isinstance(data.get("results"), dict) else ""
        raise RuntimeError(f"NewsData.io hata {response.status_code}: {message}")

    articles = []
    for item in data.get("results", []):
        published = item.get("pubDate")  # ornek: 2026-12-12 10:30:00 (UTC)
        # NewsData birden fazla kategori verebiliyor (ornek: ["business", "top"]), ilk bilineni aliyoruz
        categories = [NEWSDATA_CATEGORIES[c] for c in item.get("category") or [] if c in NEWSDATA_CATEGORIES]
        publisher = item.get("source_name") or "NewsData.io"
        articles.append(make_article(
            title=item.get("title"),
            url=item.get("link"),
            source=PUBLISHER_NAMES.get(name_key(publisher), publisher),
            published_at=datetime.strptime(published, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc) if published else None,
            description=shorten(clean_html(item.get("description"))),
            image_url=item.get("image_url"),
            category=categories[0] if categories else None,
        ))
    return articles


# ---------- tekrar kontrolu ----------

def title_key(title):
    """Basligi sadelestirip hash'ini alir. Ayni haberin farkli sitelerdeki
    kopyalarini yakalamak icin: buyuk/kucuk harf ve noktalama farki onemsiz."""
    simple = re.sub(r"[^\w\s]", "", title.lower())
    simple = " ".join(simple.split())
    return hashlib.md5(simple.encode("utf-8")).hexdigest()


def remove_duplicates(articles):
    """Ayni URL'ye ya da ayni basliga sahip haberlerden sadece ilkini tutar."""
    seen_urls = set()
    seen_titles = set()
    unique = []
    for article in articles:
        key = title_key(article["title"])
        if article["url"] in seen_urls or key in seen_titles:
            continue
        seen_urls.add(article["url"])
        seen_titles.add(key)
        unique.append(article)
    return unique


# ---------- hepsini birlestir ----------

def fetch_all():
    """Butun kaynaklari dolasir. Bir kaynak hata verirse sadece o atlanir.
    Donus: (benzersiz haberler, kaynak bazinda rapor)"""
    all_articles = []
    report = []

    jobs = [(s["name"], lambda s=s: fetch_rss(s)) for s in RSS_SOURCES]
    jobs.append(("NewsData.io", fetch_newsdata))

    for name, job in jobs:
        try:
            articles = job()
            all_articles.extend(articles)
            report.append((name, len(articles), None))
        except Exception as error:
            report.append((name, 0, str(error)[:100]))

    unique = remove_duplicates(all_articles)
    # En yeni haber en ustte, tarihi olmayanlar en sonda
    oldest = datetime.min.replace(tzinfo=timezone.utc)
    unique.sort(key=lambda a: a["published_at"] or oldest, reverse=True)
    return unique, report, len(all_articles) - len(unique)


# ---------- test ----------

if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # Windows terminalinde Turkce karakterler icin

    articles, report, duplicate_count = fetch_all()

    print("Kaynaklar:")
    for name, count, error in report:
        if error:
            print(f"  HATA  {name}: {error}")
        else:
            print(f"  OK    {name}: {count} haber")

    print(f"\nToplam benzersiz haber: {len(articles)}, ayiklanan tekrar: {duplicate_count}")
    if not os.getenv("NEWS_API_KEY"):
        print("(NEWS_API_KEY yok, NewsData.io atlandi. .env dosyasina ekleyince o da cekilir.)")

    counts = {}
    for a in articles:
        counts[a["category"] or "yok"] = counts.get(a["category"] or "yok", 0) + 1
    print("Kategoriler:", ", ".join(f"{c} {n}" for c, n in sorted(counts.items(), key=lambda x: -x[1])))

    print("\nEn yeni 10 haber:\n")
    for a in articles[:10]:
        # Tarihler UTC saklaniyor, ekrana bilgisayarin saatine (Turkiye) cevirip basiyoruz
        date = a["published_at"].astimezone().strftime("%d.%m %H:%M") if a["published_at"] else "tarih yok"
        print(f"[{a['source']}] {date} | {a['category'] or 'kategori yok'} | {a['title']}")
        print(f"   {a['description'][:120]}")
        print(f"   {a['url']}")
        print(f"   gorsel: {a['image_url'] or '-'}\n")
