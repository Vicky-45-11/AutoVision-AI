"use client";
import { PageTitle } from "@/components/ui/page-title";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Maximize2, Minus, Plus, ScanLine } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { ComponentInfo } from "@/components/studio/ComponentInfo";
import { ExplodedEngine } from "./ExplodedEngine";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useApi } from "@/hooks/useApi";

/**
 * Interactive 2D technical diagram. A 3D vehicle would need a licensed,
 * component-separated model; rather than ship a fake one, this is an original
 * side-elevation drawing with approximate component locations.
 */

// Approximate position of each class on the side elevation (viewBox 1000 x 440, front at left).
const SPOTS: Record<string, [number, number]> = {
  // engine
  engine_block: [212, 252], cylinder_head: [214, 214], piston: [244, 240], crankshaft: [206, 280], camshaft: [236, 198],
  engine_valve: [262, 214], valve_lifter: [190, 206], oil_pan: [222, 304], oil_filter: [258, 290], oil_pressure_sensor: [276, 264],
  // electrical
  battery: [300, 212], alternator: [140, 268], starter: [292, 298], spark_plug: [176, 188], ignition_coil: [156, 196],
  distributor: [272, 190], fuse_box: [316, 192],
  // cooling & climate
  radiator: [84, 246], radiator_fan: [108, 250], radiator_hose: [124, 210], water_pump: [154, 240], thermostat: [160, 218],
  overflow_tank: [98, 196], air_compressor: [132, 294],
  // fuel & exhaust
  fuel_injector: [252, 186], carburetor: [214, 180], gas_cap: [828, 206], oxygen_sensor: [352, 336], muffler: [868, 346],
  // transmission
  transmission: [352, 286], clutch_plate: [326, 276], pressure_plate: [334, 258], torque_converter: [320, 306], shift_knob: [452, 252],
  // braking
  brake_rotor: [215, 352], brake_caliper: [248, 326], brake_pad: [236, 340], vacuum_brake_booster: [338, 222],
  // suspension & steering
  coil_spring: [262, 296], lower_control_arm: [178, 360], idler_arm: [292, 350], leaf_spring: [800, 318],
  // exterior
  headlights: [52, 204], taillights: [948, 190], side_mirror: [382, 168], spoiler: [906, 150], rim: [785, 352], window_regulator: [540, 206],
  // interior
  instrument_cluster: [404, 206], radio: [434, 228],
};

const SYSTEM_COLOR: Record<string, string> = {
  engine: "#4fd8e8", electrical: "#f7d154", transmission: "#c792ea", braking: "#ff5d5d", suspension: "#6fdc8c",
  cooling: "#5aa9ff", fuel_exhaust: "#ff8a3d", exterior: "#cfd5db", interior: "#aab2bb",
};

export function Explorer() {
  const comps = useApi(() => api.components());
  const params = useSearchParams();
  const router = useRouter();
  const [picked, setSel] = useState<string | null>(null);
  const sel = picked ?? params.get("c");
  const [system, setSystem] = useState<string>("all");
  const [hover, setHover] = useState<string | null>(null);
  const [view, setView] = useState({ x: 0, y: 40, w: 1000, h: 400 });
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const list = useMemo(() => comps.data?.components ?? [], [comps.data]);
  const byId = useMemo(() => Object.fromEntries(list.map((c) => [c.id, c])), [list]);
  const current = sel ? byId[sel] : undefined;

  function select(id: string) {
    setSel(id);
    router.replace(`/explorer?c=${id}`, { scroll: false });
  }

  function zoom(f: number, cx = view.x + view.w / 2, cy = view.y + view.h / 2) {
    setView((v) => {
      const w = Math.min(1000, Math.max(220, v.w * f));
      const h = (w * 400) / 1000;
      return { x: cx - ((cx - v.x) * w) / v.w, y: cy - ((cy - v.y) * h) / v.h, w, h };
    });
  }
  function focus(id: string) {
    const p = SPOTS[id];
    if (!p) return;
    setView({ x: p[0] - 175, y: p[1] - 70, w: 350, h: 140 });
  }

  const label = hover ?? sel;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6">
      <PageTitle kicker="Reference" lead="Automotive" accent="Explorer">
        <p className="mt-2 max-w-3xl text-sm text-steel-400">
          Side-elevation technical diagram with the approximate location of every component class the models recognise. Select a hotspot for its reference notes, or open it in the studio. Locations vary between vehicles; this layout assumes a front-engine, rear-wheel-drive car so the drivetrain is visible.
        </p>
      </PageTitle>

      <div className="flex flex-wrap gap-1.5">
        <SysButton active={system === "all"} onClick={() => setSystem("all")} color="#e8ebee" label="All systems" />
        {comps.data &&
          Object.entries(comps.data.systems).map(([k, v]) => <SysButton key={k} active={system === k} onClick={() => setSystem(k)} color={SYSTEM_COLOR[k]} label={v} />)}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Panel
          label="Side elevation · not to scale"
          right={
            <div className="flex gap-1">
              <Button size="icon" variant="ghost" onClick={() => zoom(0.75)} aria-label="Zoom in"><Plus /></Button>
              <Button size="icon" variant="ghost" onClick={() => zoom(1 / 0.75)} aria-label="Zoom out"><Minus /></Button>
              <Button size="icon" variant="ghost" onClick={() => setView({ x: 0, y: 40, w: 1000, h: 400 })} aria-label="Reset view"><Maximize2 /></Button>
            </div>
          }
        >
          <div className="relative">
            <svg
              ref={svg}
              viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
              className="bg-grid block h-auto w-full cursor-grab touch-none select-none active:cursor-grabbing"
              role="group"
              aria-label="Vehicle component diagram"
              onWheel={(e) => {
                const r = svg.current!.getBoundingClientRect();
                zoom(e.deltaY > 0 ? 1.1 : 0.9, view.x + ((e.clientX - r.left) / r.width) * view.w, view.y + ((e.clientY - r.top) / r.height) * view.h);
              }}
              onPointerDown={(e) => {
                if ((e.target as Element).closest("[data-spot]")) return;
                (e.currentTarget as Element).setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
              }}
              onPointerMove={(e) => {
                if (!drag.current) return;
                const r = svg.current!.getBoundingClientRect();
                const k = view.w / r.width;
                setView((v) => ({ ...v, x: drag.current!.vx - (e.clientX - drag.current!.x) * k, y: drag.current!.vy - (e.clientY - drag.current!.y) * k }));
              }}
              onPointerUp={() => (drag.current = null)}
            >
              <CarDrawing />
              {list
                .filter((c) => SPOTS[c.id])
                .map((c) => {
                  const [x, y] = SPOTS[c.id];
                  const dim = system !== "all" && c.system !== system;
                  const on = sel === c.id;
                  const r = view.w < 600 ? 4 : 6;
                  return (
                    <g
                      key={c.id}
                      data-spot
                      transform={`translate(${x},${y})`}
                      className="cursor-pointer outline-none"
                      opacity={dim ? 0.15 : 1}
                      tabIndex={dim ? -1 : 0}
                      role="button"
                      aria-label={c.name}
                      aria-pressed={on}
                      onClick={() => select(c.id)}
                      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), select(c.id))}
                      onMouseEnter={() => setHover(c.id)}
                      onMouseLeave={() => setHover(null)}
                      onFocus={() => setHover(c.id)}
                      onBlur={() => setHover(null)}
                    >
                      {on && <circle r={r * 2.4} fill="none" stroke={SYSTEM_COLOR[c.system]} strokeWidth={1} className="animate-pulse" />}
                      <circle r={r} fill="#0a0b0c" stroke={SYSTEM_COLOR[c.system]} strokeWidth={on ? 2.5 : 1.5} />
                      <circle r={r * 0.35} fill={SYSTEM_COLOR[c.system]} />
                    </g>
                  );
                })}
              {label && SPOTS[label] && byId[label] && (
                <g transform={`translate(${SPOTS[label][0]},${SPOTS[label][1]})`} pointerEvents="none">
                  <line x1={0} y1={0} x2={14} y2={-26} stroke="#e8ebee" strokeWidth={0.75} />
                  <rect x={14} y={-40} width={byId[label].name.length * 7 + 14} height={18} fill="#0a0b0c" stroke="#5d6670" strokeWidth={0.75} />
                  <text x={21} y={-27} fill="#e8ebee" fontSize={11} fontFamily="var(--font-mono)">{byId[label].name}</text>
                </g>
              )}
            </svg>
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel
            label="Component"
            right={
              current && (
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => focus(current.id)}>Zoom to</Button>
                  <Button size="sm" variant="outline" asChild>
                    <Link href="/studio"><ScanLine /> Recognise</Link>
                  </Button>
                </div>
              )
            }
          >
            {current ? (
              <>
                <ComponentInfo c={current} all={list} />
                <p className="border-t border-ink-700 px-4 py-3 font-mono text-[11px] text-steel-500">
                  AI class: <span className="text-steel-300">{current.id}</span> · {current.supported ? <span className="text-ok">in trained model</span> : <span className="text-amber">not in any trained model</span>}
                </p>
              </>
            ) : (
              <p className="p-4 text-sm text-steel-500">Select a hotspot on the diagram or a component from the list.</p>
            )}
          </Panel>
        </div>
      </div>

      <Panel label="All components">
        <div className="grid gap-px bg-ink-700 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
          {list
            .filter((c) => system === "all" || c.system === system)
            .map((c) => (
              <button key={c.id} onClick={() => (select(c.id), focus(c.id))} className={cn("flex items-center gap-2 bg-ink-900 px-3 py-2 text-left text-sm hover:bg-ink-800", sel === c.id && "bg-ink-800 text-white")}>
                <span className="h-2 w-2 shrink-0" style={{ background: SYSTEM_COLOR[c.system] }} />
                <span className="truncate text-steel-200">{c.name}</span>
              </button>
            ))}
        </div>
      </Panel>
      {list.length > 0 && (
        <ExplodedEngine
          components={list}
          selected={sel}
          onPick={(id) => {
            select(id);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}
    </div>
  );
}

function SysButton({ active, onClick, color, label }: { active: boolean; onClick: () => void; color: string; label: string }) {
  return (
    <button onClick={onClick} aria-pressed={active} className={cn("flex items-center gap-2 border px-2.5 py-1.5 text-xs", active ? "border-steel-300 text-white" : "border-ink-700 text-steel-400 hover:text-steel-200")}>
      <span className="h-2 w-2" style={{ background: color }} /> {label}
    </button>
  );
}

/** Original line drawing of a generic saloon in side elevation. */
function CarDrawing() {
  const line = { fill: "none", stroke: "#5d6670", strokeWidth: 1.2 } as const;
  const faint = { fill: "none", stroke: "#353b42", strokeWidth: 1 } as const;
  return (
    <g>
      {/* ground */}
      <line x1={0} y1={415} x2={1000} y2={415} stroke="#262b30" />
      {/* body silhouette */}
      <path
        {...line}
        stroke="#858e98"
        d="M40 300 L38 250 Q40 214 70 200 L120 186 Q200 170 320 166 L360 160 Q400 112 452 96 Q520 82 610 84 Q680 86 722 104 L790 150 Q880 156 935 166 Q962 172 964 200 L966 300 Q966 318 948 320 L850 320 A68 68 0 0 0 718 320 L282 320 A68 68 0 0 0 148 320 L60 320 Q42 318 40 300 Z"
      />
      {/* glasshouse */}
      <path {...faint} d="M372 162 Q408 122 456 108 Q520 94 600 96 L604 162 Z" />
      <path {...faint} d="M616 96 Q676 98 712 112 L772 158 L616 162 Z" />
      {/* doors */}
      <path {...faint} d="M362 166 L366 300 M606 162 L606 304 M780 156 L776 300" />
      <path {...faint} d="M520 208 h28 M700 206 h28" />
      {/* hood line, bumper, sills */}
      <path {...faint} d="M70 200 Q200 182 360 166 M40 262 H90 M300 304 H716 M935 230 H966" />
      {/* engine bay outline (cutaway) */}
      <rect x={72} y={176} width={278} height={140} fill="rgba(79,216,232,0.03)" stroke="#2a8f9c" strokeDasharray="4 4" />
      <text x={78} y={312} fill="#2a8f9c" fontSize={9} fontFamily="var(--font-mono)">ENGINE BAY · CUTAWAY</text>
      {/* engine block sketch */}
      <path {...faint} d="M170 196 h110 v100 h-110 Z M180 196 v-14 h90 v14 M200 296 v14 h44 v-14" />
      {/* radiator */}
      <rect x={78} y={208} width={14} height={80} {...faint} />
      {/* gearbox + driveshaft + rear axle */}
      <path {...faint} d="M300 268 L380 278 L380 300 L300 302 Z M380 290 L760 330" />
      {/* exhaust */}
      <path {...faint} d="M290 312 Q330 336 400 338 L830 342 Q860 342 900 346 L930 346" />
      <rect x={838} y={334} width={60} height={22} {...faint} />
      {/* fuel tank */}
      <rect x={690} y={276} width={100} height={30} {...faint} />
      {/* wheels */}
      {[215, 785].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy={352} r={62} {...line} stroke="#858e98" />
          <circle cx={cx} cy={352} r={42} {...faint} />
          <circle cx={cx} cy={352} r={30} {...faint} stroke="#5d6670" />
          {Array.from({ length: 5 }, (_, i) => {
            const a = (i / 5) * Math.PI * 2;
            return <line key={i} x1={cx + Math.cos(a) * 10} y1={352 + Math.sin(a) * 10} x2={cx + Math.cos(a) * 40} y2={352 + Math.sin(a) * 40} {...faint} />;
          })}
        </g>
      ))}
      {/* dimension line */}
      <g stroke="#353b42" fontFamily="var(--font-mono)" fontSize={9} fill="#5d6670">
        <line x1={215} y1={430} x2={785} y2={430} />
        <line x1={215} y1={424} x2={215} y2={436} />
        <line x1={785} y1={424} x2={785} y2={436} />
        <text x={470} y={426} stroke="none">WHEELBASE</text>
      </g>
    </g>
  );
}
