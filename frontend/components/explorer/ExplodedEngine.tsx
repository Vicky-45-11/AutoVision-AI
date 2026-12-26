"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { ScanLine } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { useClientValue } from "@/hooks/useClientValue";
import { cn } from "@/lib/utils";
import type { Component as Part } from "@/types/api";

const Engine3D = dynamic(() => import("./ExplodedEngine3D"), { ssr: false, loading: () => <div className="absolute inset-0 animate-pulse bg-ink-900" /> });

// Must match the ids used in ExplodedEngine3D (kept here so the 3D bundle loads lazily).
const IDS = ["engine_block", "oil_pan", "crankshaft", "piston", "cylinder_head", "engine_valve", "camshaft", "spark_plug", "ignition_coil", "fuel_injector",
  "alternator", "water_pump", "thermostat", "starter", "oil_filter", "oil_pressure_sensor"];

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

class GLBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Scroll-driven exploded view: the engine comes apart as the section scrolls through the viewport. */
export function ExplodedEngine({ components, selected, onPick }: { components: Part[]; selected: string | null; onPick: (id: string) => void }) {
  const outer = useRef<HTMLDivElement>(null);
  const explode = useRef(0);
  const [pctShown, setPct] = useState(0);
  const [manual, setManual] = useState<number | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const webgl = useClientValue<boolean | null>(hasWebGL, null);
  const reduced = useClientValue(() => matchMedia("(prefers-reduced-motion: reduce)").matches, false);
  const parts = Object.fromEntries(components.filter((c) => IDS.includes(c.id)).map((c) => [c.id, { id: c.id, name: c.name, system: c.system }]));

  useEffect(() => {
    if (manual !== null) {
      explode.current = manual;
      return;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = outer.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight * 0.75;
      const p = Math.min(1, Math.max(0, (window.innerHeight * 0.15 - r.top) / Math.max(1, span)));
      explode.current = p;
      setPct(Math.round(p * 100));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [manual]);

  const shown = manual !== null ? Math.round(manual * 100) : pctShown;
  const focus = hover ?? selected;
  const focusPart = focus ? parts[focus] : undefined;

  return (
    <div ref={outer} className="relative h-[200vh]" data-testid="exploded-engine">
      <div className="sticky top-24">
        <Panel
          label="Exploded engine · schematic, not to scale"
          right={<span className="font-mono text-[11px] text-steel-500">scroll to disassemble · drag to orbit · click a part</span>}
        >
          <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_280px]">
            <div className="relative h-[62vh] min-h-[380px]">
              {webgl === false ? (
                <p className="bg-grid absolute inset-0 flex items-center justify-center p-8 text-sm text-steel-500">The exploded view needs WebGL, which this browser has turned off.</p>
              ) : (
                webgl && (
                  <GLBoundary fallback={<p className="absolute inset-0 flex items-center justify-center text-sm text-steel-500">3D view unavailable on this device.</p>}>
                    <Engine3D explode={explode} parts={parts} selected={selected} onPick={onPick} onHover={setHover} reduced={reduced} />
                  </GLBoundary>
                )
              )}
              <div className="pointer-events-none absolute left-4 top-4 font-mono text-[11px] uppercase tracking-[0.14em] text-steel-400">
                Disassembly <span className="text-gold">{shown}%</span>
              </div>
              <div className="absolute inset-x-4 bottom-4 flex items-center gap-3">
                <label htmlFor="explode" className="label shrink-0">Explode</label>
                <input
                  id="explode"
                  type="range"
                  min={0}
                  max={100}
                  value={shown}
                  onChange={(e) => setManual(Number(e.target.value) / 100)}
                  className="av-range w-full"
                />
                {manual !== null && (
                  <button onClick={() => setManual(null)} className="shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-steel-400 hover:text-white">
                    Follow scroll
                  </button>
                )}
              </div>
            </div>
            <div className="border-t border-ink-700 p-4 lg:border-l lg:border-t-0">
              <p className="label mb-2">Parts in this view · {Object.keys(parts).length}</p>
              <ul className="grid grid-cols-2 gap-1 lg:grid-cols-1">
                {IDS.filter((id) => parts[id]).map((id) => (
                  <li key={id}>
                    <button
                      onClick={() => onPick(id)}
                      onMouseEnter={() => setHover(id)}
                      onMouseLeave={() => setHover(null)}
                      className={cn("w-full truncate px-2 py-1 text-left text-xs text-steel-300 hover:bg-ink-800 hover:text-white", focus === id && "bg-ink-800 text-white shadow-[inset_2px_0_0_var(--color-gold)]")}
                    >
                      {parts[id].name}
                    </button>
                  </li>
                ))}
              </ul>
              {focusPart && (
                <Link href={`/studio`} className="mt-3 flex items-center gap-1.5 text-xs text-gold hover:underline">
                  <ScanLine className="h-3.5 w-3.5" /> Scan a {focusPart.name.toLowerCase()} in the Studio
                </Link>
              )}
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
