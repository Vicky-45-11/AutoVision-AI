"use client";
import { AlertTriangle } from "lucide-react";
import type { CompareResponse } from "@/types/api";
import { cn, ms, pct } from "@/lib/utils";

export function CompareTable({ data }: { data: CompareResponse }) {
  const labels = new Set(data.results.map((r) => r.predicted_class));
  const agree = labels.size === 1;
  return (
    <div className="space-y-3">
      <p className={cn("text-sm", agree ? "text-ok" : "text-amber")}>
        {agree ? `All ${data.results.length} models agree.` : `Models disagree: ${labels.size} different top predictions.`}
      </p>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {data.results.map((r) => (
          <div key={r.model_id} className="ticks border border-ink-700 bg-ink-900/60">
            {r.gradcam && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.gradcam.overlay_png} alt={`Grad-CAM from ${r.model_name}`} className="aspect-square w-full border-b border-ink-700 object-contain" />
            )}
            <div className="space-y-2 p-3">
              <p className="label">{r.model_name}</p>
              <p className="font-medium">{r.predicted_label}</p>
              <p className="font-mono text-sm text-signal">{pct(r.confidence)}</p>
              {r.low_confidence && (
                <p className="flex items-start gap-1.5 text-xs text-amber">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> Uncertain
                </p>
              )}
              <ul className="space-y-0.5 font-mono text-[11px] text-steel-400">
                {r.top_predictions.slice(1, 3).map((t) => (
                  <li key={t.class_id} className="flex justify-between gap-2">
                    <span className="truncate">{t.label}</span>
                    <span>{pct(t.probability)}</span>
                  </li>
                ))}
              </ul>
              <p className="border-t border-ink-700 pt-2 font-mono text-[11px] text-steel-500">inference {ms(r.timings.inference_ms)}</p>
            </div>
          </div>
        ))}
      </div>
      {data.unavailable_models.length > 0 && <p className="text-xs text-steel-500">Not available (not trained yet): {data.unavailable_models.join(", ")}</p>}
    </div>
  );
}
