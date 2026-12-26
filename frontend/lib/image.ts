export type Area = { x: number; y: number; width: number; height: number };

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read the image in the browser."));
    img.src = src;
  });
}

/** Rotate (multiples of 90°) and crop an image in the browser, returning a JPEG blob. */
export async function renderEdit(src: string, rotation: number, area: Area | null): Promise<Blob> {
  const img = await load(src);
  const rot = ((rotation % 360) + 360) % 360;
  const swap = rot === 90 || rot === 270;
  const rc = document.createElement("canvas");
  rc.width = swap ? img.naturalHeight : img.naturalWidth;
  rc.height = swap ? img.naturalWidth : img.naturalHeight;
  const rctx = rc.getContext("2d")!;
  rctx.translate(rc.width / 2, rc.height / 2);
  rctx.rotate((rot * Math.PI) / 180);
  rctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

  const a = area ?? { x: 0, y: 0, width: rc.width, height: rc.height };
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(a.width));
  out.height = Math.max(1, Math.round(a.height));
  out.getContext("2d")!.drawImage(rc, a.x, a.y, a.width, a.height, 0, 0, out.width, out.height);
  return new Promise((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error("Export failed"))), "image/jpeg", 0.95));
}

export const ACCEPT = "image/jpeg,image/png,image/webp";
export const MAX_MB = 8;

export function checkFile(f: File): string | null {
  if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return `“${f.name}” is not a JPG, PNG or WEBP image.`;
  if (f.size > MAX_MB * 1e6) return `“${f.name}” is larger than ${MAX_MB} MB.`;
  return null;
}

export function downloadDataUrl(url: string, name: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
}

export function downloadText(text: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  downloadDataUrl(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
