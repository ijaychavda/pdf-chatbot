from __future__ import annotations

import logging
import threading
import time
from collections import defaultdict, deque

logger = logging.getLogger(__name__)


class SlidingWindowRateLimiter:
    """Sliding-window rate limiter with an optional shared Redis backend.

    Uses Redis sorted sets when REDIS_URL is configured (so multiple API instances share
    counters); falls back to the in-process store when Redis is unavailable.
    """

    def __init__(self) -> None:
        self._events: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        self._redis = None
        self._redis_checked = False

    def _redis_client(self):
        if self._redis_checked:
            return self._redis
        self._redis_checked = True
        try:
            from app.core.config import get_settings

            url = get_settings().redis_url
            if not url:
                return None
            import redis  # type: ignore[import-not-found]

            self._redis = redis.Redis.from_url(url, socket_connect_timeout=0.5, socket_timeout=0.5, decode_responses=True)
            self._redis.ping()
        except Exception as exc:  # pragma: no cover - only when Redis is configured
            logger.warning("Redis rate limiter unavailable, using in-process fallback: %s", exc)
            self._redis = None
        return self._redis

    def _check_redis(self, key: str, limit: int, window_seconds: int) -> int | None | bool:
        client = self._redis_client()
        if client is None:
            return False
        now_ms = int(time.time() * 1000)
        window_ms = window_seconds * 1000
        bucket_key = f"ratelimit:{key}"
        try:
            pipe = client.pipeline()
            pipe.zremrangebyscore(bucket_key, 0, now_ms - window_ms)
            pipe.zcard(bucket_key)
            pipe.zrange(bucket_key, 0, 0, withscores=True)
            pipe.execute()
            count = int(client.zcard(bucket_key) or 0)
            if count >= limit:
                oldest = client.zrange(bucket_key, 0, 0, withscores=True)
                if oldest:
                    retry_ms = max(1, int(oldest[0][1] + window_ms - now_ms))
                    return max(1, retry_ms // 1000)
                return max(1, window_seconds)
            member = f"{now_ms}:{threading.get_ident()}:{time.monotonic_ns()}"
            pipe = client.pipeline()
            pipe.zadd(bucket_key, {member: now_ms})
            pipe.expire(bucket_key, window_seconds + 1)
            pipe.execute()
            return None
        except Exception as exc:  # pragma: no cover - only when Redis is configured
            logger.warning("Redis rate limiter check failed, using in-process fallback: %s", exc)
            self._redis = None
            return False

    def check(self, key: str, limit: int, window_seconds: int) -> int | None:
        """Return retry-after seconds when the limit is exceeded, otherwise None."""
        if self._redis_client() is not None:
            result = self._check_redis(key, limit, window_seconds)
            if result is not False:
                return result
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._events[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                retry_after = max(1, int(bucket[0] + window_seconds - now))
                return retry_after
            bucket.append(now)
            # Opportunistic cleanup to keep memory bounded.
            if len(self._events) > 10_000:
                stale = [k for k, q in self._events.items() if not q or q[-1] <= cutoff]
                for k in stale:
                    self._events.pop(k, None)
            return None

    def reset(self) -> None:
        with self._lock:
            self._events.clear()
        if self._redis is not None:
            try:
                self._redis = None
                self._redis_checked = False
            except Exception:
                pass


limiter = SlidingWindowRateLimiter()
