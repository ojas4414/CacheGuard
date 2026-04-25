# filepath: cacheguard/config.py
# Centralized Pydantic BaseSettings — every runtime knob lives here, loaded from env/.env
from __future__ import annotations

from pathlib import Path
from typing import List

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ── Identity ──────────────────────────────────────────────────────────────
    project_name: str = Field("CacheGuard Engine", description="Human-readable service name")
    version: str = Field("2.1.0", description="Semantic version string")
    environment: str = Field("development", description="development | staging | production")

    # ── Networking ────────────────────────────────────────────────────────────
    host: str = Field("0.0.0.0", description="Uvicorn bind host")
    port: int = Field(8000, ge=1024, le=65535, description="Uvicorn bind port")
    cors_origins: List[str] = Field(
        ["http://localhost:5173", "http://localhost:4173", "http://localhost:3000"],
        description="Allowed CORS origins — no wildcard in production",
    )

    # ── Security ──────────────────────────────────────────────────────────────
    api_key: str = Field("", description="Pre-shared API key; leave empty to disable auth")

    # ── Model ─────────────────────────────────────────────────────────────────
    model_path: Path = Field(Path("cacheguard/model/cache_lstm.pth"), description="Path to trained .pth weights")
    normalizer_path: Path = Field(Path("cacheguard/model/normalizer.pkl"), description="Path to Z-score normalizer")
    input_size: int = Field(1, description="LSTM input feature count per timestep")
    hidden_size: int = Field(128, description="LSTM hidden state dimension")
    num_layers: int = Field(2, description="Number of stacked LSTM layers")
    dropout: float = Field(0.3, ge=0.0, le=1.0, description="LSTM dropout probability")
    sequence_length: int = Field(50, description="Number of timing samples per inference window")

    # ── Detection ─────────────────────────────────────────────────────────────
    attack_threshold: float = Field(0.50, ge=0.0, le=1.0, description="Probability above which an event is flagged CRITICAL")

    # ── History ───────────────────────────────────────────────────────────────
    history_size: int = Field(200, ge=10, description="In-memory ring buffer capacity")

    # ── Rate limiting ─────────────────────────────────────────────────────────
    ws_rate_limit: int = Field(100, ge=1, description="Max WebSocket messages per second per IP")

    # ── Logging ───────────────────────────────────────────────────────────────
    log_level: str = Field("INFO", description="Loguru log level")
    log_json: bool = Field(False, description="Emit logs as JSON (for log aggregators)")

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_origins(cls, value: object) -> List[str]:
        if isinstance(value, str):
            return [o.strip() for o in value.split(",") if o.strip()]
        return value  # type: ignore[return-value]


_settings: Settings | None = None


def get_settings() -> Settings:
    global _settings
    if _settings is None:
        _settings = Settings()
    return _settings