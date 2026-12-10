from __future__ import annotations

from contextlib import contextmanager
from typing import Iterator

import pymysql
from pymysql.cursors import DictCursor

from .config import DbSettings, MIGRATIONS_DIR, get_db_settings


def open_connection(settings: DbSettings | None = None) -> pymysql.connections.Connection:
    cfg = settings or get_db_settings()
    return pymysql.connect(
        host=cfg.host,
        port=cfg.port,
        user=cfg.user,
        password=cfg.password,
        database=cfg.database,
        charset="utf8mb4",
        cursorclass=DictCursor,
        autocommit=False,
    )


@contextmanager
def db_transaction(settings: DbSettings | None = None) -> Iterator[pymysql.connections.Connection]:
    conn = open_connection(settings)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def apply_sql_migrations(settings: DbSettings | None = None) -> list[str]:
    applied_now: list[str] = []
    sql_files = sorted(MIGRATIONS_DIR.glob("*.sql"))
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS schema_migrations (
                  version VARCHAR(64) NOT NULL,
                  applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
                  PRIMARY KEY (version)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
                """
            )
            cur.execute("SELECT version FROM schema_migrations")
            existing = {row["version"] for row in cur.fetchall()}

            for sql_file in sql_files:
                version = sql_file.name
                if version in existing:
                    continue
                script = sql_file.read_text(encoding="utf-8")
                statements = [
                    stmt.strip()
                    for stmt in script.split(";")
                    if stmt.strip() and not all(line.strip().startswith("--") for line in stmt.strip().splitlines())
                ]
                for stmt in statements:
                    cur.execute(stmt)
                cur.execute("INSERT INTO schema_migrations (version) VALUES (%s)", (version,))
                applied_now.append(version)
    return applied_now
