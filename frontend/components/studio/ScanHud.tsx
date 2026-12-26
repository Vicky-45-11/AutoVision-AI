"use client";
import { useEffect, useState } from "react";
import { STAGE_LABELS, type StageKey, type StageState } from "./StageList";

/* Overlay on the input photo while a real request is in flight. The stage name comes from the
   server's stream events and the clock is wall time since Analyse was pressed; it disappears
   the moment the response arrives. Nothing here is delayed or invented. */
export function ScanHud({ stages, startedAt, model }: { stages: Record<StageKey, StageState>; startedAt: number; model: string }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      setNow(performance.now());
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const keys = Object.keys(STAGE_LABELS) as StageKey[];
  const active = keys.find((k) => stages[k].status === "active");
  const done = keys.filter((k) => stages[k].status === "done" || stages[k].status === "skipped").length;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className="absolute inset-0 bg-ink-950/25" />
      <div className="av-sweep absolute inset-x-0 h-24" />
      {(["left-3 top-3 border-l-2 border-t-2", "right-3 top-3 border-r-2 border-t-2", "bottom-3 left-3 border-b-2 border-l-2", "bottom-3 right-3 border-b-2 border-r-2"] as const).map((c) => (
        <span key={c} className={`av-bracket absolute h-8 w-8 border-signal ${c}`} />
      ))}
      <div className="absolute left-5 top-5 bg-ink-950/75 px-2 py-1 font-mono text-[10px] uppercase leading-relaxed tracking-[0.14em] text-signal">
        <div>{model}</div>
        <div className="text-steel-300">{active ? STAGE_LABELS[active] : "Waiting for server"}</div>
      </div>
      <div className="absolute bottom-5 right-5 bg-ink-950/75 px-2 py-1 text-right font-mono text-[10px] uppercase tracking-[0.14em] text-steel-300">
        <div className="text-lg tabular-nums text-paper">{((now - startedAt) / 1000).toFixed(2)} s</div>
        <div>
          stage {Math.min(done + 1, keys.length)} / {keys.length}
        </div>
      </div>
      <div className="absolute inset-x-5 bottom-3 h-px bg-ink-700">
        <div className="h-px bg-signal transition-[width] duration-300" style={{ width: `${(done / keys.length) * 100}%` }} />
      </div>
    </div>
  );
}
