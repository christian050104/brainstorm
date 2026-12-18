"""Request bodies accepted by the API."""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class LoginPayload(BaseModel):
    email: str = ""
    username: str = ""
    password: str = ""
    # "mobile" = aplikasi Android: token dikembalikan di body karena aplikasi tidak memakai cookie browser.
    client: str = ""


class UpdateOwnProfilePayload(BaseModel):
    name: str
    email: str
    avatarUrl: str | None = None


class ChangePasswordPayload(BaseModel):
    currentPassword: str
    newPassword: str


class CreateUserPayload(BaseModel):
    name: str
    username: str
    email: str = ""
    password: str
    role: str
    site: str
    title: str = ""
    channel: str = ""
    reportsTo: str = ""
    managerIds: list[str] | None = None


class UpdateUserPayload(BaseModel):
    name: str
    username: str
    email: str = ""
    role: str
    site: str
    title: str = ""
    channel: str = ""
    reportsTo: str = ""
    managerIds: list[str] | None = None


class UserStatusPayload(BaseModel):
    isActive: bool
    handoverToUserId: str | None = None


class DeleteUserPayload(BaseModel):
    transferToUserId: str | None = None


class ResetPasswordPayload(BaseModel):
    userId: str
    newPassword: str


class WorkspaceCommand(BaseModel):
    type: str = Field(..., description="e.g. checklist.toggle, action.save, evaluation.add")
    payload: dict[str, Any] = Field(default_factory=dict)
