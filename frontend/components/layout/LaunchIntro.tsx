"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { makeIgnition, type IgnitionState } from "@/lib/ignition";

/* Ignition launch screen, ported from the in-browser edition. The three status lines and the
   SYSTEM dial flip only when each startup check has really finished: the interface hydrating,
   the inference API answering /health, and the model catalogue loading. Click, Esc or the
   button skips it. Automated browsers skip it unless the URL has ?intro, so tests are not blocked. */

type Line = { label: string; value: string; ok: boolean | null };
const TITLE = "AUTOVISION AI";
const GLYPHS = "01<>/[]{}#%&*+=?XZ";
const MIN_MS = 3700;
const MAX_MS = 7000; // a cold API start can take longer; never hold the page hostage

export function LaunchIntro() {
  const [phase, setPhase] = useState<"on" | "out" | "gone">("on");
  const [lines, setLines] = useState<Line[]>([
    { label: "Interface", value: "…", ok: null },
    { label: "Inference API", value: "…", ok: null },
    { label: "Model catalogue", value: "…", ok: null },
  ]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const state = useRef<IgnitionState>({ steps: 0 });
  const t0 = useRef(0);
  const ended = useRef(false);

  useEffect(() => {
    const qs = new URLSearchParams(location.search);
    if ((navigator.webdriver && !qs.has("intro")) || qs.has("nointro")) {
      queueMicrotask(() => setPhase("gone"));
      return;
    }
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    t0.current = performance.now();
    document.documentElement.classList.add("av-launching");

    const end = (now = false) => {
      if (ended.current) return;
      ended.current = true;
      const wait = now || reduce ? 0 : Math.max(0, MIN_MS - (performance.now() - t0.current));
      setTimeout(() => {
        setPhase("out");
        document.documentElement.classList.remove("av-launching");
        document.documentElement.classList.add("av-launched");
        setTimeout(() => setPhase("gone"), reduce ? 300 : 1200);
        setTimeout(() => document.documentElement.classList.remove("av-launched"), 2600);
      }, wait);
    };

    const step = (i: number, value: string, ok: boolean) => {
      state.current.steps += 1;
      setLines((l) => l.map((x, k) => (k === i ? { ...x, value, ok } : x)));
    };

    step(0, "ready", true);
    let pending = 2;
    const done = () => --pending === 0 && end();
    api
      .health()
      .then((h) => step(1, `online · ${h.models_available.length} models`, true))
      .catch(() => step(1, "offline", false))
      .finally(done);
    api
      .models()
      .then((m) => step(2, `${m.filter((x) => x.available).length} ready · 50 classes`, true))
      .catch(() => step(2, "unavailable", false))
      .finally(done);
    const cap = setTimeout(() => end(true), MAX_MS);

    const onKey = (e: KeyboardEvent) => e.key === "Escape" && end(true);
    addEventListener("keydown", onKey);
    (window as unknown as { __avEndIntro?: () => void }).__avEndIntro = () => end(true);

    // canvas loop
    const cv = canvas.current!;
    const ctx = cv.getContext("2d")!;
    const mono = getComputedStyle(document.body).getPropertyValue("--font-jetbrains").trim() || "monospace";
    const draw = makeIgnition(ctx, mono, state.current);
    let raf = 0;
    const frame = () => {
      const t = reduce ? 9 : (performance.now() - t0.current) / 1000;
      const dpr = Math.min(2, devicePixelRatio || 1);
      const W = cv.clientWidth, H = cv.clientHeight;
      if (W < 40 || H < 40) {
        raf = requestAnimationFrame(frame);
        return;
      }
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const cx = W / 2, cy = H * 0.42, R = Math.min(W, H) * 0.19;
      ctx.strokeStyle = "rgba(79,216,232,.045)";
      ctx.lineWidth = 1;
      for (let gx = cx % 48; gx < W; gx += 48) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
      for (let gy = cy % 48; gy < H; gy += 48) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
      draw(t, W, H, cx, cy, R);
      // title decode: glyph noise settling into letters
      const k = reduce ? 9 : t - 1.75;
      if (title.current) {
        const chars = TITLE.split("").map((ch, i) =>
          ch === " " ? " " : k > 0.35 + i * 0.07 ? ch : k > 0.15 + i * 0.03 ? GLYPHS[(Math.random() * GLYPHS.length) | 0] : " ",
        );
        title.current.firstChild!.textContent = chars.slice(0, 11).join("");
        title.current.lastChild!.textContent = chars.slice(11).join("");
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(cap);
      removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("av-launching");
    };
  }, []);

  if (phase === "gone") return null;
  const total = lines.filter((l) => l.ok !== null).length;

  return (
    <div
      id="av-intro"
      className={phase === "out" ? "out" : undefined}
      role="status"
      aria-live="polite"
      aria-label="AutoVision AI is starting"
      onClick={() => (window as unknown as { __avEndIntro?: () => void }).__avEndIntro?.()}
    >
      <canvas ref={canvas} aria-hidden="true" />
      <div className="ui">
        <div className="cnr tl">
          AV-01 <b>·</b> ENGINE START
          <br />
          REDLINE <b>6,500</b> · IDLE <b>800</b>
        </div>
        <div className="cnr tr">
          CLASSES <b>50</b>
          <br />
          TRAINING PHOTOS <b>7,337</b>
        </div>
        <div className="cnr bl">
          RUNTIME <b>TENSORFLOW · FASTAPI</b>
          <br />
          EXPLAINABILITY <b>GRAD-CAM</b>
        </div>
        <div className="title">
          <h1 ref={title} aria-label="AutoVision AI">
            <span />
            <span className="ai" />
          </h1>
          <div className="sub">Automobile part recognition</div>
        </div>
        <div className="boot">
          {lines.map((l) => (
            <div key={l.label} className={l.ok === true ? "ok" : l.ok === false ? "bad" : undefined}>
              <span>{l.label}</span>
              <b>{l.value}</b>
            </div>
          ))}
          <span className="ibar">
            <span style={{ width: `${(total / 3) * 100}%` }} />
          </span>
        </div>
        <button className="skip" type="button">
          SKIP · ESC
        </button>
      </div>
    </div>
  );
}
