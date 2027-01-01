"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Panel } from "@/components/ui/panel";
import { queryLocal } from "@/lib/localHistory";
import { buildTwin, type TwinRow } from "@/lib/twin";

/* Digital twin page. It lists what this browser has actually analysed, with real counts and the
   stored confidence. It does not draw a 3D model: there is no licensed, component-separated vehicle
   model in this project, so none is shown. */
export function DigitalTwin() {
  const [rows, setRows] = useState<TwinRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    queryLocal({ limit: 500 })
      .then((r) => setRows(buildTwin(r.items)))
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
                <li key={r.predicted_class} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span className="text-steel-100">{r.label}</span>
                  <span className="font-mono text-xs text-steel-400">
                    {r.analyses} analyses · latest {(r.latestConfidence * 100).toFixed(1)}% · {Math.round(r.lowConfidenceShare * 100)}% flagged low confidence
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    </div>
  );
}
