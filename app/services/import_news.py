"""RSS ve NewsData kayıtlarını yayıncı bazında koruyarak içe aktarır ve aynı olayın haberlerini gruplar."""
import hashlib
import logging
import math
import os
import re
from collections import Counter
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit

from sqlalchemy import select, text

from app.db import SessionLocal
from app.models import CATEGORIES, Article, NewsEvent, Source
from app.services.ai import categorize_by_keywords, tr_lower
from app.services.fetcher import RSS_SOURCES, fetch_newsdata, fetch_rss

logger = logging.getLogger("uvicorn.error")

# 20.12.2026'da 890 canlı haberle ölçüldü: 0.40 ve üstündeki eşleşmeler aynı olayı anlatıyordu.
SIMILARITY = 0.40
GROUP_AVERAGE = 0.25  # Zincirleme eşleşmeyle ilgisiz haberlerin aynı grupta toplanmasını önler.
WINDOW = timedelta(hours=36)


def words(value):
    """Kelimelerin ilk 5 harfi: "depremde" ile "deprem" eşleşsin. Kesme işaretinden sonraki ek atılır."""
    plain = re.sub(r"['’]\w+", "", tr_lower(value))
    return [word if word.isdigit() else word[:5] for word in re.findall(r"\w+", plain)
            if len(word) > 2 or word.isdigit()]


class Matcher:
    """Başlık ve açıklamayı, nadir kelimelere daha çok ağırlık vererek (TF-IDF) karşılaştırır."""

    def __init__(self, corpus):
        corpus = list(corpus)
        self.size = len(corpus)
        self.frequency = Counter(word for title, summary in corpus for word in set(words(f"{title} {summary}")))

    def vector(self, title, summary):
        counts = Counter()
        for word in words(title):
            counts[word] += 2
        for word in set(words(summary[:300])):
            counts[word] += 1
        weights = {word: count * math.log((self.size + 1) / (self.frequency[word] + 0.5))
                   for word, count in counts.items()}
        length = math.sqrt(sum(value * value for value in weights.values())) or 1
        return {word: value / length for word, value in weights.items()}, set(words(title))

    @staticmethod
    def similarity(first, second):
        if first[1] and first[1] == second[1]:
            return 1.0
        if len(first[1] & second[1]) < 2:  # Tek ortak kelime (ör. bir şirket adı) aynı olay demek değildir.
            return 0.0
        return sum(value * second[0].get(word, 0) for word, value in first[0].items())

    def best_group(self, source, vector, published, groups):
        """Eşleşme başka bir yayıncıdan gelmeli: aynı sitenin şablon başlıkları ("X 2026 fiyat listesi",
        "X maçı saat kaçta?") birbirine çok benzer ama farklı haberlerdir."""
        best, best_score = None, SIMILARITY
        for group in groups:
            if not any(abs(date - published) <= WINDOW for _, date, _ in group["items"]):
                continue
            scores = [(self.similarity(vector, other), name) for name, _, other in group["items"]]
            score = max((value for value, name in scores if name != source), default=0)
            if score >= best_score and sum(value for value, _ in scores) / len(scores) >= GROUP_AVERAGE:
                best, best_score = group, score
        return best


def collect():
    jobs = [(source["name"], lambda source=source: fetch_rss(source)) for source in RSS_SOURCES]
    jobs.append(("NewsData.io", fetch_newsdata))
    for name, fetch in jobs:
        try:
            yield from fetch()
        except Exception:
            logger.warning("%s: kaynak alınamadı.", name)


def web_url(value, schemes):
    try:
        parsed = urlsplit(value or "")
        return bool(parsed.scheme in schemes and parsed.hostname)
    except ValueError:
        return False


def images_enabled():
    return os.getenv("NEWS_IMAGES", "true").strip().lower() != "false"


def import_articles(incoming):
    """Yeni makaleleri kaydeder, kaydedilen makale sayısını döndürür."""
    inserted = 0
    with SessionLocal.begin() as db:
        # Prevent two importer processes from creating competing events for the same batch.
        db.execute(text("SELECT pg_advisory_xact_lock(4612026)"))
        recent = datetime.now(timezone.utc) - timedelta(days=3)
        stored = db.scalars(select(Article).join(NewsEvent)
                            .where(Article.published_at >= recent, NewsEvent.demo.is_(False))).all()
        known = set(db.scalars(select(Article.url).where(Article.url.in_([row["url"] for row in incoming]))))
        fresh = []
        for row in incoming:
            if row["title"] and row["url"] not in known and web_url(row["url"], {"https", "http"}):
                known.add(row["url"])
                fresh.append(row)
        # En eski haber önce: olayın başlığı ilk duyurandan gelir.
        fresh.sort(key=lambda row: row["published_at"] or datetime.max.replace(tzinfo=timezone.utc))
        matcher = Matcher([(article.title, article.summary) for article in stored]
                          + [(row["title"], row["description"] or "") for row in fresh])
        groups = {}
        for article in stored:
            group = groups.setdefault(article.event_id, {"event": article.event, "items": []})
            group["items"].append((article.source.name, article.published_at,
                                   matcher.vector(article.title, article.summary)))
        groups = list(groups.values())
        sources = {source.name: source for source in db.scalars(select(Source))}
        for row in fresh:
            name, title, published = row["source"][:150], row["title"], row["published_at"]
            summary = (row["description"] or "")[:3000]
            if name not in sources:
                sources[name] = Source(name=name)
                db.add(sources[name])
            category = row.get("category")
            if category not in CATEGORIES:
                category = categorize_by_keywords(row)
            vector = matcher.vector(title, summary)
            group = matcher.best_group(name, vector, published, groups) if published else None
            if group is None:
                group = {"items": [], "event": NewsEvent(
                    key=hashlib.sha256(row["url"].encode()).hexdigest(), title=title, category=category)}
                db.add(group["event"])
                if published:
                    groups.append(group)
            event = group["event"]
            if images_enabled() and not event.image_url and web_url(row.get("image_url"), {"https"}):
                event.image_url, event.image_credit = row["image_url"], f"Fotoğraf: {name}"
            event.articles.append(Article(source=sources[name], title=title, url=row["url"],
                                          category=category, published_at=published, summary=summary))
            if published:
                group["items"].append((name, published, vector))
            inserted += 1
    return inserted


def main():
    inserted = import_articles(list(collect()))
    print(f"{inserted} yeni makale kaydedildi.")
    return inserted


if __name__ == "__main__":
    main()
