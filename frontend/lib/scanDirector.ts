/* Scan Director: capture guidance from plain pixel statistics. It never reads the photo as a
   component, so nothing here is a prediction. The thresholds are heuristics that mirror the
   backend quality gate in backend/app/services/consensus.py, and they are not validated. */

export const MIN_SHARPNESS = 50; // variance of the Laplacian on a frame scaled to <= 512 px
export const UNDER_LUMA = 35; // mean grey level below this is too dark
export const OVER_LUMA = 225; // above this is too bright
export const LOW_CONTRAST = 18; // grey-level standard deviation below this is flat

export type Guidance = {
  ready: boolean;
  sharpness: number;
  meanLuma: number;
  contrast: number;
  tips: string[];
};

/** Grey levels (0-255) from RGBA pixels, Rec. 601 luma. */
export function toGrey(rgba: Uint8ClampedArray, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    out[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
  }
  return out;
}

/** Variance of the 4-neighbour Laplacian. Low values mean few sharp edges, so the frame is blurred. */
export function laplacianVariance(grey: Float32Array, width: number, height: number): number {
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const l = 4 * grey[i] - grey[i - 1] - grey[i + 1] - grey[i - width] - grey[i + width];
      sum += l;
      sumSq += l * l;
      n++;
    }
  }
  if (n === 0) return 0;
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

export function frameStats(grey: Float32Array, width: number, height: number) {
  let sum = 0;
  let sumSq = 0;
  for (const g of grey) {
    sum += g;
    sumSq += g * g;
  }
  const n = grey.length || 1;
  const mean = sum / n;
  return {
    meanLuma: mean,
    contrast: Math.sqrt(Math.max(0, sumSq / n - mean * mean)),
    sharpness: laplacianVariance(grey, width, height),
  };
}

/** Turns frame statistics into plain guidance. Ready only when no hard problem is found. */
export function guide(stats: { meanLuma: number; contrast: number; sharpness: number }): Guidance {
  const tips: string[] = [];
  if (stats.meanLuma < UNDER_LUMA) tips.push("Too dark. Add light or face the lamp.");
  if (stats.meanLuma > OVER_LUMA) tips.push("Too bright. Move out of direct light.");
  if (stats.sharpness < MIN_SHARPNESS) tips.push("Blurred. Hold still and let the camera focus.");
  if (stats.contrast < LOW_CONTRAST) tips.push("Low contrast. Use a plainer background.");
  const ready = stats.meanLuma >= UNDER_LUMA && stats.meanLuma <= OVER_LUMA && stats.sharpness >= MIN_SHARPNESS;
  if (ready && tips.length === 0) tips.push("Looks good. Fill the frame with one part, then capture.");
  return { ready, ...stats, tips };
}

/** Downscale a canvas source so the statistics stay cheap: longest side at most 512 px. */
export function scaleFor(width: number, height: number): { w: number; h: number } {
  const s = Math.min(1, 512 / Math.max(width, height));
  return { w: Math.max(1, Math.round(width * s)), h: Math.max(1, Math.round(height * s)) };
}
