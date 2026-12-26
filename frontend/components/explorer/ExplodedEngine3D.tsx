"use client";
/**
 * Procedural inline-four engine built from primitives (no external model files). Each part is
 * one of the classes the models recognise; `explode` (0..1) pushes every part out along its
 * own direction. Schematic only: shapes and proportions are simplified, not to scale.
 */
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";

export type EnginePart = { id: string; name: string; system: string };
type Def = { id: string; pos: [number, number, number]; dir: [number, number, number]; dist: number; color: string; mesh: ReactNode };

const C = { engine: "#4fd8e8", electrical: "#f7d154", cooling: "#5aa9ff", fuel: "#ff8a3d" };
const X4 = [-1.05, -0.35, 0.35, 1.05];

function lobeShaft(len: number, r: number, lobes: number[]) {
  return (
    <group rotation={[0, 0, Math.PI / 2]}>
      <mesh><cylinderGeometry args={[r, r, len, 20]} /><meshStandardMaterial color="#8d959d" metalness={0.9} roughness={0.25} /></mesh>
      {lobes.map((x, i) => (
        <mesh key={i} position={[0, x, 0]} rotation={[0, (i * Math.PI) / 2, 0]}>
          <boxGeometry args={[r * 3.4, 0.08, r * 2.2]} />
          <meshStandardMaterial color="#a7afb7" metalness={0.9} roughness={0.25} />
        </mesh>
      ))}
    </group>
  );
}

function defs(): Def[] {
  const metal = (c: string, m = 0.75, r = 0.35) => <meshStandardMaterial color={c} metalness={m} roughness={r} />;
  const d: Def[] = [
    { id: "engine_block", pos: [0, 0, 0], dir: [0, 0, 0], dist: 0, color: C.engine,
      mesh: (<group>
        <mesh><boxGeometry args={[3, 1.3, 1.25]} />{metal("#3a4046", 0.6, 0.55)}</mesh>
        {X4.map((x) => <mesh key={x} position={[x, 0.66, 0]} rotation={[Math.PI / 2, 0, 0]}><ringGeometry args={[0.2, 0.27, 28]} /><meshStandardMaterial color="#14171a" side={THREE.DoubleSide} /></mesh>)}
      </group>) },
    { id: "oil_pan", pos: [0, -0.95, 0], dir: [0, -1, 0], dist: 1.5, color: C.engine,
      mesh: (<mesh><boxGeometry args={[2.7, 0.55, 1.05]} />{metal("#2b3035", 0.7, 0.4)}</mesh>) },
    { id: "crankshaft", pos: [0, -0.45, 0], dir: [0, -0.55, -1], dist: 1.9, color: C.engine, mesh: lobeShaft(3.3, 0.09, X4) },
    ...X4.map((x, i) => ({ id: "piston", pos: [x, 0.25, 0] as [number, number, number], dir: [0, 1, 0.9] as [number, number, number], dist: 1.25 + i * 0.05, color: C.engine,
      mesh: (<group><mesh><cylinderGeometry args={[0.21, 0.21, 0.32, 28]} />{metal("#c7ccd1", 0.9, 0.2)}</mesh><mesh position={[0, -0.32, 0]}><boxGeometry args={[0.07, 0.4, 0.05]} />{metal("#8d959d")}</mesh></group>) })),
    { id: "cylinder_head", pos: [0, 0.95, 0], dir: [0, 1, 0], dist: 1.3, color: C.engine,
      mesh: (<mesh><boxGeometry args={[3, 0.55, 1.2]} />{metal("#4a5158", 0.65, 0.45)}</mesh>) },
    ...[-0.22, 0.22].flatMap((z) => X4.map((x) => ({ id: "engine_valve", pos: [x, 1.3, z] as [number, number, number], dir: [0, 1, z > 0 ? 0.6 : -0.6] as [number, number, number], dist: 1.9, color: C.engine,
      mesh: (<group><mesh><cylinderGeometry args={[0.025, 0.025, 0.5, 10]} />{metal("#d3d8dc", 0.9, 0.2)}</mesh><mesh position={[0, -0.25, 0]}><cylinderGeometry args={[0.08, 0.03, 0.04, 16]} />{metal("#d3d8dc", 0.9, 0.2)}</mesh></group>) }))),
    { id: "camshaft", pos: [0, 1.55, 0], dir: [0, 1, 0], dist: 2.4, color: C.engine, mesh: lobeShaft(3.1, 0.06, [-1.2, -0.85, -0.5, -0.15, 0.2, 0.55, 0.9, 1.25]) },
    ...X4.map((x) => ({ id: "spark_plug", pos: [x, 1.45, 0] as [number, number, number], dir: [0, 1, 0] as [number, number, number], dist: 3.0, color: C.electrical,
      mesh: (<group><mesh position={[0, 0.12, 0]}><cylinderGeometry args={[0.05, 0.05, 0.24, 12]} /><meshStandardMaterial color="#f3f2ee" roughness={0.3} /></mesh><mesh position={[0, -0.06, 0]}><cylinderGeometry args={[0.065, 0.065, 0.1, 6]} />{metal("#b9bfc5")}</mesh></group>) })),
    ...X4.map((x) => ({ id: "ignition_coil", pos: [x, 1.85, 0] as [number, number, number], dir: [0, 1, 0] as [number, number, number], dist: 3.6, color: C.electrical,
      mesh: (<mesh><boxGeometry args={[0.28, 0.2, 0.42]} /><meshStandardMaterial color="#1b1f23" roughness={0.6} /></mesh>) })),
    ...X4.map((x) => ({ id: "fuel_injector", pos: [x, 0.95, 0.75] as [number, number, number], dir: [0, 0.3, 1] as [number, number, number], dist: 1.8, color: C.fuel,
      mesh: (<mesh rotation={[Math.PI / 3, 0, 0]}><cylinderGeometry args={[0.06, 0.04, 0.38, 14]} />{metal("#c9874a", 0.5, 0.4)}</mesh>) })),
    { id: "alternator", pos: [-1.75, 0.2, 0.45], dir: [-1, 0.2, 0.4], dist: 1.9, color: C.electrical,
      mesh: (<mesh rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.32, 0.32, 0.45, 28]} />{metal("#9aa1a8", 0.8, 0.3)}</mesh>) },
    { id: "water_pump", pos: [-1.65, 0.3, -0.25], dir: [-1, 0.3, -0.5], dist: 1.8, color: C.cooling,
      mesh: (<mesh rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.24, 0.2, 0.3, 24]} />{metal("#5aa9ff", 0.5, 0.4)}</mesh>) },
    { id: "thermostat", pos: [-1.6, 0.95, 0], dir: [-1, 0.8, 0], dist: 1.7, color: C.cooling,
      mesh: (<mesh><cylinderGeometry args={[0.13, 0.13, 0.18, 20]} />{metal("#4a8ad6", 0.5, 0.4)}</mesh>) },
    { id: "starter", pos: [1.55, -0.45, 0.62], dir: [1, -0.3, 0.6], dist: 1.9, color: C.electrical,
      mesh: (<mesh rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.2, 0.2, 0.62, 24]} />{metal("#6b747e", 0.8, 0.35)}</mesh>) },
    { id: "oil_filter", pos: [0.5, -0.3, 0.75], dir: [0, -0.2, 1], dist: 1.6, color: C.engine,
      mesh: (<mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.17, 0.17, 0.36, 24]} /><meshStandardMaterial color="#2f6fd6" metalness={0.4} roughness={0.35} /></mesh>) },
    { id: "oil_pressure_sensor", pos: [-0.6, -0.2, 0.68], dir: [0, 0, 1], dist: 2.2, color: C.electrical,
      mesh: (<mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.05, 0.05, 0.16, 12]} />{metal("#d9b04a")}</mesh>) },
  ];
  const dirs = d.map((p) => new THREE.Vector3(...p.dir).normalize());
  return d.map((p, i) => ({ ...p, dir: dirs[i].toArray() as [number, number, number] }));
}

function Part({ def, explode, hovered, selected, onHover, onPick, label }: {
  def: Def; explode: React.RefObject<number>; hovered: boolean; selected: boolean; onHover: (id: string | null) => void; onPick: (id: string) => void; label?: string;
}) {
  const g = useRef<THREE.Group>(null);
  const base = useMemo(() => new THREE.Vector3(...def.pos), [def.pos]);
  const dir = useMemo(() => new THREE.Vector3(...def.dir), [def.dir]);
  useFrame(() => {
    if (!g.current) return;
    const e = explode.current ?? 0;
    const t = base.clone().addScaledVector(dir, e * def.dist * 0.72);
    g.current.position.lerp(t, 0.18);
    const hot = hovered || selected;
    g.current.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m && "emissive" in m) {
        m.emissive.set(def.color);
        m.emissiveIntensity += ((hot ? 0.55 : 0) - m.emissiveIntensity) * 0.2;
      }
    });
  });
  return (
    <group
      ref={g}
      position={def.pos}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => (e.stopPropagation(), onHover(def.id), (document.body.style.cursor = "pointer"))}
      onPointerOut={() => (onHover(null), (document.body.style.cursor = ""))}
      onClick={(e: ThreeEvent<MouseEvent>) => (e.stopPropagation(), onPick(def.id))}
    >
      {def.mesh}
      {label && (
        <Html center distanceFactor={9} position={[0, 0.45, 0]} style={{ pointerEvents: "none" }}>
          <span className="whitespace-nowrap border border-white/15 bg-black/75 px-2 py-0.5 font-mono text-[11px] uppercase tracking-[0.12em] text-white">{label}</span>
        </Html>
      )}
    </group>
  );
}

function Scene({ explode, parts, hover, setHover, selected, onPick, autoRotate }: {
  explode: React.RefObject<number>; parts: Record<string, EnginePart>; hover: string | null; setHover: (id: string | null) => void; selected: string | null; onPick: (id: string) => void; autoRotate: boolean;
}) {
  const all = useMemo(() => defs(), []);
  const root = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (root.current && autoRotate && !hover) root.current.rotation.y += dt * 0.18;
  });
  const shownLabel = new Set<string>();
  return (
    <group ref={root} rotation={[0, -0.6, 0]}>
      {all.map((d, i) => {
        const first = !shownLabel.has(d.id);
        if (first) shownLabel.add(d.id);
        const show = first && (hover === d.id || selected === d.id);
        return <Part key={i} def={d} explode={explode} hovered={hover === d.id} selected={selected === d.id} onHover={setHover} onPick={onPick} label={show ? parts[d.id]?.name ?? d.id : undefined} />;
      })}
    </group>
  );
}

export default function ExplodedEngine3D({ explode, parts, selected, onPick, onHover, reduced }: {
  explode: React.RefObject<number>; parts: Record<string, EnginePart>; selected: string | null; onPick: (id: string) => void; onHover?: (id: string | null) => void; reduced?: boolean;
}) {
  const [hover, setHoverState] = useState<string | null>(null);
  const setHover = (id: string | null) => (setHoverState(id), onHover?.(id));
  return (
    <Canvas camera={{ position: [6.2, 3.6, 7.2], fov: 40 }} dpr={[1, 2]} gl={{ antialias: true, preserveDrawingBuffer: true }}>
      <color attach="background" args={["#0b0d10"]} />
      <fog attach="fog" args={["#0b0d10", 12, 22]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[5, 8, 4]} intensity={2.1} color="#fff4e0" />
      <directionalLight position={[-6, 3, -4]} intensity={0.9} color="#4fd8e8" />
      <pointLight position={[0, -3, 3]} intensity={6} color="#c9a96e" distance={10} />
      <gridHelper args={[16, 32, "#2a3036", "#161a1e"]} position={[0, -2.6, 0]} />
      <Scene explode={explode} parts={parts} hover={hover} setHover={setHover} selected={selected} onPick={onPick} autoRotate={!reduced} />
      <OrbitControls target={[0, 0.7, 0]} enableZoom={false} enablePan={false} minPolarAngle={0.5} maxPolarAngle={1.6} />
    </Canvas>
  );
}

export const ENGINE_PART_IDS = Array.from(new Set(defs().map((d) => d.id)));
