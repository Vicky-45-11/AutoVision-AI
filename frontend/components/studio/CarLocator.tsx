"use client";
import { SYSTEM_COLOURS } from "@/components/layout/PartsTicker";

/* Side view of a generic car with the predicted part's vehicle system lit up. The system comes
   from the component reference for the predicted class, not from the image. */
const ZONES: Record<string, { label: string; shapes: React.ReactNode }> = {
  engine: { label: "Engine bay", shapes: <rect x="40" y="58" width="92" height="38" rx="6" /> },
  electrical: { label: "Engine bay & dash", shapes: <><rect x="48" y="60" width="70" height="30" rx="6" /><rect x="168" y="62" width="26" height="22" rx="4" /></> },
  cooling: { label: "Front of the engine bay", shapes: <rect x="22" y="62" width="38" height="36" rx="6" /> },
  braking: { label: "At each wheel", shapes: <><circle cx="88" cy="118" r="20" /><circle cx="300" cy="118" r="20" /></> },
  suspension: { label: "Wheel corners & steering", shapes: <><circle cx="88" cy="112" r="26" /><circle cx="300" cy="112" r="26" /></> },
  transmission: { label: "Under the cabin", shapes: <rect x="120" y="100" width="130" height="18" rx="5" /> },
  fuel_exhaust: { label: "Underbody & rear", shapes: <><rect x="200" y="104" width="160" height="12" rx="5" /><rect x="320" y="70" width="34" height="26" rx="5" /></> },
  exterior: { label: "Body exterior", shapes: <path d="M14 98 L26 64 Q70 54 120 52 L162 24 Q220 14 268 26 L316 54 Q356 60 372 76 L376 100 Z" fill="none" strokeWidth="5" /> },
  interior: { label: "Cabin", shapes: <path d="M150 54 L172 30 Q220 22 262 32 L298 56 Z" /> },
};

export function CarLocator({ system, systemLabel }: { system?: string; systemLabel?: string }) {
  const z = system ? ZONES[system] : undefined;
  const col = (system && SYSTEM_COLOURS[system]) || "#4fd8e8";
  return (
    <figure className="border border-ink-700 bg-ink-950/50 p-3">
      <svg viewBox="0 0 390 150" className="mx-auto w-full max-w-[420px]" aria-hidden>
        <defs>
          <filter id="av-glow"><feGaussianBlur stdDeviation="4" /></filter>
        </defs>
        <path d="M0 140 H390" stroke="#262b30" strokeDasharray="6 6" />
        <path d="M14 98 L26 64 Q70 54 120 52 L162 24 Q220 14 268 26 L316 54 Q356 60 372 76 L376 100 L362 112 H322 A22 22 0 0 0 278 112 H110 A22 22 0 0 0 66 112 H22 Z" fill="#111417" stroke="#5d666f" strokeWidth="1.5" />
        <path d="M168 30 Q220 22 262 32 L292 54 H150 Z" fill="#0b0d0f" stroke="#353b42" />
        <path d="M214 26 V54" stroke="#353b42" />
        {[88, 300].map((x) => (
          <g key={x}>
            <circle cx={x} cy="118" r="20" fill="#08090a" stroke="#6b747e" strokeWidth="2" />
            <circle cx={x} cy="118" r="9" fill="#15181b" stroke="#5d666f" />
          </g>
        ))}
        <path d="M24 70 h14" stroke="#ffe2b8" strokeWidth="3" strokeLinecap="round" />
        <path d="M364 72 h8" stroke="#ff5d5d" strokeWidth="3" strokeLinecap="round" />
        {z && (
          <g fill={col} stroke={col} opacity=".9">
            <g filter="url(#av-glow)" opacity=".8">{z.shapes}</g>
            <g fillOpacity=".35" strokeWidth="1.5" className="av-led">{z.shapes}</g>
          </g>
        )}
      </svg>
      <figcaption className="mt-2 flex items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.14em]">
        <span className="flex items-center gap-2 text-steel-300">
          <span className="h-2 w-2 rotate-45" style={{ background: col }} />
          {systemLabel ?? "Vehicle system"}
        </span>
        <span className="text-steel-500">{z?.label ?? "Location not mapped"}</span>
      </figcaption>
    </figure>
  );
}
