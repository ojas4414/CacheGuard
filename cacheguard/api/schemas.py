# filepath: cacheguard/api/schemas.py
# Pydantic v2 schemas for every API request and response — zero raw dicts cross the wire
from __future__ import annotations

from datetime import datetime, timezone
from typing import List, Literal

from pydantic import BaseModel, Field, field_validator


class TelemetryPayload(BaseModel):
    """Payload sent by a sensor over the WebSocket telemetry channel."""

    timing: List[float] = Field(..., min_length=50, max_length=50, description="Exactly 50 cache-timing samples in nanoseconds")
    sensor_id: str = Field(..., min_length=1, max_length=64, description="Unique sensor identifier string")

    @field_validator("timing")
    @classmethod
    def timing_must_be_positive(cls, v: List[float]) -> List[float]:
        if any(t < 0 for t in v):
            raise ValueError("All timing values must be non-negative nanoseconds")
        return v


class ThreatResponse(BaseModel):
    """Single threat classification result returned for every telemetry event."""

    status: Literal["CLEAN", "CRITICAL_ALERT"]
    attack_probability: float = Field(..., ge=0.0, le=100.0, description="Probability expressed as a percentage 0–100")
    sensor_id: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    model_config = {"json_encoders": {datetime: lambda v: v.isoformat()}}


class HistoryResponse(BaseModel):
    """Paginated history ring-buffer response."""

    events: List[ThreatResponse]
    total: int = Field(..., description="Total events buffered server-side")
    limit: int


class StatsResponse(BaseModel):
    """Aggregate runtime statistics."""

    total_packets: int
    total_alerts: int
    avg_probability: float = Field(..., description="Rolling average attack probability as percentage")
    uptime_seconds: float
    version: str


class HealthResponse(BaseModel):
    """Liveness probe response."""

    status: Literal["ok", "degraded"]
    model_loaded: bool
    version: str
    uptime_seconds: float


class MetricsLine(BaseModel):
    """Single Prometheus-format metric line."""

    name: str
    value: float
    help: str
    type: Literal["counter", "gauge"]


class ErrorResponse(BaseModel):
    """Standardised error envelope."""

    error: str
    detail: str = ""
