// filepath: frontend/src/components/AlertFeed.tsx
// Animated alert list — new rows slide in from right, old ones slide out left
import { useEffect, useRef, useState } from "react";
import type { ThreatEvent } from "../hooks/useTelemetry";
import { useRelativeTime } from "../hooks/useRelativeTime";

interface Props {
  history: ThreatEvent[];
  compact?: boolean;
}

function humanStatus(event: ThreatEvent): string {
  if (event.status === "CRITICAL_ALERT") return "Unusual activity detected";
  if (event.status === "WARNING")        return "Elevated timing signature";
  return "Safe packet processed";
}

function AlertRow({ event, isNew }: { event: ThreatEvent; isNew: boolean }) {
  const relTime = useRelativeTime(event.timestamp);
  const isCritical = event.status === "CRITICAL_ALERT";
  const isWarning  = event.status === "WARNING";

  return (
    <div
      className={`alert-row ${isCritical ? "alert-row--critical" : isWarning ? "alert-row--warning" : "alert-row--safe"} ${isNew ? "alert-row--entering" : ""}`}
    >
      {/* Shield icon */}
      <svg className="alert-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        {isCritical ? (
          <>
            <path d="M12 2L3 6v6c0 5.25 3.75 10.15 9 11.25C17.25 22.15 21 17.25 21 12V6L12 2z"
              fill="rgba(255,51,85,0.15)" stroke="#ff3355" strokeWidth="1.5" />
            <path d="M12 8v4M12 16h.01" stroke="#ff3355" strokeWidth="2" strokeLinecap="round" />
          </>
        ) : isWarning ? (
          <path d="M12 2L3 6v6c0 5.25 3.75 10.15 9 11.25C17.25 22.15 21 17.25 21 12V6L12 2z"
            fill="rgba(255,170,0,0.15)" stroke="#ffaa00" strokeWidth="1.5" />
        ) : (
          <>
            <path d="M12 2L3 6v6c0 5.25 3.75 10.15 9 11.25C17.25 22.15 21 17.25 21 12V6L12 2z"
              fill="rgba(0,255,200,0.1)" stroke="#00ffc8" strokeWidth="1.5" />
            <path d="M9 12l2 2 4-4" stroke="#00ffc8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
      </svg>

      <div className="alert-body">
        <span className="alert-message">{humanStatus(event)}</span>
        <span className="alert-meta">
          {event.sensor_id} · {relTime}
        </span>
      </div>

      <div className="alert-prob" style={{ color: isCritical ? "var(--color-critical)" : isWarning ? "var(--color-warning)" : "var(--color-safe)" }}>
        {event.attack_probability.toFixed(1)}%
      </div>
    </div>
  );
}

export default function AlertFeed({ history, compact = false }: Props) {
  const MAX = compact ? 8 : 20;
  const prevIds = useRef(new Set<string>());
  const [rendered, setRendered] = useState<Array<ThreatEvent & { _id: string; _new: boolean }>>([]);

  useEffect(() => {
    const sliced = history.slice(0, MAX).map((e) => {
      const id = `${e.sensor_id}:${e.timestamp}`;
      const isNew = !prevIds.current.has(id);
      if (isNew) prevIds.current.add(id);
      return { ...e, _id: id, _new: isNew };
    });
    setRendered(sliced);

    // Remove "new" flag after animation
    const timer = setTimeout(() => {
      setRendered((prev) => prev.map((e) => ({ ...e, _new: false })));
    }, 600);
    return () => clearTimeout(timer);
  }, [history, MAX]);

  if (!rendered.length) {
    return (
      <article className="alert-feed-card">
        <p className="card-eyebrow">Live Alerts</p>
        <p className="card-title">Alert Feed</p>
        <div className="feed-empty">
          <svg viewBox="0 0 48 48" fill="none" className="feed-empty-icon">
            <circle cx="24" cy="24" r="20" stroke="rgba(255,255,255,0.1)" strokeWidth="2" />
            <path d="M24 14v14M24 32h.01" stroke="rgba(255,255,255,0.3)" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
          <p>Waiting for telemetry…</p>
        </div>
      </article>
    );
  }

  return (
    <article className="alert-feed-card">
      <p className="card-eyebrow">Live Alerts</p>
      <p className="card-title">Alert Feed</p>
      <div className="feed-list">
        {rendered.map((e) => (
          <AlertRow key={e._id} event={e} isNew={e._new} />
        ))}
      </div>
    </article>
  );
}
