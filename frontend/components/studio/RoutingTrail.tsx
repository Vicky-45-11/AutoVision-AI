"use client";
import { ArrowRight, Check, GitBranch } from "lucide-react";
import { pct } from "@/lib/utils";
import type { Routing } from "@/types/api";

/* What the Smart Model Router actually did for this image: each model it ran, its calibrated confidence and timing. */
export function RoutingTrail({ routing, labelOf }: { routing: Routing; labelOf: (id: string) => string }) {
  if (routing.mode === "manual") return null;
  return (
    <div className="border-t border-ink-700 pt-4" data-testid="routing-trail">
      <p className="label mb-2 flex items-center gap-1.5"><GitBranch className="h-3.5 w-3.5" /> Model routing · {routing.mode === "accurate" ? "max accuracy" : routing.mode}</p>
      <ol className="flex flex-wrap items-center gap-2 text-xs">
        {routing.steps.map((s, i) => (
          <li key={`${s.model_id}-${i}`} className="flex items-center gap-2">
            {i > 0 && routing.mode !== "research" && <ArrowRight className="h-3.5 w-3.5 text-steel-500" aria-hidden />}
            <span className={s.action === "final" ? "border border-signal/50 px-2 py-1 text-paper" : "border border-ink-700 px-2 py-1 text-steel-300"}>
              {s.action === "final" && <Check className="mr-1 inline h-3 w-3 text-signal" aria-hidden />}
              {s.model_name}: {labelOf(s.class_id)} <span className="font-mono">{pct(s.confidence)}</span>
              <span className="ml-1 font-mono text-[10px] text-steel-500">{s.inference_ms.toFixed(0)} ms</span>
              {s.action === "escalated" && <span className="ml-1 text-amber">escalated</span>}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs leading-relaxed text-steel-400">{routing.reason}</p>
    </div>
  );
}
