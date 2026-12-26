import type { Prediction } from "@/types/api";

/* A 1200×630 PNG of one real analysis: the analysed photo (with the Grad-CAM overlay the API
   returned, if any), the top-3 probabilities, model, timings and the classification-only
   disclaimer. Everything on it comes from the Prediction object. */

const load = (src: string) =>
  new Promise<HTMLImageElement>((ok, bad) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => bad(new Error("image failed to load"));
    im.src = src;
  });

function contain(ctx: CanvasRenderingContext2D, im: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.min(w / im.width, h / im.height);
  const dw = im.width * s, dh = im.height * s;
  ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

export async function renderResultCard(r: Prediction, photoUrl: string, overlayUrl: string | null, systemLabel?: string): Promise<Blob> {
  const W = 1200, H = 630;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d")!;
  await document.fonts?.ready;
  const css = getComputedStyle(document.body);
  const sans = css.getPropertyValue("--font-archivo").trim() || "sans-serif";
  const mono = css.getPropertyValue("--font-jetbrains").trim() || "monospace";

  ctx.fillStyle = "#0a0b0c";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(255,255,255,.035)";
  for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke(); }
  for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke(); }

  // photo panel
  const P = { x: 40, y: 40, w: 520, h: 550 };
  ctx.fillStyle = "#101214";
  ctx.fillRect(P.x, P.y, P.w, P.h);
  contain(ctx, await load(photoUrl), P.x, P.y, P.w, P.h);
  if (overlayUrl) {
    try {
      contain(ctx, await load(overlayUrl), P.x, P.y, P.w, P.h);
    } catch {}
  }
  ctx.strokeStyle = "#4fd8e8";
  ctx.lineWidth = 2;
  const L = 28;
  for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const cx = P.x + sx * P.w, cy = P.y + sy * P.h, dx = sx ? -1 : 1, dy = sy ? -1 : 1;
    ctx.beginPath(); ctx.moveTo(cx, cy + dy * L); ctx.lineTo(cx, cy); ctx.lineTo(cx + dx * L, cy); ctx.stroke();
  }
  ctx.font = `11px ${mono}`;
  ctx.fillStyle = "rgba(10,11,12,.75)";
  ctx.fillRect(P.x + 12, P.y + P.h - 32, 220, 22);
  ctx.fillStyle = "#cfd5db";
  ctx.fillText(overlayUrl ? "GRAD-CAM · WHERE THE MODEL LOOKED" : "ANALYSED IMAGE", P.x + 20, P.y + P.h - 17);

  // text column
  const X = 610;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#e8ebee";
  ctx.font = `600 22px ${sans}`;
  ctx.fillText("AUTOVISION", X, 76);
  ctx.fillStyle = "#4fd8e8";
  ctx.fillText(" AI", X + ctx.measureText("AUTOVISION").width, 76);
  ctx.font = `11px ${mono}`;
  ctx.fillStyle = "#858e98";
  ctx.textAlign = "right";
  ctx.fillText(new Date(r.created_at).toLocaleString(), W - 40, 76);
  ctx.textAlign = "left";

  ctx.fillText((systemLabel ?? "Predicted component").toUpperCase(), X, 150);
  ctx.fillStyle = "#f3f2ee";
  let size = 50;
  ctx.font = `500 ${size}px ${sans}`;
  while (ctx.measureText(r.predicted_label).width > W - 40 - X && size > 26) ctx.font = `500 ${(size -= 2)}px ${sans}`;
  ctx.fillText(r.predicted_label, X, 150 + size + 6);

  const confY = 150 + size + 92;
  ctx.font = `11px ${mono}`;
  ctx.fillStyle = "#858e98";
  ctx.fillText("CONFIDENCE", X, confY - 34);
  ctx.font = `500 40px ${mono}`;
  ctx.fillStyle = r.low_confidence ? "#ff8a3d" : "#4fd8e8";
  ctx.fillText(`${(r.confidence * 100).toFixed(1)}%`, X, confY + 4);
  if (r.low_confidence) {
    ctx.font = `12px ${mono}`;
    ctx.fillText("UNCERTAIN · TREAT AS A GUESS", X + 190, confY - 4);
  }

  // top-3 bars
  let y = confY + 46;
  for (const [i, t] of r.top_predictions.slice(0, 3).entries()) {
    const bw = W - 40 - X - 80;
    ctx.fillStyle = "#1b1f23";
    ctx.fillRect(X, y, bw, 28);
    ctx.fillStyle = i === 0 ? "rgba(79,216,232,.35)" : "rgba(93,102,112,.3)";
    ctx.fillRect(X, y, Math.max(2, bw * t.probability), 28);
    ctx.fillStyle = "#e8ebee";
    ctx.font = `14px ${sans}`;
    ctx.fillText(t.label, X + 10, y + 19);
    ctx.font = `12px ${mono}`;
    ctx.fillStyle = "#aab2bb";
    ctx.textAlign = "right";
    ctx.fillText(`${(t.probability * 100).toFixed(2)}%`, W - 40, y + 19);
    ctx.textAlign = "left";
    y += 36;
  }

  // footer stats
  const fy = 540;
  ctx.strokeStyle = "#262b30";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(X, fy - 30); ctx.lineTo(W - 40, fy - 30); ctx.stroke();
  const stats: [string, string][] = [
    ["MODEL", r.model_name],
    ["INFERENCE", `${Math.round(r.timings.inference_ms)} ms`],
    ["IMAGE", `${r.image_width}×${r.image_height}`],
  ];
  stats.forEach(([k, v], i) => {
    const sx = X + i * 190;
    ctx.font = `10px ${mono}`;
    ctx.fillStyle = "#5d6670";
    ctx.fillText(k, sx, fy - 8);
    ctx.font = `13px ${sans}`;
    ctx.fillStyle = "#cfd5db";
    let label = v;
    while (ctx.measureText(label).width > 180 && label.length > 4) label = label.slice(0, -2);
    ctx.fillText(label === v ? v : label + "…", sx, fy + 12);
  });
  ctx.font = `10px ${mono}`;
  ctx.fillStyle = "#5d6670";
  ctx.fillText("IDENTIFICATION ONLY · DOES NOT ASSESS WEAR, DAMAGE OR SAFETY", X, H - 40);

  return new Promise((ok, bad) => cv.toBlob((b) => (b ? ok(b) : bad(new Error("could not encode PNG"))), "image/png"));
}
