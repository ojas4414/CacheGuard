# filepath: cacheguard/api/app.py
# FastAPI application factory with lifespan — loads model once on startup
from __future__ import annotations

import pickle
import sys
from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncIterator

import torch
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from loguru import logger

from cacheguard.api.middleware import LoggingMiddleware, RequestIDMiddleware, SecurityHeadersMiddleware
from cacheguard.api.routers import status as status_router
from cacheguard.api.routers import telemetry as telemetry_router
from cacheguard.api.state import init_app_state
from cacheguard.config import Settings, get_settings
from cacheguard.model.lstm_detector import CacheLSTM


def _configure_logging(settings: Settings) -> None:
    logger.remove()
    fmt = (
        "{time:YYYY-MM-DD HH:mm:ss.SSS} | {level:<8} | {name}:{function}:{line} — {message}"
        if not settings.log_json
        else None
    )
    logger.add(
        sys.stderr,
        level=settings.log_level,
        format=fmt if fmt else "{message}",
        serialize=settings.log_json,
        colorize=not settings.log_json,
    )


def _load_model(settings: Settings) -> tuple[torch.nn.Module, object, torch.device]:
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = CacheLSTM(
        input_size=settings.input_size,
        hidden_size=settings.hidden_size,
        num_layers=settings.num_layers,
        dropout=settings.dropout,
    ).to(device)

    model_path: Path = settings.model_path
    if model_path.exists():
        state_dict = torch.load(model_path, map_location=device, weights_only=True)
        model.load_state_dict(state_dict)
        logger.info("Model weights loaded from {}", model_path)
    else:
        logger.warning("No weights found at {} — running with random init", model_path)

    model.eval()

    normalizer = None
    norm_path: Path = settings.normalizer_path
    if norm_path.exists():
        with open(norm_path, "rb") as f:
            normalizer = pickle.load(f)
        logger.info("Normalizer loaded from {}", norm_path)

    return model, normalizer, device


@asynccontextmanager
async def _lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings: Settings = app.state.settings
    state = init_app_state(history_size=settings.history_size)
    model, normalizer, device = _load_model(settings)
    state.model = model
    state.normalizer = normalizer
    state.device = device
    logger.info("CacheGuard AI Core ready — device={} version={}", device, settings.version)
    yield
    state.model = None
    logger.info("CacheGuard shutdown complete")


def create_app(settings: Settings | None = None) -> FastAPI:
    if settings is None:
        settings = get_settings()

    _configure_logging(settings)

    app = FastAPI(
        title=settings.project_name,
        version=settings.version,
        description="LSTM-powered cache-timing side-channel attack detector",
        lifespan=_lifespan,
        docs_url="/docs",
        redoc_url="/redoc",
    )
    app.state.settings = settings

    # ── Middleware (order matters: outermost first) ────────────────────────────
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
    )
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(RequestIDMiddleware)
    app.add_middleware(LoggingMiddleware)

    # ── Routers ───────────────────────────────────────────────────────────────
    app.include_router(status_router.router)
    app.include_router(telemetry_router.router)

    # ── Static frontend ───────────────────────────────────────────────────────
    # Serve the built Vite frontend (or plain HTML fallback) at root
    frontend_dist = Path(__file__).parent.parent.parent / "frontend" / "dist"
    frontend_plain = Path(__file__).parent.parent.parent / "frontend"
    if frontend_dist.exists():
        app.mount("/", StaticFiles(directory=str(frontend_dist), html=True), name="frontend")
        logger.info("Serving built Vite frontend from {}", frontend_dist)
    elif (frontend_plain / "index.html").exists():
        app.mount("/", StaticFiles(directory=str(frontend_plain), html=True), name="frontend")
        logger.info("Serving plain HTML frontend from {}", frontend_plain)
    else:
        logger.warning("No frontend found — dashboard will be unavailable")

    return app
