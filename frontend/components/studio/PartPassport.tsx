"use client";
import Link from "next/link";
import { useState } from "react";
import { Download, Loader2, Share2, Stamp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CarLocator } from "./CarLocator";
import { api } from "@/lib/api";
import { useApi } from "@/hooks/useApi";
import { renderPassportCard, passportNumber } from "@/lib/passportCard";
import { pct } from "@/lib/utils";
import type { Component, Prediction } from "@/types/api";

/* A shareable "passport" for the identified part. Part facts come from the component reference;
   the track record and look-alikes come from the model's saved test-set evaluation (confusion
   matrix and per-class report) via /api/passport. Nothing on it is inferred from the photo
   except the label, the confidence and the runner-up. */
export function PartPassport({ result, component, photoUrl, canShare }: { result: Prediction; component?: Component; photoUrl: string | null; canShare: boolean }) {
  const pp = useApi(() => api.passport(result.predicted_class, result.model_id), [result.predicted_class, result.model_id]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const p = pp.data && pp.data.class_id === result.predicted_class ? pp.data : null;
  const no = passportNumber(result);
  const runnerUp = result.top_predictions[1];
  const evalModel = p && p.model_id !== result.model_id ? ` (evaluated with ${p.model_id === "efficientnet_b0" ? "EfficientNetB0" : p.model_id})` : "";

  async function card(share: boolean) {
    if (!photoUrl) return;
    setBusy(true);
    setErr(null);
    try {
      const blob = await renderPassportCard(result, photoUrl, component, p);
      const name = `autovision-passport-${result.predicted_class}-${no}.png`;
      const file = new File([blob], name, { type: "image/png" });
      if (share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Part passport: ${result.predicted_label}` }).catch(() => {});
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (e) {
      setErr(`Could not make the passport: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="av-passport relative m-4 overflow-hidden border border-[#c9a96e]/40 p-4 sm:p-5" data-testid="part-passport">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#c9a96e]/25 pb-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#c9a96e]">AutoVision · Part passport</p>
          <p className="display av-platinum mt-1 text-2xl font-medium">{result.predicted_label}</p>
          <p className="mt-0.5 text-xs text-steel-400">{component?.system_label ?? "Vehicle system not in the reference"}</p>
        </div>
        <div className="text-right font-mono text-[11px] text-steel-400">
          <p>No. <span className="text-steel-100">{no}</span></p>
          <p>{new Date(result.created_at).toLocaleDateString()}</p>
        </div>
      </div>

      <div className="mt-4 grid gap-5 md:grid-cols-[180px_minmax(0,1fr)]">
        <div className="space-y-3">
          {photoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoUrl} alt="Analysed photo" className="aspect-square w-full border border-ink-700 bg-white object-contain" />
          )}
          <div className={`av-stamp ${result.low_confidence ? "av-stamp-warn" : ""}`} aria-label={result.low_confidence ? "Uncertain identification" : "Identified"}>
            <Stamp className="h-3.5 w-3.5" />
            <span>{result.low_confidence ? "Uncertain" : "Identified"}</span>
            <span className="font-mono">{pct(result.confidence, 1)}</span>
          </div>
        </div>

        <dl className="grid min-w-0 gap-x-5 gap-y-3 text-sm sm:grid-cols-2">
          <Field k="What it does" v={component?.function ?? "Not in the reference."} wide />
          <Field k="Where it lives" v={component?.location ?? "Not in the reference."} wide />
          <div className="sm:col-span-2">
            <CarLocator system={component?.system} systemLabel={component?.system_label} />
          </div>
          <div>
            <dt className="label mb-1">Model track record</dt>
            <dd className="text-steel-200" data-testid="passport-record">
              {p ? (
                <>
                  <span className="font-mono text-lg text-paper">{p.test_correct}/{p.test_images}</span> held-out test photos right
                  {p.f1 != null && <span className="block text-xs text-steel-500">F1 {p.f1.toFixed(2)} on this part{evalModel}</span>}
                </>
              ) : pp.error ? (
                <span className="text-steel-500">No saved evaluation for this part.</span>
              ) : (
                <span className="text-steel-500">Loading…</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="label mb-1">Runner-up in this scan</dt>
            <dd className="text-steel-200">
              {runnerUp ? (
                <>
                  {runnerUp.label} <span className="font-mono text-xs text-steel-500">{pct(runnerUp.probability, 2)}</span>
                </>
              ) : (
                "None"
              )}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="label mb-1.5">Often mistaken for</dt>
            <dd>
              {p && p.lookalikes.length > 0 ? (
                <ul className="flex flex-wrap gap-1.5" data-testid="passport-lookalikes">
                  {p.lookalikes.map((l) => (
                    <li key={l.class_id}>
                      <Link
                        href={`/explorer?c=${l.class_id}`}
                        className="inline-flex items-center gap-2 border border-ink-600 px-2 py-1 text-xs text-steel-200 hover:border-[#c9a96e] hover:text-white"
                        title={`${l.this_as_that} of this part called ${l.label}, ${l.that_as_this} of ${l.label} called this part, in the test set`}
                      >
                        {l.label} <span className="font-mono text-steel-500">×{l.count}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : p ? (
                <p className="text-xs text-steel-400">Never mixed up with another part in the {p.total_test_images}-photo test set.</p>
              ) : (
                <p className="text-xs text-steel-500">…</p>
              )}
              {p && p.lookalikes.length > 0 && (
                <p className="mt-1.5 text-[11px] text-steel-500">Counts are mix-ups in either direction across the {p.total_test_images}-photo held-out test set.</p>
              )}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#c9a96e]/25 pt-3">
        <Button size="sm" onClick={() => card(false)} disabled={busy || !photoUrl}>
          {busy ? <Loader2 className="animate-spin" /> : <Download />} Download passport
        </Button>
        {canShare && (
          <Button size="sm" onClick={() => card(true)} disabled={busy || !photoUrl}>
            <Share2 /> Share passport
          </Button>
        )}
        <p className="ml-auto text-[11px] text-steel-500">Identification only. It does not assess wear, damage or safety.</p>
      </div>
      {err && <p className="mt-2 text-sm text-bad">{err}</p>}
    </div>
  );
}

function Field({ k, v, wide }: { k: string; v: string; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="label mb-1">{k}</dt>
      <dd className="leading-relaxed text-steel-300">{v}</dd>
    </div>
  );
}
