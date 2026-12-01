from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.core.security import (
    EMAIL_PATTERN,
    MOBILE_PATTERN,
    USERNAME_PATTERN,
    normalize_email,
    normalize_mobile,
    normalize_username,
    validate_password_strength,
)


class DeliveryChannelStatus(BaseModel):
    channel: Literal["email", "sms"]
    provider: str
    dispatched: bool
    development_mode: bool = False
    development_preview_code: str | None = None
    message: str


class RegisterRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=32)
    email: EmailStr
    mobile_number: str = Field(..., min_length=7, max_length=32)
    password: str = Field(..., min_length=10, max_length=128)
    confirm_password: str = Field(..., min_length=1, max_length=128)
    accept_terms: bool
    accept_privacy: bool = True

    @field_validator("username")
    @classmethod
    def check_username(cls, value: str) -> str:
        trimmed = normalize_username(value)
        if not USERNAME_PATTERN.match(trimmed):
            raise ValueError(
                "Username must be 3-32 characters of letters, numbers, dots, underscores, or hyphens."
            )
        return trimmed

    @field_validator("email")
    @classmethod
    def check_email(cls, value: EmailStr) -> str:
        normalized = normalize_email(str(value))
        if not EMAIL_PATTERN.match(normalized):
            raise ValueError("Enter a valid enterprise email address.")
        return normalized

    @field_validator("mobile_number")
    @classmethod
    def check_mobile(cls, value: str) -> str:
        normalized = normalize_mobile(value)
        if not MOBILE_PATTERN.match(normalized):
            raise ValueError(
                "Enter a valid mobile number including country code (e.g. +14155550198)."
            )
        return normalized

    @model_validator(mode="after")
    def validate_registration_rules(self) -> RegisterRequest:
        if not self.accept_terms or not self.accept_privacy:
            raise ValueError(
                "You must accept both the Terms of Service and Privacy Policy."
            )
        if self.password != self.confirm_password:
            raise ValueError("Password confirmation does not match.")

        issues = validate_password_strength(
            self.password, username=self.username, email=self.email
        )
        if issues:
            raise ValueError(issues[0])
        return self


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    username: str
    email: str
    mobile_number: str
    status: str
    email_verified: bool
    mobile_verified: bool
    created_at: datetime


class RegisterResponse(BaseModel):
    user: UserPublic
    verification_ticket: str
    masked_email: str
    masked_mobile: str
    email_delivery: DeliveryChannelStatus
    mobile_delivery: DeliveryChannelStatus
    next_step: str
    message: str


class VerifyEmailRequest(BaseModel):
    email: EmailStr | None = None
    code: str | None = Field(default=None, min_length=6, max_length=16)
    token: str | None = Field(default=None, min_length=12, max_length=256)
    verification_ticket: str | None = Field(default=None, min_length=16, max_length=1024)

    @field_validator("email")
    @classmethod
    def norm_email(cls, value: EmailStr | None) -> str | None:
        return normalize_email(str(value)) if value else None

    @model_validator(mode="after")
    def require_code_or_token(self) -> VerifyEmailRequest:
        if self.token and self.token.strip():
            self.token = self.token.strip()
            return self
        if (self.email or (self.verification_ticket and self.verification_ticket.strip())) and (
            self.code and self.code.strip()
        ):
            self.code = self.code.strip()
            if self.verification_ticket:
                self.verification_ticket = self.verification_ticket.strip()
            return self
        raise ValueError(
            "Provide either a verification token, or your verification code along with email or verification ticket."
        )


class ResendEmailRequest(BaseModel):
    email: EmailStr | None = None
    verification_ticket: str | None = Field(default=None, min_length=16, max_length=1024)

    @field_validator("email")
    @classmethod
    def norm_email(cls, value: EmailStr | None) -> str | None:
        return normalize_email(str(value)) if value else None

    @model_validator(mode="after")
    def require_email_or_ticket(self) -> ResendEmailRequest:
        if self.email or (self.verification_ticket and self.verification_ticket.strip()):
            if self.verification_ticket:
                self.verification_ticket = self.verification_ticket.strip()
            return self
        raise ValueError("Provide an email address or verification ticket.")


class VerifyMobileOtpRequest(BaseModel):
    mobile_number: str | None = Field(default=None, min_length=7, max_length=32)
    verification_ticket: str | None = Field(default=None, min_length=16, max_length=1024)
    otp: str = Field(..., min_length=6, max_length=12)

    @field_validator("mobile_number")
    @classmethod
    def norm_mobile(cls, value: str | None) -> str | None:
        if not value:
            return None
        normalized = normalize_mobile(value)
        if not MOBILE_PATTERN.match(normalized):
            raise ValueError("Enter a valid mobile number with country code.")
        return normalized

    @field_validator("otp")
    @classmethod
    def norm_otp(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned.isdigit() or len(cleaned) != 6:
            raise ValueError("Enter the 6-digit numeric SMS OTP.")
        return cleaned

    @model_validator(mode="after")
    def require_mobile_or_ticket(self) -> VerifyMobileOtpRequest:
        if self.mobile_number or (self.verification_ticket and self.verification_ticket.strip()):
            if self.verification_ticket:
                self.verification_ticket = self.verification_ticket.strip()
            return self
        raise ValueError("Provide a mobile number or verification ticket.")


class ResendMobileOtpRequest(BaseModel):
    mobile_number: str | None = Field(default=None, min_length=7, max_length=32)
    verification_ticket: str | None = Field(default=None, min_length=16, max_length=1024)

    @field_validator("mobile_number")
    @classmethod
    def norm_mobile(cls, value: str | None) -> str | None:
        if not value:
            return None
        normalized = normalize_mobile(value)
        if not MOBILE_PATTERN.match(normalized):
            raise ValueError("Enter a valid mobile number with country code.")
        return normalized

    @model_validator(mode="after")
    def require_mobile_or_ticket(self) -> ResendMobileOtpRequest:
        if self.mobile_number or (self.verification_ticket and self.verification_ticket.strip()):
            if self.verification_ticket:
                self.verification_ticket = self.verification_ticket.strip()
            return self
        raise ValueError("Provide a mobile number or verification ticket.")


class VerificationActionResponse(BaseModel):
    status: str
    email_verified: bool
    mobile_verified: bool
    account_status: str
    next_step: str
    message: str
    delivery: DeliveryChannelStatus | None = None


class VerificationStatusResponse(BaseModel):
    username: str
    masked_email: str
    masked_mobile: str
    email_verified: bool
    mobile_verified: bool
    account_status: str
    next_step: str


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=320)
    password: str = Field(..., min_length=1, max_length=128)
    remember_me: bool = False


class SessionInfo(BaseModel):
    session_id: uuid.UUID
    remember_me: bool
    expires_at: datetime
    last_seen_at: datetime


class LoginResponse(BaseModel):
    authenticated: bool
    user: UserPublic
    session: SessionInfo
    csrf_token: str
    message: str


class MeResponse(BaseModel):
    user: UserPublic
    session: SessionInfo


class LogoutResponse(BaseModel):
    logged_out: bool
    message: str


class ForgotPasswordRequest(BaseModel):
    channel: Literal["email", "mobile"]
    contact: str = Field(..., min_length=3, max_length=320)

    @model_validator(mode="after")
    def validate_contact(self) -> ForgotPasswordRequest:
        raw = self.contact.strip()
        if self.channel == "email":
            normalized = normalize_email(raw)
            if not EMAIL_PATTERN.match(normalized):
                raise ValueError("Enter a valid registered email address.")
            self.contact = normalized
        else:
            normalized = normalize_mobile(raw)
            if not MOBILE_PATTERN.match(normalized):
                raise ValueError("Enter a valid registered mobile number.")
            self.contact = normalized
        return self


class ForgotPasswordResponse(BaseModel):
    accepted: bool
    channel: Literal["email", "mobile"]
    message: str
    delivery: DeliveryChannelStatus | None = None


class ResetPasswordRequest(BaseModel):
    token_or_code: str = Field(..., min_length=6, max_length=256)
    password: str = Field(..., min_length=10, max_length=128)
    confirm_password: str = Field(..., min_length=1, max_length=128)

    @model_validator(mode="after")
    def validate_reset(self) -> ResetPasswordRequest:
        self.token_or_code = self.token_or_code.strip()
        if self.password != self.confirm_password:
            raise ValueError("Password confirmation does not match.")
        issues = validate_password_strength(self.password)
        if issues:
            raise ValueError(issues[0])
        return self


class ResetPasswordResponse(BaseModel):
    reset: bool
    sessions_revoked: int
    message: str


class OAuthProviderStatus(BaseModel):
    provider: Literal["google", "github", "microsoft", "aws"]
    display_name: str
    configured: bool
    missing_env_vars: list[str]
    authorization_ready: bool
    message: str


class SessionRecordPublic(BaseModel):
    session_id: uuid.UUID
    remember_me: bool
    user_agent: str | None = None
    ip_address: str | None = None
    expires_at: datetime
    revoked_at: datetime | None = None
    last_seen_at: datetime
    created_at: datetime
    is_current: bool = False


class SessionListResponse(BaseModel):
    sessions: list[SessionRecordPublic]
    active_count: int


class RefreshSessionResponse(BaseModel):
    refreshed: bool
    user: UserPublic
    session: SessionInfo
    csrf_token: str
    message: str


class RevokeSessionResponse(BaseModel):
    revoked: bool
    session_id: uuid.UUID
    message: str


class RevokeAllSessionsRequest(BaseModel):
    include_current: bool = False


class RevokeAllSessionsResponse(BaseModel):
    revoked_count: int
    message: str
