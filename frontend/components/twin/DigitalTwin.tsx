"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Panel } from "@/components/ui/panel";
import { queryLocal } from "@/lib/localHistory";
import { buildTwin, componentDna, type DnaSample, type TwinRow } from "@/lib/twin";
import type { HistoryItem } from "@/types/api";

/* Digital twin page. It lists what this browser has actually analysed, with real counts and the
   stored confidence. It does not draw a 3D model: there is no licensed, component-separated vehicle
   model in this project, so none is shown. */
export function DigitalTwin() {
  const [rows, setRows] = useState<TwinRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    queryLocal({ limit: 500 })
      .then((r) => {
        setItems(r.items);
        setRows(buildTwin(r.items));
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const total = useMemo(() => rows?.reduce((n, r) => n + r.analyses, 0) ?? 0, [rows]);

  return (
    <div className="space-y-6">
      <Panel label="Built only from analyses saved in this browser">
        {error && <p className="text-sm text-amber">Could not read this browser&apos;s history: {error}</p>}
        {rows === null && !error && <p className="text-sm text-steel-400">Loading…</p>}
        {rows && rows.length === 0 && (
          <p className="text-sm text-steel-400">
            Nothing here yet. Analyse a photo in <Link className="underline" href="/studio">Vision Studio</Link> and it will appear on this page.
          </p>
        )}
        {rows && rows.length > 0 && (
          <>
            <p className="mb-3 text-xs text-steel-400" data-testid="twin-summary">{rows.length} components, {total} saved analyses</p>
            <ul className="divide-y divide-ink-700" data-testid="twin-list">
              {rows.map((r) => (
                <li key={r.predicted_class} className="py-2 text-sm">
                  <button
                    className="flex w-full flex-wrap items-center justify-between gap-2 text-left"
                    aria-expanded={open === r.predicted_class}
                    onClick={() => setOpen(open === r.predicted_class ? null : r.predicted_class)}
                  >
                    <span className="text-steel-100">{r.label}</span>
                    <span className="font-mono text-xs text-steel-400">
                      {r.analyses} analyses · latest {(r.latestConfidence * 100).toFixed(1)}% · {Math.round(r.lowConfidenceShare * 100)}% flagged low confidence
                    </span>
                  </button>
                  {open === r.predicted_class && <Dna samples={componentDna(items, r.predicted_class)} />}
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    </div>
  );
}

/** Component DNA: a strip with one bar per saved analysis, height = stored confidence. */
function Dna({ samples }: { samples: DnaSample[] }) {
  return (
    <div className="mt-3 space-y-2" data-testid="component-dna">
      <div className="flex h-16 items-end gap-1" role="img" aria-label="Confidence of each saved analysis, newest first">
        {samples.map((s) => (
          <span
            key={s.id}
            title={`${(s.confidence * 100).toFixed(1)}% · ${s.model_id} · ${new Date(s.created_at).toLocaleString()}`}
            className={s.low_confidence ? "w-2 bg-amber" : "w-2 bg-signal"}
            style={{ height: `${Math.max(4, s.confidence * 100)}%` }}
          />
        ))}
      </div>
      <ul className="space-y-1 font-mono text-[11px] text-steel-400">
        {samples.map((s) => (
          <li key={s.id}>{new Date(s.created_at).toLocaleString()} · {s.model_id} · {(s.confidence * 100).toFixed(1)}%{s.low_confidence ? " · low confidence" : ""}</li>
        ))}
      </ul>
    </div>
  );
}
