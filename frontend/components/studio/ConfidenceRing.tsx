"use client";
import { cn } from "@/lib/utils";

/* Top-1 probability on a speedometer face (0–100). The needle angle is the probability the
   model returned; the amber arc marks the zone below the API's uncertainty threshold. */
export function ConfidenceRing({ value, warn, threshold = 0.55, size = 168 }: { value: number; warn?: boolean; threshold?: number; size?: number }) {
  const cx = size / 2, cy = size / 2, r = size / 2 - 12;
  const a0 = Math.PI * 0.75, span = Math.PI * 1.5;
  const ang = (v: number) => a0 + span * v;
  const pt = (v: number, rr: number) => [cx + Math.cos(ang(v)) * rr, cy + Math.sin(ang(v)) * rr];
  const arc = (v0: number, v1: number, rr: number) => {
    const [x0, y0] = pt(v0, rr), [x1, y1] = pt(v1, rr);
    return `M${x0} ${y0} A${rr} ${rr} 0 ${span * (v1 - v0) > Math.PI ? 1 : 0} 1 ${x1} ${y1}`;
  };
  const col = warn ? "var(--color-amber)" : "var(--color-signal)";
  const deg = (ang(Math.min(1, Math.max(0, value))) * 180) / Math.PI;
  return (
    <div className="relative shrink-0" style={{ width: size }} role="img" aria-label={`Confidence ${(value * 100).toFixed(1)} percent`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <defs>
          <radialGradient id="av-face" cx="50%" cy="40%" r="60%">
            <stop offset="0" stopColor="#1b1f23" />
            <stop offset="1" stopColor="#08090a" />
          </radialGradient>
          <linearGradient id="av-bezel" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8a939c" />
            <stop offset=".45" stopColor="#1b1f23" />
            <stop offset=".7" stopColor="#5d666f" />
            <stop offset="1" stopColor="#14171a" />
          </linearGradient>
        </defs>
        <circle cx={cx} cy={cy} r={r + 9} fill="url(#av-face)" stroke="url(#av-bezel)" strokeWidth="3.5" />
        <path d={arc(0, threshold, r - 2)} fill="none" stroke="rgb(255 138 61 / .55)" strokeWidth="3" />
        <path d={arc(threshold, 1, r - 2)} fill="none" stroke="#262b30" strokeWidth="3" />
        <path d={arc(0, Math.max(0.001, value), r - 2)} fill="none" stroke={col} strokeWidth="3" style={{ filter: `drop-shadow(0 0 4px ${col})` }} className="av-ring" />
        {Array.from({ length: 51 }, (_, i) => {
          const v = i / 50, major = i % 5 === 0;
          const [x0, y0] = pt(v, r - (major ? 14 : 9)), [x1, y1] = pt(v, r - 5);
          return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke={v <= value ? "#e8ebee" : "#4a525a"} strokeWidth={major ? 1.6 : 0.8} />;
        })}
        {[0, 20, 40, 60, 80, 100].map((n) => {
          const [x, y] = pt(n / 100, r - 26);
          return (
            <text key={n} x={x} y={y} fill="#aab2bb" fontSize="9.5" textAnchor="middle" dominantBaseline="middle" fontFamily="var(--font-mono)">
              {n}
            </text>
          );
        })}
        <g className="av-needle" style={{ transform: `rotate(${deg}deg)`, transformOrigin: `${cx}px ${cy}px` }}>
          <path d={`M${cx - 10} ${cy - 2.2} L${cx + r - 10} ${cy - 0.8} L${cx + r - 6} ${cy} L${cx + r - 10} ${cy + 0.8} L${cx - 10} ${cy + 2.2} Z`} fill={col} style={{ filter: `drop-shadow(0 0 5px ${col})` }} />
        </g>
        <circle cx={cx} cy={cy} r="9" fill="#15181b" stroke="#5d666f" />
        <circle cx={cx} cy={cy} r="3" fill={col} />
      </svg>
      <div className="-mt-3 flex flex-col items-center">
        <span className={cn("font-mono text-xl tabular-nums", warn ? "text-amber" : "text-signal")}>{(value * 100).toFixed(1)}%</span>
        <span className="label">Confidence</span>
      </div>
    </div>
  );
}
