"use client";
import { useRef, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { downloadDataUrl } from "@/lib/image";
import { cn, ms, pct } from "@/lib/utils";
import type { GradCamSummary, TopPrediction } from "@/types/api";

export type CamView = { classId: string; label: string; heatmap: string; overlay: string; summary: GradCamSummary; layer: string; ms?: number | null };

export function GradCamViewer({
  original,
  cam,
  candidates,
  onSelectClass,
  loadingClass,
}: {
  original: string;
  cam: CamView;
  candidates: TopPrediction[];
  onSelectClass?: (classId: string) => void;
  loadingClass?: string | null;
}) {
  const [opacity, setOpacity] = useState(0.45);
  const [split, setSplit] = useState(50);

  return (
    <div className="space-y-4 p-4">
      {onSelectClass && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="label mr-1">Explain class</span>
          {candidates.map((c) => (
            <button
              key={c.class_id}
              onClick={() => onSelectClass(c.class_id)}
              className={cn(
                "flex items-center gap-1.5 border px-2 py-1 text-xs",
                c.class_id === cam.classId ? "border-signal text-white" : "border-ink-700 text-steel-300 hover:border-steel-400",
              )}
              aria-pressed={c.class_id === cam.classId}
            >
              {loadingClass === c.class_id && <Loader2 className="h-3 w-3 animate-spin" />}
              {c.label} <span className="font-mono text-steel-500">{pct(c.probability, 0)}</span>
            </button>
          ))}
        </div>
      )}
      <Tabs defaultValue="overlay">
        <TabsList className="overflow-x-auto">
          <TabsTrigger value="overlay">Overlay</TabsTrigger>
          <TabsTrigger value="slider">Before / after</TabsTrigger>
          <TabsTrigger value="side">Side by side</TabsTrigger>
          <TabsTrigger value="heatmap">Heatmap</TabsTrigger>
        </TabsList>
        <TabsContent value="overlay" className="pt-4">
          <Frame>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={original} alt="Uploaded component" className="absolute inset-0 h-full w-full object-contain" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cam.heatmap} alt={`Grad-CAM heatmap for ${cam.label}`} className="absolute inset-0 h-full w-full object-contain mix-blend-normal" style={{ opacity }} />
          </Frame>
          <div className="mt-3 flex items-center gap-4">
            <span className="label w-28 shrink-0">Opacity {Math.round(opacity * 100)}%</span>
            <Slider value={[opacity]} min={0} max={1} step={0.01} onValueChange={([v]) => setOpacity(v)} thumbLabel="Heatmap opacity" />
          </div>
        </TabsContent>
        <TabsContent value="slider" className="pt-4">
          <BeforeAfter original={original} overlay={cam.overlay} split={split} setSplit={setSplit} />
        </TabsContent>
        <TabsContent value="side" className="grid grid-cols-1 gap-3 pt-4 sm:grid-cols-3">
          {[
            ["Original", original],
            ["Heatmap", cam.heatmap],
            ["Overlay", cam.overlay],
          ].map(([l, s]) => (
            <figure key={l}>
              <Frame>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s} alt={l} className="absolute inset-0 h-full w-full object-contain" />
              </Frame>
              <figcaption className="label mt-1.5">{l}</figcaption>
            </figure>
          ))}
        </TabsContent>
        <TabsContent value="heatmap" className="pt-4">
          <Frame>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cam.heatmap} alt={`Grad-CAM heatmap for ${cam.label}`} className="absolute inset-0 h-full w-full object-contain" />
          </Frame>
          <div className="mt-2 flex items-center gap-2 font-mono text-[10px] text-steel-400">
            <span>low</span>
            <span className="h-2 flex-1" style={{ background: "linear-gradient(90deg,#30123b,#4686fb,#1ae4b6,#a2fc3c,#fabb39,#e4460a,#7a0403)" }} />
            <span>high</span>
          </div>
        </TabsContent>
      </Tabs>

      <div className="grid gap-4 border-t border-ink-700 pt-4 sm:grid-cols-[1fr_auto]">
        <div className="space-y-2 text-sm">
          <p className="text-steel-200">{cam.summary.text}</p>
          <p className="text-xs leading-relaxed text-steel-500">
            Grad-CAM highlights image regions associated with the model&apos;s score for “{cam.label}”, computed from layer{" "}
            <code className="font-mono text-steel-400">{cam.layer}</code>
            {cam.ms != null ? ` in ${ms(cam.ms)}` : ""}. It is coarse and correlational: it does not prove causal reasoning and does not mark exact component boundaries.
          </p>
        </div>
        <div className="flex gap-2 sm:flex-col">
          <Button size="sm" onClick={() => downloadDataUrl(cam.heatmap, `gradcam-heatmap-${cam.classId}.png`)}>
            <Download /> Heatmap
          </Button>
          <Button size="sm" onClick={() => downloadDataUrl(cam.overlay, `gradcam-overlay-${cam.classId}.png`)}>
            <Download /> Overlay
          </Button>
        </div>
      </div>
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="bg-grid-fine relative aspect-[4/3] w-full overflow-hidden border border-ink-700 bg-ink-950">{children}</div>;
}

function BeforeAfter({ original, overlay, split, setSplit }: { original: string; overlay: string; split: number; setSplit: (n: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    setSplit(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  };
  return (
    <div>
      <div
        ref={ref}
        className="bg-grid-fine relative aspect-[4/3] w-full cursor-ew-resize touch-none select-none overflow-hidden border border-ink-700 bg-ink-950"
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          move(e.clientX);
        }}
        onPointerMove={(e) => e.buttons === 1 && move(e.clientX)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={overlay} alt="Grad-CAM overlay" className="absolute inset-0 h-full w-full object-contain" draggable={false} />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={original} alt="Original" className="absolute inset-0 h-full w-full object-contain" draggable={false} />
        </div>
        <div className="absolute inset-y-0 w-px bg-signal" style={{ left: `${split}%` }} />
        <span className="absolute left-2 top-2 bg-ink-950/80 px-1.5 py-0.5 font-mono text-[10px] text-steel-300">ORIGINAL</span>
        <span className="absolute right-2 top-2 bg-ink-950/80 px-1.5 py-0.5 font-mono text-[10px] text-steel-300">GRAD-CAM</span>
      </div>
      <div className="mt-3">
        <Slider value={[split]} min={0} max={100} step={1} onValueChange={([v]) => setSplit(v)} thumbLabel="Before and after position" />
      </div>
    </div>
  );
}
