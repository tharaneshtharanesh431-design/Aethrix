from __future__ import annotations

import secrets
import urllib.parse
from typing import Literal

from app.core.config import Settings
from app.schemas.auth import OAuthProviderStatus

OAuthProviderName = Literal["google", "github", "microsoft", "aws"]

_PROVIDER_SPECS: dict[
    OAuthProviderName,
    tuple[str, list[tuple[str, str]]],
] = {
    "google": (
        "Google Workspace",
        [
            ("OAUTH_GOOGLE_CLIENT_ID", "oauth_google_client_id"),
            ("OAUTH_GOOGLE_CLIENT_SECRET", "oauth_google_client_secret"),
            ("OAUTH_GOOGLE_REDIRECT_URI", "oauth_google_redirect_uri"),
        ],
    ),
    "github": (
        "GitHub Enterprise",
        [
            ("OAUTH_GITHUB_CLIENT_ID", "oauth_github_client_id"),
            ("OAUTH_GITHUB_CLIENT_SECRET", "oauth_github_client_secret"),
            ("OAUTH_GITHUB_REDIRECT_URI", "oauth_github_redirect_uri"),
        ],
    ),
    "microsoft": (
        "Microsoft Entra ID",
        [
            ("OAUTH_MICROSOFT_CLIENT_ID", "oauth_microsoft_client_id"),
            ("OAUTH_MICROSOFT_CLIENT_SECRET", "oauth_microsoft_client_secret"),
            ("OAUTH_MICROSOFT_REDIRECT_URI", "oauth_microsoft_redirect_uri"),
        ],
    ),
    "aws": (
        "AWS IAM Identity Center",
        [
            ("AWS_SSO_START_URL", "aws_sso_start_url"),
            ("AWS_SSO_CLIENT_ID", "aws_sso_client_id"),
            ("AWS_SSO_CLIENT_SECRET", "aws_sso_client_secret"),
        ],
    ),
}


def get_oauth_provider_status(
    provider: OAuthProviderName,
    settings: Settings,
) -> OAuthProviderStatus:
    display_name, required_fields = _PROVIDER_SPECS[provider]
    missing = [
        env_name
        for env_name, attr_name in required_fields
        if not str(getattr(settings, attr_name, "")).strip()
    ]
    configured = len(missing) == 0
    if configured:
        message = f"{display_name} SSO environment configuration is active."
    else:
        message = (
            f"{display_name} sign-in is not yet configured in this environment. "
            f"Missing: {', '.join(missing)}."
        )
    return OAuthProviderStatus(
        provider=provider,
        display_name=display_name,
        configured=configured,
        missing_env_vars=missing,
        authorization_ready=configured,
        message=message,
    )


def list_oauth_providers(settings: Settings) -> list[OAuthProviderStatus]:
    return [
        get_oauth_provider_status(provider, settings)
        for provider in ("google", "github", "microsoft", "aws")
    ]


def prepare_oauth_authorization(
    provider: OAuthProviderName,
    settings: Settings,
) -> tuple[bool, OAuthProviderStatus, str | None]:
    status = get_oauth_provider_status(provider, settings)
    if not status.configured:
        return False, status, None

    state = secrets.token_urlsafe(24)
    if provider == "google":
        params = urllib.parse.urlencode(
            {
                "client_id": settings.oauth_google_client_id,
                "redirect_uri": settings.oauth_google_redirect_uri,
                "response_type": "code",
                "scope": "openid email profile",
                "state": state,
                "access_type": "offline",
            }
        )
        return True, status, f"https://accounts.google.com/o/oauth2/v2/auth?{params}"

    if provider == "github":
        params = urllib.parse.urlencode(
            {
                "client_id": settings.oauth_github_client_id,
                "redirect_uri": settings.oauth_github_redirect_uri,
                "scope": "read:user user:email",
                "state": state,
            }
        )
        return True, status, f"https://github.com/login/oauth/authorize?{params}"

    if provider == "microsoft":
        tenant = settings.oauth_microsoft_tenant_id.strip() or "common"
        params = urllib.parse.urlencode(
            {
                "client_id": settings.oauth_microsoft_client_id,
                "redirect_uri": settings.oauth_microsoft_redirect_uri,
                "response_type": "code",
                "scope": "openid email profile",
                "state": state,
            }
        )
        return (
            True,
            status,
            f"https://login.microsoftonline.com/{urllib.parse.quote(tenant)}/oauth2/v2.0/authorize?{params}",
        )

    # AWS IAM Identity Center
    base_url = settings.aws_sso_start_url.rstrip("/")
    return True, status, f"{base_url}?state={urllib.parse.quote(state)}"
