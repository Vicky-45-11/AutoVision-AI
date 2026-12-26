/* Few-shot "teach a new part" maths, all in the browser: nearest class prototype on
   EfficientNetB0 global-average-pool features (cosine similarity on unit vectors). */

export function b64ToF32(b64: string): Float32Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer);
}

export function f32ToB64(v: Float32Array): string {
  const bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function dot(a: Float32Array, b: Float32Array, off = 0) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[off + i];
  return s;
}

/** Normalised mean of unit vectors, optionally leaving one out. */
export function prototype(vecs: Float32Array[], skip = -1): Float32Array | null {
  const use = vecs.filter((_, i) => i !== skip);
  if (!use.length) return null;
  const p = new Float32Array(use[0].length);
  for (const v of use) for (let i = 0; i < p.length; i++) p[i] += v[i];
  let n = 0;
  for (let i = 0; i < p.length; i++) n += p[i] * p[i];
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < p.length; i++) p[i] /= n;
  return p;
}

export type Known = { ids: string[]; labels: string[]; dim: number; protos: Float32Array };
export type Score = { id: string; label: string; sim: number; custom: boolean };

/** Cosine similarity of v to every known class prototype and to the custom one, best first. */
export function rank(v: Float32Array, known: Known, custom: Float32Array | null, customName: string): Score[] {
  const out: Score[] = known.ids.map((id, k) => ({ id, label: known.labels[k], sim: dot(v, known.protos, k * known.dim), custom: false }));
  if (custom) out.push({ id: "__custom__", label: customName, sim: dot(v, custom), custom: true });
  return out.sort((a, b) => b.sim - a.sim);
}

/** Leave-one-out check: is each photo matched to the custom part when its own vector is held out? */
export function leaveOneOut(vecs: Float32Array[], known: Known, name: string) {
  return vecs.map((v, i) => {
    const r = rank(v, known, prototype(vecs, i), name);
    return { ok: r[0].custom, best: r[0], bestKnown: r.find((s) => !s.custom)! };
  });
}
