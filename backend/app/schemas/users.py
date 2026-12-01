from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.security import USERNAME_PATTERN, normalize_username, validate_password_strength
from app.schemas.auth import UserPublic


class UserProfileResponse(BaseModel):
    user: UserPublic
    active_sessions_count: int
    password_updated_at: datetime | None = None


class UserProfileUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(..., min_length=3, max_length=32)

    @field_validator("username")
    @classmethod
    def check_username(cls, value: str) -> str:
        trimmed = normalize_username(value)
        if not USERNAME_PATTERN.match(trimmed):
            raise ValueError(
                "Username must be 3-32 characters of letters, numbers, dots, underscores, or hyphens."
            )
        return trimmed


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=10, max_length=128)
    confirm_password: str = Field(..., min_length=1, max_length=128)
    revoke_other_sessions: bool = True

    @model_validator(mode="after")
    def validate_change_password(self) -> ChangePasswordRequest:
        if self.new_password != self.confirm_password:
            raise ValueError("Password confirmation does not match.")
        if self.current_password == self.new_password:
            raise ValueError("New password must differ from your current password.")
        issues = validate_password_strength(self.new_password)
        if issues:
            raise ValueError(issues[0])
        return self


class ChangePasswordResponse(BaseModel):
    changed: bool
    sessions_revoked: int
    message: str


class DeactivateAccountRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    reason: str | None = Field(default=None, max_length=500)


class AccountStatusResponse(BaseModel):
    user: UserPublic
    sessions_revoked: int
    message: str
