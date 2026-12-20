from datetime import datetime, timedelta, timezone

from app import mail
from app.db import SessionLocal
from app.models import PasswordReset
from app.seed import PASSWORD

EMAIL = "teknoloji@example.test"


def test_validation_error_is_turkish_and_hides_the_password(anonymous):
    response = anonymous.post("auth/register", json={"email": "a@example.test", "password": "gizli1"})
    assert response.status_code == 422
    assert response.json()["errors"] == [{"field": "password", "message": "Şifre en az 8 karakter olmalı."}]
    assert "gizli1" not in response.text


def test_invalid_email_message(anonymous):
    response = anonymous.post("auth/register", json={"email": "abc@x", "password": "uzunsifre1"})
    assert response.json()["errors"] == [{"field": "email", "message": "Geçerli bir e-posta girin."}]


def test_login_is_limited_after_wrong_passwords(login, anonymous):
    codes = [anonymous.post("auth/login", json={"email": EMAIL, "password": "yanlis-sifre"}).status_code
             for _ in range(6)]
    assert codes == [401] * 5 + [429]
    blocked = anonymous.post("auth/login", json={"email": EMAIL, "password": PASSWORD})
    assert blocked.status_code == 429 and int(blocked.headers["retry-after"]) > 0
    login("ekonomi")  # Another account is not affected.


def test_successful_login_resets_the_counter(login, anonymous):
    for _ in range(3):
        for _ in range(4):
            anonymous.post("auth/login", json={"email": EMAIL, "password": "yanlis-sifre"})
        assert anonymous.post("auth/login", json={"email": EMAIL, "password": PASSWORD}).status_code == 200


def test_password_reset(login, anonymous, monkeypatch):
    sent = []
    monkeypatch.setattr(mail, "send_reset", lambda email, token: sent.append((email, token)))
    signed_in = login()
    known = anonymous.post("auth/password-reset", json={"email": EMAIL})
    unknown = anonymous.post("auth/password-reset", json={"email": "yok@example.test"})
    assert (known.status_code, known.json()) == (unknown.status_code, unknown.json())
    assert [email for email, _ in sent] == [EMAIL]

    body = {"token": sent[0][1], "password": "YeniSifre2026!"}
    assert anonymous.post("auth/password-reset/confirm", json=body).status_code == 204
    assert anonymous.post("auth/password-reset/confirm", json=body).status_code == 400  # Works once.
    assert signed_in.get("preferences").status_code == 401  # Old sessions are closed.
    assert anonymous.post("auth/login", json={"email": EMAIL, "password": PASSWORD}).status_code == 401
    assert anonymous.post("auth/login", json={"email": EMAIL, "password": body["password"]}).status_code == 200


def test_expired_reset_link(login, anonymous, monkeypatch):
    sent = []
    monkeypatch.setattr(mail, "send_reset", lambda email, token: sent.append(token))
    anonymous.post("auth/password-reset", json={"email": EMAIL})
    assert anonymous.post("auth/password-reset", json={"email": EMAIL}).status_code == 202
    with SessionLocal.begin() as db:
        db.query(PasswordReset).update({"expires_at": datetime.now(timezone.utc) - timedelta(minutes=1)})
    assert anonymous.post("auth/password-reset/confirm",
                          json={"token": sent[0], "password": "YeniSifre2026!"}).status_code == 400
