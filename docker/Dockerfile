# filepath: docker/Dockerfile
# Multi-stage build: Python builder + slim runtime running as non-root

# ── Stage 1: Builder ──────────────────────────────────────────────────────────
FROM python:3.11-slim AS builder

WORKDIR /build

# Install build tools
RUN apt-get update && apt-get install -y --no-install-recommends gcc && rm -rf /var/lib/apt/lists/*

COPY pyproject.toml .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -e ".[dev]" --target /build/deps

# ── Stage 2: Runtime ──────────────────────────────────────────────────────────
FROM python:3.11-slim AS runtime

WORKDIR /app

# Copy installed packages
COPY --from=builder /build/deps /usr/local/lib/python3.11/site-packages

# Copy application source
COPY cacheguard/ cacheguard/
COPY api.py      api.py
COPY sensor.py   sensor.py
COPY .env.example .env

# Non-root user for security
RUN groupadd -r cacheguard && useradd -r -g cacheguard -d /app cacheguard && \
    chown -R cacheguard:cacheguard /app

USER cacheguard

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"

CMD ["python", "api.py"]
