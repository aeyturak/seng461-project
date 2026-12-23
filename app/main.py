import asyncio
import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.errors import validation_error
from app.routes.api import router
from app.services.import_news import main as import_news

ROOT = Path(__file__).resolve().parent
logger = logging.getLogger("uvicorn.error")


async def import_regularly(minutes):
    while True:
        try:
            logger.info("Haber toplama: %s yeni makale.", await asyncio.to_thread(import_news))
        except Exception:
            logger.exception("Haber toplama başarısız, sonraki turda yeniden denenecek.")
        await asyncio.sleep(minutes * 60)


@asynccontextmanager
async def lifespan(app):
    minutes = int(os.getenv("NEWS_IMPORT_MINUTES") or 0)
    task = asyncio.create_task(import_regularly(minutes)) if minutes > 0 else None
    yield
    if task:
        task.cancel()


app = FastAPI(title="MyDaily AI", version="1.0.0", lifespan=lifespan)
app.add_exception_handler(RequestValidationError, validation_error)
app.include_router(router)
app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")


@app.middleware("http")
async def cache_headers(request, call_next):
    response = await call_next(request)
    # Personal answers are never stored. For the page and its files the browser asks each time whether its copy is
    # still current, so after an update it does not mix old and new files.
    response.headers["Cache-Control"] = "no-store" if request.url.path.startswith("/api/v1/") else "no-cache"
    return response


@app.get("/", include_in_schema=False)
def homepage():
    return FileResponse(ROOT / "templates" / "index.html")


@app.get("/demo/kaynak/{day}/{story_index}/{publisher_index}", include_in_schema=False)
def demo_source(day: str, story_index: int, publisher_index: int):
    from html import escape

    from fastapi import HTTPException
    from fastapi.responses import HTMLResponse
    from sqlalchemy import select

    from app.db import SessionLocal
    from app.models import Article

    with SessionLocal() as db:
        article = db.scalar(select(Article).where(
            Article.url == f"/demo/kaynak/{day}/{story_index}/{publisher_index}"))
        if article is None:
            raise HTTPException(404, "Demo kaynağı bulunamadı.")
        content = (
            '<!doctype html><html lang="tr"><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{escape(article.title)}</title><link rel="stylesheet" href="/static/css/paper.css">'
            f'<main class="document"><p class="kicker">Demo · {escape(article.source.name)}</p>'
            f'<h1>{escape(article.title)}</h1><p>{escape(day)}</p>'
            f'<p>{escape(article.summary)}</p><p>Ders gösterimi için hazırlanmış örnek yayın.</p></main>'
        )
    return HTMLResponse(content)
