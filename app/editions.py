from collections import Counter
from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import selectinload

from app.models import Article, Edition, EditionStory, Interaction, NewsEvent, User

FRONT_PAGE = 24  # The reader's top stories; newspaper.js shows this many on the front page.
PER_CATEGORY = 9  # Every category page gets at least this many stories, if there are enough.


def fold(text):
    """Text for finding a keyword in it. I, ı, İ and i are one letter here, so "istanbul" finds "İstanbul" and "intel"
    finds "Intel"."""
    return text.casefold().replace("\u0307", "").replace("ı", "i")  # casefold() writes İ as i and U+0307, a dot.


def story_snapshot(event, articles, preferred=None):
    lead = preferred or max(articles, key=lambda article: (article.importance, -article.id))
    return {
        "id": event.id, "article_id": lead.id, "title": event.title,
        "category": event.category, "summary": lead.summary, "demo": event.demo,
        "image_url": event.image_url, "image_credit": event.image_credit,
        "sources": [
            {"article_id": article.id, "publisher": article.source.name,
             "title": article.title, "url": article.url, "summary": article.summary,
             "published_at": article.published_at.astimezone(timezone.utc).isoformat() if article.published_at else None}
            for article in articles
        ],
    }


def latest_edition(db, user_id, day):
    return db.scalar(select(Edition).where(Edition.user_id == user_id, Edition.local_date == day)
                     .order_by(Edition.version.desc()).limit(1))


def lock_user(db, user_id):
    return db.scalar(select(User).where(User.id == user_id).with_for_update()
                     .execution_options(populate_existing=True))


def make_edition(db, user, day, force=False):
    user = lock_user(db, user.id)
    latest = latest_edition(db, user.id, day)
    if latest and not force:
        return latest
    zone = ZoneInfo("Europe/Istanbul")
    start = datetime.combine(day, time.min, zone).astimezone(timezone.utc)
    end = datetime.combine(day + timedelta(days=1), time.min, zone).astimezone(timezone.utc)
    # Today's edition also takes the live news of the last 24 hours, so it is not almost empty after midnight.
    # Demo stories and the editions of other days keep to their own day.
    now = datetime.now(timezone.utc)
    since = now - timedelta(hours=24) if start <= now < end else start
    articles = db.scalars(
        select(Article).where(Article.published_at < end, or_(
            Article.published_at >= start,
            and_(Article.published_at >= since, Article.event.has(NewsEvent.demo.is_(False)))))
        .options(selectinload(Article.source), selectinload(Article.event)).order_by(Article.id)
    ).all()
    groups = {}
    for article in articles:
        groups.setdefault(article.event_id, []).append(article)
    hidden_events = set(db.scalars(
        select(Article.event_id).join(Interaction).where(
            Interaction.user_id == user.id, Interaction.action == "hide"
        )
    ))
    interests = {category.slug for category in user.interests}

    def rank(group):
        event = group[0].event
        content = fold(" ".join([event.title, *(article.summary for article in group)]))
        keyword_matches = sum(fold(word) in content for word in user.keywords)
        newest = max((article.published_at if article.published_at.tzinfo else
                      article.published_at.replace(tzinfo=timezone.utc)).timestamp() for article in group)
        return (event.category in interests, keyword_matches,
                max(article.importance for article in group),
                len({article.source_id for article in group}), newest, -event.id)

    visible = [group for event_id, group in groups.items() if event_id not in hidden_events]
    live = [group for group in visible if not group[0].event.demo]
    by_rank = sorted(live or visible, key=rank, reverse=True)
    ranked = by_rank[:FRONT_PAGE]
    counts = Counter(group[0].event.category for group in ranked)
    # The top stories are mostly the reader's interests, so fill the other category pages with their best stories.
    for group in by_rank[FRONT_PAGE:]:
        category = group[0].event.category
        if counts[category] < PER_CATEGORY:
            counts[category] += 1
            ranked.append(group)
    event_ids = [group[0].event_id for group in ranked]
    earlier_articles = db.scalars(select(Article).where(
        Article.event_id.in_(event_ids), Article.published_at < since,
        Article.published_at >= start - timedelta(hours=36),
    ).options(selectinload(Article.source)).order_by(Article.id))
    for article in earlier_articles:
        groups[article.event_id].append(article)
    stories = [story_snapshot(group[0].event, group) for group in ranked]
    if latest and [entry.snapshot for entry in latest.stories] == stories:
        return latest  # Nothing changed: do not fill the archive with identical versions.
    edition = Edition(user_id=user.id, local_date=day, version=latest.version + 1 if latest else 1,
                      headline=stories[0]["title"] if stories else None)
    edition.stories = [EditionStory(position=index, event_id=story["id"], snapshot=story)
                       for index, story in enumerate(stories, 1)]
    db.add(edition)
    db.flush()
    return edition


def edition_data(edition):
    stories = [entry.snapshot for entry in edition.stories]
    return {"id": edition.id, "date": edition.local_date, "version": edition.version,
            "headline": edition.headline, "demo": any(story["demo"] for story in stories),
            "stories": stories}
