import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Response

from app.models import LoginSession, User

COOKIE = "mydaily_session"
LIFETIME = timedelta(days=7)


def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1)
    return f"{salt}:{digest.hex()}"


def verify_password(password, encoded):
    return hmac.compare_digest(hash_password(password, encoded.split(":")[0]), encoded)


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def login(db, user, response: Response):
    token = secrets.token_urlsafe(32)
    db.add(LoginSession(token_hash=token_hash(token), user_id=user.id,
                        expires_at=datetime.now(timezone.utc) + LIFETIME))
    db.commit()
    response.set_cookie(COOKIE, token, max_age=int(LIFETIME.total_seconds()), httponly=True,
                        secure=os.getenv("COOKIE_SECURE", "false").lower() == "true", samesite="lax")


def require_user(db, token):
    record = db.get(LoginSession, token_hash(token)) if token else None
    if record:
        expires_at = record.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at > datetime.now(timezone.utc):
            return db.get(User, record.user_id)
    raise HTTPException(401, "Devam etmek için giriş yapın.")
