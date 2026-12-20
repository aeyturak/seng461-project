def test_refresh_without_changes_keeps_the_version(login):
    client = login()
    first = client.get("editions/today").json()
    again = client.post("editions/today")
    assert (again.status_code, again.json()["id"], again.json()["changed"]) == (200, first["id"], False)


def test_other_readers_edition_is_hidden(login):
    edition = login().get("editions/today").json()
    assert login("ekonomi").get(f"editions/{edition['id']}").status_code == 404


def test_save_and_like_state(login):
    client = login()
    edition = client.get("editions/today").json()
    story = edition["stories"][0]
    path = f"articles/{story['article_id']}/interactions"
    assert (story["saved"], story["liked"], story["hidden"]) == (False, False, False)
    for action in ("save", "save", "like", "like"):
        assert client.post(path, json={"action": action}).status_code == 204
    detail = f"editions/{edition['id']}/stories/{story['id']}"
    assert (client.get(detail).json()["saved"], client.get(detail).json()["liked"]) == (True, True)
    assert len(client.get("saved").json()) == 1

    # The state belongs to the event: the second publisher's article id undoes it too.
    other = story["sources"][1]["article_id"]
    assert client.delete(f"saved/{other}").status_code == 204
    assert client.delete(f"articles/{other}/interactions/like").status_code == 204
    assert (client.get(detail).json()["saved"], client.get(detail).json()["liked"]) == (False, False)


def test_hide_and_undo(login):
    client = login()
    story = client.get("editions/today").json()["stories"][0]
    path = f"articles/{story['article_id']}/interactions"
    client.post(path, json={"action": "hide"})
    assert client.get("editions/today").json()["stories"][0]["hidden"] is True
    refreshed = client.post("editions/today")
    assert refreshed.status_code == 201 and refreshed.json()["changed"] is True
    assert story["id"] not in [item["id"] for item in refreshed.json()["stories"]]
    assert client.delete(path + "/hide").status_code == 204
    assert story["id"] in [item["id"] for item in client.post("editions/today").json()["stories"]]
