"""RSS ve NewsData kayıtlarını yayıncı bazında koruyarak içe aktarır."""
import hashlib
import re
from datetime import datetime, timedelta, timezone
from difflib import SequenceMatcher
from urllib.parse import urlsplit

from sqlalchemy import select

from app.db import SessionLocal
from app.models import Article, NewsEvent, Source
from app.services.fetcher import RSS_SOURCES, fetch_newsdata, fetch_rss

SOURCE_CATEGORIES = {
    "BBC Turkce": "dunya", "Euronews Turkce": "dunya", "DW Turkce": "dunya",
    "Bloomberg HT": "ekonomi", "Dunya": "ekonomi", "TRT Haber Spor": "spor",
    "NTV Saglik": "saglik", "Webtekno": "teknoloji", "ShiftDelete.Net": "teknoloji",
    "DonanimHaber": "teknoloji", "Webrazzi": "teknoloji",
}


def normalized(title):
    return " ".join(re.findall(r"\w+", title.casefold()))


def same_event(first, second):
    return first == second or (len(first.split()) >= 5 and len(second.split()) >= 5
                               and SequenceMatcher(None, first, second).ratio() >= 0.90
                               and re.findall(r"\d+", first) == re.findall(r"\d+", second))


def collect():
    jobs = [(source["name"], lambda source=source: fetch_rss(source)) for source in RSS_SOURCES]
    jobs.append(("NewsData.io", fetch_newsdata))
    for name, fetch in jobs:
        try:
            yield from fetch()
        except Exception:
            print(f"{name}: kaynak alınamadı.")


def main():
    incoming = list(collect())
    inserted = 0
    with SessionLocal.begin() as db:
        # Prevent two importer processes from creating competing events for the same batch.
        from sqlalchemy import text
        db.execute(text("SELECT pg_advisory_xact_lock(4612026)"))
        recent = datetime.now(timezone.utc) - timedelta(days=3)
        articles = db.scalars(select(Article).join(NewsEvent)
                              .where(Article.published_at >= recent, NewsEvent.demo.is_(False))).all()
        candidates = [(normalized(article.title), article.published_at, article.event) for article in articles]
        sources = {source.name: source for source in db.scalars(select(Source))}
        seen = set()
        for row in incoming:
            url, title = row["url"], row["title"]
            if not url or not title or url in seen:
                continue
            try:
                parsed = urlsplit(url)
                if parsed.scheme not in {"https", "http"} or not parsed.hostname:
                    continue
            except ValueError:
                continue
            seen.add(url)
            if db.scalar(select(Article.id).where(Article.url == url)):
                continue
            name = row["source"][:150]
            if name not in sources:
                sources[name] = Source(name=name)
                db.add(sources[name])
            published = row["published_at"]
            key = normalized(title)
            event = next((candidate for other, date, candidate in candidates
                          if published and abs(date - published) <= timedelta(hours=36)
                          and same_event(key, other)), None)
            if event is None:
                event = NewsEvent(key=hashlib.sha256(url.encode()).hexdigest(),
                                  title=title, category=SOURCE_CATEGORIES.get(name, "gundem"))
                db.add(event)
            event.articles.append(Article(source=sources[name], title=title, url=url,
                                          category=event.category, published_at=published,
                                          summary=(row["description"] or "")[:3000]))
            if published:
                candidates.append((key, published, event))
            inserted += 1
    print(f"{inserted} yeni makale kaydedildi.")


if __name__ == "__main__":
    main()
