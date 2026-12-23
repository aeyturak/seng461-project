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


def test_question_about_a_category_finds_its_stories():
    def source(event, category, title):
        return {"event_id": event, "category": category, "title": title, "description": ""}
    sources = [source(1, "teknoloji", "Bilim fuarında robot"), *[source(2, "bilim", "Yeni gezegen bulundu")] * 5,
               source(3, "bilim", "Kutuplarda buz eridi"), source(4, "spor", "Derbi berabere bitti"),
               source(5, "kultur-sanat", "Yeni sergi açıldı")]

    def events(question, limit=12):
        return {article["event_id"] for article in ai.find_relevant(question, sources, limit)}
    assert events("Bilimde neler oldu?") == {1, 2, 3}
    assert events("Bilimde neler oldu?", 4) == {1, 2, 3}  # The five sources of story 2 leave room for story 3.
    assert events("Sporda neler oldu?") == {4}
    assert events("Sanatta neler oldu?") == {5}
    assert events("Gündemde neler var?") == {1, 2, 3, 4, 5}  # A general question, not one about a category.


def test_category_question_reaches_the_model(login, model):
    client = login()
    edition = client.get("editions/today").json()
    wanted = [story for story in edition["stories"] if story["category"] == "ekonomi"]
    body = {"edition_id": edition["id"], "version": edition["version"], "question": "Ekonomide neler oldu?"}
    assert client.post("ai/ask", json=body).status_code == 200
    assert wanted and all(f"Haber {story['id']} " in model[0][1]["content"] for story in wanted)


@pytest.mark.parametrize("reply, count, note", [
    ('{"items": [{"text": "Özet", "sources": [1]}, {"text": "Kaynaksız", "sources": []}]}', 1, "çıkarıldı"),
    ('{"items": [{"text": "Kaynaksız", "sources": []}]}', 0, "yanıt verilemedi"),
    ('{"items": [{"text": "Özet", "sources": [1]}]}', 1, None)])
def test_note_says_what_is_missing(monkeypatch, reply, count, note):
    monkeypatch.setattr(ai, "_chat", lambda messages, **options: reply)
    items, limitation = ai.answer_with_sources("Neler oldu?", [{"event_id": 1, "title": "Haber", "summary": "Özet"}])
    assert len(items) == count and (note in limitation if note else limitation is None)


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
