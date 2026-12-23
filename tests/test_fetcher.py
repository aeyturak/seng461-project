from datetime import datetime, timezone
from types import SimpleNamespace

from app.services import fetcher

# The shapes that Webrazzi (title) and Dünya (tag and CDATA mixed in the description) send.
FEED = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Deneme</title>
<item>
  <title><![CDATA[Samsung &quot;Hey ChatGPT&quot; komutunu ekliyor]]></title>
  <link>https://site.example.test/teknoloji/samsung-1</link>
  <description><img src="https://site.example.test/a.jpg"/><![CDATA[İstanbul&#039;da tanıtıldı.]]></description>
</item>
<item>
  <title>KOCAELİ İCRA DAİRESİ MÜDÜRLÜĞÜ</title>
  <link>https://site.example.test/resmi-ilanlar/kocaeli-icra-dairesi-2</link>
</item>
<item>
  <title>Basın İlan Kurumu'ndan yeni karar</title>
  <link>https://site.example.test/gundem/basin-ilan-kurumu-3</link>
</item>
</channel></rss>"""


def test_newsdata_publishers_get_the_rss_name(monkeypatch):
    names = ["Haberturk", "Sozcu", "CNN TURK", "Dünya Gazetesi", "Kocaeli Gazetesi", "Haber 7", None]
    results = [{"title": f"Haber {number}", "link": f"https://example.test/{number}", "source_name": name}
               for number, name in enumerate(names)]
    monkeypatch.setenv("NEWS_API_KEY", "test")
    monkeypatch.setattr(fetcher.requests, "get", lambda *args, **options: SimpleNamespace(
        status_code=200, json=lambda: {"status": "success", "results": results}))
    assert [article["source"] for article in fetcher.fetch_newsdata()] == [
        "Habertürk", "Sözcü", "CNN Türk", "Dünya", "Kocaeli Gazetesi", "Haber 7", "NewsData.io"]


def test_html_codes_are_decoded_and_notices_are_skipped(monkeypatch):
    response = SimpleNamespace(content=FEED.encode(), raise_for_status=lambda: None)
    monkeypatch.setattr(fetcher.requests, "get", lambda *args, **kwargs: response)
    articles = fetcher.fetch_rss({"name": "Deneme", "url": "https://site.example.test/rss"})
    assert [(article["title"], article["description"]) for article in articles] == [
        ('Samsung "Hey ChatGPT" komutunu ekliyor', "İstanbul'da tanıtıldı."),
        ("Basın İlan Kurumu'ndan yeni karar", ""),
    ]


# Anadolu Ajansı and CNN Türk send the photo like this. The <image> of the channel is the logo of the site.
PHOTO_FEED = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Deneme</title>
<image><url>https://site.example.test/logo.png</url><title>Deneme</title></image>
<item>
  <title>Fotoğraflı haber</title><link>https://site.example.test/gundem/haber-1</link>
  <image>https://site.example.test/haber-1.jpg</image>
</item>
<item><title>Fotoğrafsız haber</title><link>https://site.example.test/gundem/haber-2</link></item>
</channel></rss>"""


def test_photo_in_image_tag_is_read(monkeypatch):
    response = SimpleNamespace(content=PHOTO_FEED.encode(), raise_for_status=lambda: None)
    monkeypatch.setattr(fetcher.requests, "get", lambda *args, **kwargs: response)
    articles = fetcher.fetch_rss({"name": "Deneme", "url": "https://site.example.test/rss"})
    assert [article["image_url"] for article in articles] == ["https://site.example.test/haber-1.jpg", None]


# CNN Türk writes the Turkish time and calls it GMT: this story was published at 23:19 in Istanbul.
TIME_FEED = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Deneme</title>
<item><title>Saatli haber</title><link>https://site.example.test/gundem/haber-1</link>
<pubDate>Mon, 21 Dec 2026 23:19:00 GMT</pubDate></item>
</channel></rss>"""


def test_local_time_is_read_as_turkish_time(monkeypatch):
    response = SimpleNamespace(content=TIME_FEED.encode(), raise_for_status=lambda: None)
    monkeypatch.setattr(fetcher.requests, "get", lambda *args, **kwargs: response)
    source = {"name": "Deneme", "url": "https://site.example.test/rss"}
    [local] = fetcher.fetch_rss({**source, "local_time": True})
    [normal] = fetcher.fetch_rss(source)
    assert local["published_at"] == datetime(2026, 12, 21, 20, 19, tzinfo=timezone.utc)
    assert normal["published_at"] == datetime(2026, 12, 21, 23, 19, tzinfo=timezone.utc)
