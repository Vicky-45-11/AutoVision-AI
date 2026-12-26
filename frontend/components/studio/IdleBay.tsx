"use client";
import { cn, pct } from "@/lib/utils";
import type { ModelSummary } from "@/types/api";

/* What the results column shows before the first analysis: the selected model's measured
   test-split metrics as gauges, and what happens when you press Analyse. The reticle is
   decoration and shows no prediction. */
export function IdleBay({ model, hasImage }: { model?: ModelSummary; hasImage: boolean }) {
  const m = model?.metrics;
  const gauges: [string, number | undefined, string][] = [
    ["Top-1 accuracy", m?.test_accuracy, "of 919 test photos"],
    ["Top-5 accuracy", m?.top5_accuracy, "right part in the top 5"],
    ["Macro F1", m?.macro_f1, "averaged over 50 classes"],
  ];
  return (
    <section className="ticks relative overflow-hidden border border-ink-700 bg-ink-900/70">
      <div className="av-bay-glow pointer-events-none absolute inset-0" aria-hidden />
      <header className="relative flex items-center justify-between border-b border-ink-700 px-4 py-2.5">
        <h2 className="label">Inspection bay</h2>
        <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-steel-400">
          <span className={cn("h-1.5 w-1.5", hasImage ? "animate-pulse bg-signal" : "bg-steel-500")} />
          {hasImage ? "Image loaded · ready" : "Awaiting image"}
        </span>
      </header>

      <div className="relative grid place-items-center px-6 pb-4 pt-8">
        <div className="relative aspect-square w-full max-w-[300px]">
          <BrakeRotor />
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="rounded-sm bg-ink-950/80 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-steel-400">Selected model</span>
            <span className="display mt-1 max-w-[200px] bg-ink-950/80 px-2 text-xl leading-tight text-paper">{model?.display_name ?? "—"}</span>
            {model?.image_size && <span className="mt-1 bg-ink-950/80 px-2 font-mono text-[11px] text-steel-400">{model.image_size} × {model.image_size} input · 50 classes</span>}
          </div>
        </div>
      </div>

      <div className="relative grid grid-cols-3 gap-px border-t border-ink-700 bg-ink-700">
        {gauges.map(([label, v, hint]) => (
          <div key={label} className="bg-ink-900 p-4">
            <p className="label">{label}</p>
            <p className="mt-1 font-mono text-xl tabular-nums text-steel-100">{v === undefined ? "—" : pct(v)}</p>
            <div className="mt-2 h-0.5 bg-ink-800">
              <div className="h-0.5 bg-signal transition-all duration-700" style={{ width: `${((v ?? 0) * 100).toFixed(1)}%` }} />
            </div>
            <p className="mt-1.5 text-[11px] text-steel-500">{hint}</p>
          </div>
        ))}
      </div>

      <ol className="relative grid gap-px border-t border-ink-700 bg-ink-700 sm:grid-cols-3">
        {[
          ["01", "Classify", "Softmax over every trained class, with an uncertainty flag"],
          ["02", "Explain", "Grad-CAM heat map of the regions that drove the result"],
          ["03", "Cross-check", "Nearest training photos and a run on every model"],
        ].map(([n, t, d]) => (
          <li key={n} className="bg-ink-900 p-4">
            <span className="font-mono text-[11px] text-signal">{n}</span>
            <p className="mt-1 text-sm text-paper">{t}</p>
            <p className="mt-1 text-xs text-steel-500">{d}</p>
          </li>
        ))}
      </ol>
      <p className="relative border-t border-ink-700 px-4 py-3 text-xs text-steel-500">
        {hasImage ? "Press Analyse component, or Ctrl/⌘ + Enter." : "Drop a photo, paste one, use the camera, or pick a held-out sample."} Metrics are from the held-out test split.
      </p>
    </section>
  );
}

/* Decorative drilled brake rotor with a caliper; it spins slowly and shows no prediction. */
function BrakeRotor() {
  const holes = [];
  for (let ring = 0; ring < 3; ring++)
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2 + ring * 0.12, r = 92 + ring * 14;
      holes.push(<circle key={`${ring}-${k}`} cx={150 + Math.cos(a) * r} cy={150 + Math.sin(a) * r} r="3.4" fill="#07080a" />);
    }
  const lugs = Array.from({ length: 5 }, (_, k) => {
    const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
    return <circle key={k} cx={150 + Math.cos(a) * 40} cy={150 + Math.sin(a) * 40} r="7" fill="#07080a" stroke="var(--color-signal)" strokeWidth="1.4" />;
  });
  return (
    <svg viewBox="0 0 300 300" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <radialGradient id="av-disc" cx="50%" cy="45%" r="55%">
          <stop offset="0" stopColor="#2a3036" />
          <stop offset=".7" stopColor="#15191d" />
          <stop offset="1" stopColor="#0b0d0f" />
        </radialGradient>
        <linearGradient id="av-caliper" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#ff6b5a" />
          <stop offset="1" stopColor="#a3241a" />
        </linearGradient>
      </defs>
      <g className="av-spin-rotor" style={{ transformOrigin: "150px 150px" }}>
        <circle cx="150" cy="150" r="138" fill="url(#av-disc)" stroke="#6b747e" strokeWidth="2" />
        {[100, 112, 124].map((r) => (
          <circle key={r} cx="150" cy="150" r={r} fill="none" stroke="#262b30" />
        ))}
        {holes}
        <circle cx="150" cy="150" r="62" fill="#111417" stroke="#5d666f" strokeWidth="1.5" />
        <circle cx="150" cy="150" r="22" fill="#07080a" stroke="#9aa3ad" strokeWidth="1.5" />
        {lugs}
      </g>
      <g transform="rotate(-38 150 150)">
        <path d="M128 4 h44 a10 10 0 0 1 10 10 v38 a10 10 0 0 1 -10 10 h-44 a10 10 0 0 1 -10 -10 v-38 a10 10 0 0 1 10 -10 z" fill="url(#av-caliper)" stroke="#3a0d09" />
        <text x="150" y="38" fill="#fff" fontSize="10" fontWeight="700" textAnchor="middle" fontFamily="var(--font-sans)" letterSpacing="1.5">AV</text>
      </g>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => (
        <path key={`${sx}${sy}`} d={`M${150 + sx * 148} ${150 + sy * 120} V${150 + sy * 148} H${150 + sx * 120}`} fill="none" stroke="var(--color-signal)" strokeWidth="2" />
      ))}
    </svg>
  );
}
