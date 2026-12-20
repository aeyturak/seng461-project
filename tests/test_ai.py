import pytest

from app.services import ai, edition_ai

ANSWER = '{"items": [{"text": "Özet", "sources": [1]}], "limitation": null}'


@pytest.fixture
def model(monkeypatch):
    calls = []
    monkeypatch.setattr(edition_ai, "configured", lambda: True)
    monkeypatch.setattr(ai, "_chat", lambda messages, **options: calls.append(messages) or ANSWER)
    return calls


def test_general_question_uses_the_top_stories():
    articles = [{"title": f"Haber {i}", "description": "Meclis toplandı"} for i in range(10)]
    articles.append({"title": "Maç bugün oynanıyor", "description": "kritik gelişme"})
    for question in ("Bugünün gelişmeleri nelerdir?", "Günün önemli haberlerini özetle", "Bugün neler oldu?"):
        assert ai.find_relevant(question, articles, 8) == articles[:8]
    assert ai.find_relevant("Bugünkü maç ne zaman?", articles, 8) == [articles[-1]]


def test_briefing_is_stored_once(login, model):
    client = login()
    path = f"editions/{client.get('editions/today').json()['id']}/briefing"
    first = client.get(path)
    assert first.status_code == 200 and first.json()["items"][0]["text"] == "Özet"
    assert client.get(path).json() == first.json() and len(model) == 1


def test_ai_not_configured(login):
    client = login()
    edition = client.get("editions/today").json()
    assert client.get(f"editions/{edition['id']}/briefing").status_code == 503


def test_ai_limit_per_reader(login, model):
    client = login()
    edition = client.get("editions/today").json()
    body = {"edition_id": edition["id"], "version": edition["version"], "question": "Ekonomide ne oldu?"}
    codes = [client.post("ai/ask", json=body).status_code for _ in range(21)]
    assert codes == [200] * 20 + [429] and len(model) == 20
