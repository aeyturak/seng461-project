import secrets
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, Cookie, Depends, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import auth, limits, mail, schemas
from app.db import get_db, today
from app.editions import edition_data, latest_edition, lock_user, make_edition, story_snapshot
from app.models import (
    Article, CATEGORIES, Category, DailySummary, Edition, EditionStory, Interaction,
    LoginSession, NewsEvent, PasswordReset, SavedArticle, User,
)
from app.services import edition_ai

router = APIRouter(prefix="/api/v1")
Db = Annotated[Session, Depends(get_db)]
Token = Annotated[str | None, Cookie(alias=auth.COOKIE)]
# DailySummary.question of an edition briefing; reader questions have at least 3 characters.
BRIEFING = ""


def current_user(db: Db, token: Token = None):
    return auth.require_user(db, token)


Reader = Annotated[User, Depends(current_user)]


def profile(user):
    return {"email": user.email, "interests": [item.slug for item in user.interests],
            "keywords": user.keywords}


def owned_edition(db, user, edition_id):
    edition = db.get(Edition, edition_id)
    if edition is None or edition.user_id != user.id:
        raise HTTPException(404, "Gazete sayısı bulunamadı.")
    return edition


def event_articles(article):
    return select(Article.id).where(Article.event_id == article.event_id)


def with_state(db, user, stories):
    """Adds the reader's saved, liked and hidden flags. They belong to the event, so they survive new versions."""
    ids = [source["article_id"] for story in stories for source in story["sources"]]
    saved = set(db.scalars(select(SavedArticle.article_id).where(
        SavedArticle.user_id == user.id, SavedArticle.article_id.in_(ids))))
    marks = {"like": set(), "hide": set()}
    for article_id, action in db.execute(select(Interaction.article_id, Interaction.action).where(
            Interaction.user_id == user.id, Interaction.article_id.in_(ids),
            Interaction.action.in_(marks))):
        marks[action].add(article_id)

    def state(story):
        own = {source["article_id"] for source in story["sources"]}
        return {**story, "saved": bool(own & saved), "liked": bool(own & marks["like"]),
                "hidden": bool(own & marks["hide"])}
    return [state(story) for story in stories]


def edition_view(db, user, edition):
    data = edition_data(edition)
    return {**data, "stories": with_state(db, user, data["stories"])}


def get_article(db, article_id):
    article = db.get(Article, article_id)
    if article is None:
        raise HTTPException(404, "Haber bulunamadı.")
    return article


@router.get("/categories", tags=["Tercihler"])
def categories():
    return CATEGORIES


@router.post("/auth/register", response_model=schemas.Profile, status_code=201, tags=["Oturum"])
def register(body: schemas.Credentials, response: Response, db: Db):
    user = User(email=body.email, password_hash=auth.hash_password(body.password))
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Bu e-posta zaten kayıtlı.") from None
    auth.login(db, user, response)
    return profile(user)


@router.post("/auth/login", response_model=schemas.Profile, tags=["Oturum"])
def login(body: schemas.Credentials, request: Request, response: Response, db: Db, token: Token = None):
    ip = request.client.host if request.client else ""
    message = "Çok fazla giriş denemesi."
    limits.hit(db, limits.LOGIN_PER_IP, message, "login-ip", ip)
    limits.hit(db, limits.LOGIN_PER_ACCOUNT, message, "login", body.email, ip)
    user = db.scalar(select(User).where(User.email == body.email))
    if not user or not auth.verify_password(body.password, user.password_hash):
        raise HTTPException(401, "E-posta veya şifre hatalı.")
    limits.clear(db, "login", body.email, ip)
    revoke(db, token)
    auth.login(db, user, response)
    return profile(user)


def revoke(db, token):
    row = db.get(LoginSession, auth.token_hash(token)) if token else None
    if row:
        db.delete(row)


@router.post("/auth/logout", status_code=204, tags=["Oturum"])
def logout(response: Response, db: Db, token: Token = None):
    revoke(db, token)
    db.commit()
    response.delete_cookie(auth.COOKIE)


@router.post("/auth/password-reset", status_code=202, tags=["Oturum"])
def request_reset(body: schemas.ResetRequest, request: Request, tasks: BackgroundTasks, db: Db):
    ip = request.client.host if request.client else ""
    message = "Çok fazla şifre sıfırlama isteği."
    limits.hit(db, limits.RESET_PER_IP, message, "reset-ip", ip)
    limits.hit(db, limits.RESET_PER_ACCOUNT, message, "reset", body.email)
    user = db.scalar(select(User).where(User.email == body.email))
    if user:
        token = secrets.token_urlsafe(32)
        db.add(PasswordReset(token_hash=auth.token_hash(token), user_id=user.id,
                             expires_at=datetime.now(timezone.utc) + timedelta(hours=1)))
        db.commit()
        tasks.add_task(mail.send_reset, user.email, token)
    # Same answer for unknown addresses, so it does not reveal who has an account.
    return {"detail": "Bu e-posta kayıtlıysa sıfırlama bağlantısı gönderildi."}


@router.post("/auth/password-reset/confirm", status_code=204, tags=["Oturum"])
def confirm_reset(body: schemas.ResetConfirm, db: Db):
    reset = db.scalar(select(PasswordReset).where(
        PasswordReset.token_hash == auth.token_hash(body.token)).with_for_update())
    if not reset or reset.expires_at <= datetime.now(timezone.utc):
        raise HTTPException(400, "Bağlantı geçersiz veya süresi dolmuş. Yeni bir bağlantı isteyin.")
    user = db.get(User, reset.user_id)
    user.password_hash = auth.hash_password(body.password)
    # The link works once, and every device has to sign in again.
    db.execute(delete(PasswordReset).where(PasswordReset.user_id == user.id))
    db.execute(delete(LoginSession).where(LoginSession.user_id == user.id))
    db.commit()


@router.get("/preferences", response_model=schemas.Profile, tags=["Tercihler"])
def preferences(user: Reader):
    return profile(user)


@router.put("/preferences", response_model=schemas.Profile, tags=["Tercihler"])
def update_preferences(body: schemas.Preferences, db: Db, user: Reader):
    user = lock_user(db, user.id)
    interests = sorted(set(body.interests))
    if interests != [item.slug for item in user.interests] or body.keywords != user.keywords:
        user.interests = list(db.scalars(select(Category).where(Category.slug.in_(interests))
                                       .order_by(Category.slug)))
        user.keywords = body.keywords
        db.flush()
        make_edition(db, user, today(), force=True)
    db.commit()
    return profile(user)


@router.get("/editions/today", response_model=schemas.EditionView, tags=["Gazete"])
def today_edition(db: Db, user: Reader):
    result = edition_view(db, user, make_edition(db, user, today()))
    db.commit()
    return result


@router.post("/editions/today", response_model=schemas.RefreshedEdition, status_code=201, tags=["Gazete"],
             responses={200: {"model": schemas.RefreshedEdition, "description": "İçerik değişmedi"}})
def refresh_edition(response: Response, db: Db, user: Reader):
    previous = latest_edition(db, user.id, today())
    edition = make_edition(db, user, today(), force=True)
    changed = previous is None or previous.id != edition.id
    if not changed:
        response.status_code = 200
    result = {**edition_view(db, user, edition), "changed": changed}
    db.commit()
    return result


@router.get("/editions", response_model=list[schemas.EditionInfo], tags=["Gazete"])
def archive(db: Db, user: Reader):
    editions = db.scalars(select(Edition).where(Edition.user_id == user.id)
                          .order_by(Edition.local_date.desc(), Edition.version.desc()))
    return [{"id": item.id, "date": item.local_date, "version": item.version,
             "headline": item.headline} for item in editions]


@router.get("/editions/{edition_id}", response_model=schemas.EditionView, tags=["Gazete"])
def edition(edition_id: int, db: Db, user: Reader):
    return edition_view(db, user, owned_edition(db, user, edition_id))


@router.get("/editions/{edition_id}/stories/{event_id}", response_model=schemas.Story, tags=["Haberler"])
def edition_story(edition_id: int, event_id: int, db: Db, user: Reader):
    owned_edition(db, user, edition_id)
    entry = db.scalar(select(EditionStory).where(
        EditionStory.edition_id == edition_id, EditionStory.event_id == event_id))
    if not entry:
        raise HTTPException(404, "Haber bu sayıda bulunamadı.")
    return with_state(db, user, [entry.snapshot])[0]


@router.get("/stories/{event_id}", response_model=schemas.Story, tags=["Haberler"])
def story(event_id: int, db: Db, user: Reader):
    event = db.get(NewsEvent, event_id)
    if not event or not event.articles:
        raise HTTPException(404, "Haber bulunamadı.")
    return with_state(db, user, [story_snapshot(event, event.articles)])[0]


@router.get("/saved", response_model=list[schemas.Story], tags=["Haberler"])
def saved(db: Db, user: Reader):
    rows = db.scalars(select(SavedArticle).where(SavedArticle.user_id == user.id)
                      .order_by(SavedArticle.created_at.desc(), SavedArticle.article_id)).all()
    return with_state(db, user, [
        story_snapshot(row.article.event, row.article.event.articles, row.article) for row in rows])


@router.delete("/saved/{article_id}", status_code=204, tags=["Haberler"])
def unsave(article_id: int, db: Db, user: Reader):
    article = db.get(Article, article_id)
    if article:
        db.execute(delete(SavedArticle).where(
            SavedArticle.user_id == user.id, SavedArticle.article_id.in_(event_articles(article))))
        db.commit()


@router.post("/articles/{article_id}/interactions", status_code=204, tags=["Haberler"])
def interact(article_id: int, body: schemas.Action, db: Db, user: Reader):
    article = get_article(db, article_id)
    lock_user(db, user.id)  # Two quick clicks must not store the same action twice.
    if body.action == "save":
        if db.scalar(select(SavedArticle.article_id).where(
                SavedArticle.user_id == user.id, SavedArticle.article_id.in_(event_articles(article))).limit(1)):
            return
        added = db.execute(insert(SavedArticle).values(user_id=user.id, article_id=article_id)
                           .on_conflict_do_nothing().returning(SavedArticle.article_id)).scalar()
        if added is None:
            return
    elif body.action in ("like", "hide") and db.scalar(select(Interaction.id).where(
            Interaction.user_id == user.id, Interaction.action == body.action,
            Interaction.article_id.in_(event_articles(article))).limit(1)):
        return
    db.add(Interaction(user_id=user.id, article_id=article_id, action=body.action))
    db.commit()


@router.delete("/articles/{article_id}/interactions/{action}", status_code=204, tags=["Haberler"])
def undo_interaction(article_id: int, action: Literal["like", "hide"], db: Db, user: Reader):
    article = get_article(db, article_id)
    db.execute(delete(Interaction).where(
        Interaction.user_id == user.id, Interaction.action == action,
        Interaction.article_id.in_(event_articles(article))))
    db.commit()


def count_ai_call(db, user):
    if edition_ai.configured():
        limits.hit(db, limits.AI_PER_USER, "Saatlik yapay zekâ sınırına ulaştınız.", "ai", user.id)


@router.get("/ai/status", tags=["Yapay zekâ"])
def ai_status(user: Reader):
    return {"configured": edition_ai.configured()}


@router.post("/ai/ask", response_model=schemas.Answer, tags=["Yapay zekâ"], responses={
    200: {"content": {"application/json": {"example": {
        "edition_id": 1, "version": 1, "items": [],
        "limitation": "Bu sayıda soruyu yanıtlamak için yeterli kaynak yok.",
    }}}}
})
def ask(body: schemas.Question, db: Db, user: Reader):
    edition = owned_edition(db, user, body.edition_id)
    if edition.version != body.version:
        raise HTTPException(409, "Gazetenin sayı sürümü eşleşmedi.")
    stories = [entry.snapshot for entry in edition.stories]
    count_ai_call(db, user)
    db.rollback()
    items, limitation = edition_ai.summarize(stories, body.question)
    answer = {"edition_id": body.edition_id, "version": body.version,
              "items": items, "limitation": limitation}
    db.add(DailySummary(edition_id=body.edition_id, question=body.question, answer=answer))
    db.commit()
    return answer


def stored_briefing(db, edition_id):
    return db.scalar(select(DailySummary).where(
        DailySummary.edition_id == edition_id, DailySummary.question == BRIEFING
    ).order_by(DailySummary.id).limit(1))


@router.get("/editions/{edition_id}/briefing", response_model=schemas.Answer, tags=["Yapay zekâ"])
def edition_briefing(edition_id: int, db: Db, user: Reader):
    edition = owned_edition(db, user, edition_id)
    cached = stored_briefing(db, edition_id)
    if cached:
        return cached.answer
    version = edition.version
    stories = [entry.snapshot for entry in edition.stories]
    count_ai_call(db, user)
    db.rollback()  # Release the connection while the model is answering.
    items, limitation = edition_ai.briefing(stories)
    answer = {"edition_id": edition_id, "version": version, "items": items, "limitation": limitation}
    if not items:
        return answer  # Not stored, so the next request can try again.
    # Concurrent first requests: the edition lock lets only one of them store its answer.
    db.execute(select(Edition.id).where(Edition.id == edition_id).with_for_update())
    cached = stored_briefing(db, edition_id)
    if cached:
        return cached.answer
    db.add(DailySummary(edition_id=edition_id, question=BRIEFING, answer=answer))
    db.commit()
    return answer


@router.get("/demo", tags=["Gazete"])
def demo_preview(db: Db):
    start = today().isoformat()
    events = db.scalars(select(NewsEvent).where(
        NewsEvent.demo.is_(True), NewsEvent.key.like(f"demo:{start}:%")
    ).order_by(NewsEvent.id)).all()
    return {"id": None, "date": today(), "version": 1, "demo": True,
            "stories": [story_snapshot(event, event.articles) for event in events if event.articles]}


@router.get("/demo/stories/{event_id}", response_model=schemas.Story, tags=["Haberler"])
def demo_story(event_id: int, db: Db):
    event = db.get(NewsEvent, event_id)
    if not event or not event.demo or not event.articles:
        raise HTTPException(404, "Demo haberi bulunamadı.")
    return story_snapshot(event, event.articles)
