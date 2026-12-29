"use client";
import { PageTitle } from "@/components/ui/page-title";
import { useMemo, useRef, useState } from "react";
import { AlertTriangle, Download, FolderOpen, Loader2, Play, Square, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Panel, Stat } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { ModelSelect } from "@/components/studio/ModelSelect";
import { api } from "@/lib/api";
import { recordFromPrediction, saveLocal } from "@/lib/localHistory";
import { ACCEPT, checkFile, downloadText } from "@/lib/image";
import { cn, ms, pct } from "@/lib/utils";
import { useApi } from "@/hooks/useApi";
import type { Prediction } from "@/types/api";

const MAX_FILES = 24; // matches the API default AUTOVISION_MAX_BATCH_FILES
const CHUNK = 4; // files per request, so progress reflects completed server work

type Row = { key: string; name: string; url: string; file: File; status: "queued" | "running" | "done" | "failed"; error?: string; result?: Prediction };

export function BatchAnalysis() {
  const models = useApi(() => api.models());
  const [chosenModel, setModelId] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "ok" | "low" | "failed">("all");
  const abort = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const defaultModel = models.data?.find((m) => m.is_default) ?? models.data?.find((m) => m.available);
  const modelId = chosenModel || defaultModel?.id || "";

  function add(files: FileList | File[]) {
    const list = Array.from(files);
    const rejected: string[] = [];
    const room = MAX_FILES - rows.length;
    const accepted = list.filter((f) => {
      const e = checkFile(f);
      if (e) rejected.push(e);
      return !e;
    });
    if (accepted.length > room) rejected.push(`Only ${MAX_FILES} images per batch; ${accepted.length - room} were not added.`);
    setNotice(rejected.length ? rejected.join(" ") : null);
    setRows((r) => [...r, ...accepted.slice(0, room).map((f, i) => ({ key: `${Date.now()}-${i}-${f.name}`, name: f.name, url: URL.createObjectURL(f), file: f, status: "queued" as const }))]);
  }

  async function run() {
    const todo = rows.filter((r) => r.status === "queued" || r.status === "failed");
    if (!todo.length) return;
    setRunning(true);
    abort.current = new AbortController();
    try {
      for (let i = 0; i < todo.length; i += CHUNK) {
        const chunk = todo.slice(i, i + CHUNK);
        const keys = new Set(chunk.map((c) => c.key));
        setRows((r) => r.map((x) => (keys.has(x.key) ? { ...x, status: "running", error: undefined } : x)));
        try {
          const res = await api.batch(chunk.map((c) => ({ blob: c.file, name: c.name })), modelId, abort.current.signal);
          for (const it of res.items) if (it.ok && it.result) void saveLocal(recordFromPrediction(it.result, "batch")).catch(() => {});
          setRows((r) =>
            r.map((x) => {
              const idx = chunk.findIndex((c) => c.key === x.key);
              if (idx < 0) return x;
              const it = res.items[idx];
              return it.ok ? { ...x, status: "done", result: it.result! } : { ...x, status: "failed", error: it.error ?? "Failed" };
            }),
          );
        } catch (e) {
          const aborted = (e as Error).name === "AbortError";
          setRows((r) => r.map((x) => (keys.has(x.key) ? { ...x, status: aborted ? "queued" : "failed", error: aborted ? undefined : (e as Error).message } : x)));
          if (aborted) break;
        }
      }
    } finally {
      setRunning(false);
    }
  }

  const done = rows.filter((r) => r.status === "done");
  const failed = rows.filter((r) => r.status === "failed");
  const progress = rows.length ? (done.length + failed.length) / rows.length : 0;
  const low = done.filter((r) => r.result!.low_confidence).length;

  const visible = rows.filter((r) => {
    if (filter === "ok" && !(r.status === "done" && !r.result!.low_confidence)) return false;
    if (filter === "low" && !(r.status === "done" && r.result!.low_confidence)) return false;
    if (filter === "failed" && r.status !== "failed") return false;
    if (q && !`${r.name} ${r.result?.predicted_label ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  const hist = useMemo(() => {
    const b = Array.from({ length: 10 }, (_, i) => ({ bucket: `${i * 10}–${i * 10 + 10}`, count: 0 }));
    done.forEach((r) => b[Math.min(9, Math.floor(r.result!.confidence * 10))].count++);
    return b;
  }, [done]);

  function exportCsv() {
    const head = ["filename", "status", "predicted_class", "predicted_label", "confidence", "low_confidence", "second_label", "second_probability", "model_id", "model_version", "inference_ms", "width", "height", "error"];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = rows.map((r) => {
      const p = r.result;
      return [r.name, r.status, p?.predicted_class, p?.predicted_label, p?.confidence, p?.low_confidence, p?.top_predictions[1]?.label, p?.top_predictions[1]?.probability, p?.model_id, p?.model_version, p?.timings.inference_ms, p?.image_width, p?.image_height, r.error].map(esc).join(",");
    });
    downloadText([head.join(","), ...lines].join("\n"), `autovision-batch-${Date.now()}.csv`, "text/csv");
  }
  function exportJson() {
    const data = rows.map((r) => ({ filename: r.name, status: r.status, error: r.error ?? null, result: r.result ? { ...r.result, gradcam: undefined } : null }));
    downloadText(JSON.stringify(data, null, 2), `autovision-batch-${Date.now()}.json`, "application/json");
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6">
      <PageTitle kicker="Workspace" lead="Batch" accent="Analysis">
        <p className="mt-2 text-sm text-steel-400">Up to {MAX_FILES} images per batch. Files are sent {CHUNK} at a time and processed with bounded concurrency on the server; progress counts completed results.</p>
      </PageTitle>

      <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Panel label="Queue">
            <div
              className="m-4 flex flex-col items-center gap-3 border border-dashed border-ink-600 p-6 text-center"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                add(e.dataTransfer.files);
              }}
            >
              <p className="text-sm text-steel-300">Drop images or</p>
              <Button size="sm" onClick={() => input.current?.click()} disabled={running || rows.length >= MAX_FILES}>
                <FolderOpen /> Choose files
              </Button>
              <p className="font-mono text-[11px] text-steel-500">{rows.length} / {MAX_FILES}</p>
              <input ref={input} type="file" accept={ACCEPT} multiple className="hidden" onChange={(e) => e.target.files && (add(e.target.files), (e.target.value = ""))} />
            </div>
            {notice && <p className="mx-4 mb-4 text-xs text-amber">{notice}</p>}
            <div className="space-y-3 border-t border-ink-700 p-4">
              <label className="label" htmlFor="bmodel">Model</label>
              {models.data && <ModelSelect id="bmodel" models={models.data} value={modelId} onChange={setModelId} />}
              <div className="flex gap-2 pt-2">
                {!running ? (
                  <Button variant="signal" className="flex-1" onClick={run} disabled={!rows.some((r) => r.status === "queued" || r.status === "failed") || !modelId}>
                    <Play /> Run batch
                  </Button>
                ) : (
                  <Button variant="outline" className="flex-1" onClick={() => abort.current?.abort()}>
                    <Square /> Stop
                  </Button>
                )}
                <Button variant="ghost" onClick={() => (rows.forEach((r) => URL.revokeObjectURL(r.url)), setRows([]))} disabled={running || !rows.length} aria-label="Clear queue">
                  <Trash2 />
                </Button>
              </div>
              <div className="pt-2">
                <div className="h-1 bg-ink-800" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full bg-signal transition-all" style={{ width: pct(progress, 0) }} />
                </div>
                <p className="mt-1.5 flex justify-between font-mono text-[11px] text-steel-400">
                  <span>{done.length + failed.length} / {rows.length} processed</span>
                  {running && <Loader2 className="h-3 w-3 animate-spin" />}
                </p>
              </div>
            </div>
          </Panel>
          {done.length > 0 && (
            <Panel label="Confidence distribution">
              <div className="h-48 p-3">
                <ResponsiveContainer>
                  <BarChart data={hist}>
                    <CartesianGrid stroke="#1b1f23" vertical={false} />
                    <XAxis dataKey="bucket" tick={{ fill: "#858e98", fontSize: 10 }} stroke="#353b42" />
                    <YAxis allowDecimals={false} tick={{ fill: "#858e98", fontSize: 10 }} stroke="#353b42" width={28} />
                    <Tooltip contentStyle={{ background: "#101214", border: "1px solid #353b42", fontSize: 12 }} cursor={{ fill: "#15181b" }} />
                    <Bar dataKey="count" fill="#4fd8e8" isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <Panel>
            <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
              <Stat label="Succeeded" value={done.length} />
              <Stat label="Failed" value={failed.length} />
              <Stat label="Low confidence" value={low} />
              <Stat label="Mean confidence" value={done.length ? pct(done.reduce((s, r) => s + r.result!.confidence, 0) / done.length) : "—"} />
            </div>
          </Panel>
          <div className="flex flex-wrap items-center gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search filename or component" className="h-9 min-w-56 flex-1 border border-ink-600 bg-ink-900 px-3 text-sm placeholder:text-steel-500" aria-label="Search results" />
            {(["all", "ok", "low", "failed"] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={cn("h-9 border px-3 text-xs", filter === f ? "border-signal text-white" : "border-ink-700 text-steel-400")}>
                {f === "ok" ? "confident" : f === "low" ? "low confidence" : f}
              </button>
            ))}
            <Button size="sm" onClick={exportCsv} disabled={!rows.length}>
              <Download /> CSV
            </Button>
            <Button size="sm" onClick={exportJson} disabled={!rows.length}>
              <Download /> JSON
            </Button>
          </div>
          <div className="overflow-x-auto border border-ink-700">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-ink-900">
                <tr className="label text-left">
                  <th className="px-3 py-2 font-normal">Image</th>
                  <th className="px-3 py-2 font-normal">File</th>
                  <th className="px-3 py-2 font-normal">Prediction</th>
                  <th className="px-3 py-2 font-normal">Confidence</th>
                  <th className="px-3 py-2 font-normal">Runner-up</th>
                  <th className="px-3 py-2 font-normal">Inference</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.key} className="border-t border-ink-800">
                    <td className="px-3 py-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={r.url} alt="" className="h-11 w-11 border border-ink-700 bg-white object-cover" />
                    </td>
                    <td className="max-w-[200px] truncate px-3 py-2 font-mono text-xs text-steel-300">{r.name}</td>
                    <td className="px-3 py-2">
                      {r.status === "done" && r.result!.predicted_label}
                      {r.status === "running" && <Loader2 className="h-4 w-4 animate-spin text-signal" />}
                      {r.status === "queued" && <span className="text-steel-500">queued</span>}
                      {r.status === "failed" && (
                        <span className="flex items-center gap-1.5 text-xs text-bad">
                          <AlertTriangle className="h-3.5 w-3.5" /> {r.error}
                        </span>
                      )}
                    </td>
                    <td className={cn("px-3 py-2 font-mono text-xs", r.result?.low_confidence ? "text-amber" : "text-steel-100")}>
                      {r.result ? `${pct(r.result.confidence)}${r.result.low_confidence ? " · uncertain" : ""}` : ""}
                    </td>
                    <td className="px-3 py-2 text-xs text-steel-400">{r.result?.top_predictions[1] ? `${r.result.top_predictions[1].label} ${pct(r.result.top_predictions[1].probability)}` : ""}</td>
                    <td className="px-3 py-2 font-mono text-xs text-steel-400">{r.result ? ms(r.result.timings.inference_ms) : ""}</td>
                  </tr>
                ))}
                {!visible.length && (
                  <tr>
                    <td colSpan={6} className="px-3 py-10 text-center text-sm text-steel-500">{rows.length ? "No rows match the filter." : "Add images to start."}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
