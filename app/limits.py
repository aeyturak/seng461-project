"""Deneme sınırları. Sayaçlar veritabanında tutulur, böylece birden fazla sunucu süreci aynı sınırı paylaşır."""
import hashlib
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import delete, func, select

from app.models import RateHit

LOGIN_PER_ACCOUNT = (5, timedelta(minutes=15))
LOGIN_PER_IP = (50, timedelta(minutes=15))
RESET_PER_ACCOUNT = (3, timedelta(hours=1))
RESET_PER_IP = (20, timedelta(hours=1))
AI_PER_USER = (20, timedelta(hours=1))


def key_hash(*parts):
    """E-posta ve IP açık hâliyle saklanmaz."""
    return hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()


def hit(db, rule, message, *parts):
    """Denemeyi sayar; sınır dolduysa 429 verir. Kilit, eşzamanlı isteklerin sınırı aşmasını önler."""
    maximum, window = rule
    key, now = key_hash(*parts), datetime.now(timezone.utc)
    db.execute(select(func.pg_advisory_xact_lock(int(key[:15], 16))))
    db.execute(delete(RateHit).where(RateHit.key == key, RateHit.created_at <= now - window))
    count, oldest = db.execute(select(func.count(), func.min(RateHit.created_at))
                               .where(RateHit.key == key)).one()
    if count >= maximum:
        db.commit()
        wait = max(1, int((oldest + window - now).total_seconds()) + 1)
        raise HTTPException(429, f"{message} Yaklaşık {-(-wait // 60)} dakika sonra tekrar deneyin.",
                            headers={"Retry-After": str(wait)})
    db.add(RateHit(key=key, created_at=now))
    db.commit()


def clear(db, *parts):
    db.execute(delete(RateHit).where(RateHit.key == key_hash(*parts)))
