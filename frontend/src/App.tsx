// filepath: frontend/src/App.tsx
// Root layout — sidebar nav, view routing, WebSocket orchestration
import { useEffect, useState } from "react";
import Sidebar from "./components/Sidebar";
import DashboardView from "./views/DashboardView";
import LiveFeedView from "./views/LiveFeedView";
import ModelInfoView from "./views/ModelInfoView";
import SettingsView from "./views/SettingsView";
import { useTelemetry } from "./hooks/useTelemetry";

export type View = "dashboard" | "livefeed" | "modelinfo" | "settings";

const WS_URL = `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}/ws/v1/stream`;

function getThreatLevel(prob: number): "safe" | "warning" | "critical" {
  if (prob >= 50) return "critical";
  if (prob >= 30) return "warning";
  return "safe";
}

export default function App() {
  const [activeView, setActiveView] = useState<View>("dashboard");
  const [stats, setStats] = useState({ totalPackets: 0, totalAlerts: 0, uptimeSeconds: 0, avgProbability: 0 });

  const savedKey = (() => {
    try { return JSON.parse(localStorage.getItem("cacheguard.settings") || "{}").apiKey ?? ""; }
    catch { return ""; }
  })();

  const { latest, history, connectionState } = useTelemetry({
    url: WS_URL,
    apiKey: savedKey,
    maxHistory: 60,
    reconnectDelayMs: 3000,
  });

  const threatLevel = getThreatLevel(latest?.attack_probability ?? 0);

  // Update CSS custom properties for global color theming
  useEffect(() => {
    const root = document.documentElement;
    const colors = {
      safe:     { safe: "#00ffc8", warning: "#ffaa00", critical: "#ff3355", current: "#00ffc8", glow: "rgba(0,255,200,0.15)" },
      warning:  { safe: "#00ffc8", warning: "#ffaa00", critical: "#ff3355", current: "#ffaa00", glow: "rgba(255,170,0,0.15)" },
      critical: { safe: "#00ffc8", warning: "#ffaa00", critical: "#ff3355", current: "#ff3355", glow: "rgba(255,51,85,0.2)" },
    }[threatLevel];
    root.style.setProperty("--color-current", colors.current);
    root.style.setProperty("--color-current-glow", colors.glow);
  }, [threatLevel]);

  // Poll /api/v1/stats every 5 seconds
  useEffect(() => {
    async function fetchStats() {
      try {
        const r = await fetch("/api/v1/stats");
        if (r.ok) {
          const d = await r.json();
          setStats({
            totalPackets: d.total_packets ?? 0,
            totalAlerts: d.total_alerts ?? 0,
            uptimeSeconds: d.uptime_seconds ?? 0,
            avgProbability: d.avg_probability ?? 0,
          });
        }
      } catch { /* network error — ignore */ }
    }
    fetchStats();
    const id = setInterval(fetchStats, 5000);
    return () => clearInterval(id);
  }, []);

  // Connection state badge
  const connLabel: Record<string, string> = {
    connecting: "Connecting…",
    open: "Live",
    reconnecting: "Reconnecting…",
    closed: "Disconnected",
    auth_error: "Auth Error",
  };

  return (
    <div className={`app-root app-root--${threatLevel}`}>
      <Sidebar activeView={activeView} onNavigate={setActiveView} />

      {/* Connection pill — top right */}
      <div className={`conn-pill conn-pill--${connectionState}`} aria-live="polite">
        <span className="conn-dot" />
        {connLabel[connectionState] ?? connectionState}
      </div>

      <main className="main-area">
        {activeView === "dashboard" && (
          <DashboardView
            latest={latest}
            history={history}
            connectionState={connectionState}
            stats={stats}
            threatLevel={threatLevel}
          />
        )}
        {activeView === "livefeed"  && <LiveFeedView history={history} />}
        {activeView === "modelinfo" && <ModelInfoView />}
        {activeView === "settings"  && <SettingsView />}
      </main>
    </div>
  );
}
