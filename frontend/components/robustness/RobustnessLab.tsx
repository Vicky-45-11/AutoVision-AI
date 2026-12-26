"use client";
import { PageTitle } from "@/components/ui/page-title";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FlaskConical, FolderOpen, Loader2, ShieldAlert, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { Slider } from "@/components/ui/slider";
import { ModelSelect } from "@/components/studio/ModelSelect";
import { api, ApiError } from "@/lib/api";
import { ACCEPT, checkFile } from "@/lib/image";
import { SAMPLES } from "@/lib/samples";
import { takeHandOff } from "@/lib/handoff";
import { cn, ms, pct } from "@/lib/utils";
import { useApi } from "@/hooks/useApi";
import type { RobustnessResult } from "@/types/api";

type Img = { blob: Blob; name: string; url: string };

export function RobustnessLab() {
  const models = useApi(() => api.models());
  const bench = useApi(() => api.robustnessBenchmark());
  const [chosen, setChosen] = useState("");
  const [severity, setSeverity] = useState(0.5);
  const [img, setImg] = useState<Img | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RobustnessResult | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const defaultModel = models.data?.find((m) => m.is_default) ?? models.data?.find((m) => m.available);
  const modelId = chosen || defaultModel?.id || "";

  const setImage = useCallback((blob: Blob, name: string) => {
    setImg((old) => {
      if (old) URL.revokeObjectURL(old.url);
      return { blob, name, url: URL.createObjectURL(blob) };
    });
    setResult(null);
    setError(null);
  }, []);

  useEffect(() => {
    const h = takeHandOff();
    if (h) queueMicrotask(() => setImage(h.blob, h.name));
  }, [setImage]);

  async function loadSample(file: string) {
    const b = await fetch(file).then((r) => r.blob());
    setImage(b, file.split("/").pop()!);
  }

  async function run() {
    if (!img) return;
    setBusy(true);
    setError(null);
    const t = performance.now();
    try {
      setResult(await api.robustness(img.blob, img.name, modelId, severity));
      setElapsed(performance.now() - t);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not reach the inference API.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      <div className="mb-6 max-w-3xl"><PageTitle kicker="Stress testing" lead="Robustness" accent="Lab">
        <p className="mt-2 text-steel-300">
          Real workshop photos are blurry, dark, compressed or partly covered. Pick an image and a severity: the API applies ten corruptions and runs the
          selected model on every version, so you can see where the prediction holds and where it breaks.
        </p>
      </PageTitle></div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Panel label="Image">
            <div
              className="relative m-4 aspect-square border border-dashed border-ink-600 bg-white/[0.02]"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) {
                  const err = checkFile(f);
                  if (err) setError(err);
                  else setImage(f, f.name);
                }
              }}
            >
              {img ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={img.url} alt="Image under test" className="absolute inset-0 h-full w-full object-contain" />
              ) : (
                <div className="bg-grid absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <Upload className="h-7 w-7 text-steel-500" />
                  <p className="text-sm text-steel-300">Drop a photo or pick a sample</p>
                  <Button size="sm" onClick={() => input.current?.click()}>
                    <FolderOpen /> Browse
                  </Button>
                </div>
              )}
            </div>
            <input
              ref={input}
              type="file"
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const err = checkFile(f);
                if (err) setError(err);
                else setImage(f, f.name);
              }}
            />
            <div className="grid grid-cols-7 gap-1.5 border-t border-ink-700 p-3">
              {SAMPLES.slice(0, 7).map((s) => (
                <button key={s.file} onClick={() => loadSample(s.file)} className="aspect-square overflow-hidden border border-ink-700 bg-white hover:border-steel-400" aria-label={`Use sample: ${s.label}`} title={s.label}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.file} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </Panel>

          <Panel label="Test settings">
            <div className="space-y-5 p-4">
              <div className="space-y-1.5">
                <label htmlFor="rmodel" className="label">
                  Model
                </label>
                {models.data && <ModelSelect id="rmodel" models={models.data} value={modelId} onChange={setChosen} />}
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="label">Severity</span>
                  <span className="font-mono text-sm text-signal">{severity.toFixed(2)}</span>
                </div>
                <Slider min={0} max={1} step={0.05} value={[severity]} onValueChange={(v) => setSeverity(v[0])} thumbLabel="Severity" />
                <div className="flex justify-between text-[11px] text-steel-500">
                  <span>mild</span>
                  <span>harsh</span>
                </div>
              </div>
              <Button variant="signal" size="lg" className="w-full" disabled={!img || busy || !modelId} onClick={run}>
                {busy ? <Loader2 className="animate-spin" /> : <FlaskConical />} {busy ? "Running 11 inferences…" : "Run stress test"}
              </Button>
              {error && (
                <p className="flex items-start gap-2 border border-bad/40 bg-bad/5 p-3 text-sm text-bad" role="alert">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                </p>
              )}
            </div>
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          {result ? (
            <Panel
              label={`Results · ${result.model_name} · severity ${result.severity.toFixed(2)}`}
              right={elapsed != null && <span className="font-mono text-[11px] text-steel-500">{ms(elapsed)} round trip</span>}
            >
              <div className="flex flex-wrap items-center gap-4 border-b border-ink-700 p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={result.clean.image} alt="Clean image" className="h-20 w-20 border border-ink-600 object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="label">Clean prediction</p>
                  <p className="display text-2xl text-paper">{result.clean.predicted_label}</p>
                  <p className="font-mono text-sm text-signal">{pct(result.clean.confidence)}</p>
                </div>
                <div className="text-right">
                  <p className="label">Held under stress</p>
                  <p className={cn("font-mono text-3xl", result.stable_count === result.total ? "text-ok" : result.stable_count >= result.total / 2 ? "text-amber" : "text-bad")}>
                    {result.stable_count}/{result.total}
                  </p>
                </div>
              </div>
              <ul className="grid grid-cols-1 gap-px bg-ink-700 sm:grid-cols-2 2xl:grid-cols-3">
                {result.variants.map((v) => (
                  <li key={v.id} className="flex gap-3 bg-ink-900 p-3" data-testid="variant">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={v.image} alt={v.label} className="h-24 w-24 shrink-0 border border-ink-700 object-cover" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium text-steel-100">{v.label}</p>
                        {v.changed ? (
                          <span className="flex shrink-0 items-center gap-1 text-[11px] text-bad">
                            <ShieldAlert className="h-3.5 w-3.5" /> changed
                          </span>
                        ) : (
                          <span className="flex shrink-0 items-center gap-1 text-[11px] text-ok">
                            <CheckCircle2 className="h-3.5 w-3.5" /> held
                          </span>
                        )}
                      </div>
                      <p className={cn("truncate text-sm", v.changed ? "text-amber" : "text-steel-300")} title={v.predicted_label}>
                        → {v.predicted_label} <span className="font-mono text-xs text-steel-500">{pct(v.confidence)}</span>
                      </p>
                      <div>
                        <div className="flex justify-between text-[10px] text-steel-500">
                          <span>P({result.clean.predicted_label})</span>
                          <span className="font-mono">{pct(v.clean_class_probability)}</span>
                        </div>
                        <div className="mt-0.5 h-1 bg-ink-700">
                          <div className={cn("h-full", v.changed ? "bg-bad" : "bg-signal")} style={{ width: pct(v.clean_class_probability) }} />
                        </div>
                      </div>
                      <p className="text-[11px] text-steel-500">{v.description}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : (
            <div className="border border-dashed border-ink-700 p-10 text-center text-sm text-steel-500">
              Choose an image and press Run stress test. Each corrupted version is classified by the real model.
            </div>
          )}
          <Benchmark data={bench.data} />
        </div>
      </div>
    </div>
  );
}

const NAMES: Record<string, string> = { custom_cnn: "Custom CNN", mobilenet_v3: "MobileNetV3", efficientnet_b0: "EfficientNetB0", resnet50: "ResNet50" };

function Benchmark({ data }: { data: import("@/types/api").RobustnessBenchmark | null }) {
  const rows = useMemo(() => Object.entries(data?.models ?? {}), [data]);
  if (!data || !rows.length)
    return (
      <Panel label="Test-split benchmark">
        <p className="p-4 text-sm text-steel-500">No benchmark yet. Run python -m ml.evaluation.robustness to measure it.</p>
      </Panel>
    );
  return (
    <Panel label={`Test-split benchmark · accuracy at severity ${data.severity}`}>
      <p className="px-4 pt-4 text-sm text-steel-400">
        Every model scored on the whole held-out test split after each corruption, using the same code as the live test above. Red cells lose more than 20
        points against clean accuracy.
      </p>
      <div className="overflow-x-auto p-4">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-steel-500">
              <th className="py-2 pr-3 font-normal">Model</th>
              <th className="px-2 py-2 font-normal">Clean</th>
              {data.corruptions.map((c) => (
                <th key={c.id} className="px-2 py-2 font-normal" title={c.description}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([mid, r]) => (
              <tr key={mid} className="border-t border-ink-700">
                <td className="py-2 pr-3 text-steel-100">{NAMES[mid] ?? mid}</td>
                <td className="px-2 py-2 font-mono text-signal">{pct(r.clean)}</td>
                {data.corruptions.map((c) => {
                  const drop = r.clean - (r[c.id] ?? 0);
                  return (
                    <td key={c.id} className={cn("px-2 py-2 font-mono", drop > 0.2 ? "bg-bad/15 text-bad" : drop > 0.08 ? "text-amber" : "text-steel-200")}>
                      {r[c.id] != null ? pct(r[c.id]) : "—"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
