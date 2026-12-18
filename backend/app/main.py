"""FastAPI entry point.  Run with:  python -m uvicorn backend.app.main:app --port 8000"""
from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from .api.routes import ai, attachments, auth, health, kpi, push, reminders, users, workspace
from .core.errors import ApiError
from .seed import bootstrap_mysql_from_json
from .services.kpi_sources import kpi_scheduler, start_kpi_scheduler
from .services.reminder_service import scheduler, start_scheduler


@asynccontextmanager
async def lifespan(_app: FastAPI):
    bootstrap_mysql_from_json()
    start_scheduler()  # automatic daily reminder digest (only sends when REMINDER_ENABLED=true)
    start_kpi_scheduler()  # data operasional live (only pulls when SOURCE_*_URL is configured)
    yield
    scheduler.stop()
    kpi_scheduler.stop()


app = FastAPI(
    title="Momentum Ops API",
    version="3.0.0",
    description="Issue → Action Improvement → Evaluasi tracking for Collection Area 1 (FastAPI + MySQL).",
    lifespan=lifespan,
)


@app.exception_handler(ApiError)
async def handle_api_error(_request: Request, exc: ApiError) -> JSONResponse:
    content: dict[str, Any] = {"ok": False, "error": exc.message}
    if exc.field:
        content["field"] = exc.field
    return JSONResponse(status_code=exc.status_code, content=content)


for router_module in (health, auth, users, workspace, attachments, reminders, ai, kpi, push):
    app.include_router(router_module.router)
