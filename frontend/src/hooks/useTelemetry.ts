// filepath: frontend/src/hooks/useTelemetry.ts
// WebSocket hook — auto-reconnects, exposes live threatData state to all consumers
import { useCallback, useEffect, useRef, useState } from "react";

export type ThreatStatus = "CLEAN" | "CRITICAL_ALERT" | "WARNING";

export interface ThreatEvent {
  status: ThreatStatus;
  attack_probability: number; // 0–100
  sensor_id: string;
  timestamp: string; // ISO
}

export type ConnectionState = "connecting" | "open" | "reconnecting" | "closed" | "auth_error";

interface UseTelemetryOptions {
  url: string;
  apiKey?: string;
  maxHistory?: number;
  reconnectDelayMs?: number;
}

interface UseTelemetryReturn {
  latest: ThreatEvent | null;
  history: ThreatEvent[];
  connectionState: ConnectionState;
  send: (payload: object) => void;
}

export function useTelemetry({
  url,
  apiKey,
  maxHistory = 60,
  reconnectDelayMs = 3000,
}: UseTelemetryOptions): UseTelemetryReturn {
  const [latest, setLatest] = useState<ThreatEvent | null>(null);
  const [history, setHistory] = useState<ThreatEvent[]>([]);
  const [connectionState, setConnectionState] = useState<ConnectionState>("connecting");

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const fullUrl = apiKey ? `${url}?api_key=${encodeURIComponent(apiKey)}` : url;

  const connect = useCallback(() => {
    if (!mountedRef.current) return;

    setConnectionState("connecting");
    const ws = new WebSocket(fullUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      if (!mountedRef.current) return;
      setConnectionState("open");
    };

    ws.onmessage = (evt) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(evt.data) as ThreatEvent & { error?: string };
        if (data.error) return;
        // Derive WARNING band: 30–50%
        if (data.attack_probability >= 30 && data.attack_probability < 50) {
          data.status = "WARNING";
        }
        setLatest(data);
        setHistory((prev) => [data, ...prev].slice(0, maxHistory));
      } catch {
        // ignore parse errors
      }
    };

    ws.onclose = (evt) => {
      if (!mountedRef.current) return;
      if (evt.code === 4003) {
        setConnectionState("auth_error");
        return;
      }
      setConnectionState("reconnecting");
      reconnectTimer.current = setTimeout(connect, reconnectDelayMs);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, [fullUrl, maxHistory, reconnectDelayMs]);

  useEffect(() => {
    mountedRef.current = true;
    connect();
    return () => {
      mountedRef.current = false;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const send = useCallback((payload: object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  return { latest, history, connectionState, send };
}
