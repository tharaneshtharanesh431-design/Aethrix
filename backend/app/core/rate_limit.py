from __future__ import annotations

import logging
import threading
import time
import uuid
from collections import defaultdict, deque

from app.core.config import get_settings

logger = logging.getLogger("argyron.rate_limit")


class RateLimitExceededError(Exception):
    def __init__(self, message: str, retry_after_seconds: int) -> None:
        super().__init__(message)
        self.message = message
        self.retry_after_seconds = max(1, retry_after_seconds)


class SlidingWindowRateLimiter:
    """Sliding-window limiter using Redis when configured & reachable, with in-memory fallback."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._redis_client = None
        self._redis_checked_url: str | None = None

    def _get_redis(self):
        settings = get_settings()
        url = (settings.redis_url or "").strip()
        if not url or settings.app_env == "test":
            return None
        if self._redis_checked_url == url and self._redis_client is not None:
            return self._redis_client
        try:
            import redis

            client = redis.Redis.from_url(url, socket_connect_timeout=0.3, socket_timeout=0.3, decode_responses=True)
            client.ping()
            self._redis_client = client
            self._redis_checked_url = url
            return client
        except Exception:
            self._redis_client = None
            return None

    def check_and_consume(
        self,
        key: str,
        *,
        limit: int,
        window_seconds: int,
        detail: str = "Too many requests. Please wait before retrying.",
    ) -> None:
        redis_client = self._get_redis()
        if redis_client is not None:
            try:
                now_ms = time.time()
                cutoff = now_ms - window_seconds
                redis_key = f"argyron:ratelimit:{key}"
                pipe = redis_client.pipeline()
                pipe.zremrangebyscore(redis_key, 0, cutoff)
                pipe.zcard(redis_key)
                pipe.execute()
                current_count = redis_client.zcard(redis_key)
                if int(current_count) >= limit:
                    oldest = redis_client.zrange(redis_key, 0, 0, withscores=True)
                    retry_after = (
                        int(max(1.0, (oldest[0][1] + window_seconds) - now_ms))
                        if oldest
                        else window_seconds
                    )
                    raise RateLimitExceededError(detail, retry_after)
                member = f"{now_ms}:{uuid.uuid4().hex[:8]}"
                pipe = redis_client.pipeline()
                pipe.zadd(redis_key, {member: now_ms})
                pipe.expire(redis_key, window_seconds + 5)
                pipe.execute()
                return
            except RateLimitExceededError:
                raise
            except Exception as exc:
                logger.warning("Redis rate limiter unavailable (%s); using in-memory fallback.", exc.__class__.__name__)

        now = time.monotonic()
        cutoff = now - window_seconds

        with self._lock:
            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= limit:
                oldest = bucket[0]
                retry_after = int(max(1.0, (oldest + window_seconds) - now))
                raise RateLimitExceededError(detail, retry_after)

            bucket.append(now)

    def clear(self) -> None:
        with self._lock:
            self._buckets.clear()
        redis_client = self._get_redis()
        if redis_client is not None:
            try:
                keys = redis_client.keys("argyron:ratelimit:*")
                if keys:
                    redis_client.delete(*keys)
            except Exception:
                pass


rate_limiter = SlidingWindowRateLimiter()
