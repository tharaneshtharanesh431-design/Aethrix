from __future__ import annotations

import socket
from urllib.parse import urlparse

from celery import Celery

from app.core.config import get_settings

settings = get_settings()

_broker = settings.celery_broker_url or settings.redis_url or "memory://"
_backend = settings.celery_result_backend or settings.redis_url or "cache+memory://"

celery_app = Celery(
    "argyron",
    broker=_broker,
    backend=_backend,
    include=["app.workers.tasks"],
)
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    task_always_eager=settings.celery_task_always_eager,
)


def is_redis_broker_reachable(url: str | None = None, timeout: float = 0.3) -> bool:
    target = (url or settings.celery_broker_url or settings.redis_url or "").strip()
    if not target or not target.startswith(("redis://", "rediss://")):
        return False
    parsed = urlparse(target)
    host = parsed.hostname
    port = parsed.port or 6379
    if not host:
        return False
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False
