'use client';
import { useMemo } from 'react';
import { CatmullRomCurve3, Shape, Vector2, Vector3 } from 'three';
import { useGameStore } from '../../stores/gameStore';
import { lookHat } from './Accessories';
import { lampGlow } from './glow';
import Text from './Label';
import { FARM_BOUNDS, GATE, STATUE_POS } from './layout';
import { Routine, type Step } from './People';
import { NameTag } from './Team';

// Decorations from the shop and the seasons, and the friend who comes out to greet a visitor.
type V3 = [number, number, number];
const M = ({ c, m = 0, r = 0.8 }: { c: string; m?: number; r?: number }) => <meshStandardMaterial color={c} metalness={m} roughness={r} />;
const Pole = ({ at, h }: { at: V3; h: number }) => <mesh position={[at[0], h / 2, at[2]]} castShadow><cylinderGeometry args={[0.045, 0.06, h, 8]} /><M c="#6b4a2e" /></mesh>;

/** A line hung between poles, sagging in the middle of each span, with something dangling at even steps. */
function Strung({ poles, h, sag, per, cord, children }: { poles: V3[]; h: number; sag: number; per: number; cord: string; children: (i: number) => React.ReactNode }) {
  const spans = useMemo(() => poles.slice(1).map((b, i) => {
    const a = poles[i];
    return new CatmullRomCurve3(Array.from({ length: 9 }, (_, k) => { const u = k / 8; return new Vector3(a[0] + (b[0] - a[0]) * u, h - 0.08 - Math.sin(u * Math.PI) * sag, a[2] + (b[2] - a[2]) * u); }));
  }), [poles, h, sag]);
  return <>{poles.map((p, i) => <Pole key={i} at={p} h={h} />)}{spans.map((c, n) => <group key={n}>
    <mesh><tubeGeometry args={[c, 20, 0.012, 5]} /><M c={cord} /></mesh>
    {Array.from({ length: per }, (_, i) => { const p = c.getPoint((i + 0.5) / per); return <group key={i} position={p}>{children(n * per + i)}</group>; })}
  </group>)}</>;
}
const YARD: V3[] = [[-5.6, 0, -6.2], [1.2, 0, -6.2], [8, 0, -6.2]], FRONT: V3[] = [[-6.9, 0, -10.7], [0.4, 0, -10.7], [8, 0, -10.7]];
const FLAGS = ['#c0392b', '#e3b04b', '#2a6f46', '#27407a', '#f4f1e8'];
const Bunting = () => <Strung poles={YARD} h={3.2} sag={0.45} per={13} cord="#efe9da">{i => <mesh position={[0, -0.17, 0]} rotation={[0, 0, Math.PI]} scale={[1, 1, 0.12]} castShadow><coneGeometry args={[0.15, 0.32, 4, 1, false, Math.PI / 4]} /><M c={FLAGS[i % 5]} /></mesh>}</Strung>;
const Lanterns = () => <Strung poles={FRONT} h={3.3} sag={0.5} per={8} cord="#3b3228">{i => <group position={[0, -0.2, 0]}>
  <mesh material={lampGlow}><sphereGeometry args={[0.13, 14, 10]} /></mesh>
  {[0.12, -0.12].map(y => <mesh key={y} position={[0, y, 0]}><cylinderGeometry args={[0.06, 0.06, 0.03, 12]} /><M c={i % 2 ? '#b4322f' : '#27407a'} /></mesh>)}
</group>}</Strung>;

const BLOOMS = [-6.2, -5.8, -5.4, -1.6, -1.2, -0.8].flatMap((x, i) => [[x, -11.05, i], [x + 0.26, -10.85, i + 3]] as [number, number, number][]);
const Flowers = () => <>
  {[-5.7, -1.1].map(x => <mesh key={x} position={[x, 0.07, -10.95]} receiveShadow castShadow><boxGeometry args={[1.5, 0.16, 0.62]} /><M c="#7a4a2c" r={1} /></mesh>)}
  {BLOOMS.map(([x, z, n]) => <group key={`${x}${z}`} position={[x, 0.15, z]}>
    <mesh position={[0, 0.16, 0]} castShadow><icosahedronGeometry args={[0.2, 1]} /><M c={n % 2 ? '#2f6e3d' : '#3b8248'} /></mesh>
    {[0, 1, 2, 3].map(k => <mesh key={k} position={[Math.sin(k * 1.7 + n) * 0.16, 0.24 + (k % 2) * 0.09, Math.cos(k * 1.7 + n) * 0.16]}><sphereGeometry args={[0.065, 8, 6]} /><M c={['#d3322d', '#f0b52f', '#e8618c'][(n + k) % 3]} r={0.6} /></mesh>)}
  </group>)}
</>;

function Arch() {
  const farm = useGameStore(s => s.profile.farmName), z0 = GATE.z0 - 0.15, z1 = GATE.z1 + 0.15, mid = (z0 + z1) / 2;
  return <group position={[FARM_BOUNDS.minX, 0, 0]}>
    {[z0, z1].map(z => <group key={z} position={[0, 0, z]}>
      <mesh position={[0, 1.65, 0]} castShadow><boxGeometry args={[0.34, 3.3, 0.34]} /><M c="#f0e6cf" /></mesh>
      {[0.5, 1.3, 2.1, 2.9].map((y, i) => <mesh key={y} position={[0, y, 0]}><boxGeometry args={[0.36, 0.3, 0.36]} /><M c={i % 2 ? '#c4553a' : '#2a6f46'} /></mesh>)}
      <mesh position={[0, 3.42, 0]} castShadow><coneGeometry args={[0.32, 0.34, 4, 1, false, Math.PI / 4]} /><M c="#8d4a35" /></mesh>
    </group>)}
    <mesh position={[0, 3.05, mid]} castShadow><boxGeometry args={[0.2, 0.72, z1 - z0]} /><M c="#27407a" /></mesh>
    {[1, -1].map(side => <Text key={side} position={[side * 0.115, 3.05, mid]} rotation={[0, (side * Math.PI) / 2, 0]} fontSize={0.27} maxWidth={2.8} textAlign="center" anchorX="center" anchorY="middle" color="#ffd98a">{farm}</Text>)}
  </group>;
}
/** A knobbly ginger root, cast in gold. */
const LOBES: [V3, V3, number][] = [[[0, 0.5, 0], [0, 0, 1.35], 0.24], [[-0.34, 0.72, 0], [0, 0, 0.35], 0.17], [[0.3, 0.8, 0.04], [0.1, 0, -0.45], 0.18], [[0.06, 0.98, -0.02], [0, 0, 0.12], 0.14], [[0.5, 0.52, 0], [0, 0, 1.1], 0.14]];
const Statue = () => <group position={[STATUE_POS[0], 0, STATUE_POS[1]]} scale={0.8}>
  <mesh position={[0, 0.13, 0]} castShadow receiveShadow><boxGeometry args={[1.5, 0.26, 1.5]} /><M c="#8b8378" r={0.95} /></mesh>
  <mesh position={[0, 0.6, 0]} castShadow receiveShadow><boxGeometry args={[1, 0.7, 1]} /><M c="#a49b8d" r={0.95} /></mesh>
  <group position={[0, 0.72, 0]}>{LOBES.map(([at, rot, r], i) => <mesh key={i} position={at} rotation={rot} castShadow><capsuleGeometry args={[r, r * 1.7, 8, 16]} /><M c="#e3b04b" m={0.9} r={0.26} /></mesh>)}</group>
</group>;
const Pots = () => <>{([[-4.6, 0.4, '#b4552f', '#f0dcb0'], [-2.35, 0.4, '#2f5f8a', '#f0dcb0'], [-7.05, 0.5, '#9c3f2a', '#e3b04b']] as const).map(([x, r, c, band]) => <group key={x} position={[x, 0, -10.95]} scale={r}>
  <mesh position={[0, 0.7, 0]} castShadow><sphereGeometry args={[0.72, 22, 16]} /><M c={c} /></mesh>
  <mesh position={[0, 1.42, 0]} castShadow><cylinderGeometry args={[0.46, 0.34, 0.3, 22, 1, true]} /><meshStandardMaterial color={c} side={2} /></mesh>
  {[0.5, 0.9].map((y, i) => <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[i ? 0.7 : 0.69, 0.035, 8, 34]} /><M c={band} /></mesh>)}
  <mesh position={[0, 1.8, 0]} castShadow><icosahedronGeometry args={[0.5, 1]} /><M c="#3b8248" /></mesh>
</group>)}</>;
const Drums = () => <>{([[-7.6, -12, 1.15], [-7.1, -11.35, 0.95], [-8.1, -11.3, 0.8]] as const).map(([x, z, h], i) => <group key={x} position={[x, 0, z]}>
  <mesh position={[0, h * 0.72, 0]} castShadow><cylinderGeometry args={[0.3, 0.15, h * 0.56, 20]} /><M c={['#7a3b22', '#8f4d26', '#6b2f22'][i]} /></mesh>
  <mesh position={[0, h * 0.22, 0]} castShadow><cylinderGeometry args={[0.15, 0.27, h * 0.44, 20]} /><M c={['#7a3b22', '#8f4d26', '#6b2f22'][i]} /></mesh>
  <mesh position={[0, h + 0.005, 0]}><cylinderGeometry args={[0.31, 0.31, 0.04, 20]} /><M c="#efe0bd" r={0.6} /></mesh>
  {Array.from({ length: 8 }, (_, k) => <group key={k} rotation={[0, (k / 8) * Math.PI * 2, 0]}><mesh position={[0, h * 0.73, 0.235]} rotation={[0.26, 0, 0]}><cylinderGeometry args={[0.012, 0.012, h * 0.55, 4]} /><M c="#f0dcb0" /></mesh></group>)}
</group>)}</>;

const DECOR: Record<string, () => React.ReactNode> = { 'decor-flowers': Flowers, 'decor-bunting': Bunting, 'decor-lanterns': Lanterns, 'decor-arch': Arch, 'decor-statue': Statue, 'decor-pots': Pots, 'decor-drums': Drums };
export function Decorations() {
  const up = useGameStore(s => s.shop.decor);
  return <>{up.map(id => { const D = DECOR[id]; return D ? <D key={id} /> : null; })}</>;
}

const star = new Shape(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.045 : 0.105; return new Vector2(Math.cos(a) * r, Math.sin(a) * r); }));
/** Worn over the name by supporters. */
export const NameStar = ({ color }: { color: string }) => <group position={[0, 0.27, 0]}><mesh position={[0, 0, -0.01]} scale={1.3}><shapeGeometry args={[star]} /><meshBasicMaterial color="#1a120b" /></mesh><mesh><shapeGeometry args={[star]} /><meshBasicMaterial color={color} /></mesh></group>;

const welcome: Step[] = [{ to: [0, 0], face: 0.2, do: 'wave', for: 5 }, { to: [1.2, 0.4], face: 0.8, do: 'point', for: 4 }, { to: [-0.8, 0.6], face: 0, do: 'hips', for: 4 }];
/** The friend whose farm this is, out in the yard. */
export function Host() {
  const f = useGameStore(s => s.visiting?.friend);
  if (!f) return null;
  return <group position={[-2.2, 0, -6.9]}><Routine variant={f.avatar} tone={f.skin} head={lookHat(f.hat)} steps={welcome}><NameTag name={f.name} role="Your friend" /></Routine></group>;
}
