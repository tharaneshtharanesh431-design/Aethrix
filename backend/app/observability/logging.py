from __future__ import annotations

import contextvars
import json
import logging
import re
from datetime import datetime, timezone
from typing import Any

request_id_ctx: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "argyron_request_id", default=None
)

_SECRET_PATTERN = re.compile(
    r"(?i)(password|token|secret|authorization|gemini_api_key|access_key|secret_access_key|session_token|cookie)"
    r"(\s*[:=]\s*)([\"']?)([^\s,\"'&]+)(\3)"
)


def redact_sensitive_text(text: str) -> str:
    return _SECRET_PATTERN.sub(r"\1\2\3[REDACTED]\5", text)


class StructuredJsonFormatter(logging.Formatter):
    """Formats application logs as single-line JSON with request correlation & secret redaction."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "request_id": request_id_ctx.get(),
            "message": redact_sensitive_text(record.getMessage()),
        }
        if record.exc_info:
            payload["exception"] = redact_sensitive_text(self.formatException(record.exc_info))
        return json.dumps(payload, default=str)


def configure_structured_logging(level: int = logging.INFO) -> None:
    logger = logging.getLogger("argyron")
    logger.setLevel(level)
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(StructuredJsonFormatter())
        logger.addHandler(handler)
    logger.propagate = False
