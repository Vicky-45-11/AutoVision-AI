/* Analysis history kept in this browser (IndexedDB).
 *
 * The hosted backend runs on serverless instances whose disk is temporary, so records it saves do not
 * survive. This store keeps the same record shape on the user's own device instead. Only metadata is kept;
 * a small thumbnail is stored only when the user switched on "Keep image thumbnails". Nothing here is sent
 * anywhere. */
import type { HistoryDetail, HistoryItem, Prediction } from "@/types/api";

const DB = "autovision";
const STORE = "analyses";
const VERSION = 1;
const MAX_RECORDS = 500;

export type LocalQuery = { q?: string; model_id?: string; component?: string; sort?: string; limit?: number; offset?: number };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("This browser has no IndexedDB, so history cannot be kept here."));
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" }).createIndex("created_at", "created_at");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open browser storage."));
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  return new Promise<T | undefined>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => (db.close(), resolve(req ? req.result : undefined));
    t.onerror = () => (db.close(), reject(t.error));
    t.onabort = () => (db.close(), reject(t.error));
  });
}

export function recordFromPrediction(p: Prediction, source: string, thumbnail?: string | null): HistoryDetail {
  return {
    id: p.analysis_id ?? (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`),
    created_at: typeof p.created_at === "string" ? p.created_at : new Date(p.created_at).toISOString(),
    source,
    filename: p.filename,
    model_id: p.model_id,
    model_version: p.model_version,
    predicted_class: p.predicted_class,
    predicted_label: p.predicted_label,
    confidence: p.confidence,
    low_confidence: p.low_confidence,
    inference_ms: p.timings.inference_ms,
    image_width: p.image_width,
    image_height: p.image_height,
    thumbnail_url: thumbnail ?? null,
    gradcam_url: null,
    top_predictions: p.top_predictions,
    preprocess_ms: p.timings.preprocess_ms,
    gradcam_ms: p.timings.gradcam_ms ?? null,
    gradcam_summary: p.gradcam?.summary ?? null,
  };
}

export async function saveLocal(rec: HistoryDetail): Promise<void> {
  await tx("readwrite", (s) => s.put(rec));
  // keep the store bounded: drop the oldest records past the cap
  const all = await allRecords();
  if (all.length > MAX_RECORDS) {
    const drop = all.sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(0, all.length - MAX_RECORDS);
    await tx("readwrite", (s) => void drop.forEach((d) => s.delete(d.id)));
  }
}

async function allRecords(): Promise<HistoryDetail[]> {
  return ((await tx<HistoryDetail[]>("readonly", (s) => s.getAll() as IDBRequest<HistoryDetail[]>)) ?? []) as HistoryDetail[];
}

export async function queryLocal(q: LocalQuery): Promise<{ total: number; items: HistoryItem[] }> {
  let rows = await allRecords();
  const text = q.q?.trim().toLowerCase();
  if (text) rows = rows.filter((r) => r.predicted_label.toLowerCase().includes(text) || (r.filename ?? "").toLowerCase().includes(text) || r.predicted_class.includes(text));
  if (q.model_id) rows = rows.filter((r) => r.model_id === q.model_id);
  if (q.component) rows = rows.filter((r) => r.predicted_class === q.component);
  const sort = q.sort ?? "date_desc";
  rows.sort((a, b) =>
    sort === "date_asc" ? a.created_at.localeCompare(b.created_at)
    : sort === "confidence_desc" ? b.confidence - a.confidence
    : sort === "confidence_asc" ? a.confidence - b.confidence
    : b.created_at.localeCompare(a.created_at),
  );
  const offset = q.offset ?? 0;
  return { total: rows.length, items: rows.slice(offset, offset + (q.limit ?? rows.length)) };
}

export async function getLocal(id: string): Promise<HistoryDetail> {
  const r = await tx<HistoryDetail>("readonly", (s) => s.get(id) as IDBRequest<HistoryDetail>);
  if (!r) throw new Error("This record is no longer in this browser.");
  return r;
}

export async function deleteLocal(id: string): Promise<void> {
  await tx("readwrite", (s) => s.delete(id));
}

export async function clearLocal(): Promise<void> {
  await tx("readwrite", (s) => s.clear());
}

/** Small JPEG data URL from an image URL, for the optional local thumbnail. */
export async function thumbnailFrom(url: string, side = 160): Promise<string | null> {
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = side / Math.max(img.naturalWidth, img.naturalHeight);
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * Math.min(1, k)));
    c.height = Math.max(1, Math.round(img.naturalHeight * Math.min(1, k)));
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.8);
  } catch {
    return null;
  }
}
