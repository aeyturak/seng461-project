"""Testler gerçek PostgreSQL üzerinde, adı "test" ile biten ayrı bir veritabanında çalışır."""
import os

import pytest
from sqlalchemy.engine import make_url

URL = os.getenv("TEST_DATABASE_URL", "postgresql+psycopg://localhost/mydaily_test")
if not (make_url(URL).database or "").endswith("test"):
    pytest.exit("TEST_DATABASE_URL 'test' ile biten bir veritabanı olmalı; testler tabloları boşaltır.", 2)
# Set before app.db is imported; load_dotenv() does not override existing variables.
os.environ.update(DATABASE_URL=URL, GROQ_API_KEY="", NEWS_API_KEY="", SMTP_HOST="", NEWS_IMPORT_MINUTES="0",
                  NEWS_IMAGES="true", COOKIE_SECURE="false")

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.db import engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base  # noqa: E402
from app.seed import PASSWORD, seed  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def schema():
    command.upgrade(Config("alembic.ini"), "head")


@pytest.fixture(autouse=True)
def clean(schema):
    tables = ", ".join(name for name in Base.metadata.tables if name != "categories")
    with engine.begin() as connection:
        connection.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))


@pytest.fixture
def seeded():
    seed()


@pytest.fixture
def login(seeded):
    def sign_in(name="teknoloji"):
        client = TestClient(app, base_url="http://testserver/api/v1")
        response = client.post("auth/login", json={"email": f"{name}@example.test", "password": PASSWORD})
        assert response.status_code == 200
        return client
    return sign_in


@pytest.fixture
def anonymous():
    return TestClient(app, base_url="http://testserver/api/v1")
