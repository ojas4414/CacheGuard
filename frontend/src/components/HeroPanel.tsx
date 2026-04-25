// filepath: frontend/src/components/HeroPanel.tsx
// Full-width hero banner — robot mascot + human-readable status headline
import GuardianRobot from "./GuardianRobot";
import type { ThreatEvent } from "../hooks/useTelemetry";
import { useRelativeTime } from "../hooks/useRelativeTime";

interface Props {
  latest: ThreatEvent | null;
  packetCount: number;
  connectionState: string;
}

type ThreatLevel = "safe" | "warning" | "critical";

function getThreatLevel(event: ThreatEvent | null): ThreatLevel {
  if (!event) return "safe";
  if (event.status === "CRITICAL_ALERT") return "critical";
  if (event.status === "WARNING") return "warning";
  return "safe";
}

const STATUS_COPY: Record<ThreatLevel, { headline: string; color: string }> = {
  safe:     { headline: "All systems protected",               color: "var(--color-safe)" },
  warning:  { headline: "Watching closely — elevated activity", color: "var(--color-warning)" },
  critical: { headline: "Unusual pattern detected — investigating", color: "var(--color-critical)" },
};

function formatPackets(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export default function HeroPanel({ latest, packetCount, connectionState }: Props) {
  const level = getThreatLevel(latest);
  const { headline, color } = STATUS_COPY[level];
  const relTime = useRelativeTime(latest?.timestamp ?? null);

  const subLabel = latest
    ? `Last checked ${relTime} · ${formatPackets(packetCount)} packets analyzed`
    : connectionState === "connecting" || connectionState === "reconnecting"
    ? "Connecting to engine…"
    : "Waiting for first telemetry";

  return (
    <section className={`hero-panel hero-panel--${level}`} aria-label="System status">
      {/* Scanline overlay */}
      <div className="scanline-overlay" aria-hidden="true" />

      <div className="hero-content">
        <div className="robot-wrap">
          <GuardianRobot threatLevel={level} width={260} height={340} />
        </div>

        <div className="hero-text">
          <h1 className="hero-headline" style={{ color }}>
            {headline}
          </h1>
          <p className="hero-sub">{subLabel}</p>
          {latest && (
            <p className="hero-sensor">
              Sensor: <span>{latest.sensor_id}</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
