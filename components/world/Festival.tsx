'use client';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { calendar, planFor } from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import { reducedMotion } from '../../stores/session';
import { hatFor } from './Accessories';
import { Halo } from './Buildings';
import Text from './Label';
import { FESTIVAL_GROUND } from './layout';
import { Model } from './models';
import { Routine } from './People';
import { grain } from './textures';

type V3 = [number, number, number];
const Post = ({ at, h, r = 0.05, color = '#6b4a2e' }: { at: V3; h: number; r?: number; color?: string }) => <mesh position={[at[0], at[1] + h / 2, at[2]]} castShadow><cylinderGeometry args={[r, r * 1.15, h, 8]} /><meshStandardMaterial color={color} roughness={0.9} /></mesh>;
const Box = ({ at, size, color }: { at: V3; size: V3; color: string }) => <mesh position={at} castShadow receiveShadow><boxGeometry args={size} /><meshStandardMaterial color={color} map={grain(1, 0.25)} roughness={0.85} /></mesh>;

const COLOURS = { yam: ['#e8b93a', '#d9367c', '#2f8f57', '#f4f1e6'], show: ['#27407a', '#f4f1e6', '#e3b04b'], christmas: ['#c62f35', '#f4f1e6', '#2a7a46'] } as const;
/** A string of flags, or of lamps at Christmas, sagging between two poles across the track. */
function Bunting({ x, colours, lamps }: { x: number; colours: readonly string[]; lamps: boolean }) {
  const n = lamps ? 9 : 11, z0 = -10.2, z1 = -5.9, sag = (k: number) => 3.35 - Math.sin(k * Math.PI) * 0.5;
  return (
    <group position={[x, 0, 0]}>
      {[z0, z1].map(z => <Post key={z} at={[0, 0, z]} h={3.45} color="#e8e2d0" />)}
      {Array.from({ length: n }, (_, i) => { const k = (i + 0.5) / n, z = z0 + (z1 - z0) * k, y = sag(k), c = colours[i % colours.length]; return lamps
        ? <mesh key={i} position={[0, y, z]}><sphereGeometry args={[0.085, 10, 8]} /><meshStandardMaterial color={c} emissive={c} emissiveIntensity={1.7} /></mesh>
        : <mesh key={i} position={[0, y - 0.14, z]} rotation={[0, Math.PI / 2, Math.PI]}><coneGeometry args={[0.17, 0.34, 3]} /><meshStandardMaterial color={c} roughness={0.8} /></mesh>; })}
      {Array.from({ length: 6 }, (_, i) => { const a = sag(i / 6), b = sag((i + 1) / 6), dz = (z1 - z0) / 6; return <mesh key={i} position={[0, (a + b) / 2 + 0.03, z0 + dz * (i + 0.5)]} rotation={[-Math.atan2(b - a, dz), 0, 0]}><boxGeometry args={[0.015, 0.015, Math.hypot(dz, b - a)]} /><meshStandardMaterial color="#3a3f45" /></mesh>; })}
    </group>
  );
}

const GELE = hatFor({ hat: 'scarf', hatColor: '#d9367c' }), FILA = hatFor({ hat: 'fila', hatColor: '#2f6b4a' });
const Drum = ({ at, c }: { at: V3; c: string }) => <group position={at}><mesh position={[0, 0.36, 0]} castShadow><cylinderGeometry args={[0.24, 0.16, 0.72, 16]} /><meshStandardMaterial color={c} map={grain(1, 0.4)} roughness={0.8} /></mesh><mesh position={[0, 0.725, 0]}><cylinderGeometry args={[0.235, 0.235, 0.02, 16]} /><meshStandardMaterial color="#efe2c4" /></mesh></group>;

/** The masquerade: raffia from the shoulders down and a carved face on top, whirling round the drums. */
function Masquerade() {
  const ref = useRef<Group>(null), body = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current || !body.current) return;
    const t = reducedMotion() ? 0 : clock.elapsedTime;
    ref.current.position.set(Math.sin(t * 0.5) * 1.5, Math.abs(Math.sin(t * 4)) * 0.09, Math.cos(t * 0.8) * 0.8);
    body.current.rotation.set(Math.sin(t * 4) * 0.07, t * 2.1, Math.cos(t * 4) * 0.07);
  });
  return (
    <group ref={ref}><group ref={body}>
      {[['#c9a13d', 0.72, 0.9, 0.45], ['#b5402f', 0.58, 0.7, 0.95], ['#d8b75a', 0.44, 0.6, 1.35]].map(([c, r, h, y]) => <mesh key={y} position={[0, y as number, 0]} castShadow><coneGeometry args={[r as number, h as number, 22, 1]} /><meshStandardMaterial color={c as string} map={grain(5, 0.7)} roughness={1} /></mesh>)}
      <mesh position={[0, 1.72, 0.04]} scale={[0.8, 1.2, 0.7]} castShadow><sphereGeometry args={[0.24, 16, 12]} /><meshStandardMaterial color="#3a2417" roughness={0.6} /></mesh>
      {[-0.07, 0.07].map(x => <mesh key={x} position={[x, 1.77, 0.2]}><sphereGeometry args={[0.03, 8, 6]} /><meshStandardMaterial color="#ffffff" /></mesh>)}
      {[-0.16, 0, 0.16].map(x => <mesh key={x} position={[x, 2.08, 0]} rotation={[0, 0, -x * 2.2]} castShadow><coneGeometry args={[0.05, 0.42, 7]} /><meshStandardMaterial color={x ? '#d9367c' : '#f4f1e6'} /></mesh>)}
    </group></group>
  );
}

function Yam({ grand }: { grand: boolean }) {
  const heap = useMemo(() => Array.from({ length: 26 }, (_, i) => { const ring = i < 14 ? 0 : i < 22 ? 1 : 2, a = i * 2.4; return { at: [Math.cos(a) * (0.62 - ring * 0.25), 0.12 + ring * 0.2, Math.sin(a) * (0.62 - ring * 0.25)] as V3, a }; }), []);
  return (
    <>
      {[[-1.9, 0.1], [-1, 1]].map(([x, z]) => <group key={x} position={[x, 0, z]}>{heap.map((y, i) => <mesh key={i} position={y.at} rotation={[Math.PI / 2 - 0.35 - (i % 4) * 0.16, 0, Math.PI / 2 - y.a + (i % 3 - 1) * 0.5]} castShadow><capsuleGeometry args={[0.09 + (i % 3) * 0.018, 0.4, 4, 9]} /><meshStandardMaterial color={['#7a5232', '#8d6440', '#a07a52'][i % 3]} map={grain(1, 0.6)} roughness={1} /></mesh>)}</group>)}
      <Drum at={[1.5, 0, -0.5]} c="#a5432e" /><Drum at={[2.3, 0, 0.1]} c="#8a5a2c" />
      <Routine variant="male-c" tone={3} head={FILA} greets={false} steps={[{ to: [1.5, -1], face: 0.1, do: 'stir', for: 30 }, { to: [1.5, -1.05], face: 0.1, do: 'emote-yes', for: 2 }]} />
      <Routine variant="male-e" tone={1} greets={false} from={1} steps={[{ to: [2.3, -0.4], face: 0.1, do: 'stir', for: 26 }, { to: [2.3, -0.45], face: 0.1, do: 'emote-yes', for: 2 }]} />
      <Routine variant="female-c" tone={2} head={GELE} greets={false} steps={[{ to: [-0.2, -0.9], face: 1.2, do: 'hips', for: 3 }, { to: [0.5, -0.9], face: 1.6, do: 'wave', for: 2 }, { to: [0.1, -1.2], face: 0.6, do: 'emote-yes', for: 3 }]} />
      {grand && <group position={[0, 0, 1.6]}><Masquerade /></group>}
    </>
  );
}

function Show({ farm }: { farm: string | null }) {
  const plates = ['#e2c07a', '#cfa35a', '#d9b46a', '#c99a50', '#e6cb8f'];
  return (
    <>
      <Box at={[0, 0.72, 0]} size={[4.6, 0.08, 0.95]} color="#f7f4ea" /><Box at={[0, 0.42, 0.46]} size={[4.6, 0.6, 0.03]} color="#f7f4ea" />
      {[-2.1, 2.1].map(x => <Post key={x} at={[x, 0, 0]} h={0.7} />)}
      {plates.map((c, i) => <group key={i} position={[-1.8 + i * 0.9, 0.78, 0]}>
        <mesh><cylinderGeometry args={[0.25, 0.2, 0.05, 18]} /><meshStandardMaterial color="#ffffff" roughness={0.4} /></mesh>
        {[0, 1, 2, 3, 4].map(k => <mesh key={k} position={[Math.cos(k * 2.4) * 0.1, 0.08 + (k === 4 ? 0.09 : 0), Math.sin(k * 2.4) * 0.1]} rotation={[0, k, 1.4]} castShadow><capsuleGeometry args={[0.05, 0.13, 4, 8]} /><meshStandardMaterial color={c} roughness={0.9} /></mesh>)}
      </group>)}
      {farm && <group position={[0, 1.18, 0.4]}><mesh><boxGeometry args={[1.5, 0.2, 0.02]} /><meshStandardMaterial color="#27407a" /></mesh><Text position={[0, 0, 0.02]} fontSize={0.12} color="#ffffff" maxWidth={1.4}>{farm}</Text></group>}
      <group position={[2.9, 0, 0]}><Box at={[0, 0.45, 0]} size={[0.5, 0.9, 0.5]} color="#8a6238" /><mesh position={[0, 1.02, 0]} castShadow><cylinderGeometry args={[0.07, 0.13, 0.2, 14]} /><meshStandardMaterial color="#e3b04b" metalness={0.9} roughness={0.25} /></mesh><mesh position={[0, 1.26, 0]} castShadow><cylinderGeometry args={[0.2, 0.09, 0.32, 18]} /><meshStandardMaterial color="#f0c25a" metalness={0.9} roughness={0.22} /></mesh></group>
      {[-2.9, 2.3].map(x => <Post key={x} at={[x, 0, -1.2]} h={3} color="#e8e2d0" />)}
      <group position={[-0.3, 2.6, -1.2]}><mesh castShadow><boxGeometry args={[5.3, 0.74, 0.05]} /><meshStandardMaterial color="#27407a" /></mesh><Text position={[0, 0, 0.04]} fontSize={0.36} color="#ffffff">Kafanchan Ginger Show</Text></group>
      <Routine variant="female-d" tone={2} steps={[{ to: [-1.6, 1.1], face: Math.PI, do: 'write', for: 5, tool: 'clipboard' }, { to: [0, 1.1], face: Math.PI, do: 'pick-up', for: 3, tool: 'clipboard' }, { to: [1.6, 1.1], face: Math.PI, do: 'write', for: 6, tool: 'clipboard' }]} />
      <Routine variant="male-e" tone={3} head={FILA} steps={[{ to: [0.8, -0.75], face: 0, do: 'hips', for: 6 }, { to: [-0.8, -0.75], face: 0, do: 'emote-yes', for: 4 }]} />
    </>
  );
}

function Stall({ x, cloth, sign }: { x: number; cloth: string; sign?: string }) {
  return (
    <group position={[x, 0, 0]}>
      {[[-0.95, -0.55], [0.95, -0.55], [-0.95, 0.55], [0.95, 0.55]].map(([a, b]) => <Post key={`${a}${b}`} at={[a, 0, b]} h={b > 0 ? 1.95 : 2.2} />)}
      {[0, 1, 2, 3, 4].map(i => <mesh key={i} position={[-0.88 + i * 0.44, 2.1, 0]} rotation={[0.22, 0, 0]} castShadow><boxGeometry args={[0.44, 0.04, 1.5]} /><meshStandardMaterial color={i % 2 ? '#f7f3ea' : cloth} roughness={0.9} /></mesh>)}
      <Box at={[0, 0.75, 0.2]} size={[2, 0.1, 0.8]} color="#a77b4c" />
      {[-0.6, 0, 0.6].map((k, i) => <Model key={k} model={i === 1 ? 'box' : 'sackFlat'} position={[k, 0.8, 0.2]} scale={1.5} rotation={[0, i, 0]} />)}
      {sign && <group position={[0, 1.35, 0.62]}><mesh><boxGeometry args={[1.8, 0.3, 0.03]} /><meshStandardMaterial color="#27407a" /></mesh><Text position={[0, 0, 0.03]} fontSize={0.16} color="#ffffff" maxWidth={1.7}>{sign}</Text></group>}
    </group>
  );
}

function Christmas({ farm }: { farm: string | null }) {
  const bulbs = useMemo(() => Array.from({ length: 34 }, (_, i) => { const y = 0.75 + (i / 34) * 2.5, r = 1.12 * (1 - (y - 0.4) / 3.3); return [Math.cos(i * 1.9) * r, y, Math.sin(i * 1.9) * r] as V3; }), []);
  return (
    <>
      <group position={[2.6, 0, 0.6]}>
        <Post at={[0, 0, 0]} h={0.6} r={0.14} />
        {[[1.2, 1.5, 1.1], [0.95, 1.3, 1.85], [0.64, 1.1, 2.6]].map(([r, h, y]) => <mesh key={y} position={[0, y, 0]} castShadow><coneGeometry args={[r, h, 18]} /><meshStandardMaterial color="#1f6a3f" map={grain(3, 0.6)} roughness={1} /></mesh>)}
        {bulbs.map((b, i) => <mesh key={i} position={b}><sphereGeometry args={[0.055, 8, 6]} /><meshStandardMaterial color={['#ffd25a', '#ff5a4f', '#7fd0ff'][i % 3]} emissive={['#ffd25a', '#ff5a4f', '#7fd0ff'][i % 3]} emissiveIntensity={2} /></mesh>)}
        <mesh position={[0, 3.32, 0]}><octahedronGeometry args={[0.2]} /><meshStandardMaterial color="#ffd25a" emissive="#ffc23a" emissiveIntensity={2.2} /></mesh>
        <Halo position={[0, 0, 0]} size={6} />
      </group>
      <Stall x={-0.4} cloth="#c62f35" sign={farm ?? undefined} /><Stall x={-3} cloth="#2a7a46" />
      <Routine variant="female-a" tone={3} head={GELE} steps={[{ to: [-0.4, -0.5], face: 0, do: 'emote-yes', for: 6 }, { to: [-0.1, -0.5], face: 0, do: 'wave', for: 3 }]} />
      <Routine variant="male-a" tone={1} steps={[{ to: [-3, 1.5], face: Math.PI, do: 'point', for: 4 }, { to: [-0.6, 1.5], face: Math.PI, do: 'idle', for: 5 }, { to: [-1.8, 2.1], do: 'walk', for: 0, load: 'sack' }]} />
    </>
  );
}

/** The village puts its flags out as a festival comes near, and the rest of it on the day. */
export default function FestivalVillage() {
  const day = useGameStore(s => s.day), next = calendar(day)[0], id = next.festival.id, plan = useGameStore(s => planFor(s, id, next.year)), farm = useGameStore(s => s.profile.farmName), entered = useGameStore(s => s.village.news[0]?.board?.some(r => r.you) ?? false);
  if (next.inDays > 4) return null;
  return (
    <>
      {[-16.6, -21.4].map(x => <Bunting key={x} x={x} colours={COLOURS[id]} lamps={id === 'christmas'} />)}
      {next.on && <group position={[FESTIVAL_GROUND[0], 0, FESTIVAL_GROUND[1]]}>{id === 'yam' ? <Yam grand={plan === 3} /> : id === 'show' ? <Show farm={entered ? farm : null} /> : <Christmas farm={plan ? farm : null} />}</group>}
    </>
  );
}
