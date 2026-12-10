"""Backend tests run against a separate database (momentum_ops_test), never your working data.

The test database is wiped and re-seeded from data/workspace.json at the start of each run.
Create it once (see docs/MYSQL_LOCAL.md) and grant momentum_app the same rights as on momentum_ops.
"""
from __future__ import annotations

import os
from urllib.parse import urlparse, urlunparse

import pytest

TEST_PASSWORD = "TestSecure#2026"


def _test_database_url() -> str:
    explicit = os.environ.get("TEST_DATABASE_URL")
    if explicit:
        return explicit
    from backend.app.core.config import ENV_LOCAL_PATH, load_dotenv_file

    base = os.environ.get("DATABASE_URL") or load_dotenv_file(ENV_LOCAL_PATH).get("DATABASE_URL")
    if not base:
        raise RuntimeError("DATABASE_URL tidak ditemukan; tidak bisa menyiapkan database test.")
    parsed = urlparse(base)
    return urlunparse(parsed._replace(path="/momentum_ops_test"))


# Must be set before the app (and its settings) are imported by test modules.
os.environ["DATABASE_URL"] = _test_database_url()
os.environ["MOMENTUM_INITIAL_PASSWORD"] = TEST_PASSWORD
os.environ["MOMENTUM_SKIP_LOGIN_GUIDE"] = "1"
# Never send real reminders or touch real evidence files from tests.
os.environ["MOMENTUM_DISABLE_SCHEDULER"] = "1"
os.environ["REMINDER_ENABLED"] = "false"
os.environ["REMINDER_CHANNEL"] = "log"
os.environ["REMINDER_TEST_RECIPIENT"] = ""
os.environ["SMTP_HOST"] = ""
os.environ["MOMENTUM_UPLOAD_DIR"] = os.path.join(
    os.environ.get("TEMP") or os.environ.get("TMPDIR") or "/tmp", "momentum-ops-test-uploads"
)


@pytest.fixture(scope="session", autouse=True)
def fresh_test_database():
    from backend.app.core.database import db_transaction
    from backend.app.seed import bootstrap_mysql_from_json

    with db_transaction() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT DATABASE() AS db")
            assert cur.fetchone()["db"].endswith("_test"), "Refusing to wipe a non-test database"
            cur.execute("SET FOREIGN_KEY_CHECKS = 0")
            cur.execute("SHOW TABLES")
            for row in cur.fetchall():
                cur.execute(f"DROP TABLE IF EXISTS `{list(row.values())[0]}`")
            cur.execute("SET FOREIGN_KEY_CHECKS = 1")
    bootstrap_mysql_from_json()
    yield


@pytest.fixture()
def login():
    """login("apul") -> TestClient with a session cookie for that seeded account."""
    from fastapi.testclient import TestClient

    from backend.app.main import app

    clients = []

    def _login(username: str, password: str = TEST_PASSWORD):
        client = TestClient(app)
        client.__enter__()
        clients.append(client)
        res = client.post("/api/auth/login", json={"username": username, "password": password})
        assert res.status_code == 200, res.text
        return client

    yield _login
    for client in clients:
        client.__exit__(None, None, None)
