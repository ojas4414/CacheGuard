// filepath: frontend/src/components/ThreatTimeline.tsx
// Canvas scrolling line chart — last 60 readings, animates leftward as new data arrives
import { useEffect, useRef } from "react";
import type { ThreatEvent } from "../hooks/useTelemetry";

interface Props {
  history: ThreatEvent[];
}

export default function ThreatTimeline({ history }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    canvas.width  = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, W, H);

    const pad = { top: 16, bottom: 28, left: 8, right: 8 };
    const chartW = W - pad.left - pad.right;
    const chartH = H - pad.top - pad.bottom;

    // Grid lines
    [0.25, 0.5, 0.75].forEach((frac) => {
      const y = pad.top + chartH * (1 - frac);
      ctx.strokeStyle = "rgba(255,255,255,0.05)";
      ctx.setLineDash([6, 8]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(W - pad.right, y);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // Threshold line at 50%
    const threshY = pad.top + chartH * 0.5;
    ctx.strokeStyle = "rgba(255,51,85,0.3)";
    ctx.setLineDash([10, 10]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad.left, threshY);
    ctx.lineTo(W - pad.right, threshY);
    ctx.stroke();
    ctx.setLineDash([]);

    const data = [...history].reverse().slice(0, 60);
    if (data.length < 2) return;

    const xStep = chartW / Math.max(data.length - 1, 1);
    const points = data.map((d, i) => ({
      x: pad.left + i * xStep,
      y: pad.top + chartH * (1 - d.attack_probability / 100),
      critical: d.status === "CRITICAL_ALERT",
    }));

    // Danger fill above 50%
    ctx.beginPath();
    points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, Math.min(p.y, threshY));
      else ctx.lineTo(p.x, Math.min(p.y, threshY));
    });
    ctx.lineTo(points[points.length - 1].x, threshY);
    ctx.lineTo(points[0].x, threshY);
    ctx.closePath();
    const dangerGrad = ctx.createLinearGradient(0, pad.top, 0, threshY);
    dangerGrad.addColorStop(0, "rgba(255,51,85,0.22)");
    dangerGrad.addColorStop(1, "rgba(255,51,85,0.04)");
    ctx.fillStyle = dangerGrad;
    ctx.fill();

    // Area fill below line
    const areaGrad = ctx.createLinearGradient(0, pad.top, 0, H);
    areaGrad.addColorStop(0, "rgba(0,255,200,0.14)");
    areaGrad.addColorStop(1, "transparent");
    ctx.beginPath();
    points.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.lineTo(points[points.length - 1].x, pad.top + chartH);
    ctx.lineTo(pad.left, pad.top + chartH);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    // Line
    ctx.beginPath();
    points.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.strokeStyle = "#00ffc8";
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.stroke();

    // Data points
    points.forEach((p, i) => {
      const isLast = i === points.length - 1;
      const radius  = isLast ? 5 : 3;
      ctx.fillStyle = p.critical ? "#ff3355" : "#00ffc8";
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
      // Pulsing halo on last point
      if (isLast) {
        ctx.strokeStyle = p.critical ? "rgba(255,51,85,0.4)" : "rgba(0,255,200,0.4)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    // X-axis labels
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.font = "10px var(--font-mono)";
    ctx.textAlign = "left";
    ctx.fillText(`${data.length}s ago`, pad.left, H - 4);
    ctx.textAlign = "right";
    ctx.fillText("now", W - pad.right, H - 4);

  }, [history]);

  return (
    <article className="timeline-card">
      <p className="card-eyebrow">Probability Timeline</p>
      <p className="card-title">Last 60 Readings</p>
      <canvas ref={canvasRef} className="timeline-canvas" />
      <div className="timeline-legend">
        <span><span className="dot dot--safe" />Normal</span>
        <span><span className="dot dot--critical" />Threat</span>
        <span className="thresh-label">— 50% threshold</span>
      </div>
    </article>
  );
}
