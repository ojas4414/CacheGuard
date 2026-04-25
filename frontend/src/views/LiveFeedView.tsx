// filepath: frontend/src/views/LiveFeedView.tsx
// Full-screen live alert feed with large, readable rows
import AlertFeed from "../components/AlertFeed";
import type { ThreatEvent } from "../hooks/useTelemetry";

interface Props { history: ThreatEvent[] }

export default function LiveFeedView({ history }: Props) {
  const critical = history.filter((e) => e.status === "CRITICAL_ALERT").length;
  const safe = history.filter((e) => e.status === "CLEAN").length;

  return (
    <div className="view-page">
      <header className="view-header">
        <div>
          <p className="view-eyebrow">Real-time stream</p>
          <h2 className="view-title">Live Alert Feed</h2>
        </div>
        <div className="feed-chips">
          <span className="chip chip--critical">{critical} threats</span>
          <span className="chip chip--safe">{safe} safe</span>
          <span className="chip chip--neutral">{history.length} total</span>
        </div>
      </header>
      <AlertFeed history={history} compact={false} />
    </div>
  );
}
