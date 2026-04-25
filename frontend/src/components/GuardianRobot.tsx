// filepath: frontend/src/components/GuardianRobot.tsx
// Canvas 2D animated robot mascot — expressions and colors shift with threat state
import { useEffect, useRef } from "react";

type ThreatLevel = "safe" | "warning" | "critical";

interface Props {
  threatLevel: ThreatLevel;
  width?: number;
  height?: number;
}

interface RobotColors {
  primary: string;
  glow: string;
  eye: string;
  core: string;
}

const COLORS: Record<ThreatLevel, RobotColors> = {
  safe:     { primary: "#00ffc8", glow: "rgba(0,255,200,0.35)",   eye: "#00ffc8", core: "#00ffc8" },
  warning:  { primary: "#ffaa00", glow: "rgba(255,170,0,0.35)",   eye: "#ffaa00", core: "#ffaa00" },
  critical: { primary: "#ff3355", glow: "rgba(255,51,85,0.45)",   eye: "#ff3355", core: "#ff3355" },
};

function lerpColor(a: string, b: string, t: number): string {
  const parseHex = (h: string) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${bl.toString(16).padStart(2, "0")}`;
}

export default function GuardianRobot({ threatLevel, width = 280, height = 360 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const stateRef = useRef({
    t: 0,
    currentColors: { ...COLORS.safe },
    targetColors: { ...COLORS.safe },
    lerpProgress: 1,
    scanning: false,
    scanTimer: 0,
  });

  useEffect(() => {
    const s = stateRef.current;
    s.targetColors = { ...COLORS[threatLevel] };
    s.lerpProgress = 0;
  }, [threatLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    function draw(timestamp: number) {
      const s = stateRef.current;
      s.t = timestamp / 1000;

      // Lerp colors
      if (s.lerpProgress < 1) {
        s.lerpProgress = Math.min(1, s.lerpProgress + 0.016 / 0.4);
        const p = s.lerpProgress;
        s.currentColors = {
          primary: lerpColor(s.currentColors.primary, s.targetColors.primary, p),
          glow: s.targetColors.glow,
          eye: lerpColor(s.currentColors.eye, s.targetColors.eye, p),
          core: lerpColor(s.currentColors.core, s.targetColors.core, p),
        };
      }

      const col = s.currentColors;
      const cx = width / 2;
      const t = s.t;

      ctx.clearRect(0, 0, width, height);

      // Ambient glow behind robot
      const grad = ctx.createRadialGradient(cx, height * 0.5, 10, cx, height * 0.5, 160);
      grad.addColorStop(0, col.glow);
      grad.addColorStop(1, "transparent");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Body bob
      const bob = Math.sin(t * (2 * Math.PI) / 3) * 4;
      // Critical shake
      const shake = threatLevel === "critical" ? Math.sin(t * 12 * 2 * Math.PI) * 3 : 0;

      ctx.save();
      ctx.translate(shake, bob);

      // ── LEGS ────────────────────────────────────────────────────────────────
      const legY = 290;
      [[cx - 28, cx - 52], [cx + 28, cx + 52]].forEach(([lx, fx]) => {
        // Upper leg
        ctx.fillStyle = "#1a2540";
        ctx.beginPath();
        ctx.roundRect(lx - 14, legY, 28, 40, 8);
        ctx.fill();
        // Boot
        ctx.fillStyle = "#111927";
        ctx.beginPath();
        ctx.roundRect(fx - 20, legY + 38, 40, 20, [0, 0, 10, 10]);
        ctx.fill();
        // Boot glow strip
        ctx.fillStyle = col.primary;
        ctx.globalAlpha = 0.5;
        ctx.fillRect(fx - 18, legY + 54, 36, 3);
        ctx.globalAlpha = 1;
      });

      // ── TORSO ────────────────────────────────────────────────────────────────
      const torsoY = 180;
      ctx.fillStyle = "#1a2540";
      ctx.beginPath();
      ctx.roundRect(cx - 60, torsoY, 120, 115, 18);
      ctx.fill();
      // Torso border
      ctx.strokeStyle = col.primary;
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(cx - 60, torsoY, 120, 115, 18);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Chest core reactor
      const corePhase = Math.sin(t * 2 * Math.PI * 0.8) * 0.5 + 0.5;
      const coreGrad = ctx.createRadialGradient(cx, torsoY + 45, 2, cx, torsoY + 45, 22);
      coreGrad.addColorStop(0, col.core);
      coreGrad.addColorStop(0.5, col.core + "88");
      coreGrad.addColorStop(1, "transparent");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, torsoY + 45, 22 + corePhase * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col.core;
      ctx.beginPath();
      ctx.arc(cx, torsoY + 45, 10, 0, Math.PI * 2);
      ctx.fill();

      // 3 status LEDs
      const ledColors = [col.primary, col.primary, col.primary];
      if (threatLevel === "critical") { ledColors[0] = "#ff3355"; ledColors[1] = "#ffaa00"; }
      if (threatLevel === "warning")  { ledColors[0] = "#ffaa00"; }
      [-20, 0, 20].forEach((ox, i) => {
        const ledAlpha = 0.4 + Math.sin(t * 3 + i) * 0.3;
        ctx.globalAlpha = ledAlpha;
        ctx.fillStyle = ledColors[i];
        ctx.beginPath();
        ctx.arc(cx + ox, torsoY + 85, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      });

      // ── ARMS ─────────────────────────────────────────────────────────────────
      const armSwing = threatLevel === "critical" ? 25 : Math.sin(t * (2 * Math.PI) / 3) * 6;
      [[-1, cx - 60], [1, cx + 60]].forEach(([side, ax]) => {
        ctx.save();
        ctx.translate(ax as number, torsoY + 25);
        ctx.rotate((side as number) * armSwing * Math.PI / 180);
        // Upper arm
        ctx.fillStyle = "#1a2540";
        ctx.beginPath();
        ctx.roundRect((side as number) === -1 ? -26 : 0, 0, 26, 55, 10);
        ctx.fill();
        // Forearm
        ctx.beginPath();
        ctx.roundRect((side as number) === -1 ? -24 : 2, 52, 22, 35, 8);
        ctx.fillStyle = "#111927";
        ctx.fill();
        // Fist
        ctx.fillStyle = "#1a2540";
        ctx.beginPath();
        ctx.arc((side as number) === -1 ? -13 : 13, 92, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = col.primary;
        ctx.globalAlpha = 0.4;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.restore();
      });

      // ── HEAD ─────────────────────────────────────────────────────────────────
      const headY = 60;
      ctx.fillStyle = "#1a2540";
      ctx.beginPath();
      ctx.roundRect(cx - 55, headY, 110, 115, 22);
      ctx.fill();
      ctx.strokeStyle = col.primary;
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(cx - 55, headY, 110, 115, 22);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Visor panel
      ctx.fillStyle = "#080c18";
      ctx.beginPath();
      ctx.roundRect(cx - 42, headY + 14, 84, 70, 14);
      ctx.fill();
      // Visor glow rim
      ctx.strokeStyle = col.primary;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // EYES
      const eyePhase = Math.sin(t * 2 * Math.PI * 0.6) * 0.4 + 0.7;
      if (threatLevel === "safe") {
        // Wide round eyes
        [cx - 20, cx + 20].forEach((ex) => {
          const eyeGrad = ctx.createRadialGradient(ex, headY + 45, 1, ex, headY + 45, 13);
          eyeGrad.addColorStop(0, "#ffffff");
          eyeGrad.addColorStop(0.4, col.eye);
          eyeGrad.addColorStop(1, col.eye + "44");
          ctx.fillStyle = eyeGrad;
          ctx.globalAlpha = eyePhase;
          ctx.beginPath();
          ctx.ellipse(ex, headY + 45, 13, 13, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        });
      } else if (threatLevel === "warning") {
        // Narrowed slit eyes
        [cx - 20, cx + 20].forEach((ex) => {
          ctx.fillStyle = col.eye;
          ctx.globalAlpha = eyePhase;
          ctx.beginPath();
          ctx.ellipse(ex, headY + 45, 13, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        });
      } else {
        // Critical — angry V-shape brows + red eyes
        [cx - 20, cx + 20].forEach((ex, i) => {
          const eyeGrad = ctx.createRadialGradient(ex, headY + 45, 1, ex, headY + 45, 13);
          eyeGrad.addColorStop(0, "#ffffff");
          eyeGrad.addColorStop(0.3, col.eye);
          eyeGrad.addColorStop(1, "transparent");
          ctx.fillStyle = eyeGrad;
          ctx.globalAlpha = eyePhase;
          ctx.beginPath();
          ctx.ellipse(ex, headY + 47, 12, 10, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          // Angry brow
          ctx.strokeStyle = col.primary;
          ctx.lineWidth = 3;
          ctx.lineCap = "round";
          ctx.beginPath();
          if (i === 0) { ctx.moveTo(ex - 12, headY + 33); ctx.lineTo(ex + 4, headY + 38); }
          else         { ctx.moveTo(ex + 12, headY + 33); ctx.lineTo(ex - 4, headY + 38); }
          ctx.stroke();
        });
      }

      // MOUTH
      ctx.strokeStyle = col.primary;
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      if (threatLevel === "safe") {
        // Smile
        ctx.arc(cx, headY + 65, 16, 0.15 * Math.PI, 0.85 * Math.PI);
      } else if (threatLevel === "warning") {
        // Flat line
        ctx.moveTo(cx - 16, headY + 74); ctx.lineTo(cx + 16, headY + 74);
      } else {
        // Jagged frown
        ctx.moveTo(cx - 16, headY + 78);
        ctx.lineTo(cx - 8,  headY + 72);
        ctx.lineTo(cx,      headY + 78);
        ctx.lineTo(cx + 8,  headY + 72);
        ctx.lineTo(cx + 16, headY + 78);
      }
      ctx.stroke();

      // Scanline sweep on visor
      const scanY = ((t * 0.5) % 1) * 70;
      const scanGrad = ctx.createLinearGradient(0, headY + 14 + scanY - 8, 0, headY + 14 + scanY + 8);
      scanGrad.addColorStop(0, "transparent");
      scanGrad.addColorStop(0.5, "rgba(255,255,255,0.06)");
      scanGrad.addColorStop(1, "transparent");
      ctx.fillStyle = scanGrad;
      ctx.fillRect(cx - 42, headY + 14 + scanY - 8, 84, 16);

      // ── ANTENNA ─────────────────────────────────────────────────────────────
      ctx.strokeStyle = "#2a3654";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx, headY);
      ctx.lineTo(cx, headY - 28);
      ctx.stroke();

      const orbPhase = threatLevel === "critical"
        ? (Math.sin(t * 10 * Math.PI) > 0 ? 1 : 0.1)
        : Math.sin(t * 2 * Math.PI * 0.5) * 0.4 + 0.6;

      const orbGrad = ctx.createRadialGradient(cx, headY - 34, 1, cx, headY - 34, 10);
      orbGrad.addColorStop(0, "#ffffff");
      orbGrad.addColorStop(0.3, col.primary);
      orbGrad.addColorStop(1, "transparent");
      ctx.globalAlpha = orbPhase;
      ctx.fillStyle = orbGrad;
      ctx.beginPath();
      ctx.arc(cx, headY - 34, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Critical "!" badge
      if (threatLevel === "critical") {
        const badgePulse = Math.sin(t * 4 * Math.PI) * 0.3 + 0.7;
        ctx.globalAlpha = badgePulse;
        ctx.fillStyle = "#ff3355";
        ctx.beginPath();
        ctx.arc(cx + 20, headY - 50, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 16px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("!", cx + 20, headY - 44);
        ctx.globalAlpha = 1;
      }

      // Scanning animation overlay
      if (s.scanning) {
        s.scanTimer += 0.016;
        const scanProgress = s.scanTimer / 1.5;
        if (scanProgress > 1) { s.scanning = false; s.scanTimer = 0; }
        else {
          const sweepY = scanProgress * height;
          ctx.fillStyle = `rgba(0,255,200,${0.08 * (1 - scanProgress)})`;
          ctx.fillRect(0, sweepY - 20, width, 40);
          ctx.strokeStyle = "rgba(0,255,200,0.4)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, sweepY); ctx.lineTo(width, sweepY);
          ctx.stroke();
        }
      }

      ctx.restore();

      rafRef.current = requestAnimationFrame(draw);
    }

    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, [width, height, threatLevel]);

  const handleClick = () => {
    if (threatLevel === "critical") {
      stateRef.current.scanning = true;
      stateRef.current.scanTimer = 0;
    }
  };

  const handleMouseEnter = (e: React.MouseEvent<HTMLCanvasElement>) => {
    (e.currentTarget as HTMLCanvasElement).title = "CacheGuard Guardian v2 — Online";
  };

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      style={{ width, height, cursor: threatLevel === "critical" ? "pointer" : "default", display: "block" }}
      onClick={handleClick}
      onMouseEnter={handleMouseEnter}
    />
  );
}
