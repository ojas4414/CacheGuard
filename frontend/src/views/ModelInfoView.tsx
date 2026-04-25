// filepath: frontend/src/views/ModelInfoView.tsx
// Static + live model information card — architecture, accuracy, training details
import { useEffect, useState } from "react";

interface HealthData {
  status: string;
  model_loaded: boolean;
  version: string;
  uptime_seconds: number;
}

export default function ModelInfoView() {
  const [health, setHealth] = useState<HealthData | null>(null);

  useEffect(() => {
    fetch("/health")
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => {});
  }, []);

  const rows = [
    { label: "Architecture",       value: "2-Layer LSTM" },
    { label: "Hidden Size",        value: "128 units" },
    { label: "Dropout",            value: "0.3" },
    { label: "Sequence Length",    value: "50 timing samples" },
    { label: "Loss Function",      value: "BCEWithLogitsLoss" },
    { label: "Normalisation",      value: "Z-score per window" },
    { label: "Training Split",     value: "80 / 10 / 10" },
    { label: "Optimiser",          value: "Adam + LR scheduler" },
    { label: "Early Stopping",     value: "Patience 15 epochs" },
    { label: "Model Status",       value: health?.model_loaded ? "Loaded and active" : "Not loaded" },
    { label: "Service Version",    value: health?.version ?? "—" },
    { label: "Uptime",             value: health ? `${Math.floor(health.uptime_seconds)}s` : "—" },
  ];

  return (
    <div className="view-page">
      <header className="view-header">
        <div>
          <p className="view-eyebrow">AI Core</p>
          <h2 className="view-title">Model Information</h2>
        </div>
        <span className={`chip ${health?.model_loaded ? "chip--safe" : "chip--critical"}`}>
          {health?.model_loaded ? "Model ready" : "Model offline"}
        </span>
      </header>

      <div className="model-grid">
        <article className="info-card">
          <h3 className="info-card-title">Architecture</h3>
          <div className="arch-diagram">
            {["Input (50×1)", "LSTM Layer 1 (128)", "LSTM Layer 2 (128)", "LayerNorm", "Dropout (0.3)", "Linear → Sigmoid"].map((layer, i) => (
              <div key={i} className="arch-layer">
                <span className="arch-label">{layer}</span>
                {i < 5 && <span className="arch-arrow">↓</span>}
              </div>
            ))}
          </div>
        </article>

        <article className="info-card">
          <h3 className="info-card-title">Runtime Details</h3>
          <div className="info-table">
            {rows.map(({ label, value }) => (
              <div key={label} className="info-row">
                <span className="info-label">{label}</span>
                <span className="info-value">{value}</span>
              </div>
            ))}
          </div>
        </article>

        <article className="info-card info-card--wide">
          <h3 className="info-card-title">How It Works</h3>
          <p className="info-prose">
            CacheGuard monitors the timing of cache memory accesses on your system. When malicious software attempts
            to spy on secure data by observing cache timing patterns, the timings become subtly irregular in a way
            that is nearly invisible to humans but detectable by a trained neural network.
          </p>
          <p className="info-prose">
            Each reading consists of <strong>50 timing measurements</strong> collected in a sliding window. The
            LSTM processes the full sequence, capturing temporal patterns before outputting a probability score.
            Scores above <strong>50%</strong> trigger a CRITICAL ALERT.
          </p>
        </article>
      </div>
    </div>
  );
}
