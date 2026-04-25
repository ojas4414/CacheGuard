# filepath: api.py
# Lightweight launcher — creates the FastAPI app and runs it with uvicorn
from __future__ import annotations

import uvicorn

from cacheguard.api.app import create_app
from cacheguard.config import get_settings

if __name__ == "__main__":
    settings = get_settings()
    app = create_app(settings)
    uvicorn.run(
        app,
        host=settings.host,
        port=settings.port,
        log_level=settings.log_level.lower(),
        access_log=False,  # handled by LoggingMiddleware
    )