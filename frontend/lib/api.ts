import type {
  Analytics, BatchResponse, CompareResponse, ComponentsResponse, HistoryDetail, HistoryItem, MetricsResponse,
  ModelSummary, Prediction, StreamEvent, RobustnessResult, RobustnessBenchmark, SimilarResult, ChallengeRound,
  ChallengeAnswer, Passport, TeachPrototypes, TeachEmbedding, TeachCheck, RouterInfo, RouterMode, ConsensusResult,
} from "@/types/api";

const RAW_API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
// A remote https API is reached through this site's /backend rewrite (see next.config.ts).
export const API_URL = RAW_API_URL.startsWith("https://") && process.env.NEXT_PUBLIC_API_PROXY !== "0" ? "/backend" : RAW_API_URL;

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } catch {}
    throw new ApiError(res.status, detail || `Request failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const fileUrl = (path: string | null | undefined) => (path ? `${API_URL}${path}` : null);

export const api = {
  consensus: (files: File[], modelId?: string) => {
    const body = new FormData();
    files.forEach((f) => body.append("files", f, f.name));
    if (modelId) body.append("model_id", modelId);
    return fetch(`${API_URL}/api/consensus`, { method: "POST", body }).then(handle<ConsensusResult>);
  },
  health: () => fetch(`${API_URL}/health`, { cache: "no-store" }).then(handle<{ status: string; models_available: string[]; default_model: string | null }>),
  models: () => fetch(`${API_URL}/api/models`, { cache: "no-store" }).then(handle<ModelSummary[]>),
  metrics: () => fetch(`${API_URL}/api/metrics`, { cache: "no-store" }).then(handle<MetricsResponse>),
  components: () => fetch(`${API_URL}/api/components`).then(handle<ComponentsResponse>),
  analytics: (days = 30) => fetch(`${API_URL}/api/analytics?days=${days}`, { cache: "no-store" }).then(handle<Analytics>),
  history: (params: Record<string, string | number | boolean | undefined>) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => v !== undefined && v !== "" && q.set(k, String(v)));
    return fetch(`${API_URL}/api/history?${q}`, { cache: "no-store" }).then(handle<{ total: number; items: HistoryItem[] }>);
  },
  historyDetail: (id: string) => fetch(`${API_URL}/api/history/${id}`, { cache: "no-store" }).then(handle<HistoryDetail>),
  deleteHistory: (id: string) => fetch(`${API_URL}/api/history/${id}`, { method: "DELETE" }).then(handle<void>),

  predict: (file: Blob, filename: string, opts: { modelId?: string; explain?: boolean; save?: boolean; saveImages?: boolean; mode?: RouterMode } = {}) =>
    fetch(`${API_URL}/api/predict`, { method: "POST", body: form(file, filename, opts) }).then(handle<Prediction>),

  compare: (file: Blob, filename: string, modelIds?: string[]) => {
    const fd = new FormData();
    fd.append("file", file, filename);
    if (modelIds?.length) fd.append("model_ids", modelIds.join(","));
    return fetch(`${API_URL}/api/compare`, { method: "POST", body: fd }).then(handle<CompareResponse>);
  },

  gradcam: (file: Blob, filename: string, modelId: string, classId: string) => {
    const fd = new FormData();
    fd.append("file", file, filename);
    fd.append("model_id", modelId);
    fd.append("class_id", classId);
    return fetch(`${API_URL}/api/gradcam`, { method: "POST", body: fd }).then(
      handle<{ class_id: string; label: string; probability: number; layer: string; gradcam_ms: number; heatmap_png: string; overlay_png: string; summary: import("@/types/api").GradCamSummary }>,
    );
  },

  batch: (files: { blob: Blob; name: string }[], modelId?: string, signal?: AbortSignal) => {
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f.blob, f.name));
    if (modelId) fd.append("model_id", modelId);
    fd.append("explain", "false");
    return fetch(`${API_URL}/api/batch`, { method: "POST", body: fd, signal }).then(handle<BatchResponse>);
  },

  robustness: (file: Blob, filename: string, modelId: string | undefined, severity: number) => {
    const fd = new FormData();
    fd.append("file", file, filename);
    if (modelId) fd.append("model_id", modelId);
    fd.append("severity", String(severity));
    return fetch(`${API_URL}/api/robustness`, { method: "POST", body: fd }).then(handle<RobustnessResult>);
  },
  robustnessBenchmark: () => fetch(`${API_URL}/api/robustness/benchmark`, { cache: "no-store" }).then(handle<RobustnessBenchmark>),

  similar: (file: Blob, filename: string, k = 8) => {
    const fd = new FormData();
    fd.append("file", file, filename);
    fd.append("k", String(k));
    return fetch(`${API_URL}/api/similar`, { method: "POST", body: fd }).then(handle<SimilarResult>);
  },

  router: () => fetch(`${API_URL}/api/router`).then(handle<RouterInfo>),
  passport: (classId: string, modelId?: string) =>
    fetch(`${API_URL}/api/passport/${encodeURIComponent(classId)}${modelId ? `?model_id=${encodeURIComponent(modelId)}` : ""}`).then(handle<Passport>),
  teachPrototypes: () => fetch(`${API_URL}/api/teach/prototypes`).then(handle<TeachPrototypes>),
  teachEmbed: (file: Blob, filename: string) => {
    const fd = new FormData();
    fd.append("file", file, filename);
    return fetch(`${API_URL}/api/teach/embed`, { method: "POST", body: fd }).then(handle<TeachEmbedding>);
  },
  teachCheck: (embedding_b64: string) =>
    fetch(`${API_URL}/api/teach/check`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ embedding_b64 }) }).then(handle<TeachCheck>),
  challengeRound: () => fetch(`${API_URL}/api/challenge/round`, { method: "POST" }).then(handle<ChallengeRound>),
  challengeAnswer: (roundId: string, choice: string, modelId?: string) => {
    const fd = new FormData();
    fd.append("round_id", roundId);
    fd.append("choice", choice);
    if (modelId) fd.append("model_id", modelId);
    return fetch(`${API_URL}/api/challenge/answer`, { method: "POST", body: fd }).then(handle<ChallengeAnswer>);
  },

  /** Streams real server-side stage events (NDJSON) for one analysis. */
  async predictStream(
    file: Blob,
    filename: string,
    opts: { modelId?: string; explain?: boolean; save?: boolean; saveImages?: boolean; mode?: RouterMode },
    onEvent: (e: StreamEvent) => void,
  ): Promise<Prediction> {
    const res = await fetch(`${API_URL}/api/predict/stream`, { method: "POST", body: form(file, filename, opts) });
    if (!res.ok || !res.body) await handle(res);
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let buf = "";
    let result: Prediction | null = null;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        const ev = JSON.parse(line) as StreamEvent;
        onEvent(ev);
        if (ev.stage === "error") throw new ApiError(ev.status, ev.detail);
        if (ev.stage === "done") result = ev.result;
      }
    }
    if (!result) throw new ApiError(500, "The analysis stream ended without a result.");
    return result;
  },
};

function form(file: Blob, filename: string, opts: { modelId?: string; explain?: boolean; save?: boolean; saveImages?: boolean; mode?: RouterMode }) {
  const fd = new FormData();
  fd.append("file", file, filename);
  if (opts.modelId) fd.append("model_id", opts.modelId);
  if (opts.mode) fd.append("mode", opts.mode);
  fd.append("explain", String(opts.explain ?? true));
  fd.append("save", String(opts.save ?? true));
  fd.append("save_images", String(opts.saveImages ?? false));
  return fd;
}
