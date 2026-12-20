import re
from datetime import date as LocalDate
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

CategorySlug = Literal["gundem", "dunya", "ekonomi", "spor", "saglik", "teknoloji", "bilim", "kultur-sanat"]


class Credentials(BaseModel):
    email: str = Field(max_length=254, examples=["teknoloji@example.test"])
    password: str = Field(min_length=8, max_length=128, examples=["DemoGazete2026!"])

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value):
        value = value.strip().casefold()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Geçerli bir e-posta girin.")
        return value


class ResetRequest(BaseModel):
    email: str = Field(max_length=254, examples=["teknoloji@example.test"])
    normalize_email = field_validator("email")(Credentials.normalize_email.__func__)


class ResetConfirm(BaseModel):
    token: str = Field(min_length=20, max_length=100)
    password: str = Field(min_length=8, max_length=128)


class Preferences(BaseModel):
    interests: list[CategorySlug] = Field(max_length=8, examples=[["teknoloji", "bilim"]])
    keywords: list[str] = Field(max_length=20, examples=[["Galatasaray"]])

    @field_validator("keywords")
    @classmethod
    def clean_keywords(cls, values):
        words = list(dict.fromkeys(word.strip() for word in values if word.strip()))
        if any(len(word) > 60 for word in words):
            raise ValueError("Bir anahtar kelime en fazla 60 karakter olabilir.")
        return words


class Profile(Preferences):
    email: str = Field(examples=["teknoloji@example.test"])


class PublisherLink(BaseModel):
    article_id: int = Field(examples=[1])
    publisher: str = Field(examples=["Demo Şehir Masası"])
    title: str = Field(examples=["Boğaz’da akıllı ulaşım dönemi başlıyor"])
    url: str = Field(examples=["/demo/kaynak/2026-12-13/1/1"])
    summary: str = Field(examples=["Pilot uygulama iki vapur hattında başlıyor."])
    published_at: datetime | None = Field(examples=["2026-12-13T07:01:00+00:00"])


class Story(BaseModel):
    id: int
    article_id: int
    title: str
    category: CategorySlug
    summary: str
    demo: bool
    image_url: str | None
    image_credit: str | None
    sources: list[PublisherLink]
    saved: bool = False
    liked: bool = False
    hidden: bool = False


class EditionInfo(BaseModel):
    id: int = Field(examples=[1])
    date: LocalDate = Field(examples=["2026-12-13"])
    version: int = Field(examples=[1])
    headline: str | None = Field(examples=["Boğaz’da akıllı ulaşım dönemi başlıyor"])


class EditionView(EditionInfo):
    demo: bool
    stories: list[Story]


class RefreshedEdition(EditionView):
    changed: bool


class Question(BaseModel):
    edition_id: int = Field(gt=0, examples=[1])
    version: int = Field(gt=0, examples=[1])
    question: str = Field(default="Bugünün gelişmeleri nelerdir?", min_length=3, max_length=500)


class AnswerItem(BaseModel):
    text: str
    event_id: int
    sources: list[PublisherLink]


class Answer(BaseModel):
    edition_id: int
    version: int
    items: list[AnswerItem]
    limitation: str | None


class Action(BaseModel):
    action: Literal["save", "hide", "read", "like"] = Field(examples=["read"])
