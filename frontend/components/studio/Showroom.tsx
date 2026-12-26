"use client";
import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Roll } from "@/components/ui/roll";
import { api } from "@/lib/api";
import { useApi } from "@/hooks/useApi";
import { pct } from "@/lib/utils";
import type { Component, Prediction } from "@/types/api";

/* Full-screen "car reveal" of the scanned part: the analysed photo on a turning stand under
   studio spotlights, with the passport facts fading in. Every fact is real: the label,
   confidence and runner-up come from this scan, the rest from the component reference and the
   model's saved test-set evaluation. */
export function Showroom({ open, onOpenChange, result, component, photoUrl }: {
  open: boolean; onOpenChange: (o: boolean) => void; result: Prediction; component?: Component; photoUrl: string | null;
}) {
  const pp = useApi(() => (open ? api.passport(result.predicted_class, result.model_id) : Promise.resolve(null)), [open, result.predicted_class, result.model_id]);
  const p = pp.data && pp.data.class_id === result.predicted_class ? pp.data : null;
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Content className="av-showroom fixed inset-0 z-[60] overflow-hidden focus:outline-none" data-testid="showroom">
          <D.Title className="sr-only">Showroom: {result.predicted_label}</D.Title>
          <D.Description className="sr-only">The analysed photo on a turning stand with the part&apos;s details.</D.Description>
          <div className="av-sr-spot av-sr-spot-l" aria-hidden />
          <div className="av-sr-spot av-sr-spot-r" aria-hidden />
          <div className="av-sr-floor" aria-hidden />
          <D.Close className="absolute right-5 top-5 z-10 flex items-center gap-2 border border-white/15 bg-black/40 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-steel-300 hover:text-white" aria-label="Leave the showroom">
            <X className="h-3.5 w-3.5" /> Esc
          </D.Close>

          <div className="relative mx-auto grid h-full max-w-[1280px] items-center gap-8 px-6 py-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <div className="av-sr-stage" aria-hidden>
              <div className="av-sr-exhibit">
                {photoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoUrl} alt="" className="av-sr-photo" />
                )}
                <span className="av-sr-glint" />
              </div>
              {photoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl} alt="" className="av-sr-reflect" />
              )}
              <div className="av-sr-table">
                <div className="av-sr-ring" />
                <div className="av-sr-ring av-sr-ring-2" />
                <div className="av-sr-rim" />
              </div>
            </div>

            <div className="av-sr-copy relative max-w-xl">
              <p className="av-sr-in font-mono text-[11px] uppercase tracking-[0.28em] text-gold" style={{ "--d": "0.5s" } as React.CSSProperties}>
                {component?.system_label ?? "Automotive component"} · Exhibit
              </p>
              <h2 className="av-sr-in display av-platinum mt-3 text-5xl font-medium leading-[1.02] sm:text-6xl" style={{ "--d": "0.75s" } as React.CSSProperties}>
                {result.predicted_label}
              </h2>
              <div className="av-sr-in mt-6 flex flex-wrap gap-8" style={{ "--d": "1.05s" } as React.CSSProperties}>
                <div>
                  <p className="label">Confidence</p>
                  <p className={`mt-1 font-mono text-3xl ${result.low_confidence ? "text-amber" : "text-signal"}`}>{open && <Roll value={pct(result.confidence, 1)} />}</p>
                </div>
                <div>
                  <p className="label">Test record</p>
                  <p className="mt-1 font-mono text-3xl text-paper">{p ? <Roll value={`${p.test_correct}/${p.test_images}`} /> : "…"}</p>
                </div>
                <div>
                  <p className="label">Model</p>
                  <p className="mt-2 text-sm text-steel-200">{result.model_name}</p>
                </div>
              </div>
              <div className="av-sr-in mt-7 space-y-4 border-t border-white/10 pt-5 text-[15px] leading-relaxed" style={{ "--d": "1.35s" } as React.CSSProperties}>
                {component?.function && (
                  <p>
                    <span className="label mr-2">Does</span>
                    <span className="text-steel-200">{component.function}</span>
                  </p>
                )}
                {component?.location && (
                  <p>
                    <span className="label mr-2">Lives</span>
                    <span className="text-steel-200">{component.location}</span>
                  </p>
                )}
                {p && p.lookalikes.length > 0 && (
                  <p>
                    <span className="label mr-2">Look-alikes</span>
                    <span className="text-steel-300">{p.lookalikes.map((l) => l.label).join(" · ")}</span>
                  </p>
                )}
              </div>
              <p className="av-sr-in mt-8 font-mono text-[10px] uppercase tracking-[0.16em] text-steel-500" style={{ "--d": "1.65s" } as React.CSSProperties}>
                Identification only · does not assess wear, damage or safety
              </p>
            </div>
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
