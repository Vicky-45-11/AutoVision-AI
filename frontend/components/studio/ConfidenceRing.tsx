"use client";
import { cn } from "@/lib/utils";

/* Top-1 probability as a ring gauge. The arc length is the probability the model returned. */
export function ConfidenceRing({ value, warn, size = 132 }: { value: number; warn?: boolean; size?: number }) {
  const r = size / 2 - 9, c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1b1f23" strokeWidth="7" />
        <circle cx={size / 2} cy={size / 2} r={r + 6} fill="none" stroke="#262b30" strokeWidth="1" strokeDasharray="2 5" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={warn ? "var(--color-amber)" : "var(--color-signal)"}
          strokeWidth="7"
          strokeLinecap="butt"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - value)}
          className="av-ring"
          style={{ filter: `drop-shadow(0 0 6px ${warn ? "rgb(255 138 61 / .55)" : "rgb(79 216 232 / .55)"})` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={cn("font-mono text-2xl tabular-nums", warn ? "text-amber" : "text-signal")}>{(value * 100).toFixed(1)}%</span>
        <span className="label mt-0.5">Confidence</span>
      </div>
    </div>
  );
}
