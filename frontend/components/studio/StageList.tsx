"use client";
import { Check, Circle, Loader2, X } from "lucide-react";
import { cn, ms } from "@/lib/utils";

export type StageKey = "upload" | "validate" | "preprocess" | "inference" | "explain" | "results";
export type StageState = { status: "pending" | "active" | "done" | "error" | "skipped"; detail?: string };

export const STAGE_LABELS: Record<StageKey, string> = {
  upload: "Uploading image",
  validate: "Validating image",
  preprocess: "Preprocessing",
  inference: "Running inference",
  explain: "Generating explainability map",
  results: "Preparing results",
};

export function StageList({ stages }: { stages: Record<StageKey, StageState> }) {
  return (
    <ol className="space-y-1.5" aria-live="polite">
      {(Object.keys(STAGE_LABELS) as StageKey[]).map((k) => {
        const s = stages[k];
        return (
          <li key={k} className={cn("flex items-center gap-3 text-sm", s.status === "pending" || s.status === "skipped" ? "text-steel-500" : "text-steel-200")}>
            <span className="flex h-4 w-4 items-center justify-center">
              {s.status === "done" && <Check className="h-4 w-4 text-ok" />}
              {s.status === "active" && <Loader2 className="h-4 w-4 animate-spin text-signal" />}
              {s.status === "error" && <X className="h-4 w-4 text-bad" />}
              {(s.status === "pending" || s.status === "skipped") && <Circle className="h-2 w-2" />}
            </span>
            <span className="flex-1">{STAGE_LABELS[k]}{s.status === "skipped" ? " (off)" : ""}</span>
            {s.detail && <span className="font-mono text-xs text-steel-400">{s.detail}</span>}
          </li>
        );
      })}
    </ol>
  );
}

export const initialStages = (): Record<StageKey, StageState> => ({
  upload: { status: "pending" },
  validate: { status: "pending" },
  preprocess: { status: "pending" },
  inference: { status: "pending" },
  explain: { status: "pending" },
  results: { status: "pending" },
});

export { ms };
