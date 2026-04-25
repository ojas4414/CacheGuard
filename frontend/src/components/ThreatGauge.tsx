// filepath: frontend/src/components/ThreatGauge.tsx
// Animated SVG arc gauge — needle and color shift smoothly with threat probability
import { useEffect, useRef, useState } from "react";

interface Props {
  probability: number; // 0–100
}

function probToColor(p: number): string {
  if (p >= 50) return "var(--color-critical)";
  if (p >= 30) return "var(--color-warning)";
  return "var(--color-safe)";
}

function probToLabel(p: number): string {
  if (p >= 50) return "High risk";
  if (p >= 30) return "Elevated";
  return "Normal";
}

function useAnimatedValue(target: number, duration = 600): number {
  const [value, setValue] = useState(target);
  const frameRef = useRef<number>(0);
  const startRef = useRef<{ from: number; to: number; start: number } | null>(null);

  useEffect(() => {
    const from = value;
    const start = performance.now();
    startRef.current = { from, to: target, start };

    function tick(now: number) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(from + (target - from) * eased);
      if (progress < 1) frameRef.current = requestAnimationFrame(tick);
    }

    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameRef.current);
  }, [target]); // eslint-disable-line

  return value;
}

export default function ThreatGauge({ probability }: Props) {
  const animated = useAnimatedValue(probability, 600);
  const color = probToColor(animated);
  const label = probToLabel(animated);

  // Arc geometry — 220° sweep from 200° to 60° (clockwise)
  const R = 80;
  const cx = 110;
  const cy = 110;
  const startAngle = (200 * Math.PI) / 180;
  const endAngle   = (340 * Math.PI) / 180; // 200 + 220 - 360 = -20 → use 340
  const totalAngle = 220; // degrees
  const sweepAngle = (animated / 100) * totalAngle;
  const needleAngle = ((200 + sweepAngle) * Math.PI) / 180;

  function polarToXY(angleDeg: number, r: number) {
    const rad = (angleDeg * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  // Arc path helper
  function arcPath(startDeg: number, endDeg: number, r: number): string {
    const s = polarToXY(startDeg, r);
    const e = polarToXY(endDeg, r);
    const large = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
  }

  const trackPath = arcPath(200, 200 + 220, R);
  const fillPath  = arcPath(200, 200 + sweepAngle, R);

  const needleTip = polarToXY((200 + sweepAngle), R - 10);
  const needleBase1 = { x: cx + 6 * Math.cos(needleAngle - Math.PI / 2), y: cy + 6 * Math.sin(needleAngle - Math.PI / 2) };
  const needleBase2 = { x: cx - 6 * Math.cos(needleAngle - Math.PI / 2), y: cy - 6 * Math.sin(needleAngle - Math.PI / 2) };

  return (
    <article className="gauge-card">
      <p className="card-eyebrow">Threat Level</p>
      <svg viewBox="0 0 220 160" className="gauge-svg" aria-label={`Threat gauge: ${animated.toFixed(0)}%`}>
        {/* Track */}
        <path d={trackPath} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="12" strokeLinecap="round" />
        {/* Fill */}
        <path
          d={fillPath}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          style={{ transition: "stroke 0.6s ease", filter: `drop-shadow(0 0 8px ${color})` }}
        />
        {/* Needle */}
        <polygon
          points={`${needleTip.x},${needleTip.y} ${needleBase1.x},${needleBase1.y} ${needleBase2.x},${needleBase2.y}`}
          fill={color}
          style={{ transition: "fill 0.6s ease", filter: `drop-shadow(0 0 4px ${color})` }}
        />
        <circle cx={cx} cy={cy} r="8" fill="#0f1729" stroke={color} strokeWidth="2" />

        {/* Center text */}
        <text x={cx} y={cy + 38} textAnchor="middle" fill="white" fontSize="28" fontWeight="700" fontFamily="var(--font-display)">
          {animated.toFixed(0)}%
        </text>
        <text x={cx} y={cy + 56} textAnchor="middle" fill={color} fontSize="11" fontFamily="var(--font-mono)" style={{ transition: "fill 0.6s" }}>
          {label}
        </text>
      </svg>
    </article>
  );
}
