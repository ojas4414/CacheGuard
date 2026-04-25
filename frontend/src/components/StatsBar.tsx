// filepath: frontend/src/components/StatsBar.tsx
// Four animated metric cards — numbers count-up on change, glow on critical
import { useEffect, useRef, useState } from "react";

interface Stat {
  label: string;
  value: number | string;
  unit?: string;
  icon: React.ReactNode;
  isCritical?: boolean;
}

interface Props {
  totalPackets: number;
  totalAlerts: number;
  uptimeSeconds: number;
  avgProbability: number;
  threatLevel: "safe" | "warning" | "critical";
}

function useCountUp(target: number, duration = 800): number {
  const [val, setVal] = useState(target);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const from = val;
    const start = performance.now();
    function tick(now: number) {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(Math.round(from + (target - from) * eased));
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
    }
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target]); // eslint-disable-line

  return val;
}

function formatUptime(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function StatCard({ label, rawValue, unit = "", icon, accent }: {
  label: string; rawValue: number; unit?: string; icon: React.ReactNode; accent: string;
}) {
  const animated = useCountUp(rawValue);
  return (
    <div className="stat-card" style={{ "--accent": accent } as React.CSSProperties}>
      <div className="stat-icon">{icon}</div>
      <div className="stat-body">
        <p className="stat-label">{label}</p>
        <p className="stat-value">
          {animated.toLocaleString()}{unit}
        </p>
      </div>
    </div>
  );
}

export default function StatsBar({ totalPackets, totalAlerts, uptimeSeconds, avgProbability, threatLevel }: Props) {
  const accent = threatLevel === "critical" ? "var(--color-critical)" : threatLevel === "warning" ? "var(--color-warning)" : "var(--color-safe)";

  const PacketIcon = () => (
    <svg viewBox="0 0 24 24" fill="none" className="stat-svg">
      <rect x="3" y="3" width="18" height="18" rx="3" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3 9h18M9 3v18" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
  const AlertIcon = () => (
    <svg viewBox="0 0 24 24" fill="none" className="stat-svg">
      <path d="M12 2L3 6v6c0 5.25 3.75 10.15 9 11.25C17.25 22.15 21 17.25 21 12V6L12 2z"
        stroke="currentColor" strokeWidth="1.5" />
      <path d="M12 9v4M12 17h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
  const UptimeIcon = () => (
    <svg viewBox="0 0 24 24" fill="none" className="stat-svg">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5" />
      <path d="M12 7v5l3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
  const ConfIcon = () => (
    <svg viewBox="0 0 24 24" fill="none" className="stat-svg">
      <path d="M3 17l4-8 4 5 3-3 4 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );

  return (
    <section className={`stats-bar stats-bar--${threatLevel}`}>
      <StatCard label="Packets Analyzed" rawValue={totalPackets}  icon={<PacketIcon />} accent={accent} />
      <StatCard label="Threats Caught"   rawValue={totalAlerts}   icon={<AlertIcon />}  accent={accent} />
      <StatCard label="Uptime"           rawValue={Math.floor(uptimeSeconds)} unit="s" icon={<UptimeIcon />} accent={accent} />
      <StatCard label="Avg Confidence"   rawValue={Math.round(avgProbability)} unit="%" icon={<ConfIcon />} accent={accent} />
    </section>
  );
}
