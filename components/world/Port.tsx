'use client';
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { CanvasTexture, Color, MathUtils, Object3D, RepeatWrapping, SRGBColorSpace, type Group, type InstancedMesh } from 'three';
import { createRng } from '../../game/rng';
import { useGameStore } from '../../stores/gameStore';
import { portHat } from './Accessories';
import { BlockBuilding, Halo, LampPost } from './Buildings';
import { lampGlow, windowGlow } from './glow';
import Text from './Label';
import { STATIONS } from './layout';
import { Character, Model } from './models';
import { walkTo } from './playerState';
import { bumps, grain } from './textures';
import { Vector3 } from 'three';
import { Water } from './Nature';
import { BusStop } from './Village';

// Apapa quayside. The player walks the apron (z -6.6 to 11); the berth, the ship and the Lagos skyline lie to the north.

type V3 = [number, number, number];
const QUAY_EDGE = -7.4, SHIP_Z = -14;
const COLORS = ['#b8412d', '#2f6b8a', '#d9a21c', '#3f7a4a', '#7a4f8a', '#c9651b', '#d8d8d2', '#1f4f7a'];
const C: V3 = [6, 2.5, 2.4];

/** Corrugated steel, shared by every container. */
let steel: CanvasTexture | null = null;
function steelTexture() {
  if (steel) return steel;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  for (let x = 0; x < 128; x++) { const v = 200 + 45 * Math.sin((x / 128) * Math.PI * 16); ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(x, 0, 1, 128); }
  ctx.fillStyle = 'rgba(60,50,45,.55)'; ctx.fillRect(0, 0, 128, 7); ctx.fillRect(0, 121, 128, 7);
  ctx.globalAlpha = 0.12; ctx.fillStyle = '#5a2a10'; for (let i = 0; i < 9; i++) ctx.fillRect((i * 41) % 128, 20 + (i * 13) % 50, 3 + (i % 3) * 3, 90);
  steel = new CanvasTexture(canvas); steel.wrapS = steel.wrapT = RepeatWrapping; steel.repeat.set(2, 1); steel.colorSpace = SRGBColorSpace;
  return steel;
}
interface Crate { pos: V3; color: string; rot?: number }
function Containers({ items }: { items: Crate[] }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return;
    const o = new Object3D(), c = new Color();
    items.forEach((it, i) => { o.position.set(...it.pos); o.rotation.y = it.rot ?? 0; o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(it.color)); });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere();
  }, [items]);
  return <instancedMesh ref={ref} args={[undefined, undefined, items.length]} castShadow receiveShadow><boxGeometry args={C} /><meshStandardMaterial map={steelTexture()} metalness={0.35} roughness={0.55} /></instancedMesh>;
}

/** The container yards either side of the apron, and a wall of boxes behind it. */
function Yard() {
  const items = useMemo(() => {
    const rng = createRng(31), out: Crate[] = [];
    for (const side of [-1, 1]) for (let col = 0; col < 3; col++) for (let row = 0; row < 7; row++) {
      const h = 1 + Math.floor(rng.range(0, 3.99));
      for (let y = 0; y < h; y++) out.push({ pos: [side * (26 + col * 7), 1.26 + y * 2.52, -4 + row * 2.75], color: rng.pick(COLORS) });
    }
    return out;
  }, []);
  return <Containers items={items} />;
}

function Quay() {
  const lines = [-13.6, -10.4, 10.4, 13.6];
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 26.3]} receiveShadow><planeGeometry args={[130, 67.4]} /><meshStandardMaterial color="#a39d91" map={grain(18, 0.2, 8, 9)} normalMap={bumps(26, 13, 0.7)} roughness={0.92} /></mesh>
      <mesh position={[0, -1.6, QUAY_EDGE + 0.05]}><boxGeometry args={[130, 3.4, 0.3]} /><meshStandardMaterial color="#6f6a60" map={grain(10, 0.6)} /></mesh>
      <mesh position={[0, 0.16, QUAY_EDGE + 0.3]} castShadow receiveShadow><boxGeometry args={[130, 0.32, 0.5]} /><meshStandardMaterial color="#e0b526" roughness={0.7} /></mesh>
      {/* Crane rails, lane markings and a pedestrian crossing. */}
      {[-6.2, 1.6].map(z => <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, z]}><planeGeometry args={[130, 0.14]} /><meshStandardMaterial color="#4a4744" metalness={0.7} roughness={0.4} /></mesh>)}
      {[4.4, 9.6].map(z => Array.from({ length: 13 }, (_, i) => <mesh key={`${z}${i}`} rotation={[-Math.PI / 2, 0, 0]} position={[-24 + i * 4, 0.02, z]}><planeGeometry args={[2, 0.12]} /><meshStandardMaterial color="#f4f1e6" transparent opacity={0.75} /></mesh>))}
      {Array.from({ length: 7 }, (_, i) => <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-1.8 + i * 0.6, 0.02, 7]}><planeGeometry args={[0.32, 3.4]} /><meshStandardMaterial color="#f2d23c" transparent opacity={0.8} /></mesh>)}
      {lines.map(x => <group key={x} position={[x, 0, QUAY_EDGE + 0.9]}><mesh position={[0, 0.3, 0]} castShadow><cylinderGeometry args={[0.2, 0.26, 0.6, 12]} /><meshStandardMaterial color="#22262b" metalness={0.5} /></mesh><mesh position={[0, 0.6, 0]}><cylinderGeometry args={[0.3, 0.3, 0.1, 12]} /><meshStandardMaterial color="#22262b" metalness={0.5} /></mesh></group>)}
      {Array.from({ length: 13 }, (_, i) => <mesh key={i} position={[-24 + i * 4, -0.7, QUAY_EDGE - 0.35]} rotation={[0, 0, Math.PI / 2]}><torusGeometry args={[0.42, 0.18, 8, 16]} /><meshStandardMaterial color="#17181a" roughness={1} /></mesh>)}
      {[-21, -7, 7, 21].map(x => <LampPost key={x} position={[x, 0, 2.8]} />)}
      {/* Wet patches make the apron shine. */}
      {[[-4, 0.6, 2.6], [8, 8, 1.8], [-10, 9, 2.1], [2, -3.6, 1.5]].map(([x, z, r], i) => <mesh key={i} rotation={[-Math.PI / 2, 0, i]} position={[x, 0.012, z]} scale={[1.4, 0.8, 1]}><circleGeometry args={[r, 24]} /><meshStandardMaterial color="#6f7478" roughness={0.05} metalness={0.3} transparent opacity={0.45} envMapIntensity={1.6} /></mesh>)}
    </group>
  );
}

/** A ship-to-shore gantry crane. The trolley picks a box off the ship, runs it ashore and sets it down, again and again. */
function Gantry({ x, z, phase, color }: { x: number; z: number; phase: number; color: string }) {
  const trolley = useRef<Group>(null), spreader = useRef<Group>(null), load = useRef<Group>(null), cable = useRef<Group>(null);
  useFrame(({ clock }) => {
    const T = 22, t = (clock.elapsedTime + phase) % T, s = (a: number, b: number) => MathUtils.smootherstep(t, a, b);
    // down on the ship, up, ashore, down, up, back out
    const along = t < 5 ? 0 : t < 9 ? s(5, 9) : t < 16 ? 1 : 1 - s(16, 21);
    const drop = t < 2.5 ? s(0, 2.5) : t < 5 ? 1 - s(2.5, 5) : t < 9 ? 0 : t < 12 ? s(9, 12) : t < 15 ? 1 - s(12, 15) : 0;
    const ashore = along > 0.5, len = 1.4 + drop * (ashore ? 7.4 : 3.6);
    if (trolley.current) trolley.current.position.z = MathUtils.lerp(SHIP_Z - z, 0, along);
    if (spreader.current) spreader.current.position.y = -len;
    if (cable.current) cable.current.scale.y = len;
    if (load.current) load.current.visible = t > 2.5 && t < 12;
  });
  const steelMat = <meshStandardMaterial color={color} metalness={0.35} roughness={0.45} />;
  return (
    <group position={[x, 0, z]}>
      {[-2.4, 2.4].flatMap(a => [-2.4, 2.4].map(b => <group key={`${a}${b}`}>
        <mesh position={[a, 5.4, b]} castShadow><boxGeometry args={[0.45, 10.6, 0.45]} />{steelMat}</mesh>
        <mesh position={[a, 0.3, b]}><boxGeometry args={[0.6, 0.6, 1.5]} /><meshStandardMaterial color="#26292d" metalness={0.5} /></mesh>
      </group>))}
      {[-2.4, 2.4].map(a => <group key={a}>
        <mesh position={[a, 3.2, 0]} castShadow><boxGeometry args={[0.3, 0.3, 4.6]} />{steelMat}</mesh>
        <mesh position={[a, 6.8, 0]} rotation={[0.93, 0, 0]}><boxGeometry args={[0.16, 0.16, 7.6]} />{steelMat}</mesh>
      </group>)}
      {[-2.4, 2.4].map(b => <mesh key={b} position={[0, 10.5, b]} castShadow><boxGeometry args={[5.2, 0.5, 0.4]} />{steelMat}</mesh>)}
      {/* Boom out over the water */}
      {[-0.9, 0.9].map(a => <mesh key={a} position={[a, 10.9, -6]} castShadow><boxGeometry args={[0.3, 0.55, 24]} />{steelMat}</mesh>)}
      {Array.from({ length: 11 }, (_, i) => <mesh key={i} position={[0, 10.9, -17 + i * 2.2]}><boxGeometry args={[1.8, 0.16, 0.16]} />{steelMat}</mesh>)}
      <mesh position={[0, 12.6, 0]} castShadow><boxGeometry args={[0.35, 3.4, 0.35]} />{steelMat}</mesh>
      {[[-8.6, 0.21], [2.6, -0.52]].map(([zz, r], i) => <mesh key={i} position={[0, 12.7, zz]} rotation={[r, 0, 0]}><boxGeometry args={[0.08, 0.08, i ? 5.6 : 17.4]} /><meshStandardMaterial color="#30343a" /></mesh>)}
      <mesh position={[0, 14.4, 0]} material={lampGlow}><sphereGeometry args={[0.16, 10, 8]} /></mesh>
      <group ref={trolley} position={[0, 10.5, 0]}>
        <mesh castShadow><boxGeometry args={[2.2, 0.35, 1.8]} /><meshStandardMaterial color="#2a2e33" /></mesh>
        <mesh position={[1.4, -0.7, 0]} material={windowGlow}><boxGeometry args={[0.8, 0.9, 1]} /></mesh>
        <group ref={cable}>{[[-0.7, -0.5], [0.7, -0.5], [-0.7, 0.5], [0.7, 0.5]].map(([a, b]) => <mesh key={`${a}${b}`} position={[a, -0.5, b]}><boxGeometry args={[0.035, 1, 0.035]} /><meshStandardMaterial color="#1c1c1c" /></mesh>)}</group>
        <group ref={spreader}>
          <mesh castShadow><boxGeometry args={[4.4, 0.2, 1.5]} /><meshStandardMaterial color="#e0b526" /></mesh>
          <group ref={load} position={[0, -0.95, 0]}><mesh castShadow><boxGeometry args={[4.3, 1.7, 1.6]} /><meshStandardMaterial map={steelTexture()} color={COLORS[Math.round(phase) % COLORS.length]} metalness={0.35} roughness={0.55} /></mesh></group>
        </group>
      </group>
      <Text position={[0, 10.5, 2.63]} fontSize={0.42} color="#fff6dc">APAPA</Text>
    </group>
  );
}

/** The MV Harbor Queen, riding gently at her berth. */
function Ship() {
  const ref = useRef<Group>(null);
  const cargo = useMemo(() => {
    const rng = createRng(8), out: Crate[] = [];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { const h = 1 + Math.floor(rng.range(0, 2.99)); for (let y = 0; y < h; y++) out.push({ pos: [-16.5 + i * 6.3, 3.1 + y * 2.52, -1.35 + j * 2.7], color: rng.pick(COLORS) }); }
    return out;
  }, []);
  useFrame(({ clock }) => { if (!ref.current) return; const t = clock.elapsedTime; ref.current.position.y = -0.5 + Math.sin(t * 0.7) * 0.09; ref.current.rotation.x = Math.sin(t * 0.55) * 0.008; });
  return (
    <group ref={ref} position={[0, -0.5, SHIP_Z]}>
      <mesh position={[0, 0.5, 0]} castShadow receiveShadow><boxGeometry args={[44, 2.8, 7]} /><meshStandardMaterial color="#1d3247" map={grain(6, 0.35)} metalness={0.3} roughness={0.5} /></mesh>
      <mesh position={[0, -0.75, 0]}><boxGeometry args={[44.1, 0.7, 7.1]} /><meshStandardMaterial color="#8f2f24" /></mesh>
      <mesh position={[23.9, 0.5, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1, 1, 1]} castShadow><boxGeometry args={[4.95, 2.8, 4.95]} /><meshStandardMaterial color="#1d3247" metalness={0.3} roughness={0.5} /></mesh>
      <mesh position={[0, 1.95, 0]} receiveShadow><boxGeometry args={[44, 0.12, 6.9]} /><meshStandardMaterial color="#8a4a35" /></mesh>
      {[-3.45, 3.45].map(z => <mesh key={z} position={[0, 2.35, z]}><boxGeometry args={[46, 0.06, 0.06]} /><meshStandardMaterial color="#f1ead8" /></mesh>)}
      <group position={[0, 0, 0]}><Containers items={cargo} /></group>
      <group position={[-20.6, 0, 0]}>
        <mesh position={[0, 5.4, 0]} castShadow><boxGeometry args={[3.4, 7, 6]} /><meshStandardMaterial color="#f4f0e4" map={grain(3, 0.15)} /></mesh>
        {[3.4, 5, 6.6].map(y => <mesh key={y} position={[0, y, 3.03]} material={windowGlow}><boxGeometry args={[2.7, 0.55, 0.05]} /></mesh>)}
        <mesh position={[0.4, 9.4, 0]} castShadow><boxGeometry args={[3, 1.3, 7.4]} /><meshStandardMaterial color="#f4f0e4" /></mesh><mesh position={[1.92, 9.5, 0]} material={windowGlow}><boxGeometry args={[0.05, 0.7, 7]} /></mesh><mesh position={[0.4, 9.5, 3.72]} material={windowGlow}><boxGeometry args={[2.6, 0.7, 0.05]} /></mesh>
        <mesh position={[-1, 11, 0]} castShadow><cylinderGeometry args={[0.7, 0.8, 2.4, 14]} /><meshStandardMaterial color="#b8412d" /></mesh><mesh position={[-1, 12, 0]}><cylinderGeometry args={[0.72, 0.72, 0.5, 14]} /><meshStandardMaterial color="#17181a" /></mesh>
      </group>
      <Text position={[8, 1, 3.55]} fontSize={0.95} color="#f4f0e4">HARBOR QUEEN</Text>
    </group>
  );
}

function Tug({ x, z, speed, color }: { x: number; z: number; speed: number; color: string }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => { if (!ref.current) return; const t = clock.elapsedTime, span = 120; ref.current.position.set(((((x + t * speed) % span) + span) % span) - span / 2, -0.55 + Math.sin(t * 1.3 + x) * 0.1, z); ref.current.rotation.set(0, speed > 0 ? 0 : Math.PI, Math.sin(t * 1.1 + x) * 0.04); });
  return (
    <group ref={ref}>
      <mesh castShadow><boxGeometry args={[4.6, 1.1, 2]} /><meshStandardMaterial color={color} /></mesh><mesh position={[2.5, 0.05, 0]} rotation={[0, Math.PI / 4, 0]}><boxGeometry args={[1.42, 1.1, 1.42]} /><meshStandardMaterial color={color} /></mesh>
      <mesh position={[0.3, 1.2, 0]} castShadow><boxGeometry args={[1.7, 1.4, 1.4]} /><meshStandardMaterial color="#f4f0e4" /></mesh><mesh position={[0.3, 1.45, 0]} material={windowGlow}><boxGeometry args={[1.74, 0.5, 1.44]} /></mesh>
      <mesh position={[-1, 1.5, 0]}><cylinderGeometry args={[0.25, 0.3, 1.4, 10]} /><meshStandardMaterial color="#d9a21c" /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-5.4, -0.18, 0]}><planeGeometry args={[7, 1.8]} /><meshBasicMaterial color="#e8f6f8" transparent opacity={0.28} depthWrite={false} /></mesh>
    </group>
  );
}

/** Lagos across the lagoon: tower blocks whose windows come on at dusk, and the long bridge. */
function Skyline() {
  const towers = useMemo(() => { const rng = createRng(44); return Array.from({ length: 34 }, (_, i) => ({ x: -82 + i * 5 + rng.range(-1.5, 1.5), z: -84 - rng.range(0, 16), w: rng.range(3, 5.4), h: rng.range(6, 15) * (Math.abs(i - 21) < 5 ? 1.9 : 1), c: rng.pick(['#8fa3b0', '#a8b4ba', '#7d8f9c', '#b7b0a4', '#93a7a0']) })); }, []);
  return (
    <group>
      <mesh position={[0, -0.6, -92]}><boxGeometry args={[210, 1.6, 30]} /><meshStandardMaterial color="#5d7050" /></mesh>
      {towers.map((t, i) => <group key={i} position={[t.x, t.h / 2, t.z]}><mesh><boxGeometry args={[t.w, t.h, t.w]} /><meshStandardMaterial color={t.c} roughness={0.6} /></mesh>{Array.from({ length: Math.floor(t.h / 1.5) }, (_, k) => <mesh key={k} position={[0, -t.h / 2 + 1 + k * 1.5, t.w / 2 + 0.03]} material={windowGlow}><planeGeometry args={[t.w * 0.8, 0.6]} /></mesh>)}</group>)}
      <mesh position={[-52, 2.4, -62]}><boxGeometry args={[92, 0.6, 2.4]} /><meshStandardMaterial color="#b8b2a4" /></mesh>{Array.from({ length: 13 }, (_, i) => <mesh key={i} position={[-95 + i * 7.2, 0.8, -62]}><boxGeometry args={[0.8, 3.4, 1.8]} /><meshStandardMaterial color="#a39d90" /></mesh>)}
    </group>
  );
}

function Gulls() {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => ref.current?.children.forEach((b, i) => {
    const t = clock.elapsedTime * (0.25 + (i % 3) * 0.05) + i * 1.9, r = 7 + (i % 4) * 3;
    b.position.set(Math.cos(t) * r * 1.5, 7 + (i % 3) * 1.8 + Math.sin(t * 2) * 0.8, -9 + Math.sin(t) * r); b.rotation.y = -t;
    const flap = Math.sin(clock.elapsedTime * 6 + i * 2) * 0.55 * (Math.sin(t * 3) > -0.2 ? 1 : 0.15); b.children[1].rotation.z = flap; b.children[2].rotation.z = -flap;
  }));
  return <group ref={ref}>{Array.from({ length: 8 }, (_, i) => <group key={i}>
    <mesh scale={[0.45, 0.45, 1.5]}><sphereGeometry args={[0.2, 8, 6]} /><meshStandardMaterial color="#fafafa" /></mesh>
    {[1, -1].map(s => <group key={s}><mesh position={[s * 0.42, 0, 0]}><boxGeometry args={[0.8, 0.03, 0.24]} /><meshStandardMaterial color="#e3e7ea" /></mesh></group>)}
  </group>)}</group>;
}

/** The forklift shuttling pallets of ginger along the apron. */
function Forklift() {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => { if (!ref.current) return; const t = clock.elapsedTime * 0.22, k = Math.sin(t); ref.current.position.set(k * 17, 0, 9.9); ref.current.rotation.y = Math.cos(t) > 0 ? Math.PI / 2 : -Math.PI / 2; });
  return (
    <group ref={ref}>
      <mesh position={[0, 0.55, -0.2]} castShadow><boxGeometry args={[1, 0.6, 1.5]} /><meshStandardMaterial color="#e8a51e" roughness={0.4} /></mesh>
      {[-0.42, 0.42].flatMap(x => [-0.8, 0.35].map(z => <mesh key={`${x}${z}`} position={[x, 1.35, z]}><boxGeometry args={[0.06, 1.3, 0.06]} /><meshStandardMaterial color="#26292d" /></mesh>))}<mesh position={[0, 2, -0.2]}><boxGeometry args={[1, 0.06, 1.3]} /><meshStandardMaterial color="#26292d" /></mesh>
      {[-0.5, 0.5].flatMap(x => [-0.7, 0.4].map(z => <mesh key={`w${x}${z}`} position={[x, 0.25, z]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.25, 0.25, 0.18, 14]} /><meshStandardMaterial color="#17181a" /></mesh>))}
      {[-0.3, 0.3].map(x => <mesh key={x} position={[x, 1, 0.65]}><boxGeometry args={[0.08, 2, 0.08]} /><meshStandardMaterial color="#3a3f45" metalness={0.5} /></mesh>)}
      <group position={[0, 0.35, 1.2]}><Model model="planks" scale={2} />{[-0.3, 0.3].flatMap(x => [0, 0.32].map(y => <Model key={`${x}${y}`} model="sack" tint="#d9c39a" scale={1.4} position={[x, 0.15 + y, 0]} />))}</group>
      <Character variant="male-e" tone={2} anim="sit" position={[0, 0.65, -0.35]} scale={0.9} head={portHat} />
    </group>
  );
}

/** Your own container on the quay: it shows up with your brand once you have ginger at the port or at sea. */
function MyContainer() {
  const brand = useGameStore(s => s.profile.exportBrand), here = useGameStore(s => s.shipments.some(x => x.stage === 'port'));
  return (
    <group position={[6.4, 1.26, 9.4]} rotation={[0, 0.1, 0]} visible={here}>
      <mesh castShadow receiveShadow><boxGeometry args={C} /><meshStandardMaterial map={steelTexture()} color="#2d7a4f" metalness={0.35} roughness={0.55} /></mesh>
      <Text position={[0, 0.25, 1.24]} fontSize={0.5} color="#fff6dc" maxWidth={5.4} textAlign="center">{brand}</Text><Text position={[0, -0.6, 1.24]} fontSize={0.26} color="#ffd25a">PREMIUM NIGERIAN GINGER</Text>
    </group>
  );
}

export default function Port() {
  useEffect(() => () => { document.body.style.cursor = ''; }, []);
  const use = (id: 'portBus' | 'portOffice') => ({
    onClick: (e: { stopPropagation: () => void }) => { e.stopPropagation(); walkTo(new Vector3(...STATIONS[id].pos), { kind: 'station', id }); },
    onPointerOver: () => { document.body.style.cursor = 'pointer'; }, onPointerOut: () => { document.body.style.cursor = ''; },
  });
  return (
    <group>
      <Water size={OCEAN} position={[0, -1.1, -107]} color="#1f5f78" speed={0.03} scale={0.11} opacity={1} />
      <Quay /><Yard /><Ship /><Skyline /><Gulls /><Forklift /><MyContainer />
      <Gantry x={-15.5} z={-1} phase={0} color="#d9541e" /><Gantry x={15.5} z={-2} phase={11} color="#d9541e" />
      <Tug x={10} z={-27} speed={2.2} color="#b8412d" /><Tug x={60} z={-38} speed={-1.6} color="#2f6b8a" /><Tug x={-30} z={-47} speed={1.1} color="#3f7a4a" />
      <group {...use('portOffice')} position={[14, 0, 7.4]}><BlockBuilding w={5} d={3} h={2.6} wall="#e9eef0" band="#17456b" roof="#2f6b8a" door="metal" />
        {/* The office faces the ship, so its sign does too; a second one faces the camera. */}
        <Text position={[0, 2.3, 1.56]} fontSize={0.32} color="#17456b">SHIPPING OFFICE</Text><Halo position={[0, 0, 2.4]} /></group>
      <group {...use('portBus')} position={[-1.4, 0, 5.2]}><BusStop to="KAFANCHAN" /></group>
      {[[3, -4.8], [-6, 9.8], [10.6, 2.2]].map(([x, z], i) => <group key={i} position={[x, 0, z]}><Model model="planks" scale={2.4} />{[0, 1, 2, 3, 4, 5].map(k => <Model key={k} model="sack" tint={i === 1 ? '#f6f6f2' : '#d9c39a'} scale={1.45} position={[(k % 3 - 1) * 0.5, 0.18 + Math.floor(k / 3) * 0.32, 0]} />)}</group>)}
      {[[-3.4, -4.4, 1.2], [8.8, -4.9, 2.6], [-9.4, 0.6, -0.6]].map(([x, z, r], i) => <Character key={i} variant={['male-c', 'female-d', 'male-a'][i]} tone={i + 1} anim={i === 1 ? 'interact-right' : 'idle'} position={[x, 0, z]} rotation={[0, r, 0]} head={portHat} />)}
    </group>
  );
}
const OCEAN: [number, number] = [260, 199.4];
