'use client';
import { Billboard } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, MeshStandardMaterial, Object3D, Vector3, type InstancedMesh } from 'three';
import { plotName } from '../../game/simulation';
import type { Plot as PlotState } from '../../game/types';
import { useGameStore, type Fx } from '../../stores/gameStore';
import { plotPosition } from './layout';
import Text from './Label';
import { player, view, walkTo } from './playerState';
import { bumps, grain } from './textures';
import { sway } from './wind';

const CLUMPS = [-0.55, 0, 0.55].flatMap(x => [-0.6, 0, 0.6].map(z => [x, z] as const));

function cropTint(p: PlotState) {
  if (p.issue?.detected) return '#d98a5c';
  if (p.crop === 'soybean') return p.status === 'ready' ? '#f0e08a' : '#ffffff';
  if (p.status === 'ready') return '#ffe27a'; // ginger leaves yellow and dry back at maturity
  if (p.health < 55) return '#e8c878';
  if (p.health < 75) return '#f2eaa8';
  if (p.moisture < 25) return '#eee29a';
  return '#ffffff';
}

type V3 = [number, number, number];
class Shape3 {
  pos: number[] = []; col: number[] = [];
  tri(a: V3, b: V3, c: V3, ca: Color, cb = ca, cc = ca) { this.pos.push(...a, ...b, ...c); for (const k of [ca, cb, cc]) this.col.push(k.r, k.g, k.b); }
  /** A folded, drooping blade from `base`, `len` long, heading `yaw`. */
  leaf([x, y, z]: V3, yaw: number, len: number, width: number, rise: number, dark: Color, light: Color) {
    const dx = Math.cos(yaw), dz = Math.sin(yaw), at = (k: number, side: number): V3 => [x + dx * len * k - dz * width * side, y + rise * k - len * 0.55 * k * k + Math.abs(side) * width * 0.5, z + dz * len * k + dx * width * side];
    const b = at(0, 0), m = at(0.45, 0), l = at(0.4, 1), r = at(0.4, -1), tip = at(1, 0);
    this.tri(b, m, l, dark, light, light); this.tri(b, r, m, dark, light, light); this.tri(l, m, tip, light, light, dark); this.tri(m, r, tip, light, light, dark);
  }
  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.computeVertexNormals();
    return g;
  }
}
/** Real ginger: a clump of reed-like shoots with long alternate leaves, one metre tall when grown. */
function gingerGeometry() {
  const s = new Shape3(), dark = new Color('#2f6b22'), light = new Color('#74ab3c'), stem = new Color('#8fae58');
  for (let i = 0; i < 5; i++) {
    const a = i * 2.51, r = i ? 0.1 : 0, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.95 - i * 0.09, lx = Math.cos(a) * 0.14, lz = Math.sin(a) * 0.14;
    const at = (k: number): V3 => [x + lx * k, h * k, z + lz * k], w = 0.014;
    for (const [ox, oz] of [[w, 0], [0, w]]) { const b = at(0), t = at(1); s.tri([b[0] - ox, 0, b[2] - oz], [b[0] + ox, 0, b[2] + oz], t, stem); s.tri([b[0] + ox, 0, b[2] + oz], [b[0] - ox, 0, b[2] - oz], t, stem); }
    for (let k = 0; k < 7; k++) s.leaf(at(0.22 + k * 0.125), a * 1.7 + (k % 2) * Math.PI + k * 0.12, 0.3 - Math.abs(k - 3) * 0.025, 0.035, 0.17, dark, light);
  }
  return s.build();
}
/** Soybean: a low bush of rounded leaflets in threes with fat pods. */
function soyGeometry() {
  const s = new Shape3(), dark = new Color('#356f28'), light = new Color('#6fae45'), pod = new Color('#a9b45a');
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, h = 0.18 + (i % 3) * 0.14, r = 0.1 + (i % 2) * 0.06, c: V3 = [Math.cos(a) * r, h, Math.sin(a) * r];
    for (const k of [-0.9, 0, 0.9]) s.leaf(c, a + k, 0.17, 0.065, 0.06, dark, light);
    if (i % 2) s.leaf([c[0], h - 0.05, c[2]], a + 1.4, 0.09, 0.02, -0.03, pod, pod);
  }
  return s.build();
}
/** Knobbly rhizomes pushing up through the ridge when a ginger bed is ready. */
function rhizomeGeometry() {
  const s = new Shape3(), c = new Color('#e3bf78'), d = new Color('#c89a55');
  for (let i = 0; i < 4; i++) { const a = i * 1.7; s.leaf([Math.cos(a) * 0.04, 0.01, Math.sin(a) * 0.04], a, 0.17, 0.05, 0.1, d, c); s.leaf([Math.cos(a) * 0.04, 0.03, Math.sin(a) * 0.04], a + 0.3, 0.13, 0.055, 0.12, c, d); }
  return s.build();
}

const plantMaterial = (flex: number) => sway(new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.6 }), flex);
/** A farm this size is drawn in full. Past it, only the beds round the player are; the rest are drawn plainly, all in one go. */
const FULL_DETAIL = 72, NEAR = 17;
const FAR_CLUMPS = [0, 2, 4, 6, 8];
const shown = (p: PlotState) => p.status === 'growing' || p.status === 'ready';

/** Every plant on these beds in three draw calls. Rebuilt only when a bed actually changes. */
function Crops({ beds, far }: { beds: PlotState[]; far?: boolean }) {
  const ginger = useRef<InstancedMesh>(null), soy = useRef<InstancedMesh>(null), roots = useRef<InstancedMesh>(null);
  const geo = useMemo(() => ({ ginger: gingerGeometry(), soy: soyGeometry(), roots: rhizomeGeometry() }), []);
  const mat = useMemo(() => ({ ginger: plantMaterial(1.7), soy: plantMaterial(1.4), roots: new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.7 }) }), []);
  const clumps = far ? FAR_CLUMPS : CLUMPS.map((_, i) => i);
  // Room for a few more beds than there are, so buying land does not rebuild the meshes every time.
  const capacity = Math.ceil((beds.length + 1) / 32) * 32 * clumps.length;
  useLayoutEffect(() => {
    const g = ginger.current, b = soy.current, r = roots.current;
    if (!g || !b) return;
    const o = new Object3D(), c = new Color();
    let ng = 0, nb = 0, nr = 0;
    for (const p of beds) {
      if (!shown(p)) continue;
      const [px, , pz] = plotPosition(p.x, p.z), isSoy = p.crop === 'soybean';
      // After germination, gaps in the bed show how many setts actually came up.
      const visible = p.germinated ? Math.max(1, Math.round(clumps.length * p.stand)) : clumps.length;
      const size = (0.22 + (Math.min(100, p.growth) / 100) * 1.0) * (far ? 1.25 : 1);
      const base = p.ridged ? 0.24 : 0.09;
      for (let n = 0; n < visible; n++) {
        const i = clumps[n], [x, z] = CLUMPS[i], j = Math.sin(p.id * 7.1 + i * 12.9) * 0.5 + 0.5;
        o.position.set(px + x + (j - 0.5) * 0.12, base - 0.03, pz + z); o.rotation.set(0, j * 6.28, 0); o.scale.setScalar(size * (0.88 + j * 0.26)); o.updateMatrix();
        const m = isSoy ? b : g, at = isSoy ? nb++ : ng++;
        m.setMatrixAt(at, o.matrix); m.setColorAt(at, c.set(cropTint(p)).multiplyScalar(0.9 + j * 0.2));
        if (r && !isSoy && p.status === 'ready') { o.position.y = base - 0.01; o.position.z += 0.13; o.scale.setScalar(0.9 + j * 0.4); o.updateMatrix(); r.setMatrixAt(nr++, o.matrix); }
      }
    }
    g.count = ng; b.count = nb; if (r) r.count = nr;
    for (const m of [g, b, r]) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  });
  return (
    <group key={capacity}>
      <instancedMesh ref={ginger} args={[geo.ginger, mat.ginger, capacity]} castShadow={!far} receiveShadow frustumCulled={false} />
      <instancedMesh ref={soy} args={[geo.soy, mat.soy, capacity]} castShadow={!far} receiveShadow frustumCulled={false} />
      {!far && <instancedMesh ref={roots} args={[geo.roots, mat.roots, capacity]} castShadow receiveShadow frustumCulled={false} />}
    </group>
  );
}

const soilColor = (p: PlotState) => { const wet = Math.min(1, p.moisture / 100); return p.status === 'empty' ? `hsl(28, 28%, ${Math.round(30 - wet * 9)}%)` : `hsl(26, 38%, ${Math.round(33 - wet * 13)}%)`; };
/** Soil and ridges of the beds further off: two draw calls however many there are. A tap still walks there. */
function FarSoil({ beds }: { beds: PlotState[] }) {
  const soil = useRef<InstancedMesh>(null), ridges = useRef<InstancedMesh>(null), capacity = Math.ceil((beds.length + 1) / 32) * 32;
  useLayoutEffect(() => {
    const m = soil.current, r = ridges.current; if (!m || !r) return;
    const o = new Object3D(), c = new Color();
    let n = 0;
    beds.forEach((p, i) => {
      const [x, , z] = plotPosition(p.x, p.z);
      c.setStyle(soilColor(p));
      o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.position.set(x, 0.03, z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c);
      if (p.ridged) for (const k of [-0.6, 0, 0.6]) { o.position.set(x, 0.06, z + k); o.rotation.set(0, 0, Math.PI / 2); o.scale.set(0.82, 1, 1); o.updateMatrix(); r.setMatrixAt(n, o.matrix); r.setColorAt(n++, c); }
    });
    m.count = beds.length; r.count = n;
    for (const k of [m, r]) { k.instanceMatrix.needsUpdate = true; if (k.instanceColor) k.instanceColor.needsUpdate = true; k.computeBoundingSphere(); }
  });
  return (
    <group key={capacity}>
      <instancedMesh ref={soil} args={[undefined, undefined, capacity]} receiveShadow
        onClick={e => { const p = beds[e.instanceId ?? -1]; if (!p) return; e.stopPropagation(); walkTo(new Vector3(...plotPosition(p.x, p.z)), { kind: 'plot', id: p.id }); }}>
        <boxGeometry args={[1.94, 0.1, 1.94]} /><meshStandardMaterial map={grain(1, 0.45)} normalMap={bumps(1, 1, 3.4)} roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={ridges} args={[undefined, undefined, capacity * 3]} receiveShadow><cylinderGeometry args={[0.23, 0.25, 1.86, 7, 1, false, 0, Math.PI]} /><meshStandardMaterial map={grain(1, 0.45)} normalMap={bumps(1, 2, 4)} roughness={0.85} /></instancedMesh>
    </group>
  );
}

const FX_COLORS: Record<Fx['kind'], string | null> = { water: '#6fb7e8', fertilize: '#f2f0e6', treat: '#9be07a', prepare: '#7a5a3a', harvest: '#6b4a2c', plant: '#7a5a3a', inspect: null, pump: null, process: null, grind: null, press: null, distil: null, ship: null, crew: null };
const FX_COUNT = 24;

/** A short particle burst over a plot when the player works it. */
function PlotFx({ id }: { id: number }) {
  const fx = useGameStore(s => (s.fx?.plot === id ? s.fx : null));
  const mesh = useRef<InstancedMesh>(null);
  const seeds = useMemo(() => Array.from({ length: FX_COUNT }, (_, i) => new Vector3(Math.sin(i * 12.9) * 0.8, Math.abs(Math.sin(i * 4.1)), Math.cos(i * 7.3) * 0.8)), []);
  const dummy = useMemo(() => new Object3D(), []);
  useFrame(() => {
    if (!mesh.current) return;
    const age = fx ? (performance.now() - fx.at) / 1000 : 9;
    mesh.current.visible = age < 1.4 && !!fx && !!FX_COLORS[fx.kind];
    if (!mesh.current.visible || !fx) return;
    const rising = fx.kind === 'prepare' || fx.kind === 'harvest' || fx.kind === 'plant' || fx.kind === 'treat';
    seeds.forEach((s, i) => {
      const y = rising ? 0.2 + age * (0.8 + s.y) : 1.6 + s.y * 0.4 - age * 2.2;
      dummy.position.set(s.x * (rising ? 1 + age : 1), Math.max(0.1, y), s.z * (rising ? 1 + age : 1));
      dummy.scale.setScalar(fx.kind === 'treat' ? 0.12 + age * 0.15 : 0.05);
      dummy.updateMatrix();
      mesh.current!.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, FX_COUNT]} visible={false}>
      <sphereGeometry args={[1, 6, 6]} />
      <meshStandardMaterial color={(fx && FX_COLORS[fx.kind]) || '#fff'} transparent opacity={fx?.kind === 'treat' ? 0.35 : 0.9} />
    </instancedMesh>
  );
}

const POP = 9;
/** Harvest joy: plump ginger rhizomes pop up out of the soil in arcs and tumble back down. */
function HarvestPop({ id }: { id: number }) {
  const fx = useGameStore(s => (s.fx?.plot === id && s.fx.kind === 'harvest' ? s.fx : null));
  const mesh = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const seeds = useMemo(() => Array.from({ length: POP }, (_, i) => ({ a: (i / POP) * Math.PI * 2 + i, v: 2.6 + (i % 3) * 0.7, r: 0.5 + (i % 4) * 0.25, spin: 4 + i })), []);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const age = fx ? (performance.now() - fx.at) / 1000 : 9;
    m.visible = !!fx && age < 1.3;
    if (!m.visible) return;
    seeds.forEach((s, i) => {
      const y = Math.max(0.1, 0.2 + s.v * age - 4.6 * age * age), out = Math.min(age, 0.7) * s.r;
      dummy.position.set(Math.cos(s.a) * out, y, Math.sin(s.a) * out);
      dummy.rotation.set(age * s.spin, s.a, age * s.spin * 0.6);
      dummy.scale.set(0.11, 0.09, 0.27 * (1 - Math.max(0, age - 1) * 3));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={m => { mesh.current = m; }} args={[undefined, undefined, POP]} visible={false}>
      <capsuleGeometry args={[0.5, 0.8, 3, 6]} />
      <meshStandardMaterial color="#e8c777" roughness={0.6} />
    </instancedMesh>
  );
}

function Plot({ id }: { id: number }) {
  const p = useGameStore(s => s.plots[id]);
  const selected = useGameStore(s => s.selectedPlot === id);
  const near = useGameStore(s => s.nearby?.kind === 'plot' && s.nearby.id === id);
  const pos = plotPosition(p.x, p.z);
  const wet = Math.min(1, p.moisture / 100), soil = soilColor(p);
  return (
    <group position={pos} onClick={e => { e.stopPropagation(); walkTo(new Vector3(...pos), { kind: 'plot', id }); }}
      onPointerOver={() => { document.body.style.cursor = 'pointer'; }} onPointerOut={() => { document.body.style.cursor = ''; }}>
      <mesh receiveShadow position={[0, 0.03, 0]}><boxGeometry args={[1.94, 0.1, 1.94]} /><meshStandardMaterial color={soil} map={grain(1, 0.45)} normalMap={bumps(1, 1, 3.4)} roughness={1 - wet * 0.45} /></mesh>
      {/* Rounded ridges, darker and glossier when the soil is wet. */}
      {p.ridged && [-0.6, 0, 0.6].map(z => <mesh key={z} position={[0, 0.06, z]} rotation={[0, 0, Math.PI / 2]} scale={[0.82, 1, 1]} castShadow receiveShadow><cylinderGeometry args={[0.23, 0.25, 1.86, 10, 1, false, 0, Math.PI]} /><meshStandardMaterial color={soil} map={grain(1, 0.45)} normalMap={bumps(1, 2, 4)} roughness={1 - wet * 0.45} /></mesh>)}
      {(selected || near) && <mesh position={[0, 0.14, 0]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}><ringGeometry args={[1.28, 1.36, 4]} /><meshBasicMaterial color={selected ? '#b4e16e' : '#f3f1e7'} transparent opacity={selected ? 1 : 0.5} /></mesh>}
      {p.issue?.detected && <Billboard position={[0, 1.6, 0]}><Text fontSize={0.5} color="#ff7a5c" outlineWidth={0.03} outlineColor="#2a0f08">!</Text></Billboard>}
      {p.status === 'ready' && !p.issue?.detected && <Billboard position={[0, 1.5, 0]}><Text fontSize={0.32} color="#d7f5a8" outlineWidth={0.02} outlineColor="#1b2a12">READY</Text></Billboard>}
      <Text position={[-0.88, 0.1, 0.9]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.16} color="#f1e6c8" anchorX="left">{plotName(p)}</Text>
      <PlotFx id={id} />
      <HarvestPop id={id} />
    </group>
  );
}

/** Which way the player is looking from, to the nearest few steps, so nearby beds are only picked again after a short walk. */
function useWatchSpot(on: boolean) {
  const [spot, setSpot] = useState(() => ({ x: player.pos.x, z: player.pos.z })), wait = useRef(0);
  useFrame((_, dt) => {
    if (!on || (wait.current -= dt) > 0) return;
    wait.current = 0.3;
    const at = view.mode === 'inspect' ? view.inspectFocus : player.pos;
    if (Math.hypot(at.x - spot.x, at.z - spot.z) > 3) setSpot({ x: at.x, z: at.z });
  });
  return spot;
}

export default function Field() {
  const plots = useGameStore(s => s.plots), site = useGameStore(s => s.site);
  const beds = useMemo(() => plots.filter(p => p.compound === site), [plots, site]), big = beds.length > FULL_DETAIL;
  const spot = useWatchSpot(big);
  const [near, far] = useMemo(() => {
    if (!big) return [beds, []];
    const close: PlotState[] = [], rest: PlotState[] = [];
    // A little further ahead than behind: the camera looks north from the south.
    for (const p of beds) { const [x, , z] = plotPosition(p.x, p.z); (Math.hypot(x - spot.x, z - spot.z + 3) < NEAR ? close : rest).push(p); }
    return [close, rest];
  }, [beds, big, spot]);
  return <group><Crops beds={near} />{big && <><Crops beds={far} far /><FarSoil beds={far} /></>}{near.map(p => <Plot key={p.id} id={p.id} />)}</group>;
}
