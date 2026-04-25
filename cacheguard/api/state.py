# filepath: cacheguard/api/state.py
# Singleton application state — model, normalizer, ring buffer, and counters
from __future__ import annotations

import time
from collections import deque
from typing import Any, Deque, Optional

import torch

from cacheguard.api.schemas import ThreatResponse


class AppState:
    """Shared mutable state stored on app.state; injected via dependency."""

    def __init__(self, history_size: int = 200) -> None:
        self.model: Optional[torch.nn.Module] = None
        self.normalizer: Any = None
        self.device: torch.device = torch.device("cpu")
        self.start_time: float = time.time()
        
        # Connected UI websockets
        self.ui_clients: set[Any] = set()

        # Ring buffer — thread-safe via GIL for CPython single-process
        self._history: Deque[ThreatResponse] = deque(maxlen=history_size)

        # Counters
        self.total_packets: int = 0
        self.total_alerts: int = 0
        self._prob_sum: float = 0.0

    # ── History ───────────────────────────────────────────────────────────────
    def push_event(self, event: ThreatResponse) -> None:
        self._history.appendleft(event)
        self.total_packets += 1
        self._prob_sum += event.attack_probability
        if event.status == "CRITICAL_ALERT":
            self.total_alerts += 1

    def get_history(self, limit: int = 100) -> list[ThreatResponse]:
        return list(self._history)[:limit]

    @property
    def history_total(self) -> int:
        return len(self._history)

    # ── Stats ─────────────────────────────────────────────────────────────────
    @property
    def avg_probability(self) -> float:
        if self.total_packets == 0:
            return 0.0
        return round(self._prob_sum / self.total_packets, 2)

    @property
    def uptime_seconds(self) -> float:
        return time.time() - self.start_time


# ── FastAPI dependency ────────────────────────────────────────────────────────
_app_state: Optional[AppState] = None


def init_app_state(history_size: int = 200) -> AppState:
    global _app_state
    _app_state = AppState(history_size=history_size)
    return _app_state


def get_app_state() -> AppState:
    if _app_state is None:
        raise RuntimeError("AppState not initialised — call init_app_state() in lifespan")
    return _app_state
