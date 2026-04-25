# filepath: cacheguard/api/deps.py
# FastAPI dependency injectors — model, normalizer, and API-key auth
from __future__ import annotations

import pickle
from functools import lru_cache
from pathlib import Path
from typing import Optional

import torch
from fastapi import Depends, HTTPException, Query, WebSocket, status
from loguru import logger

from cacheguard.api.state import AppState, get_app_state
from cacheguard.config import Settings, get_settings


def get_model(state: AppState = Depends(get_app_state)) -> torch.nn.Module:
    if state.model is None:
        raise HTTPException(status_code=503, detail="Model not loaded — service unavailable")
    return state.model


def get_normalizer(state: AppState = Depends(get_app_state)):
    return state.normalizer  # may be None — inference still works without it


def verify_api_key(
    settings: Settings = Depends(get_settings),
    x_api_key: Optional[str] = Query(None, alias="api_key"),
) -> None:
    """REST dependency: validates X-API-Key query param when a key is configured."""
    if not settings.api_key:
        return  # auth disabled
    if x_api_key != settings.api_key:
        logger.warning("REST auth failure — invalid API key")
        raise HTTPException(status_code=403, detail="Invalid or missing API key")


async def verify_ws_api_key(
    websocket: WebSocket,
    api_key: Optional[str] = Query(None),
    settings: Settings = Depends(get_settings),
) -> None:
    """WebSocket dependency: validates ?api_key= query param on upgrade."""
    if not settings.api_key:
        return
    if api_key != settings.api_key:
        logger.warning("WebSocket auth failure from {}", websocket.client)
        await websocket.close(code=4003)
        raise HTTPException(status_code=403, detail="Invalid WebSocket API key")
