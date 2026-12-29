"use client";
import { PageTitle } from "@/components/ui/page-title";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Download, ImageOff, Loader2, Trash2, X } from "lucide-react";
import { Panel, Empty } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, fileUrl } from "@/lib/api";
import { downloadText } from "@/lib/image";
import { cn, ms, pct } from "@/lib/utils";
import { useApi } from "@/hooks/useApi";
import type { HistoryDetail } from "@/types/api";
import { clearLocal, deleteLocal, getLocal, queryLocal } from "@/lib/localHistory";

type Where = "browser" | "server";
const imgSrc = (u: string | null) => (u?.startsWith("data:") ? u : fileUrl(u));

const PAGE = 25;

export function HistoryView() {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [model, setModel] = useState("all");
  const [component, setComponent] = useState("all");
  const [sort, setSort] = useState("date_desc");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [where, setWhere] = useState<Where>("browser");
  const models = useApi(() => api.models());
  const comps = useApi(() => api.components());

  useEffect(() => {
    const t = setTimeout(() => (setDebounced(q), setPage(0)), 250);
    return () => clearTimeout(t);
  }, [q]);

  const list = useApi(
    () => {
      const params = { q: debounced, model_id: model === "all" ? undefined : model, component: component === "all" ? undefined : component, sort, limit: PAGE, offset: page * PAGE };
      return where === "browser" ? queryLocal(params) : api.history(params);
    },
    [debounced, model, component, sort, page, where],
  );

  async function remove(id: string) {
    await (where === "browser" ? deleteLocal(id) : api.deleteHistory(id));
    if (open === id) setOpen(null);
    list.reload();
  }

  const total = list.data?.total ?? 0;
  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6">
      <PageTitle kicker="Records" lead="Analysis" accent="History">
        <p className="mt-2 text-sm text-steel-400">
          Saved analyses from the studio and batch runs. <b className="text-steel-200">This browser</b> keeps your records on your own device and never uploads them; a small thumbnail is kept only when “Keep image thumbnails” was on.{" "}
          <b className="text-steel-200">Server</b> shows what the backend stored; on the hosted site its disk is temporary, so that list is usually empty.
        </p>
      </PageTitle>

      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Where records are kept" className="inline-flex border border-ink-700">
          {(["browser", "server"] as Where[]).map((w) => (
            <button key={w} role="tab" aria-selected={where === w} data-testid={`history-${w}`} onClick={() => (setWhere(w), setPage(0), setOpen(null))}
              className={cn("px-3 py-1.5 text-xs", where === w ? "bg-gold/[0.08] text-paper" : "text-steel-400 hover:text-steel-200")}>
              {w === "browser" ? "This browser" : "Server"}
            </button>
          ))}
        </div>
        {where === "browser" && total > 0 && (
          <Button size="sm" variant="ghost" onClick={async () => { if (window.confirm("Delete every record kept in this browser?")) { await clearLocal(); setOpen(null); list.reload(); } }}>
            <Trash2 /> Clear this browser&apos;s history
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search component or filename" className="h-9 min-w-60 flex-1 border border-ink-600 bg-ink-900 px-3 text-sm placeholder:text-steel-500" aria-label="Search history" />
        <FilterSelect value={model} onChange={(v) => (setModel(v), setPage(0))} label="Model" options={[["all", "All models"], ...(models.data ?? []).filter((m) => m.available).map((m) => [m.id, m.display_name] as [string, string])]} />
        <FilterSelect value={component} onChange={(v) => (setComponent(v), setPage(0))} label="Component" options={[["all", "All components"], ...(comps.data?.components ?? []).filter((c) => c.supported).map((c) => [c.id, c.name] as [string, string])]} />
        <FilterSelect value={sort} onChange={setSort} label="Sort" options={[["date_desc", "Newest first"], ["date_asc", "Oldest first"], ["confidence_desc", "Highest confidence"], ["confidence_asc", "Lowest confidence"]]} />
      </div>

      {list.error && <p className="text-sm text-bad">Could not load history: {list.error}</p>}
      {list.data && total === 0 && (
        <Empty title="No analyses saved yet">
          Run an image in the <Link href="/studio" className="text-signal underline">Vision Studio</Link> with “Save to history” on, or try a <Link href="/batch" className="text-signal underline">batch</Link>.
        </Empty>
      )}

      {list.data && total > 0 && (
        <Panel label={`${total} record${total === 1 ? "" : "s"}`} right={list.loading ? <Loader2 className="h-4 w-4 animate-spin text-steel-400" /> : null}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="label text-left">
                  {["", "Component", "Confidence", "Model", "Inference", "Source", "Date", ""].map((h, i) => (
                    <th key={i} className="px-3 py-2 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((a) => (
                  <tr key={a.id} className={cn("cursor-pointer border-t border-ink-800 hover:bg-ink-850", open === a.id && "bg-ink-850")} onClick={() => setOpen(a.id)}>
                    <td className="px-3 py-2">
                      {a.thumbnail_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={imgSrc(a.thumbnail_url)!} alt="" className="h-10 w-10 border border-ink-700 object-cover" />
                      ) : (
                        <span className="flex h-10 w-10 items-center justify-center border border-ink-800 text-steel-600" title="Image not stored">
                          <ImageOff className="h-4 w-4" />
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <button className="text-left hover:text-signal" onClick={() => setOpen(a.id)}>{a.predicted_label}</button>
                      {a.filename && <p className="max-w-[220px] truncate font-mono text-[11px] text-steel-500">{a.filename}</p>}
                    </td>
                    <td className={cn("px-3 py-2 font-mono text-xs", a.low_confidence ? "text-amber" : "")}>
                      {pct(a.confidence)} {a.low_confidence && <AlertTriangle className="inline h-3 w-3" />}
                    </td>
                    <td className="px-3 py-2 text-xs text-steel-300">{a.model_id} <span className="text-steel-500">v{a.model_version}</span></td>
                    <td className="px-3 py-2 font-mono text-xs text-steel-400">{ms(a.inference_ms)}</td>
                    <td className="px-3 py-2 text-xs text-steel-400">{a.source}</td>
                    <td className="px-3 py-2 font-mono text-xs text-steel-400">{new Date(a.created_at).toLocaleString()}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          remove(a.id);
                        }}
                        className="p-1 text-steel-500 hover:text-bad"
                        aria-label={`Delete analysis of ${a.predicted_label}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-ink-700 px-4 py-2 text-xs text-steel-400">
            <span>
              {page * PAGE + 1}–{Math.min(total, (page + 1) * PAGE)} of {total}
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button size="sm" variant="ghost" disabled={(page + 1) * PAGE >= total} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        </Panel>
      )}

      {open && <DetailDrawer id={open} where={where} onClose={() => setOpen(null)} onDelete={remove} />}
    </div>
  );
}

function FilterSelect({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: [string, string][]; label: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-9 w-auto min-w-40" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(([v, l]) => (
          <SelectItem key={v} value={v}>{l}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function report(d: HistoryDetail) {
  return [
    "AutoVision AI — analysis report",
    `ID: ${d.id}`,
    `Date: ${new Date(d.created_at).toISOString()}`,
    `File: ${d.filename ?? "(not recorded)"}`,
    `Model: ${d.model_id} v${d.model_version}`,
    `Image: ${d.image_width}x${d.image_height}px`,
    "",
    `Prediction: ${d.predicted_label} (${pct(d.confidence, 2)})${d.low_confidence ? "  [UNCERTAIN]" : ""}`,
    "Top predictions:",
    ...d.top_predictions.map((t, i) => `  ${i + 1}. ${t.label.padEnd(32)} ${pct(t.probability, 2)}`),
    "",
    `Inference: ${ms(d.inference_ms)}   Preprocess: ${ms(d.preprocess_ms)}   Grad-CAM: ${ms(d.gradcam_ms)}`,
    d.gradcam_summary ? `Grad-CAM: ${d.gradcam_summary.text}` : "",
    "",
    "This is an image classification result. It does not diagnose faults or assess vehicle safety.",
  ].join("\n");
}

function DetailDrawer({ id, where, onClose, onDelete }: { id: string; where: Where; onClose: () => void; onDelete: (id: string) => void }) {
  const d = useApi(() => (where === "browser" ? getLocal(id) : api.historyDetail(id)), [id, where]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={onClose} role="dialog" aria-modal="true" aria-label="Analysis detail">
      <div className="h-full w-full max-w-lg overflow-y-auto border-l border-ink-700 bg-ink-900" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 flex items-center justify-between border-b border-ink-700 bg-ink-900 px-4 py-3">
          <p className="label">Analysis {id.slice(0, 8)}</p>
          <button onClick={onClose} aria-label="Close" className="text-steel-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>
        {d.loading && <Loader2 className="m-6 h-5 w-5 animate-spin text-steel-400" />}
        {d.data && (
          <div className="space-y-5 p-4">
            {(d.data.gradcam_url || d.data.thumbnail_url) && (
              <div className="grid grid-cols-2 gap-2">
                {d.data.thumbnail_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imgSrc(d.data.thumbnail_url)!} alt="Stored thumbnail" className="aspect-square w-full border border-ink-700 object-contain" />
                )}
                {d.data.gradcam_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={fileUrl(d.data.gradcam_url)!} alt="Stored Grad-CAM overlay" className="aspect-square w-full border border-ink-700 object-contain" />
                )}
              </div>
            )}
            <div>
              <p className="label">Prediction</p>
              <p className="display text-3xl font-medium">{d.data.predicted_label}</p>
              <p className={cn("font-mono", d.data.low_confidence ? "text-amber" : "text-signal")}>{pct(d.data.confidence, 2)}{d.data.low_confidence ? " · uncertain" : ""}</p>
            </div>
            <ul className="space-y-1">
              {d.data.top_predictions.map((t) => (
                <li key={t.class_id} className="flex justify-between border-b border-ink-800 py-1 text-sm">
                  <span>{t.label}</span>
                  <span className="font-mono text-xs text-steel-400">{pct(t.probability, 2)}</span>
                </li>
              ))}
            </ul>
            {d.data.gradcam_summary && <p className="text-sm text-steel-300">{d.data.gradcam_summary.text}</p>}
            <dl className="grid grid-cols-2 gap-3 font-mono text-xs">
              {[
                ["Model", `${d.data.model_id} v${d.data.model_version}`],
                ["Image", `${d.data.image_width}×${d.data.image_height}`],
                ["Inference", ms(d.data.inference_ms)],
                ["Grad-CAM", ms(d.data.gradcam_ms)],
                ["Source", d.data.source],
                ["Date", new Date(d.data.created_at).toLocaleString()],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="label">{k}</dt>
                  <dd className="mt-0.5 text-steel-200">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2 border-t border-ink-700 pt-4">
              <Button size="sm" onClick={() => downloadText(report(d.data!), `autovision-${id.slice(0, 8)}.txt`, "text/plain")}>
                <Download /> Report (.txt)
              </Button>
              <Button size="sm" onClick={() => downloadText(JSON.stringify(d.data, null, 2), `autovision-${id.slice(0, 8)}.json`, "application/json")}>
                <Download /> JSON
              </Button>
              <Button size="sm" variant="danger" className="ml-auto" onClick={() => onDelete(id)}>
                <Trash2 /> Delete
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
