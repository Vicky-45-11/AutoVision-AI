"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import type { ModelSummary } from "@/types/api";
import { cn, pct } from "@/lib/utils";

type Priority = "accuracy" | "speed" | "size";
type Row = { m: ModelSummary; acc: number; ms: number; mb: number };

/**
 * Pick a model from a latency and size budget. Every number comes from the
 * evaluation run stored with each model (/api/models); nothing is estimated.
 */
export function ModelTuner({ models }: { models: ModelSummary[] }) {
  const rows: Row[] = models
    .filter((m) => m.available && m.metrics)
    .map((m) => ({ m, acc: m.metrics!.test_accuracy, ms: m.metrics!.latency.median_ms, mb: m.metrics!.model_size_mb }));
  const maxMs = Math.ceil(Math.max(...rows.map((r) => r.ms), 50) / 10) * 10 + 10;
  const maxMb = Math.ceil(Math.max(...rows.map((r) => r.mb), 20) / 10) * 10 + 10;
  const [ms, setMs] = useState<number | null>(null);
  const [mb, setMb] = useState<number | null>(null);
  const [priority, setPriority] = useState<Priority>("accuracy");
  const budgetMs = ms ?? maxMs;
  const budgetMb = mb ?? maxMb;

  if (!rows.length) return <p className="text-sm text-steel-400">No evaluated models are installed, so there is nothing to tune.</p>;

  const fits = (r: Row) => r.ms <= budgetMs && r.mb <= budgetMb;
  const score = (r: Row) => (priority === "accuracy" ? -r.acc : priority === "speed" ? r.ms : r.mb);
  const pick = rows.filter(fits).sort((a, b) => score(a) - score(b) || b.acc - a.acc)[0];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="min-w-0 space-y-6">
        <Slider label="Latency budget" unit="ms" min={5} max={maxMs} value={budgetMs} onChange={setMs} hint="median, single image, 4-vCPU CPU" />
        <Slider label="Size budget" unit="MB" min={4} max={maxMb} value={budgetMb} onChange={setMb} hint="weights on disk" />
        <div>
          <p className="label mb-2">Optimise for</p>
          <div role="radiogroup" aria-label="Optimise for" className="grid grid-cols-3 gap-2">
            {(["accuracy", "speed", "size"] as Priority[]).map((p) => (
              <button
                key={p}
                role="radio"
                aria-checked={priority === p}
                onClick={() => setPriority(p)}
                className={cn("border px-3 py-2 text-sm capitalize transition-colors", priority === p ? "av-card-on border-gold/60 bg-gold/[0.06] text-paper" : "border-white/10 text-steel-400 hover:border-gold/40")}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="min-w-0 space-y-4">
        {pick ? (
          <div className="relative overflow-hidden rounded-[14px] border border-gold/40 bg-gradient-to-br from-gold/[0.09] to-transparent p-5">
            <p className="label text-gold-soft/80">Recommended</p>
            <p className="mt-1 text-2xl font-medium">
              <span className="av-platinum">{pick.m.display_name}</span>
            </p>
            <dl className="mt-4 grid grid-cols-3 gap-3 font-mono text-sm">
              <Spec k="Test acc." v={pct(pick.acc)} />
              <Spec k="Latency" v={`${pick.ms.toFixed(1)} ms`} />
              <Spec k="Size" v={`${pick.mb.toFixed(1)} MB`} />
            </dl>
            <Link href={`/studio?model=${encodeURIComponent(pick.m.id)}`} className="av-cta mt-5 inline-flex h-11 items-center gap-2 px-5 text-sm font-medium">
              Use it in the Studio <ArrowRight className="size-4" />
            </Link>
          </div>
        ) : (
          <div className="rounded-[14px] border border-amber/40 bg-amber/[0.06] p-5 text-sm text-steel-300">
            No trained model fits this budget. Raise the latency or size limit.
          </div>
        )}
        <ul className="divide-y divide-white/5 rounded-[14px] border border-white/10">
          {rows
            .slice()
            .sort((a, b) => b.acc - a.acc)
            .map((r) => {
              const ok = fits(r);
              return (
                <li key={r.m.id} className={cn("flex items-center gap-3 px-4 py-2.5 text-sm", !ok && "opacity-50")}>
                  {ok ? <Check className="size-4 text-ok" aria-label="fits" /> : <X className="size-4 text-bad" aria-label="over budget" />}
                  <span className="min-w-0 flex-1 truncate">{r.m.display_name}</span>
                  <span className="font-mono text-xs text-steel-400">
                    {pct(r.acc)} · {r.ms.toFixed(0)} ms · {r.mb.toFixed(0)} MB
                  </span>
                </li>
              );
            })}
        </ul>
      </div>
    </div>
  );
}

function Slider({ label, unit, min, max, value, onChange, hint }: { label: string; unit: string; min: number; max: number; value: number; onChange: (n: number) => void; hint: string }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between">
        <span className="label">{label}</span>
        <span className="font-mono text-lg text-paper">
          {value} <span className="text-xs text-steel-400">{unit}</span>
        </span>
      </span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(+e.target.value)} className="av-range mt-2 w-full" aria-label={label} />
      <span className="text-xs text-steel-500">{hint}</span>
    </label>
  );
}

function Spec({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-widest text-steel-400">{k}</dt>
      <dd className="mt-0.5 text-paper">{v}</dd>
    </div>
  );
}
