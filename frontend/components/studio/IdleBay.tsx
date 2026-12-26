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
          <svg viewBox="0 0 300 300" className="absolute inset-0 h-full w-full" aria-hidden>
            <defs>
              <linearGradient id="av-sweep-g" x1="0" x2="1">
                <stop offset="0" stopColor="rgb(79 216 232)" stopOpacity="0" />
                <stop offset="1" stopColor="rgb(79 216 232)" stopOpacity=".35" />
              </linearGradient>
            </defs>
            {[140, 105, 70, 35].map((r) => (
              <circle key={r} cx="150" cy="150" r={r} fill="none" stroke="#262b30" strokeWidth="1" />
            ))}
            <circle cx="150" cy="150" r="140" fill="none" stroke="#353b42" strokeWidth="1" strokeDasharray="1 7" className="av-spin-slow" style={{ transformOrigin: "150px 150px" }} />
            <path d="M150 10 V290 M10 150 H290" stroke="#1b1f23" />
            <g className="av-spin" style={{ transformOrigin: "150px 150px" }}>
              <path d="M150 150 L150 10 A140 140 0 0 1 249 51 Z" fill="url(#av-sweep-g)" />
            </g>
            {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => (
              <path key={`${sx}${sy}`} d={`M${150 + sx * 62} ${150 + sy * 40} V${150 + sy * 62} H${150 + sx * 40}`} fill="none" stroke="var(--color-signal)" strokeWidth="2" />
            ))}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="label">Selected model</span>
            <span className="display mt-1 max-w-[180px] text-xl leading-tight text-paper">{model?.display_name ?? "—"}</span>
            {model?.image_size && <span className="mt-1 font-mono text-[11px] text-steel-400">{model.image_size} × {model.image_size} input · 50 classes</span>}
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
