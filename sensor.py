# filepath: sensor.py
# Sensor simulator — sends synthetic timing arrays over WebSocket to test the full pipeline
from __future__ import annotations

import asyncio
import json
import random
import sys
from datetime import datetime

import websockets
from loguru import logger

logger.remove()
logger.add(sys.stderr, level="INFO", colorize=True,
           format="<green>{time:HH:mm:ss}</green> | <level>{level:<8}</level> | {message}")

WS_URL  = "ws://localhost:8000/ws/v1/telemetry"
SEQ_LEN = 50
SENSORS = ["sensor-lab-01", "sensor-lab-02", "sensor-edge-03"]


def _clean_packet(sensor_id: str) -> dict:
    timing = [random.gauss(100.0, 10.0) for _ in range(SEQ_LEN)]
    timing = [max(20.0, min(t, 200.0)) for t in timing]
    return {"timing": timing, "sensor_id": sensor_id}


def _attack_packet(sensor_id: str) -> dict:
    timing = []
    for _ in range(SEQ_LEN):
        if random.random() < 0.35:
            timing.append(max(20.0, min(random.gauss(300.0, 40.0), 600.0)))
        else:
            timing.append(max(20.0, min(random.gauss(100.0, 8.0), 200.0)))
    return {"timing": timing, "sensor_id": sensor_id}


async def run() -> None:
    logger.info("CacheGuard Sensor Simulator starting — target: {}", WS_URL)
    retry_delay = 3

    while True:
        try:
            async with websockets.connect(WS_URL, ping_interval=20) as ws:
                logger.info("Connected to telemetry endpoint")
                retry_delay = 3
                packet_count = 0

                while True:
                    sensor = random.choice(SENSORS)

                    # Simulate an attack burst every ~20 packets
                    if packet_count > 0 and packet_count % 20 == 0:
                        payload = _attack_packet(sensor)
                        logger.info("[ATTACK] Sending simulated attack from {}", sensor)
                    else:
                        payload = _clean_packet(sensor)

                    await ws.send(json.dumps(payload))
                    raw = await ws.recv()
                    result = json.loads(raw)

                    if "error" in result:
                        logger.warning("Server error: {}", result["error"])
                    else:
                        status = result.get("status", "?")
                        prob   = result.get("attack_probability", 0)
                        sid    = result.get("sensor_id", sensor)
                        label  = "THREAT" if status == "CRITICAL_ALERT" else "CLEAN "
                        logger.info("[{}] sensor={} prob={:.1f}%", label, sid, prob)

                    packet_count += 1
                    await asyncio.sleep(1.0)

        except (websockets.exceptions.ConnectionClosedError, OSError) as exc:
            logger.warning("Connection lost ({}). Retrying in {}s …", exc, retry_delay)
            await asyncio.sleep(retry_delay)
            retry_delay = min(retry_delay * 2, 30)
        except Exception as exc:
            logger.exception("Unexpected error: {}", exc)
            await asyncio.sleep(retry_delay)


if __name__ == "__main__":
    asyncio.run(run())
