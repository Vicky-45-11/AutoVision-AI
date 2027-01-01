"use client";
import { explainNotes } from "@/lib/explain";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Cropper from "react-easy-crop";
import { AlertTriangle, Sparkles, Camera, Download, Share2, ClipboardPaste, Crop, FlaskConical, FolderOpen, GitCompare, Images, Loader2, RotateCcw, RotateCw, ScanLine, Upload, X } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Panel, Stat } from "@/components/ui/panel";
import { Switch } from "@/components/ui/switch";
import { api, ApiError } from "@/lib/api";
import { ACCEPT, checkFile, downloadDataUrl, renderEdit, type Area } from "@/lib/image";
import { SAMPLES } from "@/lib/samples";
import { cn, ms, pct } from "@/lib/utils";
import { useApi } from "@/hooks/useApi";
import { useClientValue } from "@/hooks/useClientValue";
import type { CompareResponse, Prediction, RouterMode, SimilarResult, StreamEvent } from "@/types/api";
import { handOff, takeHandOff } from "@/lib/handoff";
import { WebcamDialog } from "./WebcamDialog";
import { SimilarImages } from "./SimilarImages";
import { ModelCards } from "./ModelCards";
import { RouterPicker } from "./RouterPicker";
import { RoutingTrail } from "./RoutingTrail";
import { IdleBay } from "./IdleBay";
import { ConfidenceRing } from "./ConfidenceRing";
import { CarLocator } from "./CarLocator";
import { StageList, initialStages, type StageKey, type StageState } from "./StageList";
import { GradCamViewer, type CamView } from "./GradCamViewer";
import { ComponentInfo } from "./ComponentInfo";
import { PartPassport } from "./PartPassport";
import { Showroom } from "./Showroom";
import { CompareTable } from "./CompareTable";
import { ScanHud } from "./ScanHud";
import { renderResultCard } from "@/lib/resultCard";
import { play, startSpool, stopSpool } from "@/lib/sfx";
import { recordFromPrediction, saveLocal, thumbnailFrom } from "@/lib/localHistory";

type Source = { url: string; name: string };

export function Studio() {
  const models = useApi(() => api.models());
  const comps = useApi(() => api.components());
  const routerInfo = useApi(() => api.router());
  const [chosenMode, setMode] = useState<RouterMode | "">("");
  const [chosenModel, setModelId] = useState("");
  const [explain, setExplain] = useState(true);
  const [save, setSave] = useState(true);
  const [saveImages, setSaveImages] = useState(false);

  const [src, setSrc] = useState<Source | null>(null);
  const [rotation, setRotation] = useState(0);
  const [cropMode, setCropMode] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [analysedUrl, setAnalysedUrl] = useState<string | null>(null);
  const analysedBlob = useRef<Blob | null>(null);

  const [stages, setStages] = useState<Record<StageKey, StageState>>(initialStages);
  const [busy, setBusy] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [cardState, setCardState] = useState<"idle" | "busy">("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Prediction | null>(null);
  const [cam, setCam] = useState<CamView | null>(null);
  const [camLoading, setCamLoading] = useState<string | null>(null);
  const [compare, setCompare] = useState<CompareResponse | null>(null);
  const [comparing, setComparing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [webcam, setWebcam] = useState(false);
  const [similar, setSimilar] = useState<SimilarResult | null>(null);
  const [similarState, setSimilarState] = useState<"idle" | "loading" | "error">("idle");
  const [showroom, setShowroom] = useState(false);
  const router = useRouter();

  const fileInput = useRef<HTMLInputElement>(null);
  const camInput = useRef<HTMLInputElement>(null);

  const defaultModel = models.data?.find((m) => m.is_default) ?? models.data?.find((m) => m.available);
  const urlModel = useClientValue(() => new URLSearchParams(window.location.search).get("model") ?? "", "");
  const linkedModel = models.data?.find((m) => m.id === urlModel && m.available)?.id;
  const modelId = chosenModel || linkedModel || defaultModel?.id || "";
  const mode: RouterMode = chosenMode || (linkedModel ? "manual" : "auto");
  const modelNames = useMemo(() => Object.fromEntries((models.data ?? []).map((m) => [m.id, m.display_name])), [models.data]);

  // sound design (only when the user has turned sound on): turbo spool while scanning, chime on a result
  useEffect(() => {
    if (busy) startSpool();
    else stopSpool();
    return () => stopSpool();
  }, [busy]);
  const resultKey = result ? `${result.created_at}${result.predicted_class}` : null;
  useEffect(() => {
    if (resultKey) play("chime");
  }, [resultKey]);

  const resetResult = () => {
    setResult(null);
    setCam(null);
    setCompare(null);
    setSimilar(null);
    setSimilarState("idle");
    setError(null);
    setStages(initialStages());
  };

  const loadFile = useCallback((f: File) => {
    const err = checkFile(f);
    if (err) return setError(err);
    setSrc((old) => {
      if (old?.url.startsWith("blob:")) URL.revokeObjectURL(old.url);
      return { url: URL.createObjectURL(f), name: f.name };
    });
    setRotation(0);
    setCropMode(false);
    setArea(null);
    setZoom(1);
    resetResult();
  }, []);

  // Paste an image from the clipboard anywhere on the page.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items ?? []).find((i) => i.type.startsWith("image/"));
      const f = item?.getAsFile();
      if (f) {
        e.preventDefault();
        loadFile(new File([f], f.name && f.name !== "image.png" ? f.name : `pasted-${Date.now()}.${f.type.split("/")[1] || "png"}`, { type: f.type }));
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [loadFile]);

  // Ctrl/Cmd + Enter runs the analysis.
  const analyseRef = useRef<() => void>(() => {});
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        analyseRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // An image handed over from another page (e.g. the command palette or Robustness Lab).
  useEffect(() => {
    const h = takeHandOff();
    if (h) queueMicrotask(() => loadFile(new File([h.blob], h.name, { type: h.blob.type || "image/jpeg" })));
  }, [loadFile]);

  function openCamera() {
    if (typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function") setWebcam(true);
    else camInput.current?.click();
  }

  async function findSimilar(blob: Blob, name: string) {
    setSimilarState("loading");
    try {
      setSimilar(await api.similar(blob, name));
      setSimilarState("idle");
    } catch {
      setSimilarState("error");
    }
  }

  function sendTo(path: string) {
    if (!analysedBlob.current) return;
    handOff(analysedBlob.current, src?.name ?? "image.jpg");
    router.push(path);
  }

  const loadSample = (i: number) => {
    const s = SAMPLES[i];
    setSrc({ url: s.file, name: s.file.split("/").pop()! });
    setRotation(0);
    setCropMode(false);
    setArea(null);
    resetResult();
  };

  useEffect(() => {
    analyseRef.current = () => {
      if (src && !busy && modelId) void analyse();
    };
  });

  const set = (k: StageKey, s: StageState) => setStages((p) => ({ ...p, [k]: s }));

  async function analyse() {
    if (!src) return;
    resetResult();
    setStartedAt(performance.now());
    setBusy(true);
    try {
      set("upload", { status: "active" });
      const blob = await renderEdit(src.url, rotation, cropMode ? area : null);
      analysedBlob.current = blob;
      setAnalysedUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(blob);
      });
      const t0 = performance.now();
      const onEvent = (e: StreamEvent) => {
        switch (e.stage) {
          case "validating":
            set("upload", { status: "done", detail: `${(blob.size / 1024).toFixed(0)} KB · ${ms(performance.now() - t0)}` });
            set("validate", { status: "active" });
            break;
          case "validated":
            set("validate", { status: "done", detail: `${e.width}×${e.height} · ${ms(e.validate_ms)}` });
            break;
          case "preprocessing":
            set("preprocess", { status: "active", detail: `${e.image_size}px · ${e.mode}` });
            break;
          case "inference":
            setStages((p) => ({ ...p, preprocess: { ...p.preprocess, status: "done" }, inference: { status: "active" } }));
            break;
          case "inference_done":
            set("inference", { status: "done", detail: ms(e.inference_ms) });
            if (!explain) set("explain", { status: "skipped" });
            break;
          case "explain":
            set("explain", { status: "active" });
            break;
          case "explain_done":
            set("explain", { status: "done", detail: ms(e.gradcam_ms) });
            set("results", { status: "active" });
            break;
        }
      };
      const res = await api.predictStream(blob, src.name, { modelId, explain, save, saveImages, mode }, onEvent);
      setResult(res);
      if (save) void keepInBrowser(res, blob, saveImages);
      if (res.gradcam)
        setCam({ classId: res.gradcam.class_id, label: res.gradcam.label, heatmap: res.gradcam.heatmap_png, overlay: res.gradcam.overlay_png, summary: res.gradcam.summary, layer: res.gradcam.layer, ms: res.timings.gradcam_ms });
      set("results", { status: "done", detail: `total ${ms(res.timings.total_ms)}` });
      void findSimilar(blob, src.name);
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : e instanceof TypeError ? "Could not reach the inference API. Is the backend running?" : (e as Error).message;
      setError(msg);
      setStages((p) => {
        const n = { ...p };
        (Object.keys(n) as StageKey[]).forEach((k) => n[k].status === "active" && (n[k] = { status: "error" }));
        return n;
      });
    } finally {
      setBusy(false);
    }
  }

  async function explainClass(classId: string) {
    if (!result || !analysedBlob.current || classId === cam?.classId) return;
    setCamLoading(classId);
    try {
      const r = await api.gradcam(analysedBlob.current, src?.name ?? "image.jpg", result.model_id, classId);
      setCam({ classId: r.class_id, label: r.label, heatmap: r.heatmap_png, overlay: r.overlay_png, summary: r.summary, layer: r.layer, ms: r.gradcam_ms });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCamLoading(null);
    }
  }

  async function resultCard(share: boolean) {
    if (!result || !analysedUrl) return;
    setCardState("busy");
    try {
      const blob = await renderResultCard(result, analysedUrl, cam?.overlay ?? null, comps.data?.components.find((c) => c.id === result.predicted_class)?.system_label);
      const name = `autovision-${result.predicted_class}-${(result.analysis_id ?? result.created_at.replace(/\D/g, "")).slice(0, 8)}.png`;
      const file = new File([blob], name, { type: "image/png" });
      if (share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `AutoVision AI: ${result.predicted_label}` }).catch(() => {});
      } else {
        const url = URL.createObjectURL(blob);
        downloadDataUrl(url, name);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (e) {
      setError(`Could not make the result card: ${(e as Error).message}`);
    } finally {
      setCardState("idle");
    }
  }

  async function runCompare() {
    if (!analysedBlob.current) return;
    setComparing(true);
    try {
      setCompare(await api.compare(analysedBlob.current, src?.name ?? "image.jpg"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setComparing(false);
    }
  }

  const component = useMemo(() => comps.data?.components.find((c) => c.id === result?.predicted_class), [comps.data, result]);
  const dist = useMemo(() => {
    if (!result) return [];
    const top = result.distribution.slice(0, 10).map((d) => ({ name: d.label, p: +(d.probability * 100).toFixed(2) }));
    const rest = result.distribution.slice(10).reduce((s, d) => s + d.probability, 0);
    return rest > 0 ? [...top, { name: `Other ${result.distribution.length - 10}`, p: +(rest * 100).toFixed(2) }] : top;
  }, [result]);

  const canShare = useClientValue(() => typeof navigator.share === "function" && typeof navigator.canShare === "function", false);
  const noModels = models.data && !models.data.some((m) => m.available);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label flex items-center gap-3"><span className="h-px w-8 bg-gold" /><span className="text-gold-soft">Workspace · AV-01</span></p>
          <h1 className="display text-4xl font-medium text-paper sm:text-5xl">
            <span className="av-platinum">Vision</span> <span className="font-serif font-normal italic tracking-normal av-gold-text">Studio</span>
          </h1>
          <p className="mt-2 max-w-xl text-sm text-steel-400">Identify a car part from one photo, see where the network looked, and cross-check it against every trained model.</p>
        </div>
        {models.data && !models.error && (
          <dl className="flex divide-x divide-ink-700 border border-ink-700 bg-ink-900/60 font-mono text-[11px] uppercase tracking-[0.12em]">
            {[
              ["Models", String(models.data.filter((m) => m.available).length)],
              ["Classes", String(defaultModel?.num_classes ?? 50)],
              ["Best test acc.", pct(Math.max(...models.data.map((m) => m.metrics?.test_accuracy ?? 0)))],
            ].map(([k, v]) => (
              <div key={k} className="px-4 py-2">
                <dt className="text-steel-500">{k}</dt>
                <dd className="mt-0.5 text-sm text-paper">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {models.error && <p className="text-sm text-bad">Inference API unreachable: start the backend and reload.</p>}
        {noModels && <p className="text-sm text-amber">No trained models are installed on the API.</p>}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        {/* LEFT: input */}
        <div className="av-pane min-w-0 space-y-6 xl:sticky xl:top-24 xl:max-h-[calc(100dvh-7rem)] xl:self-start xl:overflow-y-auto xl:pr-1">
          <Panel
            label="Input image"
            right={
              src && (
                <button onClick={() => (setSrc(null), resetResult())} className="text-steel-400 hover:text-white" aria-label="Remove image">
                  <X className="h-4 w-4" />
                </button>
              )
            }
          >
            <div
              className={cn("relative m-4 aspect-[4/3] border border-dashed transition-colors", dragOver ? "border-signal bg-signal/5" : "border-ink-600", src && "border-solid")}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) loadFile(f);
              }}
            >
              {!src && (
                <div className="bg-grid absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
                  <Upload className="h-8 w-8 text-steel-500" />
                  <div>
                    <p className="text-steel-200">Drop a component photo here</p>
                    <p className="mt-1 text-xs text-steel-500">JPG, PNG or WEBP · up to 8 MB · one part per photo works best</p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button size="sm" onClick={() => fileInput.current?.click()}>
                      <FolderOpen /> Browse files
                    </Button>
                    <Button size="sm" onClick={openCamera}>
                      <Camera /> Use camera
                    </Button>
                  </div>
                  <p className="flex items-center gap-1.5 text-xs text-steel-500">
                    <ClipboardPaste className="h-3.5 w-3.5" /> or paste an image with Ctrl/⌘ + V
                  </p>
                </div>
              )}
              {src && cropMode && (
                <Cropper image={src.url} crop={crop} zoom={zoom} rotation={rotation} aspect={1} onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={(_, px) => setArea(px)} objectFit="contain" />
              )}
              {src && !cropMode && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={src.url} alt="Selected component" className="absolute inset-0 h-full w-full object-contain transition-transform" style={{ transform: `rotate(${rotation}deg)` }} />
              )}
              {busy && <ScanHud stages={stages} startedAt={startedAt} model={models.data?.find((m) => m.id === modelId)?.display_name ?? modelId} />}
            </div>
            <input ref={fileInput} type="file" accept={ACCEPT} className="hidden" onChange={(e) => e.target.files?.[0] && loadFile(e.target.files[0])} />
            <input ref={camInput} type="file" accept={ACCEPT} capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && loadFile(e.target.files[0])} />
            {src && (
              <div className="flex flex-wrap items-center gap-2 border-t border-ink-700 px-4 py-3">
                <Button size="sm" variant="ghost" onClick={() => setRotation((r) => r - 90)} aria-label="Rotate left">
                  <RotateCcw />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setRotation((r) => r + 90)} aria-label="Rotate right">
                  <RotateCw />
                </Button>
                <Button size="sm" variant={cropMode ? "signal" : "ghost"} onClick={() => setCropMode((c) => !c)} aria-pressed={cropMode}>
                  <Crop /> {cropMode ? "Cropping (square)" : "Crop"}
                </Button>
                <span className="mx-1 h-5 w-px bg-ink-700" />
                <Button size="sm" variant="ghost" onClick={() => fileInput.current?.click()}>
                  Replace
                </Button>
                <span className="ml-auto truncate font-mono text-[11px] text-steel-500">{src.name}</span>
              </div>
            )}
          </Panel>

          <Panel label="Sample images · held-out test split">
            <div className="grid grid-cols-5 gap-2 p-4 sm:grid-cols-7 xl:grid-cols-7">
              {SAMPLES.map((s, i) => (
                <button key={s.file} onClick={() => loadSample(i)} className={cn("aspect-square overflow-hidden border bg-white", src?.url === s.file ? "border-signal" : "border-ink-700 hover:border-steel-400")} title={s.label} aria-label={`Load sample: ${s.label}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.file} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </Panel>

          <Panel label="Analysis settings">
            <div className="grid gap-4 p-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <p className="label">Model routing</p>
                <RouterPicker info={routerInfo.data ?? undefined} value={mode} onChange={setMode} names={modelNames} />
                {mode === "manual" && models.data && <ModelCards models={models.data} value={modelId} onChange={setModelId} />}
              </div>
              <div className="grid gap-2 sm:col-span-2 sm:grid-cols-3">
                <Toggle label="Grad-CAM explanation" hint="Heat map of where it looked" checked={explain} onChange={setExplain} />
                <Toggle label="Save to history" hint="Metadata only" checked={save} onChange={(v) => (setSave(v), !v && setSaveImages(false))} />
                <Toggle label="Keep image thumbnails" hint="Off by default" checked={saveImages} onChange={setSaveImages} disabled={!save} />
              </div>
            </div>
            <div className="border-t border-ink-700 p-4">
              <button type="button" className="av-cta flex h-14 w-full items-center justify-center gap-2.5 text-base font-medium tracking-wide transition-shadow" disabled={!src || busy || !modelId} onClick={analyse}>
                <span className="av-start" aria-hidden>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />}</span> {busy ? "Analysing…" : "Analyse component"}
                {!busy && src && <kbd className="ml-2 border border-black/20 px-1.5 py-0.5 font-mono text-[10px]">Ctrl/⌘ ↵</kbd>}
              </button>
            </div>
          </Panel>
        </div>

        {/* RIGHT: results */}
        <div className={cn("min-w-0 space-y-6", !result && "xl:sticky xl:top-24 xl:self-start")}>
          <Panel label="Processing">
            <div className="p-4">
              <StageList stages={stages} />
              {error && (
                <p className="mt-4 flex items-start gap-2 border border-bad/40 bg-bad/5 p-3 text-sm text-bad" role="alert">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                </p>
              )}
            </div>
          </Panel>

          {result && (
            <>
              <Panel label="Classification" right={<span className="font-mono text-[11px] text-steel-500">{result.analysis_id ? `ID ${result.analysis_id.slice(0, 8)}` : "not saved"}</span>}>
                <div className="space-y-5 p-4">
                  {result.low_confidence && result.reliability?.band !== "review" && (
                    <div className="av-hazard flex items-start gap-2 border border-amber/40 p-3 pt-5 text-sm text-amber" role="alert" data-testid="unreliable">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <p className="font-medium">Not reliably identified</p>
                        <p className="mt-0.5 text-amber/80">{result.warning} Treat the label below as a guess.</p>
                      </div>
                    </div>
                  )}
                  {result.reliability?.band === "review" && (
                    <p className="flex items-start gap-2 border border-amber/30 bg-amber/[0.04] p-3 text-sm text-amber/90" role="status" data-testid="review-band">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {result.warning}
                    </p>
                  )}
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="label">{component?.system_label ?? "Predicted component"}</p>
                      <p className="display av-platinum mt-1 text-4xl font-medium">{result.predicted_label}</p>
                    </div>
                    <ConfidenceRing value={result.confidence} warn={result.low_confidence} />
                  </div>
                  <CarLocator system={component?.system} systemLabel={component?.system_label} />
                  <div>
                    <p className="label mb-2">Top {result.top_predictions.length} predictions</p>
                    <ul className="space-y-1.5">
                      {result.top_predictions.map((t, i) => (
                        <li key={t.class_id} className="grid grid-cols-[18px_1fr_64px] items-center gap-2 text-sm">
                          <span className="font-mono text-xs text-steel-500">{i + 1}</span>
                          <span className="relative h-6 overflow-hidden bg-ink-800">
                            <span className={cn("absolute inset-y-0 left-0", i === 0 ? "bg-signal/30" : "bg-steel-500/20")} style={{ width: pct(t.probability) }} />
                            <span className="relative px-2 leading-6 text-steel-100">{t.label}</span>
                          </span>
                          <span className="text-right font-mono text-xs text-steel-300">{pct(t.probability, 2)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="grid grid-cols-2 gap-4 border-t border-ink-700 pt-4 sm:grid-cols-4">
                    <Stat label="Model" value={<span className="block break-words font-sans text-sm leading-tight">{result.model_name}</span>} hint={`v${result.model_version}`} />
                    <Stat label="Inference" value={ms(result.timings.inference_ms)} hint={`total ${ms(result.timings.total_ms)}`} />
                    <Stat label="Image" value={`${result.image_width}×${result.image_height}`} hint="pixels, as uploaded" />
                    <Stat label="Analysed" value={<span className="font-sans text-sm">{new Date(result.created_at).toLocaleTimeString()}</span>} hint={new Date(result.created_at).toLocaleDateString()} />
                  </div>
                  {result.reliability?.calibrated && (
                    <p className="text-[11px] leading-relaxed text-steel-500">
                      Confidence is calibrated (temperature scaling fitted on the validation split){result.raw_softmax != null && <>; raw softmax score {pct(result.raw_softmax, 1)}</>}. It is the model&apos;s estimate, not a guarantee.
                    </p>
                  )}
                  <ul className="list-disc space-y-1 pl-5 text-[11px] leading-relaxed text-steel-500" data-testid="explain-notes">
                    {explainNotes(result).map((n) => <li key={n}>{n}</li>)}
                  </ul>
                  {result.routing && <RoutingTrail routing={result.routing} labelOf={(id) => comps.data?.components.find((c) => c.id === id)?.name ?? id} />}
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="primary" onClick={() => (setShowroom(true), play("chime"))} data-testid="open-showroom">
                      <Sparkles /> Showroom
                    </Button>
                    <Button size="sm" onClick={runCompare} disabled={comparing}>
                      {comparing ? <Loader2 className="animate-spin" /> : <GitCompare />} Run on all models
                    </Button>
                    <Button size="sm" onClick={() => sendTo("/robustness")}>
                      <FlaskConical /> Stress-test this image
                    </Button>
                    <Button size="sm" onClick={() => resultCard(false)} disabled={cardState === "busy"}>
                      {cardState === "busy" ? <Loader2 className="animate-spin" /> : <Download />} Result card
                    </Button>
                    {canShare && (
                      <Button size="sm" onClick={() => resultCard(true)} disabled={cardState === "busy"}>
                        <Share2 /> Share
                      </Button>
                    )}
                  </div>
                </div>
              </Panel>

              <Panel label="Part passport" right={<span className="font-mono text-[11px] text-steel-500">facts + test-set record</span>}>
                <PartPassport result={result} component={component} photoUrl={analysedUrl} canShare={canShare} />
              </Panel>

              {compare && (
                <Panel label="Model comparison · same image">
                  <div className="p-4">
                    <CompareTable data={compare} />
                  </div>
                </Panel>
              )}

              {cam && analysedUrl && (
                <Panel label="Explainability · Grad-CAM">
                  <GradCamViewer original={analysedUrl} cam={cam} candidates={result.top_predictions.slice(0, 5)} onSelectClass={explainClass} loadingClass={camLoading} />
                </Panel>
              )}

              <Panel label="Similar training images" right={<Images className="h-4 w-4 text-steel-500" />}>
                {similar ? (
                  <SimilarImages data={similar} predictedClass={result.predicted_class} />
                ) : (
                  <p className="p-4 text-sm text-steel-500">
                    {similarState === "loading" ? "Searching the training set…" : similarState === "error" ? "The similarity index is not available on this API." : ""}
                  </p>
                )}
              </Panel>

              <Panel label={`Probability distribution · ${result.distribution.length} classes`}>
                <div className="h-72 p-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dist} layout="vertical" margin={{ left: 8, right: 24 }}>
                      <XAxis type="number" domain={[0, 100]} tick={{ fill: "#858e98", fontSize: 11 }} tickFormatter={(v) => `${v}%`} stroke="#353b42" />
                      <YAxis type="category" dataKey="name" width={140} tick={{ fill: "#cfd5db", fontSize: 11 }} stroke="#353b42" />
                      <Tooltip cursor={{ fill: "#1b1f23" }} contentStyle={{ background: "#101214", border: "1px solid #353b42", fontSize: 12 }} formatter={(v) => [`${v}%`, "probability"]} />
                      <Bar dataKey="p" fill="#4fd8e8" isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Panel>

              <Panel label="Component reference">{comps.data && <ComponentInfo c={component} all={comps.data.components} />}</Panel>
            </>
          )}
          {!result && <IdleBay model={models.data?.find((m) => m.id === modelId)} hasImage={!!src} />}
        </div>
      </div>
      {result && <Showroom open={showroom} onOpenChange={setShowroom} result={result} component={component} photoUrl={analysedUrl} />}
      <WebcamDialog open={webcam} onOpenChange={setWebcam} onCapture={loadFile} />
    </div>
  );
}

function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cn("flex items-start justify-between gap-3 border p-3 transition-colors", checked ? "border-signal/40 bg-signal/[0.04]" : "border-ink-700 bg-ink-950/40", disabled && "opacity-40")}>
      <span>
        <span className="block text-sm text-steel-200">{label}</span>
        {hint && <span className="block text-xs text-steel-500">{hint}</span>}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={label} />
    </label>
  );
}

/* Save the record in this browser too: the hosted backend's disk is temporary, so its history does not persist. */
async function keepInBrowser(res: Prediction, blob: Blob, withThumb: boolean) {
  let thumb: string | null = null;
  if (withThumb) {
    const url = URL.createObjectURL(blob);
    thumb = await thumbnailFrom(url);
    URL.revokeObjectURL(url);
  }
  try {
    await saveLocal(recordFromPrediction(res, "studio", thumb));
  } catch {
    /* browser storage unavailable (private mode, quota): the result is still shown */
  }
}
