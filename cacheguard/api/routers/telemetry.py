# filepath: cacheguard/api/routers/telemetry.py
# WebSocket endpoint /ws/v1/telemetry — receives timing arrays, runs LSTM, returns threat classification
from __future__ import annotations

import json
from datetime import datetime, timezone

import torch
from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from loguru import logger

from cacheguard.api.deps import get_app_state, verify_ws_api_key
from cacheguard.api.middleware import check_ws_rate_limit
from cacheguard.api.schemas import TelemetryPayload, ThreatResponse
from cacheguard.api.state import AppState
from cacheguard.config import Settings, get_settings

router = APIRouter()


def _run_inference(
    timing: list[float],
    model: torch.nn.Module,
    normalizer,
    device: torch.device,
    threshold: float,
    settings: Settings,
) -> ThreatResponse:
    """Run a single forward pass. Returns a ThreatResponse."""
    import numpy as np

    arr = np.array(timing, dtype=np.float32).reshape(-1, 1)

    if normalizer is not None:
        arr = normalizer.transform(arr)

    tensor = torch.tensor(arr, dtype=torch.float32).unsqueeze(0).to(device)
    # shape: (1, seq_len, 1)

    with torch.no_grad():
        logit = model(tensor)  # raw logit scalar
        prob = float(torch.sigmoid(logit).item())

    prob_pct = round(prob * 100, 2)
    status = "CRITICAL_ALERT" if prob >= threshold else "CLEAN"
    return ThreatResponse(
        status=status,
        attack_probability=prob_pct,
        sensor_id="",  # filled by caller
        timestamp=datetime.now(timezone.utc),
    )


@router.websocket("/ws/v1/telemetry")
async def telemetry_ws(
    websocket: WebSocket,
    state: AppState = Depends(get_app_state),
    settings: Settings = Depends(get_settings),
) -> None:
    """Stream telemetry payloads from sensors, classify each, and push the result back."""

    # API-key gate
    if settings.api_key:
        api_key = websocket.query_params.get("api_key", "")
        if api_key != settings.api_key:
            logger.warning("WS auth failed from {}", websocket.client)
            await websocket.close(code=4003)
            return

    await websocket.accept()
    client_ip = websocket.client.host if websocket.client else "unknown"
    logger.info("WS sensor connected — {}", client_ip)

    try:
        while True:
            raw = await websocket.receive_text()

            # Rate limit
            if not check_ws_rate_limit(client_ip, settings.ws_rate_limit):
                await websocket.send_text(json.dumps({"error": "rate limit exceeded"}))
                continue

            # Parse & validate
            try:
                payload = TelemetryPayload.model_validate_json(raw)
            except Exception as exc:
                logger.warning("Invalid payload from {}: {}", client_ip, exc)
                await websocket.send_text(json.dumps({"error": f"invalid payload: {exc}"}))
                continue

            # Inference
            if state.model is None:
                await websocket.send_text(json.dumps({"error": "model not loaded"}))
                continue

            result = _run_inference(
                timing=payload.timing,
                model=state.model,
                normalizer=state.normalizer,
                device=state.device,
                threshold=settings.attack_threshold,
                settings=settings,
            )
            result.sensor_id = payload.sensor_id
            state.push_event(result)

            logger.info(
                "Classified | sensor={} prob={:.1f}% status={}",
                result.sensor_id,
                result.attack_probability,
                result.status,
            )

            await websocket.send_text(result.model_dump_json())

            # Broadcast to UI clients
            dead_clients = set()
            for ui_client in state.ui_clients:
                try:
                    await ui_client.send_text(result.model_dump_json())
                except Exception:
                    dead_clients.add(ui_client)
            for c in dead_clients:
                state.ui_clients.discard(c)

    except WebSocketDisconnect:
        logger.info("WS sensor disconnected — {}", client_ip)
    except Exception as exc:
        logger.exception("Unexpected WS error from {}: {}", client_ip, exc)
        await websocket.close(code=1011)


@router.websocket("/ws/v1/stream")
async def stream_ws(
    websocket: WebSocket,
    state: AppState = Depends(get_app_state),
    settings: Settings = Depends(get_settings),
) -> None:
    """Broadcast threat events to UI dashboards."""
    if settings.api_key:
        api_key = websocket.query_params.get("api_key", "")
        if api_key != settings.api_key:
            logger.warning("WS UI auth failed from {}", websocket.client)
            await websocket.close(code=4003)
            return

    await websocket.accept()
    state.ui_clients.add(websocket)
    client_ip = websocket.client.host if websocket.client else "unknown"
    logger.info("WS UI connected — {}", client_ip)

    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        logger.info("WS UI disconnected — {}", client_ip)
    finally:
        state.ui_clients.discard(websocket)
