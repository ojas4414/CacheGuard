// filepath: frontend/src/views/SettingsView.tsx
// Fully functional settings — API key, detection threshold slider, sensor toggle
import { useState } from "react";

const LS_KEY = "cacheguard.settings";

interface SettingsState {
  apiKey: string;
  threshold: number;
  autoReconnect: boolean;
  showRawProbability: boolean;
}

function loadSettings(): SettingsState {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || "{}");
  } catch {
    return {} as SettingsState;
  }
}

export default function SettingsView() {
  const saved = loadSettings();
  const [apiKey, setApiKey] = useState(saved.apiKey ?? "");
  const [threshold, setThreshold] = useState(saved.threshold ?? 50);
  const [autoReconnect, setAutoReconnect] = useState(saved.autoReconnect ?? true);
  const [showRaw, setShowRaw] = useState(saved.showRawProbability ?? false);
  const [saved_, setSaved] = useState(false);

  function handleSave() {
    const settings: SettingsState = { apiKey, threshold, autoReconnect, showRawProbability: showRaw };
    localStorage.setItem(LS_KEY, JSON.stringify(settings));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  const thresholdLabel = threshold >= 70 ? "High sensitivity — more alerts" : threshold <= 30 ? "Low sensitivity — fewer alerts" : "Balanced";

  return (
    <div className="view-page">
      <header className="view-header">
        <div>
          <p className="view-eyebrow">Configuration</p>
          <h2 className="view-title">Settings</h2>
        </div>
      </header>

      <div className="settings-grid">
        {/* API Key */}
        <article className="info-card">
          <h3 className="info-card-title">Authentication</h3>
          <label className="settings-field">
            <span>API Key</span>
            <input
              type="password"
              className="settings-input"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Leave empty to disable auth"
              autoComplete="off"
            />
          </label>
          <p className="settings-hint">This key is sent as <code>?api_key=</code> on the WebSocket connection. Leave blank to connect without authentication.</p>
        </article>

        {/* Detection Threshold */}
        <article className="info-card">
          <h3 className="info-card-title">Detection Sensitivity</h3>
          <label className="settings-field">
            <span>Alert threshold: <strong style={{ color: "var(--color-safe)" }}>{threshold}%</strong></span>
            <input
              type="range"
              className="settings-range"
              min={10}
              max={90}
              step={5}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
            />
            <span className="settings-hint">{thresholdLabel}</span>
          </label>
          <p className="settings-hint">
            Probability above this value triggers a CRITICAL ALERT. The default is <strong>50%</strong>. This setting is saved locally — restart the engine to apply on the backend.
          </p>
        </article>

        {/* Toggles */}
        <article className="info-card">
          <h3 className="info-card-title">Display Options</h3>
          <div className="settings-toggles">
            <label className="toggle-row">
              <span>Auto-reconnect WebSocket</span>
              <button
                className={`toggle-btn ${autoReconnect ? "toggle-btn--on" : ""}`}
                onClick={() => setAutoReconnect((v) => !v)}
                type="button"
                aria-pressed={autoReconnect}
              >
                <span className="toggle-knob" />
              </button>
            </label>
            <label className="toggle-row">
              <span>Show raw probability values</span>
              <button
                className={`toggle-btn ${showRaw ? "toggle-btn--on" : ""}`}
                onClick={() => setShowRaw((v) => !v)}
                type="button"
                aria-pressed={showRaw}
              >
                <span className="toggle-knob" />
              </button>
            </label>
          </div>
        </article>

        {/* Save */}
        <div className="settings-actions">
          <button className="btn-primary" onClick={handleSave} type="button">
            {saved_ ? "Saved!" : "Save Settings"}
          </button>
          <button
            className="btn-ghost"
            onClick={() => { localStorage.removeItem(LS_KEY); window.location.reload(); }}
            type="button"
          >
            Reset to Defaults
          </button>
        </div>
      </div>
    </div>
  );
}
