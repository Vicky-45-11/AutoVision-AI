"use client";
import { Check } from "lucide-react";
import { cn, pct } from "@/lib/utils";
import type { ModelSummary } from "@/types/api";

/* Model picker as instrument cards. Every number is from the model's evaluation on the
   919-image held-out test split (metrics.json), served by /api/models. */
export function ModelCards({ models, value, onChange }: { models: ModelSummary[]; value: string; onChange: (v: string) => void }) {
  const best = Math.max(...models.map((m) => m.metrics?.test_accuracy ?? 0));
  return (
    <div role="radiogroup" aria-label="Model" className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-3">
      {models.map((m) => {
        const on = m.id === value;
        const acc = m.metrics?.test_accuracy;
        return (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={!m.available}
            onClick={() => onChange(m.id)}
            className={cn(
              "group relative overflow-hidden border p-3 text-left transition-all duration-200",
              on ? "av-card-on border-signal/70 bg-signal/[0.06]" : "border-ink-700 bg-ink-950/40 hover:-translate-y-0.5 hover:border-steel-500",
              !m.available && "cursor-not-allowed opacity-40",
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-sm leading-tight text-paper">{m.display_name}</span>
              {on ? <Check className="h-4 w-4 shrink-0 text-signal" /> : m.is_default && <span className="font-mono text-[9px] uppercase tracking-wider text-steel-500">default</span>}
            </div>
            {m.available && m.metrics ? (
              <>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className={cn("font-mono text-lg tabular-nums", on ? "text-signal" : "text-steel-100")}>{pct(acc!)}</span>
                  {acc === best && <span className="font-mono text-[9px] uppercase tracking-wider text-ok">best</span>}
                </div>
                <div className="mt-1 h-1 bg-ink-800">
                  <div className={cn("h-1 transition-all duration-500", on ? "bg-signal" : "bg-steel-500")} style={{ width: `${(acc! * 100).toFixed(1)}%` }} />
                </div>
                <div className="mt-2 flex justify-between font-mono text-[10px] text-steel-500">
                  <span>{m.image_size}px</span>
                  <span>{m.metrics.model_size_mb.toFixed(0)} MB</span>
                  <span>{m.metrics.latency.median_ms.toFixed(0)} ms</span>
                </div>
              </>
            ) : (
              <p className="mt-3 text-xs text-steel-500">{m.available ? "No evaluation metrics" : "Not trained"}</p>
            )}
          </button>
        );
      })}
    </div>
  );
}
