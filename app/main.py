from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.routes.api import router

ROOT = Path(__file__).resolve().parent
app = FastAPI(title="MyDaily AI", version="1.0.0")
app.include_router(router)
app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")


@app.middleware("http")
async def prevent_personal_cache(request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/api/v1/"):
        response.headers["Cache-Control"] = "no-store"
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
