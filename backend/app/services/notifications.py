from __future__ import annotations

import base64
import logging
import smtplib
import urllib.error
import urllib.parse
import urllib.request
from email.message import EmailMessage

from app.core.config import Settings
from app.core.security import mask_email, mask_mobile
from app.schemas.auth import DeliveryChannelStatus

logger = logging.getLogger("argyron.auth.notifications")


class DeliveryConfigurationError(Exception):
    """Raised when an enabled external provider lacks required credentials or mode."""

    def __init__(self, code: str, message: str, missing_env_vars: list[str] | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.missing_env_vars = missing_env_vars or []


class DeliveryGatewayError(Exception):
    """Raised when sending via an external SMTP/SMS gateway fails."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def _is_dev_delivery_permitted(settings: Settings) -> bool:
    return settings.auth_dev_mode and settings.app_env in {"development", "test"}


class EmailDeliveryService:
    """Configurable transactional email dispatcher (disabled | dev | smtp)."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def send_verification_email(
        self,
        *,
        recipient_email: str,
        username: str,
        verification_code: str,
        verification_token: str,
    ) -> DeliveryChannelStatus:
        verify_url = (
            f"{self._settings.frontend_base_url.rstrip('/')}/verify-email"
            f"?token={urllib.parse.quote(verification_token)}"
        )
        subject = "ARGYRON — Verify Your Enterprise Email"
        body = (
            f"Hello {username},\n\n"
            f"Your ARGYRON verification code is: {verification_code}\n\n"
            f"Or confirm directly using this link:\n{verify_url}\n\n"
            f"This challenge expires in {self._settings.email_verify_ttl_minutes} minutes.\n"
        )
        return self._dispatch(
            recipient_email=recipient_email,
            subject=subject,
            body=body,
            preview_value=verification_code,
            channel_purpose="verification",
        )

    def send_password_reset_email(
        self,
        *,
        recipient_email: str,
        username: str,
        reset_token: str,
    ) -> DeliveryChannelStatus:
        reset_url = (
            f"{self._settings.frontend_base_url.rstrip('/')}/reset-password"
            f"?token={urllib.parse.quote(reset_token)}"
        )
        subject = "ARGYRON — Password Recovery Request"
        body = (
            f"Hello {username},\n\n"
            f"Use this single-use recovery token to set a new password:\n{reset_token}\n\n"
            f"Direct recovery link:\n{reset_url}\n\n"
            f"This token expires in {self._settings.password_reset_ttl_minutes} minutes and revokes prior sessions upon completion.\n"
        )
        return self._dispatch(
            recipient_email=recipient_email,
            subject=subject,
            body=body,
            preview_value=reset_token,
            channel_purpose="password recovery",
        )

    def _dispatch(
        self,
        *,
        recipient_email: str,
        subject: str,
        body: str,
        preview_value: str,
        channel_purpose: str,
    ) -> DeliveryChannelStatus:
        provider = self._settings.email_provider

        if provider == "disabled":
            return DeliveryChannelStatus(
                channel="email",
                provider="disabled",
                dispatched=False,
                development_mode=False,
                development_preview_code=None,
                message=(
                    f"External email delivery for {channel_purpose} is not configured. "
                    "Set EMAIL_PROVIDER=smtp with valid SMTP credentials, or enable AUTH_DEV_MODE=true with EMAIL_PROVIDER=dev locally."
                ),
            )

        if provider == "dev":
            if not _is_dev_delivery_permitted(self._settings):
                raise DeliveryConfigurationError(
                    code="EMAIL_DEV_MODE_FORBIDDEN",
                    message=(
                        "EMAIL_PROVIDER=dev is only allowed when AUTH_DEV_MODE=true in development or test environments."
                    ),
                )
            logger.info(
                "Local development email preview issued for %s (%s).",
                mask_email(recipient_email),
                channel_purpose,
            )
            return DeliveryChannelStatus(
                channel="email",
                provider="dev",
                dispatched=True,
                development_mode=True,
                development_preview_code=preview_value,
                message=f"Local development mode issued a {channel_purpose} preview for {mask_email(recipient_email)}.",
            )

        missing = [
            name
            for name, val in [
                ("SMTP_HOST", self._settings.smtp_host),
                ("SMTP_FROM_EMAIL", self._settings.smtp_from_email),
            ]
            if not val.strip()
        ]
        if missing:
            raise DeliveryConfigurationError(
                code="EMAIL_PROVIDER_NOT_CONFIGURED",
                message="SMTP email delivery is enabled but required SMTP settings are missing.",
                missing_env_vars=missing,
            )

        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = self._settings.smtp_from_email
        msg["To"] = recipient_email
        msg.set_content(body)

        try:
            with smtplib.SMTP(self._settings.smtp_host, self._settings.smtp_port, timeout=10) as client:
                if self._settings.smtp_use_tls:
                    client.starttls()
                if self._settings.smtp_username and self._settings.smtp_password:
                    client.login(self._settings.smtp_username, self._settings.smtp_password)
                client.send_message(msg)
        except Exception as exc:
            logger.exception("SMTP email delivery failed for %s", mask_email(recipient_email))
            raise DeliveryGatewayError(
                code="EMAIL_GATEWAY_ERROR",
                message="Unable to deliver email through the configured SMTP relay.",
            ) from exc

        return DeliveryChannelStatus(
            channel="email",
            provider="smtp",
            dispatched=True,
            development_mode=False,
            development_preview_code=None,
            message=f"Verification message sent to {mask_email(recipient_email)}.",
        )


class SmsDeliveryService:
    """Configurable transactional SMS OTP dispatcher (disabled | dev | twilio)."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def send_otp(
        self,
        *,
        recipient_mobile: str,
        otp_code: str,
        purpose: str = "mobile verification",
    ) -> DeliveryChannelStatus:
        provider = self._settings.sms_provider

        if provider == "disabled":
            return DeliveryChannelStatus(
                channel="sms",
                provider="disabled",
                dispatched=False,
                development_mode=False,
                development_preview_code=None,
                message=(
                    f"External SMS delivery for {purpose} is not configured. "
                    "Set SMS_PROVIDER=twilio with valid Twilio credentials, or enable AUTH_DEV_MODE=true with SMS_PROVIDER=dev locally."
                ),
            )

        if provider == "dev":
            if not _is_dev_delivery_permitted(self._settings):
                raise DeliveryConfigurationError(
                    code="SMS_DEV_MODE_FORBIDDEN",
                    message=(
                        "SMS_PROVIDER=dev is only allowed when AUTH_DEV_MODE=true in development or test environments."
                    ),
                )
            logger.info(
                "Local development SMS OTP preview issued for %s (%s).",
                mask_mobile(recipient_mobile),
                purpose,
            )
            return DeliveryChannelStatus(
                channel="sms",
                provider="dev",
                dispatched=True,
                development_mode=True,
                development_preview_code=otp_code,
                message=f"Local development mode issued a {purpose} OTP preview for {mask_mobile(recipient_mobile)}.",
            )

        missing = [
            name
            for name, val in [
                ("TWILIO_ACCOUNT_SID", self._settings.twilio_account_sid),
                ("TWILIO_AUTH_TOKEN", self._settings.twilio_auth_token),
                ("TWILIO_FROM_NUMBER", self._settings.twilio_from_number),
            ]
            if not val.strip()
        ]
        if missing:
            raise DeliveryConfigurationError(
                code="SMS_PROVIDER_NOT_CONFIGURED",
                message="Twilio SMS delivery is enabled but required credentials are missing.",
                missing_env_vars=missing,
            )

        sid = self._settings.twilio_account_sid.strip()
        token = self._settings.twilio_auth_token.strip()
        from_number = self._settings.twilio_from_number.strip()
        url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"

        payload = urllib.parse.urlencode(
            {
                "To": recipient_mobile,
                "From": from_number,
                "Body": f"Your ARGYRON {purpose} code is {otp_code}. It expires in {self._settings.mobile_otp_ttl_minutes} minutes.",
            }
        ).encode("utf-8")
        auth_header = base64.b64encode(f"{sid}:{token}".encode("utf-8")).decode("ascii")
        request = urllib.request.Request(
            url,
            data=payload,
            headers={
                "Authorization": f"Basic {auth_header}",
                "Content-Type": "application/x-www-form-urlencoded",
            },
            method="POST",
        )

        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                if response.status >= 400:
                    raise DeliveryGatewayError(
                        code="SMS_GATEWAY_ERROR",
                        message="Twilio SMS gateway returned a non-success response.",
                    )
        except DeliveryGatewayError:
            raise
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            logger.exception("Twilio SMS dispatch failed for %s", mask_mobile(recipient_mobile))
            raise DeliveryGatewayError(
                code="SMS_GATEWAY_ERROR",
                message="Unable to deliver SMS OTP through the configured gateway.",
            ) from exc

        return DeliveryChannelStatus(
            channel="sms",
            provider="twilio",
            dispatched=True,
            development_mode=False,
            development_preview_code=None,
            message=f"One-time SMS security code dispatched to {mask_mobile(recipient_mobile)}.",
        )
