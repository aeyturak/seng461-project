from datetime import date, datetime

from sqlalchemy import (
    JSON, Boolean, CheckConstraint, DateTime, ForeignKey, String, Text,
    UniqueConstraint, func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

CATEGORIES = {
    "gundem": "Gündem", "dunya": "Dünya", "ekonomi": "Ekonomi", "spor": "Spor",
    "saglik": "Sağlık", "teknoloji": "Teknoloji", "bilim": "Bilim",
    "kultur-sanat": "Kültür-Sanat",
}


class Base(DeclarativeBase):
    pass


class Category(Base):
    __tablename__ = "categories"
    slug: Mapped[str] = mapped_column(String(24), primary_key=True)
    name: Mapped[str] = mapped_column(String(40))


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(180))
    keywords: Mapped[list[str]] = mapped_column(JSON, default=list)
    interests: Mapped[list[Category]] = relationship(secondary="interests", order_by="Category.slug")


class Interest(Base):
    __tablename__ = "interests"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    category: Mapped[str] = mapped_column(ForeignKey("categories.slug"), primary_key=True)


class LoginSession(Base):
    __tablename__ = "sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class PasswordReset(Base):
    __tablename__ = "password_resets"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class RateHit(Base):
    __tablename__ = "rate_hits"
    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(String(64), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Source(Base):
    __tablename__ = "sources"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(150), unique=True)


class NewsEvent(Base):
    __tablename__ = "news_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(String(64), unique=True)
    title: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(ForeignKey("categories.slug"))
    demo: Mapped[bool] = mapped_column(Boolean, default=False)
    image_url: Mapped[str | None] = mapped_column(Text)
    image_credit: Mapped[str | None] = mapped_column(Text)
    articles: Mapped[list["Article"]] = relationship(back_populates="event", order_by="Article.id")


class Article(Base):
    __tablename__ = "articles"
    __table_args__ = (CheckConstraint("importance BETWEEN 1 AND 5", name="article_importance"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("news_events.id"), index=True)
    source_id: Mapped[int] = mapped_column(ForeignKey("sources.id"))
    title: Mapped[str] = mapped_column(Text)
    url: Mapped[str] = mapped_column(Text, unique=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    summary: Mapped[str] = mapped_column(Text, default="")
    category: Mapped[str] = mapped_column(ForeignKey("categories.slug"))
    importance: Mapped[int] = mapped_column(default=3)
    ai_generated: Mapped[bool] = mapped_column(Boolean, default=False)
    source: Mapped[Source] = relationship()
    event: Mapped[NewsEvent] = relationship(back_populates="articles")


class Edition(Base):
    __tablename__ = "editions"
    __table_args__ = (UniqueConstraint("user_id", "local_date", "version"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    local_date: Mapped[date]
    version: Mapped[int]
    headline: Mapped[str | None] = mapped_column(Text)
    stories: Mapped[list["EditionStory"]] = relationship(order_by="EditionStory.position")


class EditionStory(Base):
    __tablename__ = "edition_stories"
    __table_args__ = (UniqueConstraint("edition_id", "event_id"),)
    edition_id: Mapped[int] = mapped_column(ForeignKey("editions.id"), primary_key=True)
    position: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("news_events.id"))
    snapshot: Mapped[dict] = mapped_column(JSON)


class DailySummary(Base):
    __tablename__ = "daily_summaries"
    id: Mapped[int] = mapped_column(primary_key=True)
    edition_id: Mapped[int] = mapped_column(ForeignKey("editions.id"), index=True)
    question: Mapped[str] = mapped_column(Text)
    answer: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SavedArticle(Base):
    __tablename__ = "saved_articles"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    article: Mapped[Article] = relationship()


class Interaction(Base):
    __tablename__ = "interactions"
    __table_args__ = (
        CheckConstraint("action IN ('save', 'hide', 'read', 'like')", name="interaction_action"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    article_id: Mapped[int] = mapped_column(ForeignKey("articles.id"))
    action: Mapped[str] = mapped_column(String(8))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
