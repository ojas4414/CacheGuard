// filepath: frontend/src/views/DashboardView.tsx
// Main dashboard — hero panel, gauge, timeline, alert feed, stats bar
import HeroPanel from "../components/HeroPanel";
import ThreatGauge from "../components/ThreatGauge";
import ThreatTimeline from "../components/ThreatTimeline";
import AlertFeed from "../components/AlertFeed";
import StatsBar from "../components/StatsBar";
import type { ThreatEvent } from "../hooks/useTelemetry";

interface Props {
  latest: ThreatEvent | null;
  history: ThreatEvent[];
  connectionState: string;
  stats: { totalPackets: number; totalAlerts: number; uptimeSeconds: number; avgProbability: number };
  threatLevel: "safe" | "warning" | "critical";
}

export default function DashboardView({ latest, history, connectionState, stats, threatLevel }: Props) {
  return (
    <div className="dashboard-view">
      <HeroPanel latest={latest} packetCount={stats.totalPackets} connectionState={connectionState} />

      <div className="mid-grid">
        <ThreatGauge probability={latest?.attack_probability ?? 0} />
        <ThreatTimeline history={history} />
        <AlertFeed history={history} compact />
      </div>

      <StatsBar
        totalPackets={stats.totalPackets}
        totalAlerts={stats.totalAlerts}
        uptimeSeconds={stats.uptimeSeconds}
        avgProbability={stats.avgProbability}
        threatLevel={threatLevel}
      />
    </div>
  );
}
