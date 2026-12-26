import type { Component, Passport, Prediction } from "@/types/api";

/* 1200×675 PNG "part passport". Facts come from the component reference, the model's saved
   test-set evaluation (Passport) and the Prediction itself. */

const GOLD = "#c9a96e";

export function passportNumber(r: Prediction) {
  const seed = r.analysis_id ?? `${r.created_at}${r.predicted_class}`;
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return `AV-${h.toString(36).toUpperCase().padStart(7, "0").slice(0, 7)}`;
}

const load = (src: string) =>
  new Promise<HTMLImageElement>((ok, bad) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => bad(new Error("image failed to load"));
    im.src = src;
  });

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, lh: number, maxLines: number) {
  const words = text.split(/\s+/);
  let line = "", n = 0;
  for (let i = 0; i < words.length; i++) {
    const t = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(t).width > w && line) {
      if (n === maxLines - 1) {
        while (ctx.measureText(line + "…").width > w && line.length) line = line.slice(0, -1);
        ctx.fillText(line + "…", x, y + n * lh);
        return n + 1;
      }
      ctx.fillText(line, x, y + n * lh);
      n++;
      line = words[i];
    } else line = t;
  }
  if (line) ctx.fillText(line, x, y + n * lh);
  return n + 1;
}

export async function renderPassportCard(r: Prediction, photoUrl: string, c: Component | undefined, p: Passport | null): Promise<Blob> {
  const W = 1200, H = 675;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d")!;
  await document.fonts?.ready;
  const css = getComputedStyle(document.body);
  const sans = css.getPropertyValue("--font-archivo").trim() || "sans-serif";
  const mono = css.getPropertyValue("--font-jetbrains").trim() || "monospace";

  // paper: dark leather with guilloche-like rings
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#14120f");
  g.addColorStop(1, "#0a0b0c");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(201,169,110,.06)";
  for (let rr = 40; rr < 900; rr += 14) {
    ctx.beginPath();
    ctx.arc(W - 160, H + 60, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, W - 48, H - 48);
  ctx.strokeStyle = "rgba(201,169,110,.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(32, 32, W - 64, H - 64);

  // header
  ctx.fillStyle = GOLD;
  ctx.font = `12px ${mono}`;
  ctx.fillText("AUTOVISION AI  ·  PART PASSPORT", 64, 78);
  ctx.textAlign = "right";
  ctx.fillText(`NO. ${passportNumber(r)}   ${new Date(r.created_at).toLocaleDateString()}`, W - 64, 78);
  ctx.textAlign = "left";
  ctx.strokeStyle = "rgba(201,169,110,.3)";
  ctx.beginPath(); ctx.moveTo(64, 96); ctx.lineTo(W - 64, 96); ctx.stroke();

  // photo
  const P = { x: 64, y: 124, s: 300 };
  ctx.fillStyle = "#fff";
  ctx.fillRect(P.x, P.y, P.s, P.s);
  const im = await load(photoUrl);
  const sc = Math.min(P.s / im.width, P.s / im.height);
  ctx.drawImage(im, P.x + (P.s - im.width * sc) / 2, P.y + (P.s - im.height * sc) / 2, im.width * sc, im.height * sc);
  ctx.strokeStyle = GOLD;
  ctx.strokeRect(P.x - 0.5, P.y - 0.5, P.s + 1, P.s + 1);

  // stamp
  ctx.save();
  ctx.translate(P.x + 210, P.y + P.s + 70);
  ctx.rotate(-0.12);
  const col = r.low_confidence ? "#ff8a3d" : "#7fdc9a";
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = 3;
  ctx.strokeRect(-120, -34, 240, 68);
  ctx.lineWidth = 1;
  ctx.strokeRect(-113, -27, 226, 54);
  ctx.textAlign = "center";
  ctx.font = `700 22px ${sans}`;
  ctx.fillText(r.low_confidence ? "UNCERTAIN" : "IDENTIFIED", 0, -2);
  ctx.font = `13px ${mono}`;
  ctx.fillText(`${(r.confidence * 100).toFixed(1)}% · ${r.model_name}`, 0, 20);
  ctx.restore();

  // text column
  const X = 410, TW = W - 64 - X;
  ctx.fillStyle = "#8f8a80";
  ctx.font = `11px ${mono}`;
  ctx.fillText((c?.system_label ?? "VEHICLE SYSTEM").toUpperCase(), X, 140);
  ctx.fillStyle = "#f3efe6";
  let size = 48;
  ctx.font = `500 ${size}px ${sans}`;
  while (ctx.measureText(r.predicted_label).width > TW && size > 26) ctx.font = `500 ${(size -= 2)}px ${sans}`;
  ctx.fillText(r.predicted_label, X, 140 + size + 4);

  let y = 140 + size + 50;
  const field = (k: string, v: string, lines = 2) => {
    ctx.fillStyle = GOLD;
    ctx.font = `10px ${mono}`;
    ctx.fillText(k, X, y);
    ctx.fillStyle = "#d9d4c8";
    ctx.font = `15px ${sans}`;
    const n = wrap(ctx, v, X, y + 22, TW, 21, lines);
    y += 22 + n * 21 + 16;
  };
  field("WHAT IT DOES", c?.function ?? "Not in the component reference.");
  field("WHERE IT LIVES", c?.location ?? "Not in the component reference.");

  // record + look-alikes
  ctx.fillStyle = GOLD;
  ctx.font = `10px ${mono}`;
  ctx.fillText("MODEL TRACK RECORD", X, y);
  ctx.fillText("OFTEN MISTAKEN FOR", X + 300, y);
  ctx.fillStyle = "#f3efe6";
  ctx.font = `500 26px ${mono}`;
  ctx.fillText(p ? `${p.test_correct}/${p.test_images}` : "n/a", X, y + 32);
  ctx.fillStyle = "#8f8a80";
  ctx.font = `12px ${sans}`;
  ctx.fillText(p ? "held-out test photos right" : "no saved evaluation", X, y + 52);
  ctx.font = `14px ${sans}`;
  if (p && p.lookalikes.length) {
    p.lookalikes.forEach((l, i) => {
      ctx.fillStyle = "#d9d4c8";
      ctx.fillText(l.label, X + 300, y + 26 + i * 22);
      ctx.fillStyle = "#8f8a80";
      ctx.font = `12px ${mono}`;
      ctx.textAlign = "right";
      ctx.fillText(`×${l.count}`, W - 64, y + 26 + i * 22);
      ctx.textAlign = "left";
      ctx.font = `14px ${sans}`;
    });
  } else {
    ctx.fillStyle = "#8f8a80";
    ctx.fillText(p ? "No mix-ups in the test set" : "n/a", X + 300, y + 26);
  }

  ctx.fillStyle = "#6f6a61";
  ctx.font = `10px ${mono}`;
  ctx.fillText(`TEST SET: ${p ? `${p.total_test_images} HELD-OUT PHOTOS` : "N/A"}  ·  IDENTIFICATION ONLY · DOES NOT ASSESS WEAR, DAMAGE OR SAFETY`, 64, H - 56);

  return new Promise((ok, bad) => cv.toBlob((b) => (b ? ok(b) : bad(new Error("could not encode PNG"))), "image/png"));
}
