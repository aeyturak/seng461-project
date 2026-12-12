"""
Haber toplama modulu (Kisi 2).

RSS kaynaklarindan ve NewsData.io API'den haberleri ceker, hepsini ayni formata
cevirir ve tekrar eden haberleri ayiklar. Flask'tan bagimsiz calisir.

Test etmek icin proje klasorunde:
    python -m app.services.fetcher
"""
import hashlib
import os
import re
import sys
from calendar import timegm
from datetime import datetime, timezone

import feedparser
import requests
from bs4 import BeautifulSoup
from dotenv import load_dotenv

load_dotenv()  # .env dosyasindaki key'leri okur

HEADERS = {"User-Agent": "Mozilla/5.0 (SENG461 student project news reader)"}
TIMEOUT = 10  # saniye, cevap vermeyen site tum isi durdurmasin

# Haber kaynaklari (hepsi 12.12.2026'da denendi, calisiyor)
RSS_SOURCES = [
    # Gundem
    {"name": "Anadolu Ajansi", "url": "https://www.aa.com.tr/tr/rss/default?cat=guncel"},
    {"name": "TRT Haber", "url": "https://www.trthaber.com/manset_articles.rss"},
    {"name": "NTV", "url": "https://www.ntv.com.tr/gundem.rss"},
    {"name": "Hurriyet", "url": "https://www.hurriyet.com.tr/rss/anasayfa"},
    {"name": "Haberturk", "url": "https://www.haberturk.com/rss"},
    {"name": "Sozcu", "url": "https://www.sozcu.com.tr/rss/tum-haberler.xml"},
    {"name": "Cumhuriyet", "url": "https://www.cumhuriyet.com.tr/rss/son_dakika.xml"},
    {"name": "Sabah", "url": "https://www.sabah.com.tr/rss/anasayfa.xml"},
    {"name": "Milliyet", "url": "https://www.milliyet.com.tr/rss/rssnew/sondakikarss.xml"},
    {"name": "CNN Turk", "url": "https://www.cnnturk.com/feed/rss/all/news"},
    # Dunya
    {"name": "BBC Turkce", "url": "https://feeds.bbci.co.uk/turkce/rss.xml"},
    {"name": "Euronews Turkce", "url": "https://tr.euronews.com/rss"},
    {"name": "DW Turkce", "url": "https://rss.dw.com/rdf/rss-tur-all"},
    # Ekonomi
    {"name": "Bloomberg HT", "url": "https://www.bloomberght.com/rss"},
    {"name": "Dunya", "url": "https://www.dunya.com/rss"},
    # Spor
    {"name": "TRT Haber Spor", "url": "https://www.trthaber.com/spor_articles.rss"},
    # Saglik
    {"name": "NTV Saglik", "url": "https://www.ntv.com.tr/saglik.rss"},
    # Teknoloji
    {"name": "Webtekno", "url": "https://www.webtekno.com/rss.xml"},
    {"name": "ShiftDelete.Net", "url": "https://shiftdelete.net/feed"},
    {"name": "DonanimHaber", "url": "https://www.donanimhaber.com/rss/tum/"},
    {"name": "Webrazzi", "url": "https://webrazzi.com/feed"},
]


# ---------- yardimci fonksiyonlar ----------

def clean_html(text):
    """Aciklamadaki HTML etiketlerini temizleyip duz metin dondurur."""
    if not text:
        return ""
    return BeautifulSoup(text, "html.parser").get_text(" ", strip=True)


def struct_to_datetime(struct):
    """feedparser'in verdigi tarihi (UTC) datetime'a cevirir."""
    if not struct:
        return None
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
    return None


def make_article(title, url, source, published_at, description, image_url):
    """Tum kaynaklar icin ortak haber formati."""
    return {
        "title": (title or "").strip(),
        "url": url,
        "source": source,
        "published_at": published_at,
        "description": description,
        "image_url": image_url,
        "language": "tr",
    }


# ---------- kaynaklardan cekme ----------

def fetch_rss(source):
    """Tek bir RSS kaynagindan haberleri ceker."""
    response = requests.get(source["url"], headers=HEADERS, timeout=TIMEOUT)
    response.raise_for_status()
    feed = feedparser.parse(response.content)

    articles = []
    for entry in feed.entries:
        if not entry.get("title") or not entry.get("link"):
            continue
        articles.append(make_article(
            title=entry.title,
            url=entry.link,
            source=source["name"],
            # Bazi siteler (ornek: DW) tarihi "published" yerine "updated" alaninda gonderiyor
            published_at=struct_to_datetime(entry.get("published_parsed") or entry.get("updated_parsed")),
            description=clean_html(entry.get("summary")),
            image_url=find_image(entry),
        ))
    return articles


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
        articles.append(make_article(
            title=item.get("title"),
            url=item.get("link"),
            source=item.get("source_name") or "NewsData.io",
            published_at=datetime.strptime(published, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc) if published else None,
            description=clean_html(item.get("description")),
            image_url=item.get("image_url"),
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

    print("\nEn yeni 10 haber:\n")
    for a in articles[:10]:
        # Tarihler UTC saklaniyor, ekrana bilgisayarin saatine (Turkiye) cevirip basiyoruz
        date = a["published_at"].astimezone().strftime("%d.%m %H:%M") if a["published_at"] else "tarih yok"
        print(f"[{a['source']}] {date} | {a['title']}")
        print(f"   {a['description'][:120]}")
        print(f"   {a['url']}")
        print(f"   gorsel: {a['image_url'] or '-'}\n")
