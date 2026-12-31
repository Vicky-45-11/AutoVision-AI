"use client";

import { useEffect, useMemo, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { ConsensusResult } from "@/types/api";

const MAX_VIEWS = 8;
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

export function ConsensusView() {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ConsensusResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      setResult(await api.consensus(files));
    } catch (e) {
      setResult(null);
      setError(e instanceof ApiError ? e.message : "The server could not be reached.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-5xl space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold">Multi-view consensus</h1>
        <p className="mt-2 text-sm opacity-80">
          Add up to {MAX_VIEWS} photographs of the same component from different angles. Each view is classified on its own,
          then the usable views are combined with a quality-weighted average. Blurry or badly exposed views are shown but not used.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          aria-label="Photographs of one component"
          data-testid="consensus-input"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []).slice(0, MAX_VIEWS);
            setFiles(picked);
            setResult(null);
            setError(null);
          }}
        />
        <button
          type="button"
          data-testid="consensus-run"
          disabled={files.length === 0 || busy}
          onClick={run}
          className="border px-4 py-2 text-sm disabled:opacity-50"
        >
          {busy ? "Classifying views…" : "Combine views"}
        </button>
        {files.length > 0 && <span className="text-sm opacity-80">{files.length} selected</span>}
      </div>

      {previews.length > 0 && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {previews.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} src={src} alt={`View ${i + 1}: ${files[i]?.name ?? ""}`} className="aspect-square w-full object-cover" />
          ))}
        </div>
      )}

      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

      {result && (
        <div data-testid="consensus-result" className="space-y-5">
          {result.combined && result.answer_withheld && (
            <div className="border p-4" data-testid="consensus-withheld">
              <p className="text-sm opacity-80">Views of different components</p>
              <p className="mt-1 text-lg font-semibold">No single answer</p>
              {result.combined.reliability.message && <p className="mt-2 text-sm">{result.combined.reliability.message}</p>}
            </div>
          )}
          {result.combined && !result.answer_withheld && (
            <div className="border p-4" data-testid="consensus-answer">
              <p className="text-sm opacity-80">Combined answer from {result.views_usable} usable view(s), {result.model_name}</p>
              <p className="mt-1 text-xl font-semibold">{result.combined.label}</p>
              <p className="text-sm">Probability {pct(result.combined.probability)}</p>
              {result.combined.reliability.message && <p className="mt-2 text-sm">{result.combined.reliability.message}</p>}
            </div>
          )}
          {result.combined && (
            <div className="text-sm">
              <p className="font-semibold">{result.answer_withheld ? "Averaged scores (not an answer)" : "Top scores"}</p>
              <ul className="mt-1 space-y-1">
                {result.combined.distribution.map((d) => (
                  <li key={d.class_id}>{d.label}: {pct(d.probability)}</li>
                ))}
              </ul>
            </div>
          )}
          {!result.combined && (
            <p className="text-sm">No view passed the quality checks, so there is no combined answer.</p>
          )}

          <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            <div><dt className="opacity-70">Agreement</dt><dd>{result.agreement === null ? "n/a" : pct(result.agreement)}</dd></div>
            <div><dt className="opacity-70">Usable views</dt><dd>{result.views_usable} of {result.views_received}</dd></div>
            <div><dt className="opacity-70">Uncertainty spread</dt><dd>{result.uncertainty_spread === null ? "n/a" : result.uncertainty_spread.toFixed(3)}</dd></div>
            <div><dt className="opacity-70">Most informative view</dt><dd>{result.most_informative_view ? result.most_informative_view.filename : "n/a"}</dd></div>
          </dl>

          {result.suggestion && <p className="text-sm" data-testid="consensus-suggestion">{result.suggestion}</p>}

          {result.conflicting_views.length > 0 && (
            <div className="text-sm">
              <p className="font-semibold">Conflicting evidence</p>
              <ul>
                {result.conflicting_views.map((c) => (
                  <li key={c.index}>{c.filename} says {c.class_id} ({pct(c.probability)})</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <p className="mb-2 text-sm font-semibold">Per-view results</p>
            <ul className="grid gap-2 md:grid-cols-2">
              {result.per_view.map((v) => (
                <li key={v.index} data-testid={`consensus-view-${v.index}`} className="border p-3 text-sm">
                  <p className="font-medium">View {v.index + 1}: {v.filename}</p>
                  {v.error ? (
                    <p className="text-red-400">Not used: {v.error}</p>
                  ) : v.quality.usable ? (
                    <p>{v.top_class} at {v.top_probability !== null ? pct(v.top_probability) : "n/a"} (weight {v.quality.weight})</p>
                  ) : (
                    <p>Excluded: {v.quality.flags.join(", ")}</p>
                  )}
                  {v.quality.usable && v.quality.flags.length > 0 && <p className="opacity-80">Note: {v.quality.flags.join(", ")}</p>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
