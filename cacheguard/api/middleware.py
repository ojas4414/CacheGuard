# filepath: cacheguard/api/middleware.py
# Security headers, request-ID injection, and per-IP WebSocket rate limiting
from __future__ import annotations

import time
import uuid
from collections import defaultdict
from typing import Callable, Dict

from fastapi import Request, Response
from loguru import logger
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Inject standard security headers on every response."""

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Cache-Control"] = "no-store"
        return response


class RequestIDMiddleware(BaseHTTPMiddleware):
    """Attach a unique request-ID to every request and response."""

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
        request.state.request_id = request_id
        with logger.contextualize(request_id=request_id):
            response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response


class LoggingMiddleware(BaseHTTPMiddleware):
    """Structured access log via loguru."""

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        start = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - start) * 1000
        logger.info(
            "{method} {path} → {status} ({ms:.1f}ms)",
            method=request.method,
            path=request.url.path,
            status=response.status_code,
            ms=elapsed_ms,
        )
        return response


# ── Per-IP WebSocket rate limiter (token-bucket, in-memory) ──────────────────
_bucket: Dict[str, list] = defaultdict(lambda: [0.0, 0])
# [last_refill_time, tokens_remaining]


def check_ws_rate_limit(client_ip: str, rate_limit: int) -> bool:
    """Return True if message is allowed; False if it should be dropped."""
    now = time.monotonic()
    bucket = _bucket[client_ip]
    elapsed = now - bucket[0]
    # Refill tokens proportionally to elapsed time
    bucket[1] = min(rate_limit, bucket[1] + elapsed * rate_limit)
    bucket[0] = now
    if bucket[1] >= 1:
        bucket[1] -= 1
        return True
    return False
