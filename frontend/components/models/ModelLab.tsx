"use client";
import { PageTitle } from "@/components/ui/page-title";
import { useMemo, useRef, useState } from "react";
import { GitCompare, Loader2, Upload } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts";
import { Panel } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfusionMatrix } from "@/components/charts/ConfusionMatrix";
import { CompareTable } from "@/components/studio/CompareTable";
import { ModelTuner } from "./ModelTuner";
import { api } from "@/lib/api";
import { ACCEPT, checkFile } from "@/lib/image";
import { cn, compact, ms, pct } from "@/lib/utils";
import { useApi } from "@/hooks/useApi";
import type { CompareResponse, ModelDetail } from "@/types/api";

const COLORS: Record<string, string> = { custom_cnn: "#aab2bb", mobilenet_v3: "#4fd8e8", efficientnet_b0: "#ff8a3d", resnet50: "#6fdc8c", ensemble: "#e6e1d6" };
const ORDER = ["custom_cnn", "mobilenet_v3", "efficientnet_b0", "resnet50", "ensemble"];
const tooltipStyle = { background: "#101214", border: "1px solid #353b42", fontSize: 12 };
const axis = { tick: { fill: "#858e98", fontSize: 11 }, stroke: "#353b42" };

export function ModelLab() {
  const models = useApi(() => api.models());
  const metrics = useApi(() => api.metrics());
  const comps = useApi(() => api.components());
  const names = useMemo(() => Object.fromEntries((comps.data?.components ?? []).map((c) => [c.id, c.name])), [comps.data]);

  const evaluated = ORDER.map((id) => ({ id, d: metrics.data?.models[id] })).filter((x): x is { id: string; d: ModelDetail } => !!x.d?.metrics);
  const [active, setActive] = useState<string | null>(null);
  const current = active ?? evaluated[0]?.id ?? null;

  const bars = evaluated.map(({ id, d }) => ({
    name: String(d.info.display_name),
    Accuracy: +(d.metrics!.test_accuracy * 100).toFixed(2),
    "Macro F1": +(d.metrics!.macro_f1 * 100).toFixed(2),
    "Macro precision": +(d.metrics!.macro_precision * 100).toFixed(2),
    "Macro recall": +(d.metrics!.macro_recall * 100).toFixed(2),
    id,
  }));
  const scatter = evaluated.map(({ id, d }) => ({ id, name: String(d.info.display_name), latency: d.metrics!.latency.median_ms, acc: +(d.metrics!.test_accuracy * 100).toFixed(2), size: d.metrics!.model_size_mb }));

  return (
    <div className="mx-auto max-w-[1440px] space-y-8 px-4 py-8 sm:px-6">
      <PageTitle kicker="Research" lead="Model Comparison" accent="Laboratory">
        <p className="mt-2 max-w-3xl text-sm text-steel-400">
          Every number here is read from the evaluation artefacts written by <code className="font-mono text-steel-300">ml/evaluation/evaluate.py</code> on the held-out test split
          {metrics.data?.dataset ? ` (${metrics.data.dataset.split_totals.test} images, ${metrics.data.dataset.num_classes} classes)` : ""}. Models that have not been trained are marked as such.
        </p>
      </PageTitle>
      {metrics.error && <p className="text-sm text-bad">Could not load metrics: {metrics.error}</p>}

      {/* Summary table */}
      <Panel label="Measured metrics">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-sm">
            <thead>
              <tr className="label text-left">
                {["Model", "Status", "Test acc.", "Top-5", "Macro P", "Macro R", "Macro F1", "Params", "Size", "CPU latency (p50 / p95)", "Training time"].map((h) => (
                  <th key={h} className="px-4 py-3 font-normal">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="font-mono">
              {(models.data ?? []).map((m) => {
                const x = m.metrics;
                return (
                  <tr key={m.id} className="border-t border-ink-700">
                    <td className="px-4 py-3 font-sans">
                      <span className="mr-2 inline-block h-2 w-2" style={{ background: COLORS[m.id] }} />
                      {m.display_name}
                    </td>
                    <td className={cn("px-4 py-3 text-xs", m.available ? "text-ok" : "text-steel-500")}>{m.available ? (m.is_default ? "default" : "available") : "not trained"}</td>
                    {x ? (
                      <>
                        <td className="px-4 py-3">{pct(x.test_accuracy)}</td>
                        <td className="px-4 py-3">{pct(x.top5_accuracy)}</td>
                        <td className="px-4 py-3">{x.macro_precision.toFixed(3)}</td>
                        <td className="px-4 py-3">{x.macro_recall.toFixed(3)}</td>
                        <td className="px-4 py-3 text-signal">{x.macro_f1.toFixed(3)}</td>
                        <td className="px-4 py-3">{compact(x.params_total)}</td>
                        <td className="px-4 py-3">{x.model_size_mb} MB</td>
                        <td className="px-4 py-3">{ms(x.latency.median_ms)} / {ms(x.latency.p95_ms)}</td>
                        <td className="px-4 py-3">{x.train_seconds != null ? `${(x.train_seconds / 60).toFixed(1)} min` : "no extra training"}</td>
                      </>
                    ) : (
                      <td colSpan={9} className="px-4 py-3 text-steel-500">No evaluation available</td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-ink-700 px-4 py-2 text-xs text-steel-500">Latency: single image, batch size 1, 40 runs after warm-up, 4-vCPU machine without GPU. Training time is wall-clock on the same CPU. The ensemble averages the probabilities of the members listed in its name; its members were chosen on the validation split, and it runs them one after another.</p>
      </Panel>

      {models.data && (
        <Panel label="Model tuner · pick by budget">
          <div className="p-5">
            <ModelTuner models={models.data} />
          </div>
        </Panel>
      )}

      {evaluated.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel label="Accuracy comparison (%)">
            <div className="h-72 p-4">
              <ResponsiveContainer>
                <BarChart data={bars}>
                  <CartesianGrid stroke="#1b1f23" vertical={false} />
                  <XAxis dataKey="name" {...axis} />
                  <YAxis domain={[Math.max(0, Math.floor(Math.min(...bars.map((b) => Math.min(b.Accuracy, b["Macro F1"]))) / 10) * 10 - 10), 100]} {...axis} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "#15181b" }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Accuracy" fill="#4fd8e8" isAnimationActive={false} />
                  <Bar dataKey="Macro F1" fill="#ff8a3d" isAnimationActive={false} />
                  <Bar dataKey="Macro recall" fill="#5d6670" isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <Panel label="Accuracy vs CPU latency (bubble = model size)">
            <div className="h-72 p-4">
              <ResponsiveContainer>
                <ScatterChart margin={{ right: 20 }}>
                  <CartesianGrid stroke="#1b1f23" />
                  <XAxis type="number" dataKey="latency" name="latency" unit=" ms" {...axis} />
                  <YAxis type="number" dataKey="acc" name="accuracy" unit="%" allowDecimals={false} domain={[Math.max(0, Math.floor((Math.min(...scatter.map((s) => s.acc)) - 3) / 5) * 5), 100]} {...axis} />
                  <ZAxis type="number" dataKey="size" range={[80, 600]} name="size (MB)" />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [v, n]} labelFormatter={() => ""} />
                  {scatter.map((s) => (
                    <Scatter key={s.id} name={s.name} data={[s]} fill={COLORS[s.id]} isAnimationActive={false} />
                  ))}
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>
      )}

      {/* Per-model detail */}
      {current && metrics.data && (
        <Panel
          label="Model detail"
          right={
            <div className="flex flex-wrap gap-1">
              {evaluated.map(({ id, d }) => (
                <button key={id} onClick={() => setActive(id)} className={cn("border px-2 py-1 text-xs", id === current ? "border-signal text-white" : "border-ink-700 text-steel-400 hover:text-white")}>
                  {String(d.info.display_name)}
                </button>
              ))}
            </div>
          }
        >
          <ModelDetailView d={metrics.data.models[current]} names={names} />
        </Panel>
      )}

      <CompareUploader />
    </div>
  );
}

function ModelDetailView({ d, names }: { d: ModelDetail; names: Record<string, string> }) {
  const hist = (d.history ?? []).map((h) => ({ ...h, accuracy: +(h.accuracy * 100).toFixed(2), val_accuracy: +(h.val_accuracy * 100).toFixed(2) }));
  const phaseChange = hist.find((h, i) => i > 0 && h.phase !== hist[i - 1].phase)?.epoch;
  const report = Object.entries(d.classification_report ?? {})
    .filter(([, v]) => typeof v === "object" && v !== null && "support" in v)
    .filter(([k]) => !["macro avg", "weighted avg", "accuracy"].includes(k)) as [string, { precision: number; recall: number; "f1-score": number; support: number }][];
  const [sort, setSort] = useState<"f1" | "name">("f1");
  const rows = [...report].sort((a, b) => (sort === "f1" ? a[1]["f1-score"] - b[1]["f1-score"] : (names[a[0]] ?? a[0]).localeCompare(names[b[0]] ?? b[0])));

  return (
    <Tabs defaultValue="curves" className="p-4">
      <TabsList className="overflow-x-auto">
        <TabsTrigger value="curves">Training curves</TabsTrigger>
        <TabsTrigger value="cm">Confusion matrix</TabsTrigger>
        <TabsTrigger value="report">Per-class report</TabsTrigger>
        <TabsTrigger value="arch">Architecture</TabsTrigger>
      </TabsList>
      <TabsContent value="curves" className="grid gap-6 pt-4 lg:grid-cols-2">
        <Curve title="Loss" data={hist} a="loss" b="val_loss" phase={phaseChange} />
        <Curve title="Accuracy (%)" data={hist} a="accuracy" b="val_accuracy" phase={phaseChange} />
        <p className="text-xs text-steel-500 lg:col-span-2">
          {phaseChange
            ? `Epochs 1–${phaseChange - 1}: classifier head on frozen ImageNet features. From epoch ${phaseChange}: fine-tuning the top backbone layers with augmentation (training accuracy is measured on augmented images).`
            : "Trained from scratch with augmentation."}{" "}
          Early stopping restores the weights with the lowest validation loss.
        </p>
      </TabsContent>
      <TabsContent value="cm" className="pt-4">
        {d.confusion_matrix ? <ConfusionMatrix labels={d.confusion_matrix.labels} matrix={d.confusion_matrix.matrix} names={names} /> : <p className="text-sm text-steel-500">Not available.</p>}
      </TabsContent>
      <TabsContent value="report" className="pt-4">
        <div className="mb-2 flex gap-2 text-xs">
          <span className="label">Sort</span>
          <button onClick={() => setSort("f1")} className={sort === "f1" ? "text-signal" : "text-steel-400"}>weakest first</button>
          <button onClick={() => setSort("name")} className={sort === "name" ? "text-signal" : "text-steel-400"}>name</button>
        </div>
        <div className="max-h-[480px] overflow-auto border border-ink-700">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-ink-900">
              <tr className="label text-left">
                <th className="px-3 py-2 font-normal">Class</th>
                <th className="px-3 py-2 font-normal">Precision</th>
                <th className="px-3 py-2 font-normal">Recall</th>
                <th className="px-3 py-2 font-normal">F1</th>
                <th className="px-3 py-2 font-normal">Support</th>
              </tr>
            </thead>
            <tbody className="font-mono text-xs">
              {rows.map(([k, v]) => (
                <tr key={k} className="border-t border-ink-800">
                  <td className="px-3 py-1.5 font-sans text-sm">{names[k] ?? k}</td>
                  <td className="px-3 py-1.5">{v.precision.toFixed(3)}</td>
                  <td className="px-3 py-1.5">{v.recall.toFixed(3)}</td>
                  <td className={cn("px-3 py-1.5", v["f1-score"] < 0.8 ? "text-amber" : "text-steel-100")}>
                    <span className="inline-block h-1.5 bg-signal/50 align-middle" style={{ width: `${v["f1-score"] * 60}px` }} /> {v["f1-score"].toFixed(3)}
                  </td>
                  <td className="px-3 py-1.5 text-steel-400">{v.support}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </TabsContent>
      <TabsContent value="arch" className="pt-4">
        <dl className="mb-4 grid grid-cols-2 gap-4 font-mono text-xs sm:grid-cols-4">
          {(["framework", "image_size", "preprocessing", "gradcam_layer", "params_total", "train_images", "epochs_run", "hardware"] as const).map((k) => (
            <div key={k}>
              <dt className="label">{k.replace("_", " ")}</dt>
              <dd className="mt-1 text-steel-200">{String(d.info[k] ?? "—")}</dd>
            </div>
          ))}
        </dl>
        <pre className="max-h-[480px] overflow-auto border border-ink-700 bg-ink-950 p-3 font-mono text-[11px] leading-snug text-steel-300">{d.model_summary ?? "Not available."}</pre>
      </TabsContent>
    </Tabs>
  );
}

function Curve({ title, data, a, b, phase }: { title: string; data: Record<string, number | string>[]; a: string; b: string; phase?: number }) {
  return (
    <div>
      <p className="label mb-2">{title}</p>
      <div className="h-60">
        <ResponsiveContainer>
          <LineChart data={data}>
            <CartesianGrid stroke="#1b1f23" />
            <XAxis dataKey="epoch" {...axis} />
            <YAxis {...axis} width={44} />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line type="monotone" dataKey={a} name="train" stroke="#aab2bb" dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey={b} name="validation" stroke="#4fd8e8" dot={false} isAnimationActive={false} />
            {phase && <ReferenceLine x={phase} stroke="#ff8a3d" strokeDasharray="3 3" label={{ value: "fine-tune", fill: "#ff8a3d", fontSize: 10, position: "insideTopRight" }} />}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function CompareUploader() {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<CompareResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function run(f: File) {
    const e = checkFile(f);
    if (e) return setErr(e);
    setFile(f);
    setBusy(true);
    setErr(null);
    setRes(null);
    try {
      setRes(await api.compare(f, f.name));
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel label="Run one image through every available model">
      <div className="space-y-4 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => input.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Upload />} Choose image
          </Button>
          {file && <span className="font-mono text-xs text-steel-400">{file.name}</span>}
          <span className="flex items-center gap-1 text-xs text-steel-500">
            <GitCompare className="h-3.5 w-3.5" /> Predictions and Grad-CAM from each model, side by side. Nothing is stored.
          </span>
        </div>
        <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={(e) => e.target.files?.[0] && run(e.target.files[0])} />
        {err && <p className="text-sm text-bad">{err}</p>}
        {res && <CompareTable data={res} />}
      </div>
    </Panel>
  );
}
