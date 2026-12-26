/* eslint-disable @typescript-eslint/ban-ts-comment, prefer-const */
// @ts-nocheck -- canvas drawing ported verbatim from the in-browser edition (web-demo/index.html)
/* Ignition launch sequence. Push-to-start, cluster backlight, needle sweep with bulb check,
   cranking, the engine catching with a rev blip, then idle. The right-hand SYSTEM dial is a
   real boot gauge: it fills only as each startup check really finishes (S.steps of 3). The
   odometer rolls the project's real dataset figures. Nothing here is a model output. */
export type IgnitionState = { steps: number };

export function makeIgnition(ctx: CanvasRenderingContext2D, MONO: string, S: IgnitionState) {
  const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : 1 - Math.pow(1 - t, 3));
  const clamp = (v) => Math.max(0, Math.min(1, v));
  function lamp(kind, x, y, sz, on) {
    ctx.save(); ctx.translate(x, y); ctx.strokeStyle = ctx.fillStyle = on ? (kind === "oil" ? "#ff6b6b" : "#ffb84d") : "#262b30"; ctx.lineWidth = 1.6;
    if (on) { ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 10; }
    if (kind === "bat") { ctx.strokeRect(-sz, -sz * 0.6, sz * 2, sz * 1.3); ctx.fillRect(-sz * 0.7, -sz * 0.85, sz * 0.35, sz * 0.25); ctx.fillRect(sz * 0.35, -sz * 0.85, sz * 0.35, sz * 0.25); }
    else if (kind === "oil") { ctx.beginPath(); ctx.moveTo(-sz, sz * 0.4); ctx.lineTo(sz * 0.6, sz * 0.4); ctx.lineTo(sz, -sz * 0.2); ctx.lineTo(sz * 0.3, -sz * 0.1); ctx.lineTo(-sz * 0.2, -sz * 0.5); ctx.lineTo(-sz, -sz * 0.5); ctx.closePath(); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(0, 0, sz * 0.8, 0.6, Math.PI * 2 - 0.6); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-sz * 0.2, -sz * 0.3); ctx.lineTo(-sz * 0.2, sz * 0.3); ctx.moveTo(sz * 0.2, -sz * 0.3); ctx.lineTo(sz * 0.2, sz * 0.3); ctx.stroke(); }
    ctx.restore();
  }
  /* Ignition, v2. Push-to-start, cluster backlight, needle sweep with bulb check, starter
     cranking, the engine catching with a rev blip, then idle. The right-hand dial is a
     real boot gauge: it fills only as each loading step finishes. The odometer rolls the
     project's real dataset figures. Nothing here is a model output. */
  const IG = { shakeSeed: Math.random() * 100 };
  function rpmAt(t) {
    if (t < 0.95) return 0;
    if (t < 1.65) { const k = (t - 0.95) / 0.7; return 8000 * Math.sin(Math.PI * Math.min(1, k)) ** 1.4; }        // gauge sweep
    if (t < 1.98) return 180 + 90 * Math.abs(Math.sin(t * 46)) + 40 * Math.sin(t * 17);                              // cranking
    if (t < 2.16) return 300 + (2700 - 300) * ease((t - 1.98) / 0.18);                                               // catch + blip
    const d = t - 2.16;
    return 800 + 1900 * Math.exp(-d * 4.2) * Math.cos(d * 6.5) + 14 * Math.sin(t * 23) + 8 * Math.sin(t * 37);       // settle, idle wobble
  }
  function dial(x, y, r, a0, span, back) {
    // chrome bezel with a cool highlight, dark face, and backlight glow
    const bz = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    bz.addColorStop(0, "#5d666f"); bz.addColorStop(0.35, "#1b1f23"); bz.addColorStop(0.6, "#8a939c"); bz.addColorStop(1, "#14171a");
    ctx.lineWidth = Math.max(3, r * 0.045); ctx.strokeStyle = bz;
    ctx.beginPath(); ctx.arc(x, y, r * 1.06, 0, 7); ctx.stroke();
    const face = ctx.createRadialGradient(x, y - r * 0.3, r * 0.1, x, y, r * 1.05);
    face.addColorStop(0, `rgba(40,30,18,${0.9 * back})`); face.addColorStop(0.7, "#0b0c0e"); face.addColorStop(1, "#060708");
    ctx.fillStyle = face; ctx.beginPath(); ctx.arc(x, y, r * 1.03, 0, 7); ctx.fill();
    ctx.lineWidth = 1;
  }
  function needle(x, y, len, a, col) {
    ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 16;
    ctx.translate(x, y); ctx.rotate(a);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(-len * 0.16, -2.6); ctx.lineTo(len * 0.92, -1.1); ctx.lineTo(len, 0); ctx.lineTo(len * 0.92, 1.1); ctx.lineTo(-len * 0.16, 2.6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ff6b6b"; ctx.fillRect(len * 0.78, -1.3, len * 0.18, 2.6);
    ctx.restore();
    const cap = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, len * 0.12);
    cap.addColorStop(0, "#9aa3ad"); cap.addColorStop(1, "#15181b");
    ctx.fillStyle = cap; ctx.beginPath(); ctx.arc(x, y, Math.max(9, len * 0.11), 0, 7); ctx.fill();
    ctx.strokeStyle = "#353b42"; ctx.stroke();
  }
  function roller(x, y, value, digits, h, col) {
    // mechanical odometer: each digit wheel rolls; the last wheel moves continuously
    const w = h * 0.68;
    const x0 = x - (digits * w) / 2;
    ctx.save();
    ctx.beginPath(); ctx.rect(x0 - 3, y - h / 2 - 2, digits * w + 6, h + 4); ctx.clip();
    ctx.fillStyle = "#0e1013"; ctx.fillRect(x0 - 3, y - h / 2 - 2, digits * w + 6, h + 4);
    ctx.font = `500 ${h * 0.78}px ${MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let i = 0; i < digits; i++) {
      const place = 10 ** (digits - 1 - i);
      const v = value / place;
      let d = Math.floor(v) % 10, frac = v - Math.floor(v);
      if (i < digits - 1) frac = frac > 0.9 ? (frac - 0.9) * 10 : 0;
      const dx = x0 + i * w + w / 2;
      for (const [k, off] of [[d, -frac], [(d + 1) % 10, 1 - frac]]) {
        ctx.fillStyle = col; ctx.fillText(String(k), dx, y + off * h);
      }
      ctx.strokeStyle = "#1d2125"; ctx.strokeRect(x0 + i * w + 0.5, y - h / 2, w - 1, h);
    }
    const sh = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    sh.addColorStop(0, "rgba(6,7,8,.85)"); sh.addColorStop(0.3, "rgba(6,7,8,0)"); sh.addColorStop(0.7, "rgba(6,7,8,0)"); sh.addColorStop(1, "rgba(6,7,8,.85)");
    ctx.fillStyle = sh; ctx.fillRect(x0 - 3, y - h / 2 - 2, digits * w + 6, h + 4);
    ctx.restore();
  }
  function ignition(t, W, H, cx, cy, R) {
    ctx.fillStyle = "#050607"; ctx.fillRect(0, 0, W, H);
    const narrow = W < 680;
    const back = ease((t - 0.55) / 0.4);
    const rpm = Math.max(0, rpmAt(t));
    // engine catch: brief shake and a pulse of light
    const catchT = t - 1.98;
    const shake = t > 1.65 && t < 1.98 ? 1.2 : catchT > 0 ? 3.2 * Math.exp(-catchT * 7) : 0;
    ctx.save();
    if (shake > 0.05) ctx.translate(Math.sin(t * 91 + IG.shakeSeed) * shake, Math.cos(t * 77) * shake);
    // ambient cabin glow
    const amb = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 3);
    amb.addColorStop(0, `rgba(255,170,70,${0.09 * back + (catchT > 0 ? 0.12 * Math.exp(-catchT * 4) : 0)})`); amb.addColorStop(1, "rgba(255,170,70,0)");
    ctx.fillStyle = amb; ctx.fillRect(-10, -10, W + 20, H + 20);

    // push-to-start button
    const btnA = 1 - clamp((t - 0.7) / 0.3);
    if (btnA > 0) {
      const press = t > 0.42 && t < 0.6 ? 0.92 : 1, br = R * 0.42 * press;
      const pulse = 0.5 + 0.5 * Math.sin(t * 9);
      ctx.globalAlpha = btnA;
      const ring = ctx.createLinearGradient(cx - br, cy - br, cx + br, cy + br);
      ring.addColorStop(0, "#8a939c"); ring.addColorStop(0.5, "#1b1f23"); ring.addColorStop(1, "#5d666f");
      ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(cx, cy, br * 1.12, 0, 7); ctx.fill();
      ctx.fillStyle = "#0d0f11"; ctx.beginPath(); ctx.arc(cx, cy, br, 0, 7); ctx.fill();
      const lit = t > 0.42 ? 1 : 0.35 + 0.4 * pulse;
      ctx.strokeStyle = `rgba(255,107,107,${lit})`; ctx.lineWidth = 2.5; ctx.shadowColor = "#ff6b6b"; ctx.shadowBlur = 14 * lit;
      ctx.beginPath(); ctx.arc(cx, cy, br * 0.84, 0, 7); ctx.stroke(); ctx.shadowBlur = 0; ctx.lineWidth = 1;
      ctx.fillStyle = "#e9edf0"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = `600 ${br * 0.2}px Archivo, sans-serif`; ctx.fillText("ENGINE", cx, cy - br * 0.2);
      ctx.fillText("START", cx, cy + br * 0.06);
      ctx.font = `${br * 0.13}px ${MONO}`; ctx.fillStyle = "#6b747e"; ctx.fillText("STOP", cx, cy + br * 0.34);
      if (t > 0.42) { const f = clamp((t - 0.42) / 0.4); ctx.strokeStyle = `rgba(255,107,107,${1 - f})`; ctx.beginPath(); ctx.arc(cx, cy, br * (1.15 + f * 1.4), 0, 7); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }

    if (back > 0) {
      ctx.globalAlpha = back;
      // layout: tachometer, digital display, boot gauge
      const Rt = narrow ? R * 1.1 : R * 1.1;
      const tx = narrow ? cx : cx - R * 0.55, ty = cy;
      const Rs = R * 0.48, sx = cx + R * 1.2, sy = cy + R * 0.25;
      const a0 = Math.PI * 0.75, span = Math.PI * 1.5;
      // --- tachometer
      dial(tx, ty, Rt, a0, span, back);
      ctx.lineWidth = 5; ctx.strokeStyle = "#ff4d4d"; ctx.globalAlpha = back * 0.85;
      ctx.beginPath(); ctx.arc(tx, ty, Rt - 6, a0 + span * (6.5 / 8), a0 + span); ctx.stroke();
      ctx.globalAlpha = back; ctx.lineWidth = 1;
      for (let k = 0; k <= 80; k++) {
        const v = k / 10, a = a0 + span * (v / 8);
        const major = k % 10 === 0, half = k % 5 === 0;
        const lit = rpm / 1000 >= v - 0.05;
        const r0 = Rt - (major ? 20 : half ? 13 : 9), r1 = Rt - 3;
        ctx.strokeStyle = v >= 6.5 ? (lit ? "#ff6b6b" : "#6a2b2b") : lit ? "#ffe2b8" : "#8a7a64";
        ctx.lineWidth = major ? 2.4 : 1;
        ctx.beginPath(); ctx.moveTo(tx + Math.cos(a) * r0, ty + Math.sin(a) * r0); ctx.lineTo(tx + Math.cos(a) * r1, ty + Math.sin(a) * r1); ctx.stroke();
        if (major) {
          ctx.fillStyle = v >= 7 ? "#ff8080" : "#f3e6d2"; ctx.shadowColor = "#ffb84d"; ctx.shadowBlur = lit ? 8 : 0;
          ctx.font = `600 ${Math.max(12, Rt * 0.13)}px Archivo, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(String(v), tx + Math.cos(a) * (Rt - 38), ty + Math.sin(a) * (Rt - 38)); ctx.shadowBlur = 0;
        }
      }
      ctx.lineWidth = 1;
      ctx.fillStyle = "#8a7a64"; ctx.font = `${Math.max(9, Rt * 0.065)}px ${MONO}`; ctx.textAlign = "center";
      ctx.fillText("× 1000 r/min", tx, ty - Rt * 0.36);
      // digital rpm + gear
      ctx.fillStyle = "#ffe2b8"; ctx.font = `500 ${Math.max(16, Rt * 0.19)}px ${MONO}`;
      ctx.fillText(String(Math.round(rpm / 10) * 10).padStart(4, "0"), tx, ty + Rt * 0.42);
      const gear = t < 2.5 ? "P" : "D";
      ctx.font = `600 ${Math.max(14, Rt * 0.15)}px Archivo, sans-serif`;
      ctx.fillStyle = gear === "D" ? "#6fdc8c" : "#9aa3ad"; ctx.fillText(gear, tx, ty + Rt * 0.68);
      // warning lamps: bulb check while the needle sweeps, off once running
      const lampsOn = t > 0.95 && t < 1.7;
      const lsz = Math.max(6, Rt * 0.055);
      ["bat", "oil", "eng"].forEach((k, i) => lamp(k, tx + (i - 1) * lsz * 4, ty - Rt * (narrow ? 0.17 : 0.58), lsz, lampsOn));
      needle(tx, ty, Rt * 0.86, a0 + span * Math.min(1.01, rpm / 8000), "#ffb84d");
      // glass reflection
      ctx.save(); ctx.beginPath(); ctx.arc(tx, ty, Rt * 1.02, 0, 7); ctx.clip();
      const gl = ctx.createLinearGradient(tx - Rt, ty - Rt, tx + Rt * 0.2, ty + Rt * 0.2);
      gl.addColorStop(0, "rgba(255,255,255,.07)"); gl.addColorStop(0.45, "rgba(255,255,255,0)");
      ctx.fillStyle = gl; ctx.fillRect(tx - Rt, ty - Rt, Rt * 2, Rt * 2); ctx.restore();

      if (!narrow) {
        // --- boot gauge: fills as loading steps really complete
        dial(sx, sy, Rs, 0, 0, back);
        const ba0 = Math.PI * 0.8, bspan = Math.PI * 1.4;
        IG.boot = (IG.boot || 0) + ((S.steps / 3) - (IG.boot || 0)) * 0.12;
        ctx.lineWidth = 4; ctx.strokeStyle = "#1d2226"; ctx.beginPath(); ctx.arc(sx, sy, Rs * 0.8, ba0, ba0 + bspan); ctx.stroke();
        ctx.strokeStyle = "#4fd8e8"; ctx.shadowColor = "#4fd8e8"; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(sx, sy, Rs * 0.8, ba0, ba0 + bspan * IG.boot); ctx.stroke(); ctx.shadowBlur = 0; ctx.lineWidth = 1;
        ["UI", "ENGINE", "DATA"].forEach((lab, i) => {
          const a = ba0 + bspan * ((i + 1) / 3);
          ctx.fillStyle = S.steps > i ? "#4fd8e8" : "#3a434c"; ctx.font = `${Math.max(8, Rs * 0.13)}px ${MONO}`;
          ctx.fillText(lab, sx + Math.cos(a) * Rs * 0.52, sy + Math.sin(a) * Rs * 0.52);
        });
        ctx.fillStyle = "#e9edf0"; ctx.font = `500 ${Math.max(13, Rs * 0.28)}px ${MONO}`;
        ctx.fillText(`${S.steps}/3`, sx, sy - Rs * 0.05);
        ctx.fillStyle = "#6b747e"; ctx.font = `${Math.max(8, Rs * 0.13)}px ${MONO}`; ctx.fillText("SYSTEM", sx, sy + Rs * 0.25);
        // --- centre LCD strip
        const lw = R * 1.15, lh = R * 0.34, lx = sx - lw / 2, ly = cy - R * 0.72;
        ctx.fillStyle = "#0b0f10"; ctx.strokeStyle = "#262b30";
        ctx.beginPath(); ctx.roundRect(lx, ly, lw, lh, 6); ctx.fill(); ctx.stroke();
        const msg = t < 0.95 ? "KEY ON" : t < 1.65 ? "SYSTEM CHECK" : t < 1.98 ? "CRANKING" : t < 2.5 ? "ENGINE RUNNING" : "AUTOVISION · READY";
        ctx.fillStyle = msg.includes("READY") ? "#6fdc8c" : "#4fd8e8"; ctx.font = `500 ${Math.max(10, lh * 0.32)}px ${MONO}`;
        ctx.fillText(msg, lx + lw / 2, ly + lh / 2);
      }
      // odometer with real figures
      const od = clamp((t - 2.2) / 0.9);
      const oy = cy + Rt * 1.08 + R * 0.12;
      if (od > 0) {
        const items = [["CLASSES", 50, 2], ["TRAINING PHOTOS", 7337, 4], ["TEST PHOTOS", 919, 3]];
        const step = narrow ? W / 3.3 : R * 0.95;
        const ox = cx;
        items.forEach(([lab, v, dg], i) => {
          const x = ox + (i - 1) * step;
          ctx.globalAlpha = back * clamp(od * 3 - i * 0.4);
          roller(x, oy, v * ease(od), dg, Math.max(14, R * 0.13), "#ffb84d");
          ctx.fillStyle = "#6b747e"; ctx.font = `${Math.max(8, R * 0.06)}px ${MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(lab, x, oy + Math.max(14, R * 0.13) * 0.95);
        });
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
  return ignition;
}
