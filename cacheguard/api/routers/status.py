# filepath: cacheguard/api/routers/status.py
# REST endpoints: /health, /api/v1/status, /api/v1/history, /api/v1/stats, /metrics
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from loguru import logger

from cacheguard.api.deps import get_app_state, verify_api_key
from cacheguard.api.schemas import HealthResponse, HistoryResponse, StatsResponse, ThreatResponse
from cacheguard.api.state import AppState
from cacheguard.config import Settings, get_settings

router = APIRouter()


@router.get("/health", response_model=HealthResponse, tags=["observability"])
async def health(state: AppState = Depends(get_app_state), settings: Settings = Depends(get_settings)) -> HealthResponse:
    """Unauthenticated liveness probe — returns 200 when the model is loaded."""
    loaded = state.model is not None
    logger.debug("Health probe — model_loaded={}", loaded)
    return HealthResponse(
        status="ok" if loaded else "degraded",
        model_loaded=loaded,
        version=settings.version,
        uptime_seconds=round(state.uptime_seconds, 2),
    )


@router.get(
    "/api/v1/status",
    response_model=ThreatResponse,
    dependencies=[Depends(verify_api_key)],
    tags=["telemetry"],
)
async def latest_status(state: AppState = Depends(get_app_state)) -> ThreatResponse:
    """Return the most recent threat classification event."""
    history = state.get_history(limit=1)
    if not history:
        from datetime import datetime, timezone
        return ThreatResponse(
            status="CLEAN",
            attack_probability=0.0,
            sensor_id="none",
            timestamp=datetime.now(timezone.utc),
        )
    return history[0]


@router.get(
    "/api/v1/history",
    response_model=HistoryResponse,
    dependencies=[Depends(verify_api_key)],
    tags=["telemetry"],
)
async def history(
    limit: int = Query(default=25, ge=1, le=200),
    state: AppState = Depends(get_app_state),
) -> HistoryResponse:
    """Return the last N threat events from the ring buffer."""
    events = state.get_history(limit=limit)
    return HistoryResponse(events=events, total=state.history_total, limit=limit)


@router.get(
    "/api/v1/stats",
    response_model=StatsResponse,
    dependencies=[Depends(verify_api_key)],
    tags=["observability"],
)
async def stats(state: AppState = Depends(get_app_state), settings: Settings = Depends(get_settings)) -> StatsResponse:
    """Return aggregate runtime statistics."""
    return StatsResponse(
        total_packets=state.total_packets,
        total_alerts=state.total_alerts,
        avg_probability=state.avg_probability,
        uptime_seconds=round(state.uptime_seconds, 2),
        version=settings.version,
    )


@router.get("/metrics", tags=["observability"])
async def metrics(state: AppState = Depends(get_app_state), settings: Settings = Depends(get_settings)) -> str:
    """Prometheus text-format metrics endpoint."""
    lines = [
        f'# HELP cacheguard_packets_total Total telemetry packets processed',
        f'# TYPE cacheguard_packets_total counter',
        f'cacheguard_packets_total {state.total_packets}',
        f'# HELP cacheguard_alerts_total Total CRITICAL_ALERT events raised',
        f'# TYPE cacheguard_alerts_total counter',
        f'cacheguard_alerts_total {state.total_alerts}',
        f'# HELP cacheguard_uptime_seconds Service uptime in seconds',
        f'# TYPE cacheguard_uptime_seconds gauge',
        f'cacheguard_uptime_seconds {state.uptime_seconds:.2f}',
        f'# HELP cacheguard_avg_probability Rolling average attack probability 0-100',
        f'# TYPE cacheguard_avg_probability gauge',
        f'cacheguard_avg_probability {state.avg_probability}',
    ]
    from fastapi.responses import PlainTextResponse
    return PlainTextResponse("\n".join(lines) + "\n", media_type="text/plain; version=0.0.4")
