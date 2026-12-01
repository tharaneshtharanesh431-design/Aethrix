from __future__ import annotations

import logging
import time
import uuid
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.api.v1.auth import router as auth_router
from app.api.v1.aws_integrations import router as aws_integrations_router
from app.api.v1.billing import router as billing_router
from app.api.v1.events import router as events_router
from app.api.v1.finops import router as finops_router
from app.api.v1.inventory import router as inventory_router
from app.api.v1.investigator import router as investigator_router
from app.api.v1.jobs import router as jobs_router
from app.api.v1.organizations import router as organizations_router
from app.api.v1.reliability import router as reliability_router
from app.api.v1.security import router as security_router
from app.api.v1.topology import router as topology_router
from app.api.v1.users import router as users_router
from app.core.config import get_settings
from app.core.rate_limit import RateLimitExceededError
from app.db.session import SessionLocal
from app.integrations.aws.sts_client import AwsStsIntegrationError
from app.observability.logging import configure_structured_logging, request_id_ctx
from app.observability.metrics import (
    HTTP_REQUEST_DURATION_SECONDS,
    HTTP_REQUESTS_TOTAL,
    metrics_response,
)
from app.observability.tracing import configure_tracing
from app.services.auth_service import AuthServiceError
from app.services.notifications import DeliveryConfigurationError, DeliveryGatewayError
from app.workers.celery_app import is_redis_broker_reachable

logger = logging.getLogger("argyron.auth.api")


def _clean_validation_message(raw_msg: str) -> str:
    prefix = "Value error, "
    if raw_msg.startswith(prefix):
        return raw_msg[len(prefix) :]
    return raw_msg


def create_app() -> FastAPI:
    settings = get_settings()
    settings.validate_production_configuration()
    configure_structured_logging()
    otel_enabled = configure_tracing(settings)

    app = FastAPI(
        title="ARGYRON Enterprise Cloud Intelligence API",
        version="1.0.0",
        docs_url="/api/docs" if settings.app_env != "production" else None,
        redoc_url=None,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Content-Type",
            "Authorization",
            "X-CSRF-Token",
            "X-Organization-Id",
            "X-Request-Id",
        ],
    )

    @app.middleware("http")
    async def security_headers_middleware(
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        req_id = request.headers.get("X-Request-Id") or uuid.uuid4().hex
        token = request_id_ctx.set(req_id)
        t0 = time.perf_counter()
        status_code = 500
        try:
            response = await call_next(request)
            status_code = response.status_code
        finally:
            elapsed = time.perf_counter() - t0
            request_id_ctx.reset(token)
            path_tmpl = request.url.path
            HTTP_REQUESTS_TOTAL.labels(
                method=request.method, path=path_tmpl, status=str(status_code)
            ).inc()
            HTTP_REQUEST_DURATION_SECONDS.labels(
                method=request.method, path=path_tmpl
            ).observe(elapsed)

        response.headers["X-Request-Id"] = req_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        if request.url.path.startswith("/api/v1/auth"):
            response.headers["Cache-Control"] = "no-store"
            response.headers["Pragma"] = "no-cache"
        return response

    @app.exception_handler(AuthServiceError)
    async def auth_service_error_handler(
        _request: Request, exc: AuthServiceError
    ) -> JSONResponse:
        headers: dict[str, str] = {}
        retry_after = exc.extra.get("retry_after")
        if retry_after is not None:
            headers["Retry-After"] = str(retry_after)
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "code": exc.code,
                "message": exc.message,
                "field": exc.field,
                **exc.extra,
            },
            headers=headers,
        )

    @app.exception_handler(RateLimitExceededError)
    async def rate_limit_handler(
        _request: Request, exc: RateLimitExceededError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=429,
            content={
                "code": "RATE_LIMITED",
                "message": exc.message,
                "retry_after": exc.retry_after_seconds,
            },
            headers={"Retry-After": str(exc.retry_after_seconds)},
        )

    @app.exception_handler(AwsStsIntegrationError)
    async def aws_sts_error_handler(
        _request: Request, exc: AwsStsIntegrationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "code": exc.code,
                "message": exc.message,
            },
        )

    @app.exception_handler(DeliveryConfigurationError)
    async def delivery_config_handler(
        _request: Request, exc: DeliveryConfigurationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content={
                "code": exc.code,
                "message": exc.message,
                "missing_env_vars": exc.missing_env_vars,
            },
        )

    @app.exception_handler(DeliveryGatewayError)
    async def delivery_gateway_handler(
        _request: Request, exc: DeliveryGatewayError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=502,
            content={
                "code": exc.code,
                "message": exc.message,
            },
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        formatted_errors = []
        primary_message = "Check the submitted fields and try again."
        for err in exc.errors():
            loc = [str(part) for part in err.get("loc", []) if part != "body"]
            field_name = ".".join(loc) if loc else None
            msg = _clean_validation_message(str(err.get("msg", "Invalid input.")))
            formatted_errors.append({"field": field_name, "message": msg})
        if formatted_errors:
            primary_message = formatted_errors[0]["message"]
        return JSONResponse(
            status_code=422,
            content={
                "code": "VALIDATION_ERROR",
                "message": primary_message,
                "field": formatted_errors[0]["field"] if formatted_errors else None,
                "errors": formatted_errors,
            },
        )

    @app.exception_handler(IntegrityError)
    async def integrity_error_handler(
        _request: Request, _exc: IntegrityError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=409,
            content={
                "code": "ACCOUNT_CONFLICT",
                "message": "An account with this username, email, or mobile number already exists.",
            },
        )

    @app.exception_handler(SQLAlchemyError)
    async def sqlalchemy_error_handler(
        request: Request, exc: SQLAlchemyError
    ) -> JSONResponse:
        logger.exception(
            "Database error handling %s %s: %s",
            request.method,
            request.url.path,
            exc.__class__.__name__,
        )
        return JSONResponse(
            status_code=503,
            content={
                "code": "DATABASE_UNAVAILABLE",
                "message": "Authentication database is unavailable or unmigrated. Verify PostgreSQL connectivity and Alembic migrations.",
            },
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(
        request: Request, exc: Exception
    ) -> JSONResponse:
        logger.exception(
            "Unhandled backend error on %s %s: %s",
            request.method,
            request.url.path,
            exc.__class__.__name__,
        )
        return JSONResponse(
            status_code=500,
            content={
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected authentication service error occurred. Check backend logs and retry.",
            },
        )

    @app.get("/api/v1/health", tags=["System"])
    def health_check() -> JSONResponse:
        current_settings = get_settings()
        redis_ok = is_redis_broker_reachable()
        try:
            with SessionLocal() as db:
                db.execute(text("SELECT 1"))
            return JSONResponse(
                status_code=200,
                content={
                    "status": "ok",
                    "database": "connected",
                    "redis": "connected" if redis_ok else "unavailable_using_local_fallback",
                    "gemini_configured": bool(current_settings.gemini_api_key.strip()),
                    "otel_enabled": otel_enabled,
                    "environment": current_settings.app_env,
                    "auth_dev_mode": (
                        current_settings.auth_dev_mode
                        and current_settings.app_env in {"development", "test"}
                    ),
                },
            )
        except Exception:
            return JSONResponse(
                status_code=503,
                content={
                    "status": "degraded",
                    "database": "unreachable",
                },
            )

    @app.get("/api/v1/metrics", tags=["System"])
    def prometheus_metrics() -> Response:
        if not get_settings().prometheus_enabled:
            return JSONResponse(
                status_code=404,
                content={"code": "METRICS_DISABLED", "message": "Prometheus metrics disabled."},
            )
        return metrics_response()

    app.include_router(auth_router)
    app.include_router(users_router)
    app.include_router(organizations_router)
    app.include_router(aws_integrations_router)
    app.include_router(inventory_router)
    app.include_router(finops_router)
    app.include_router(security_router)
    app.include_router(reliability_router)
    app.include_router(topology_router)
    app.include_router(investigator_router)
    app.include_router(events_router)
    app.include_router(jobs_router)
    app.include_router(billing_router)
    return app


app = create_app()
