"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Panel } from "@/components/ui/panel";
import { frameStats, guide, scaleFor, toGrey, type Guidance } from "@/lib/scanDirector";

/* Simulation lab. It changes a photo's brightness, contrast and blur in the browser and measures
   the pixels again with the same statistics Scan Director uses. No model runs here, and no result
   is invented: the outputs are only these measured numbers. */

const SAMPLE = "/samples/brake_caliper.jpg";

export function SimulationLab() {
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [blur, setBlur] = useState(0);
  const [before, setBefore] = useState<Guidance | null>(null);
  const [after, setAfter] = useState<Guidance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const src = useRef<HTMLImageElement | null>(null);
  const out = useRef<HTMLCanvasElement>(null);

  // Load the sample once and measure the untouched photo.
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      src.current = img;
      const { w, h } = scaleFor(img.naturalWidth, img.naturalHeight);
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const { data } = ctx.getImageData(0, 0, w, h);
      setBefore(guide(frameStats(toGrey(data, w, h), w, h)));
    };
    img.onerror = () => setError("The sample photo could not be loaded.");
    img.src = SAMPLE;
  }, []);

  // Redraw the adjusted photo and measure it whenever a slider moves.
  useEffect(() => {
    const img = src.current;
    const canvas = out.current;
    if (!img || !canvas) return;
    const { w, h } = scaleFor(img.naturalWidth, img.naturalHeight);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) blur(${blur}px)`;
    ctx.drawImage(img, 0, 0, w, h);
    ctx.filter = "none";
    const { data } = ctx.getImageData(0, 0, w, h);
    setAfter(guide(frameStats(toGrey(data, w, h), w, h)));
  }, [brightness, contrast, blur]);

  const delta = useMemo(() => (before && after ? after.sharpness - before.sharpness : null), [before, after]);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel label="Adjust the photo">
        <div className="space-y-4 p-4 text-sm">
          <Slider label="Brightness" value={brightness} min={20} max={200} unit="%" onChange={setBrightness} />
          <Slider label="Contrast" value={contrast} min={20} max={200} unit="%" onChange={setContrast} />
          <Slider label="Blur" value={blur} min={0} max={8} unit="px" onChange={setBlur} />
          <button className="text-xs text-steel-400 underline" onClick={() => { setBrightness(100); setContrast(100); setBlur(0); }}>Reset</button>
          {error && <p className="text-amber">{error}</p>}
          <canvas ref={out} className="w-full border border-ink-700" data-testid="sim-canvas" aria-label="Adjusted sample photo" />
        </div>
      </Panel>
      <Panel label="Measured on the pixels">
        <div className="space-y-3 p-4 text-sm" data-testid="sim-measures">
          <Row label="Mean brightness" a={before?.meanLuma} b={after?.meanLuma} digits={0} />
          <Row label="Contrast (std. dev.)" a={before?.contrast} b={after?.contrast} digits={0} />
          <Row label="Sharpness (Laplacian variance)" a={before?.sharpness} b={after?.sharpness} digits={0} />
          <p className="text-xs text-steel-400">
            Sharpness change: {delta === null ? "–" : delta.toFixed(0)}. Scan Director readiness: {after ? (after.ready ? "ready" : "not ready") : "–"}.
          </p>
          <ul className="list-disc pl-5 text-xs text-steel-400">{after?.tips.map((t) => <li key={t}>{t}</li>)}</ul>
          <p className="border-t border-ink-700 pt-3 text-xs text-steel-500">
            No model is run by this lab. Predictions come only from Vision Studio, on the photo you upload there.
          </p>
        </div>
      </Panel>
    </div>
  );
}

function Slider({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="flex justify-between text-steel-300"><span>{label}</span><span className="font-mono text-xs">{value}{unit}</span></span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full" aria-label={label} />
    </label>
  );
}

function Row({ label, a, b, digits }: { label: string; a?: number; b?: number; digits: number }) {
  const f = (v?: number) => (v === undefined ? "–" : v.toFixed(digits));
  return (
    <div className="flex justify-between gap-4 border-b border-ink-700 pb-2">
      <span className="text-steel-300">{label}</span>
      <span className="font-mono text-xs text-steel-400">before {f(a)} · now {f(b)}</span>
    </div>
  );
}
