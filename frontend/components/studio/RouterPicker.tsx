"use client";
import { cn, pct } from "@/lib/utils";
import type { RouterInfo, RouterMode } from "@/types/api";

/* Smart Model Router picker. Every accuracy and latency shown here was measured by
   ml/evaluation/calibrate.py: thresholds fitted on the validation split, results on the test split. */
const MODES: { id: RouterMode; label: string; hint: string }[] = [
  { id: "auto", label: "Auto", hint: "Balanced: fast model, escalates when unsure" },
  { id: "fast", label: "Fast", hint: "Lightest model, escalates when unsure" },
  { id: "accurate", label: "Max accuracy", hint: "Always the ensemble" },
  { id: "research", label: "Research", hint: "Every model, with agreement" },
  { id: "manual", label: "Manual", hint: "Pick one model yourself" },
];

export function RouterPicker({ info, value, onChange, names }: { info?: RouterInfo; value: RouterMode; onChange: (m: RouterMode) => void; names: Record<string, string> }) {
  const ready = info?.available;
  const name = (id: string) => names[id] ?? id;
  let detail: React.ReactNode = null;
  if (info && !info.available) detail = <>Routing data is unavailable on this server ({info.detail}). Auto and Fast fall back to the default model.</>;
  else if (ready && (value === "auto" || value === "balanced" || value === "fast")) {
    const [first, second] = info.mode_policies[value] ?? [];
    const p = info.policies.find((x) => x.first === first && x.escalate_to === second);
    if (p)
      detail = (
        <>
          Runs <b className="text-paper">{name(first)}</b> first and escalates to <b className="text-paper">{name(second)}</b> when its calibrated confidence is under{" "}
          <span className="font-mono">{pct(p.threshold, 0)}</span>. On the {info.test_images}-image test split: <span className="font-mono text-signal">{pct(p.test_accuracy)}</span> accuracy,{" "}
          <span className="font-mono">{pct(p.test_escalation_rate)}</span> escalated, about <span className="font-mono">{p.expected_latency_ms.toFixed(0)} ms</span> per image on CPU
          (vs {pct(p.baseline_second.test_accuracy)} at {p.baseline_second.latency_ms.toFixed(0)} ms for {name(second)} alone).
        </>
      );
  } else if (ready && value === "accurate") {
    const m = info.models.ensemble;
    if (m) detail = <>Always runs the ensemble: <span className="font-mono text-signal">{pct(m.test_accuracy_recomputed)}</span> test accuracy, about <span className="font-mono">{m.latency_ms.toFixed(0)} ms</span> per image on CPU.</>;
  } else if (value === "research") detail = <>Runs all four trained models and the ensemble, then shows how many of them agree. Slowest mode; for studying the models.</>;
  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label="Model routing" className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={value === m.id}
            title={m.hint}
            data-testid={`mode-${m.id}`}
            onClick={() => onChange(m.id)}
            className={cn("border px-2 py-2 text-left text-xs transition-colors", value === m.id ? "border-gold/60 bg-gold/[0.06] text-paper" : "border-ink-700 text-steel-300 hover:border-steel-500")}
          >
            <span className="block font-medium">{m.label}</span>
            <span className="mt-0.5 block text-[10px] leading-tight text-steel-500">{m.hint}</span>
          </button>
        ))}
      </div>
      {detail && <p className="text-xs leading-relaxed text-steel-400" data-testid="router-detail">{detail}</p>}
    </div>
  );
}
