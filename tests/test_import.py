import importlib.util
from datetime import datetime, timedelta, timezone

from alembic import command
from alembic.config import Config
from sqlalchemy import select, text

from app.db import SessionLocal, engine
from app.models import NewsEvent
from app.services.fetcher import RSS_SOURCES
from app.services.import_news import import_articles

NOW = datetime.now(timezone.utc).replace(microsecond=0)


def row(source, title, description="", hours=1, category=None, image=None):
    slug = abs(hash((source, title)))
    return {"title": title, "url": f"https://{source.lower()}.example.test/{slug}", "source": source,
            "published_at": NOW - timedelta(hours=hours), "description": description, "image_url": image,
            "category": category}


# Unrelated news, so that word rarity is meaningful as in a real batch.
FILLER = [row("Dolgu", title) for title in (
    "Merkez Bankası faiz kararını açıkladı", "Galatasaray derbiyi kazandı", "Yeni telefon modeli tanıtıldı",
    "Meclis bütçe görüşmelerine başladı", "Tiyatro festivali perdelerini açtı", "Ankara'da metro hattı uzatılıyor",
    "Grip vakaları artıyor, uzmanlar uyardı", "Altın fiyatları haftaya yükselişle girdi",
    "Üniversitede yeni gözlemevi kuruldu", "Kar yağışı ulaşımı aksattı")]


def groups():
    with SessionLocal() as db:
        return [sorted(article.source.name for article in event.articles)
                for event in db.scalars(select(NewsEvent)) if len(event.articles) > 1]


def test_different_headlines_of_one_event_are_grouped():
    import_articles(FILLER + [
        row("Bir", "Van'da 5,7 büyüklüğünde deprem", "Van'ın Muradiye ilçesinde deprem meydana geldi."),
        row("Iki", "Van'daki 5.7'lik depremde 2 evde hasar oluştu", "Muradiye ilçesindeki depremde 5 kişi yaralandı."),
    ])
    assert groups() == [["Bir", "Iki"]]


def test_second_import_joins_the_stored_event_and_skips_known_urls():
    first = row("Bir", "Ahmet Davutoğlu'nun danışmanı Ufuk Karcı yaşamını yitirdi")
    assert import_articles(FILLER + [first]) == len(FILLER) + 1
    second = row("Iki", "Ahmet Davutoğlu'nun danışmanı Ufuk Karcı, hayatını kaybetti")
    assert import_articles([first, second]) == 1
    assert groups() == [["Bir", "Iki"]]


def test_unrelated_and_old_news_stay_apart():
    import_articles(FILLER + [
        row("Bir", "WhatsApp emoji klavyesi Android'de yenileniyor"),
        row("Iki", "WhatsApp'ın yeni sohbet çubuğu iPhone kullanıcılarına geliyor"),
        row("Bir", "Kerç Boğazı'ndaki Kırım Köprüsü'ne saldırı düzenlendi", hours=1),
        row("Iki", "Kerç Boğazı'ndaki Kırım Köprüsü'ne saldırı düzenlendi", hours=60),
    ])
    assert groups() == []


def test_template_headlines_of_one_publisher_stay_apart():
    import_articles(FILLER + [row("Bir", f"{brand} Aralık 2026 sıfır araç fiyat listesi ve güncel kampanyalar")
                              for brand in ("Kia", "Suzuki", "Lexus")])
    assert groups() == []


def test_category_and_image():
    import_articles([
        row("Bir", "Hat sanatının mirası dijitalde", category="kultur-sanat", image="https://img.example.test/a.jpg"),
        row("Iki", "Fenerbahçe maçı kazandı", image="http://img.example.test/b.jpg"),
        row("Uc", "Pazar yeri taşındı"),
    ])
    with SessionLocal() as db:
        events = {event.title.split()[0]: event for event in db.scalars(select(NewsEvent))}
    assert [events[key].category for key in ("Hat", "Fenerbahçe", "Pazar")] == ["kultur-sanat", "spor", "gundem"]
    assert (events["Hat"].image_url, events["Hat"].image_credit) == ("https://img.example.test/a.jpg", "Fotoğraf: Bir")
    assert events["Fenerbahçe"].image_url is None  # Only https images.


def test_old_publisher_names_get_turkish_letters():
    spec = importlib.util.spec_from_file_location("names", "migrations/versions/0003_publisher_names_in_turkish.py")
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    rss_names = {source["name"] for source in RSS_SOURCES}
    assert set(migration.NAMES.values()) <= rss_names and rss_names.isdisjoint(migration.NAMES)

    # A database from before 0003. NewsData.io had already stored "Hürriyet" with its own articles.
    config = Config("alembic.ini")
    command.downgrade(config, "0002")
    try:
        with engine.begin() as connection:
            connection.execute(text("INSERT INTO sources (id, name) VALUES (1, 'Hurriyet'), (2, 'Hürriyet'), (3, 'Dunya')"))
            connection.execute(text("INSERT INTO news_events (id, key, title, category, demo, image_credit) "
                                    "VALUES (1, 'olay', 'Olay', 'gundem', false, 'Fotoğraf: Dunya')"))
            connection.execute(text(
                "INSERT INTO articles (event_id, source_id, title, url, summary, category, importance, ai_generated) "
                "VALUES (1, 1, 'A', 'https://site.example.test/1', '', 'gundem', 3, false), "
                "(1, 2, 'B', 'https://site.example.test/2', '', 'gundem', 3, false), "
                "(1, 3, 'C', 'https://site.example.test/3', '', 'gundem', 3, false)"))
    finally:
        command.upgrade(config, "head")

    with engine.connect() as connection:
        sources = connection.execute(text("SELECT name FROM sources ORDER BY name")).scalars().all()
        articles = connection.execute(text(
            "SELECT s.name FROM articles a JOIN sources s ON s.id = a.source_id ORDER BY a.url")).scalars().all()
        credit = connection.execute(text("SELECT image_credit FROM news_events")).scalar()
    assert sources == ["Dünya", "Hürriyet"]
    assert articles == ["Hürriyet", "Hürriyet", "Dünya"]
    assert credit == "Fotoğraf: Dünya"
