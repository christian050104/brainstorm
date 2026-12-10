from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import unquote, urlparse

PROJECT_ROOT = Path(__file__).resolve().parents[3]
ENV_LOCAL_PATH = PROJECT_ROOT / ".env.local"
WORKSPACE_JSON_PATH = PROJECT_ROOT / "data" / "workspace.json"
MIGRATIONS_DIR = PROJECT_ROOT / "backend" / "migrations"
SESSION_COOKIE_NAME = "momentum_session"
SESSION_TTL_HOURS = 12 * 14  # 14 days operational session


def load_dotenv_file(filepath: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not filepath.exists():
        return values
    for raw_line in filepath.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        values[key.strip()] = val.strip().strip('"').strip("'")
    return values


@dataclass(frozen=True)
class DbSettings:
    host: str
    port: int
    user: str
    password: str
    database: str


def get_db_settings(override_url: str | None = None) -> DbSettings:
    env_file_vars = load_dotenv_file(ENV_LOCAL_PATH)
    url = override_url or os.environ.get("DATABASE_URL") or env_file_vars.get("DATABASE_URL")
    if not url:
        raise RuntimeError(
            "DATABASE_URL tidak ditemukan. Pastikan D:\\brainstorm\\.env.local atau environment variable DATABASE_URL tersedia."
        )
    parsed = urlparse(url)
    if parsed.scheme not in ("mysql", "mysql+pymysql"):
        raise RuntimeError(f"Skema DATABASE_URL tidak didukung: {parsed.scheme}")
    return DbSettings(
        host=parsed.hostname or "127.0.0.1",
        port=int(parsed.port or 3306),
        user=unquote(parsed.username or ""),
        password=unquote(parsed.password or ""),
        database=unquote((parsed.path or "/momentum_ops").lstrip("/")),
    )


def local_today() -> str:
    """Today's date for the team (default WIB, UTC+7). Override with APP_UTC_OFFSET_HOURS."""
    import datetime as _dt

    return (_dt.datetime.now(_dt.timezone.utc) + _dt.timedelta(hours=utc_offset_hours())).date().isoformat()


def get_setting(name: str, default: str = "") -> str:
    """Read a setting from the real environment first, then from the root .env.local."""
    value = os.environ.get(name)
    if value is None:
        value = load_dotenv_file(ENV_LOCAL_PATH).get(name)
    return value.strip() if isinstance(value, str) and value.strip() else default


def get_bool_setting(name: str, default: bool = False) -> bool:
    raw = get_setting(name, "")
    if not raw:
        return default
    return raw.lower() in ("1", "true", "yes", "ya", "on")


def utc_offset_hours() -> float:
    try:
        return float(get_setting("APP_UTC_OFFSET_HOURS", "7"))
    except ValueError:
        return 7.0


def upload_dir() -> Path:
    """Where evidence files are stored. Back this folder up together with the database."""
    configured = get_setting("MOMENTUM_UPLOAD_DIR", "")
    path = Path(configured) if configured else PROJECT_ROOT / "storage" / "uploads"
    if not path.is_absolute():
        path = PROJECT_ROOT / path
    return path
