"""Gazete sayisi icin yapay zeka: soru-cevap ve gunluk bulten.

API'nin kullandigi ince katman. Asil isi app/services/ai.py yapar (model secimi ve
yedek model, token siniri, JSON kontrolu, ilgili kaynaklari secme). Bu dosya sadece
gazete sayisindaki haberleri ai.py'nin bekledigi bicime cevirir ve hatalari HTTP
cevabina donusturur. Fonksiyon adlari ve donus bicimi degismedi.
"""
from fastapi import HTTPException

from app.services import ai


def configured():
    return ai.has_api_key()


def edition_sources(stories):
    """Sayidaki haberlerin kaynaklarini gazete sirasiyla tek listeye cevirir.
    Modele listenin ilk 12 kaynagi gider. Her haberin ilk iki kaynagi one alinir, kalanlar
    sona eklenir; yoksa cok kaynakli tek bir haber listeyi doldurur."""
    first, rest = [], []
    for story in stories:
        sources = [
            {**source, "event_id": story["id"], "category": story["category"]}
            for source in story["sources"] if source.get("summary")
        ]
        first += sources[:2]
        rest += sources[2:]
    return first + rest


def _run(stories, question, retrieve):
    if not configured():
        raise HTTPException(503, "Yapay zekâ servisi yapılandırılmadı.")
    try:
        return ai.answer_with_sources(
            question, edition_sources(stories), retrieve=retrieve,
            demo=any(story.get("demo") for story in stories),
        )
    except Exception:
        raise HTTPException(502, "Yapay zekâ servisi şu anda yanıt veremiyor.") from None


def summarize(stories, question):
    """Okurun sorusunu sayidaki haberlerle yanitlar. Donus: (items, limitation)."""
    return _run(stories, question, retrieve=True)


def briefing(stories):
    """Sayinin en onemli haberlerinden gunluk bulten. Donus: (items, limitation).
    Sayinin ilk haberleri kullanilir (gazete zaten okura gore sirali)."""
    return _run(stories, ai.GENERAL_QUESTION, retrieve=False)
