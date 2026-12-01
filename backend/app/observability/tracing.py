from __future__ import annotations

import logging

from opentelemetry import trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider

from app.core.config import Settings

_logger = logging.getLogger("argyron.tracing")
_INITIALIZED = False


def configure_tracing(settings: Settings) -> bool:
    """Configures OpenTelemetry tracer provider when OTLP endpoint is present."""
    global _INITIALIZED
    if _INITIALIZED:
        return bool(settings.otel_exporter_otlp_endpoint.strip())

    resource = Resource.create(
        {"service.name": "argyron-api", "deployment.environment": settings.app_env}
    )
    provider = TracerProvider(resource=resource)
    trace.set_tracer_provider(provider)
    _INITIALIZED = True

    if settings.otel_exporter_otlp_endpoint.strip():
        _logger.info(
            "OpenTelemetry TracerProvider initialized for endpoint=%s",
            settings.otel_exporter_otlp_endpoint,
        )
        return True
    return False
