"use client";
/**
 * Procedural brake-disc assembly built from primitive geometry (no external
 * model files, so no licensing questions and a tiny payload). A scan plane
 * sweeps across it to suggest an inspection pass.
 */
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useMemo, useRef } from "react";
import * as THREE from "three";

function rotorGeometry() {
  const outer = 1.6;
  const inner = 0.78;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outer, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, inner, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  // Cross-drilled pattern: 3 rings of offset holes
  const rings = [1.0, 1.22, 1.44];
  rings.forEach((r, ri) => {
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ri * 0.12;
      const h = new THREE.Path();
      h.absarc(Math.cos(a) * r, Math.sin(a) * r, 0.045, 0, Math.PI * 2, true);
      shape.holes.push(h);
    }
  });
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, curveSegments: 64 });
  g.center();
  return g;
}

function hatGeometry() {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.82, 0, Math.PI * 2, false);
  const c = new THREE.Path();
  c.absarc(0, 0, 0.26, 0, Math.PI * 2, true);
  shape.holes.push(c);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const h = new THREE.Path();
    h.absarc(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.07, 0, Math.PI * 2, true);
    shape.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.36, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, curveSegments: 48 });
  g.center();
  return g;
}

function caliperGeometry() {
  // Arc-shaped body that wraps the rotor edge
  const shape = new THREE.Shape();
  const r1 = 1.12, r2 = 1.86, a0 = Math.PI * 0.18, a1 = Math.PI * 0.62;
  shape.absarc(0, 0, r2, a0, a1, false);
  shape.absarc(0, 0, r1, a1, a0, true);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.62, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 4, curveSegments: 32 });
  g.translate(0, 0, -0.31);
  return g;
}

function Assembly({ reduced }: { reduced: boolean }) {
  const group = useRef<THREE.Group>(null);
  const rotor = useRef<THREE.Group>(null);
  const scan = useRef<THREE.Mesh>(null);
  const geos = useMemo(() => ({ rotor: rotorGeometry(), hat: hatGeometry(), caliper: caliperGeometry() }), []);
  const edges = useMemo(
    () => ({
      rotor: new THREE.EdgesGeometry(geos.rotor, 20),
      hat: new THREE.EdgesGeometry(geos.hat, 20),
      caliper: new THREE.EdgesGeometry(geos.caliper, 20),
    }),
    [geos],
  );

  useFrame((state, dt) => {
    if (reduced) return;
    if (rotor.current) rotor.current.rotation.z -= dt * 0.35;
    if (group.current) group.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.25) * 0.35 - 0.5;
    if (scan.current) scan.current.position.x = Math.sin(state.clock.elapsedTime * 0.8) * 1.9;
  });

  const steel = "#9aa3ad";
  return (
    <group ref={group} rotation={[0.15, -0.5, 0]}>
      <group ref={rotor}>
        <mesh geometry={geos.rotor}>
          <meshStandardMaterial color="#3a4047" metalness={0.85} roughness={0.38} />
        </mesh>
        <lineSegments geometry={edges.rotor}>
          <lineBasicMaterial color={steel} transparent opacity={0.35} />
        </lineSegments>
        <mesh geometry={geos.hat} position={[0, 0, 0.2]}>
          <meshStandardMaterial color="#555c64" metalness={0.9} roughness={0.3} />
        </mesh>
        <lineSegments geometry={edges.hat} position={[0, 0, 0.2]}>
          <lineBasicMaterial color={steel} transparent opacity={0.5} />
        </lineSegments>
      </group>
      <mesh geometry={geos.caliper}>
        <meshStandardMaterial color="#c8551d" metalness={0.4} roughness={0.45} />
      </mesh>
      <lineSegments geometry={edges.caliper}>
        <lineBasicMaterial color="#ffb08a" transparent opacity={0.35} />
      </lineSegments>
      {/* scan plane */}
      <mesh ref={scan} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.4, 4.2]} />
        <meshBasicMaterial color="#4fd8e8" transparent opacity={0.08} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

export default function BrakeAssembly3D({ reduced = false }: { reduced?: boolean }) {
  return (
    <Canvas dpr={[1, 1.75]} camera={{ position: [0, 0.3, 7.4], fov: 36 }} gl={{ antialias: true, powerPreference: "low-power" }} frameloop={reduced ? "demand" : "always"}>
      <color attach="background" args={["#0a0b0c"]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[4, 5, 6]} intensity={2.2} />
      <directionalLight position={[-5, -2, 3]} intensity={0.6} color="#4fd8e8" />
      <pointLight position={[0, 0, 3]} intensity={4} distance={8} color="#ffffff" />
      <Assembly reduced={reduced} />
      <OrbitControls enableZoom={false} enablePan={false} minPolarAngle={Math.PI / 3} maxPolarAngle={(2 * Math.PI) / 3} />
    </Canvas>
  );
}
