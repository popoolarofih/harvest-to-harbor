'use client';
import { Plant } from './Flora';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type ReactNode } from 'react';
import { Vector3, type Group } from 'three';
import { useGameStore } from '../../stores/gameStore';
import { estateLevel } from '../../game/simulation';
import { estateSize, herdSize, sizeAt } from './growth';
import { BlockBuilding, FLOOR, GableRoof, Halo, LampPost, Okada } from './Buildings';
import { windowGlow } from './glow';
import Text from './Label';
import { BUILDINGS, ESTATE_SPOTS } from './layout';
import { Model } from './models';
import { Puffs } from './People';
import { Beekeeper, ClinicPeople, Flag, Gardener, GuestPeople, Goatherd, HenKeeper, Hens, Herder, KitchenPeople, PondKeeper, SchoolPeople, StallPeople, VenturePeople, WellPeople } from './Staff';
import { bumps, grain } from './textures';
import Pieces from './Pieces';

type V3 = [number, number, number];
const useSize = (id: string) => { const estate = useGameStore(s => s.estate); return estateSize(estate, id); };
/** Where something stands, grown to its level. It spreads away from its front, so the people outside keep their places and their size. */
function At({ id, people, children }: { id: keyof typeof ESTATE_SPOTS; people?: ReactNode; children?: ReactNode }) {
  const { wide, tall, dz } = useSize(id);
  return <group position={[ESTATE_SPOTS[id][0], 0, ESTATE_SPOTS[id][1]]}><group position={[0, 0, dz]} scale={[wide, tall, wide]}>{children}</group>{people}</group>;
}
/** A block building that gains a storey as it goes up in level. */
function Storeyed({ id, h, ...block }: { id: string; h: number } & Parameters<typeof BlockBuilding>[0]) {
  return <BlockBuilding {...block} h={h + useSize(id).floors * FLOOR} />;
}
const Box = ({ at, size, color, rot }: { at: V3; size: V3; color: string; rot?: V3 }) => <mesh position={at} rotation={rot} castShadow receiveShadow><boxGeometry args={size} /><meshStandardMaterial color={color} map={grain(1, 0.3)} roughness={0.9} /></mesh>;
const Post = ({ at, h, color = '#6b4a2e', r = 0.06 }: { at: V3; h: number; color?: string; r?: number }) => <mesh position={[at[0], at[1] + h / 2, at[2]]} castShadow><cylinderGeometry args={[r, r, h, 10]} /><meshStandardMaterial color={color} roughness={0.8} /></mesh>;
const Sign = ({ at, text, color, w = 2.6 }: { at: V3; text: string; color: string; w?: number }) => <group position={at}><mesh castShadow><boxGeometry args={[w, 0.5, 0.07]} /><meshStandardMaterial color={color} /></mesh><Text position={[0, 0, 0.045]} fontSize={0.23} color="#fff6dc" maxWidth={w - 0.2} textAlign="center">{text}</Text></group>;

/** A grazing animal built from a few rounded shapes: goats and long-horned White Fulani cattle. */
function Grazer({ big, seed, radius, color }: { big?: boolean; seed: number; radius: number; color: string }) {
  const ref = useRef<Group>(null), head = useRef<Group>(null), legs = useRef<Group>(null);
  const st = useMemo(() => ({ pos: new Vector3(Math.cos(seed * 2.4) * radius * (0.3 + ((seed * 0.37) % 1) * 0.8), 0, Math.sin(seed * 2.4) * radius * (0.3 + ((seed * 0.37) % 1) * 0.8)), goal: new Vector3(), wait: 1 + seed, n: seed }), [seed, radius]);
  const d = useMemo(() => new Vector3(), []);
  useFrame(({ clock }, raw) => {
    const g = ref.current; if (!g) return;
    const dt = Math.min(raw, 0.05), t = clock.elapsedTime;
    let walking = false;
    if (st.wait > 0) { st.wait -= dt; if (st.wait <= 0) { st.n += 1.7; st.goal.set(Math.cos(st.n * 2.4) * radius, 0, Math.sin(st.n * 3.1) * radius); } }
    else {
      d.subVectors(st.goal, st.pos);
      if (d.length() < 0.15) st.wait = 3 + (Math.sin(st.n * 9) + 1) * 3;
      else { d.normalize(); st.pos.addScaledVector(d, (big ? 0.5 : 0.8) * dt); g.rotation.y = Math.atan2(d.x, d.z); walking = true; }
    }
    g.position.copy(st.pos);
    if (head.current) head.current.rotation.x += ((walking ? 0 : 0.85 + Math.sin(t * 3 + seed) * 0.12) - head.current.rotation.x) * dt * 3;
    legs.current?.children.forEach((l, i) => { l.rotation.x = walking ? Math.sin(t * 7 + (i % 3 ? Math.PI : 0)) * 0.4 : 0; });
  });
  const mat = <meshStandardMaterial color={color} roughness={0.95} />;
  return (
    <group ref={ref} scale={big ? 1.35 : 0.72}>
      <mesh position={[0, 0.78, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 1.1]} castShadow><capsuleGeometry args={[0.28, 0.72, 6, 12]} />{mat}</mesh>
      {big && <mesh position={[0, 1.08, 0.26]} castShadow><sphereGeometry args={[0.2, 10, 8]} />{mat}</mesh>}
      <group ref={head} position={[0, 0.95, 0.5]}>
        <mesh position={[0, 0.1, 0.12]} rotation={[0.7, 0, 0]} castShadow><cylinderGeometry args={[0.12, 0.17, 0.42, 10]} />{mat}</mesh>
        <mesh position={[0, 0.27, 0.36]} rotation={[0.3, 0, 0]} scale={[0.75, 0.8, 1.4]} castShadow><sphereGeometry args={[0.17, 10, 8]} />{mat}</mesh>
        <mesh position={[0, 0.2, 0.56]}><sphereGeometry args={[0.08, 8, 6]} /><meshStandardMaterial color="#3b2f2a" /></mesh>
        {[-1, 1].map(s => <group key={s}>
          <mesh position={[s * 0.17, 0.33, 0.24]} rotation={[0, 0, s * 1.2]}><capsuleGeometry args={[0.035, 0.12, 3, 6]} />{mat}</mesh>
          <mesh position={[s * (big ? 0.26 : 0.08), big ? 0.62 : 0.47, 0.22]} rotation={[big ? 0 : -0.7, 0, big ? -s * 0.5 : 0]}><coneGeometry args={[0.035, big ? 0.62 : 0.26, 7]} /><meshStandardMaterial color="#d9cdb4" /></mesh>
        </group>)}
      </group>
      <group ref={legs}>{[[-0.16, 0.36], [0.16, 0.36], [-0.16, -0.36], [0.16, -0.36]].map(([x, z], i) => <group key={i} position={[x, 0.6, z]}><mesh position={[0, -0.3, 0]} castShadow><cylinderGeometry args={[0.055, 0.045, 0.62, 7]} />{mat}</mesh></group>)}</group>
      <mesh position={[0, 0.8, -0.66]} rotation={[-0.25, 0, 0]}><cylinderGeometry args={[0.02, 0.035, big ? 0.6 : 0.2, 6]} />{mat}</mesh>
    </group>
  );
}

const Herd = ({ colors, count, seed, ...rest }: { colors: string[]; count: number; seed: number; radius: number; big?: boolean }) => <>{Array.from({ length: count }, (_, i) => <Grazer key={i} seed={seed + i} color={colors[i % colors.length]} {...rest} />)}</>;

function Fountain() {
  const jets = useRef<Group>(null);
  useFrame(({ clock }) => jets.current?.children.forEach((c, i) => {
    const k = (clock.elapsedTime * 0.8 + i / 28) % 1, a = i * 2.4;
    c.position.set(Math.cos(a) * k * 0.85, 1.75 + k * 1.5 - k * k * 2.9, Math.sin(a) * k * 0.85);
  }));
  return <At id="fountain">
    <mesh position={[0, 0.25, 0]} castShadow receiveShadow><cylinderGeometry args={[1.35, 1.45, 0.5, 28]} /><meshStandardMaterial color="#d8cdb8" map={grain(2, 0.3)} /></mesh>
    <mesh position={[0, 0.51, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[1.2, 28]} /><meshStandardMaterial color="#3d93a8" roughness={0.06} normalMap={bumps(2, 2, 1.4, 6)} envMapIntensity={1.6} /></mesh>
    <Post at={[0, 0.4, 0]} h={1.2} r={0.13} color="#d8cdb8" /><mesh position={[0, 1.6, 0]} castShadow><cylinderGeometry args={[0.5, 0.16, 0.2, 20]} /><meshStandardMaterial color="#d8cdb8" /></mesh>
    <group ref={jets}>{Array.from({ length: 28 }, (_, i) => <mesh key={i}><sphereGeometry args={[0.045, 6, 5]} /><meshStandardMaterial color="#d6f1fa" emissive="#8fd0ea" emissiveIntensity={0.35} roughness={0.1} /></mesh>)}</group>
  </At>;
}

function Bees() {
  const swarm = useRef<Group>(null);
  useFrame(({ clock }) => swarm.current?.children.forEach((b, i) => { const t = clock.elapsedTime * (1.5 + (i % 3) * 0.4) + i * 2; b.position.set(Math.sin(t) * 1.3, 1 + Math.sin(t * 2.3) * 0.4, Math.cos(t * 1.3) * 0.8); }));
  return <At id="bees" people={<Beekeeper />}>
    {[-0.9, 0, 0.9].flatMap(x => [-0.5, 0.5].map(z => <group key={`${x}${z}`} position={[x, 0, z]}><Box at={[0, 0.2, 0]} size={[0.5, 0.06, 0.5]} color="#6b4a2e" />{[0.4, 0.66].map((y, i) => <Box key={y} at={[0, y, 0]} size={[0.56, 0.25, 0.56]} color={i ? '#f2d88a' : '#e9b949'} />)}<Box at={[0, 0.82, 0]} size={[0.66, 0.06, 0.66]} color="#9aa3a8" /><Box at={[0, 0.33, 0.29]} size={[0.25, 0.04, 0.02]} color="#2b2118" /></group>))}
    <group ref={swarm}>{Array.from({ length: 9 }, (_, i) => <mesh key={i}><sphereGeometry args={[0.035, 5, 5]} /><meshBasicMaterial color="#e8a51e" /></mesh>)}</group>
  </At>;
}

function Fishpond() {
  const fish = useRef<Group>(null);
  useFrame(({ clock }) => fish.current?.children.forEach((f, i) => { const a = clock.elapsedTime * (0.35 + i * 0.05) + i * 1.6, r = 0.7 + (i % 3) * 0.35; f.position.set(Math.cos(a) * r, 0.2, Math.sin(a) * r); f.rotation.y = -a; }));
  return <At id="fishpond" people={<PondKeeper />}>
    <mesh position={[0, 0.16, 0]} castShadow receiveShadow><cylinderGeometry args={[2.2, 2.35, 0.32, 32]} /><meshStandardMaterial color="#9c9484" map={grain(3, 0.5)} normalMap={bumps(4, 1, 3)} /></mesh>
    <mesh position={[0, 0.33, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[1.95, 32]} /><meshStandardMaterial color="#2c6b62" roughness={0.07} normalMap={bumps(2, 2, 1.2, 6)} transparent opacity={0.72} envMapIntensity={1.5} /></mesh>
    <group ref={fish} position={[0, 0.16, 0]}>{[0, 1, 2, 3, 4, 5].map(i => <mesh key={i} scale={[0.5, 0.45, 1.6]}><sphereGeometry args={[0.13, 8, 6]} /><meshStandardMaterial color="#3a3f42" /></mesh>)}</group>
    {[0, 1, 2].map(i => <mesh key={i} position={[-0.9 + i * 0.4, 0.35, 0.9 + (i % 2) * 0.3]} rotation={[-Math.PI / 2, 0, i]}><circleGeometry args={[0.2, 14, 0.4, 5.6]} /><meshStandardMaterial color="#5f9a3f" /></mesh>)}
  </At>;
}

function Villa() {
  const { floors } = useSize('villa'), top = floors * FLOOR;
  return <At id="villa" people={<Gardener />}>
    <group>
      <mesh position={[0, 1.4, 0]} castShadow receiveShadow><boxGeometry args={[6, 2.8, 4.4]} /><meshStandardMaterial color="#f1e3c6" map={grain(2, 0.2)} normalMap={bumps(3, 2, 1)} /></mesh>
      <mesh position={[0, 4, -0.3]} castShadow receiveShadow><boxGeometry args={[5.4, 2.4, 3.6]} /><meshStandardMaterial color="#f7eedb" map={grain(2, 0.2)} /></mesh>
      <Box at={[0, 2.86, 0.2]} size={[6.5, 0.16, 5.2]} color="#c9bda2" />
      {Array.from({ length: floors }, (_, f) => <group key={f} position={[0, 5.2 + f * FLOOR, -0.3]}>
        <mesh position={[0, FLOOR / 2, 0]} castShadow receiveShadow><boxGeometry args={[5.4, FLOOR, 3.6]} /><meshStandardMaterial color={f % 2 ? '#f7eedb' : '#f1e3c6'} map={grain(2, 0.2)} /></mesh>
        <Box at={[0, 0.02, 0.1]} size={[5.8, 0.12, 4.1]} color="#c9bda2" />
        {[-1.7, 0, 1.7].map(x => <mesh key={x} position={[x, 1.1, 1.82]} material={windowGlow}><boxGeometry args={[0.95, 1.2, 0.05]} /></mesh>)}
      </group>)}
      <group position={[0, 0, -0.3]}><GableRoof w={5.4} d={3.6} y={5.2 + top} roof="#a34d35" /></group>
      {[-2.6, -0.9, 0.9, 2.6].map(x => <Post key={x} at={[x, 0, 2.6]} h={2.8} r={0.11} color="#fffaf0" />)}
      {/* balcony */}
      {Array.from({ length: 17 }, (_, i) => <Box key={i} at={[-3 + i * 0.375, 3.25, 2.65]} size={[0.05, 0.6, 0.05]} color="#fffaf0" />)}<Box at={[0, 3.58, 2.65]} size={[6.2, 0.08, 0.1]} color="#fffaf0" />
      {[-2, 2].map(x => <mesh key={x} position={[x, 1.45, 2.22]} material={windowGlow}><boxGeometry args={[1.2, 1.2, 0.05]} /></mesh>)}
      {[-1.7, 0, 1.7].map(x => <mesh key={x} position={[x, 4, 1.52]} material={windowGlow}><boxGeometry args={[0.95, 1.4, 0.05]} /></mesh>)}
      <Box at={[0, 1.05, 2.24]} size={[1.1, 2.1, 0.08]} color="#6b3a22" />
      <Box at={[0, 0.08, 3]} size={[2.4, 0.16, 1]} color="#c9bda2" />
      <Plant kind="oilPalm" position={[-3.9, 0, 2.4]} scale={3.6} /><Plant kind="oilPalm" position={[3.9, 0, 2.4]} scale={3.6} rotation={2} />
      <Halo position={[0, 0, 3.4]} size={8} />
    </group>
  </At>;
}

const PETALS = ['#e6325a', '#f7a51e', '#f5f0e6', '#d13ca0', '#ff6a3d'];
function Garden({ size }: { size: number }) {
  const o = BUILDINGS.office, beds: [number, number, number][] = [[o.pos[0] - 1.75, o.pos[2] + 3.5, 1.7], [o.pos[0] + 1.9, o.pos[2] + 3.5, 1.7], [-7.5, -7, 1.6]];
  return <>{beds.map(([x, z, w], b) => (
    <group key={b} position={[x, 0, z]}>
      <Box at={[0, 0.1, 0]} size={[w, 0.2, 0.7]} color="#a0563a" /><Box at={[0, 0.17, 0]} size={[w - 0.14, 0.12, 0.56]} color="#4d3524" />
      {Array.from({ length: 12 }, (_, i) => { const fx = (i / 11 - 0.5) * (w - 0.3), fz = Math.sin(i * 7) * 0.18, h = (0.32 + (i % 3) * 0.09) * size; return (
        <group key={i} position={[fx, 0.2, fz]}>
          <mesh position={[0, h / 2, 0]}><cylinderGeometry args={[0.012, 0.016, h, 5]} /><meshStandardMaterial color="#3f7a34" /></mesh>
          <mesh position={[0, h * 0.4, 0]} scale={[1.3, 0.5, 1.3]}><icosahedronGeometry args={[0.1, 0]} /><meshStandardMaterial color="#4e8a3c" flatShading /></mesh>
          <mesh position={[0, h, 0]} rotation={[0.35, i, 0]} castShadow><coneGeometry args={[0.1 * size, 0.09 * size, 6, 1, true]} /><meshStandardMaterial color={PETALS[(i + b) % 5]} side={2} roughness={0.6} /></mesh>
          <mesh position={[0, h + 0.03, 0.01]}><sphereGeometry args={[0.025, 6, 5]} /><meshStandardMaterial color="#ffe27a" /></mesh>
        </group>); })}
    </group>
  ))}</>;
}

// ---------------------------------------------------------------- Big ventures, along the highway

const Yard = ({ w, d, color = '#8f8a80' }: { w: number; d: number; color?: string }) => <mesh position={[0, 0.03, 0]} receiveShadow><boxGeometry args={[w, 0.06, d]} /><meshStandardMaterial color={color} map={grain(4, 0.35)} roughness={0.95} /></mesh>;

/** A canopy over the pumps, and a bay more of them as it grows. */
function FuelStation() {
  const level = useSize('fuelStation').level, pumps = Math.min(6, 2 + Math.floor(level / 2) * 2);
  return <At id="fuelStation" people={<VenturePeople jobs="pumps" />}>
    <Yard w={8.6} d={8} />
    <group position={[-2.6, 0, -2.6]}><BlockBuilding w={3} d={2} h={2.5} wall="#ffffff" band="#0f7a45" flat windows={[-0.98, 0.98]} /></group>
    {[[-2, -0.4], [2.4, -0.4], [-2, 2.2], [2.4, 2.2]].map(([x, z]) => <Post key={`${x}${z}`} at={[x, 0, z]} h={3.4} r={0.13} color="#e9ecef" />)}
    <Box at={[0.2, 3.55, 0.9]} size={[6.4, 0.4, 4.2]} color="#f7f8fa" /><Box at={[0.2, 3.55, 3.02]} size={[6.5, 0.46, 0.06]} color="#0f7a45" />
    <Text position={[0.2, 3.55, 3.07]} fontSize={0.3} color="#ffffff">HARBOR FUEL</Text>
    {Array.from({ length: pumps }, (_, i) => <group key={i} position={[-1 + (i % 3) * 1.2, 0, i < 3 ? 1.8 : 0]}><Box at={[0, 0.08, 0]} size={[0.8, 0.16, 0.6]} color="#c7c9cc" /><Box at={[0, 0.8, 0]} size={[0.45, 1.3, 0.35]} color={i % 2 ? '#e3b04b' : '#c0392b'} /><Box at={[0, 1.15, 0.18]} size={[0.34, 0.3, 0.02]} color="#1b2a3a" /></group>)}
    <Post at={[3.8, 0, 3.4]} h={3.7} r={0.09} color="#e9ecef" /><Box at={[3.8, 4.4, 3.4]} size={[1.3, 1.5, 0.16]} color="#0f7a45" /><Text position={[3.8, 4.4, 3.5]} fontSize={0.34} color="#ffd25a">24 / 7</Text>
    <Halo position={[0.2, 0, 1.4]} size={11} />
  </At>;
}

/** Brick works with a chimney for every couple of levels and a row of steel silos. */
function TeaFactory() {
  const { level, floors } = useSize('teaFactory'), h = 3.3 + floors * FLOOR, stacks = Math.min(4, 1 + Math.floor(level / 2));
  return <At id="teaFactory" people={<VenturePeople jobs="factory" />}>
    <Yard w={9} d={8.4} color="#a8957c" />
    <BlockBuilding w={7} d={4.6} h={h} wall="#c9764f" band="#7d3f28" roof="#5d6d75" door="metal" windows={[-2.6, -1.4, 1.4, 2.6]} />
    {Array.from({ length: stacks }, (_, i) => <group key={i} position={[-2.7 + i * 1.3, 0, -1.2]}><mesh position={[0, h / 2 + 1.5, 0]} castShadow><cylinderGeometry args={[0.2, 0.3, h + 3, 14]} /><meshStandardMaterial color="#8d4a33" roughness={0.9} /></mesh><Puffs position={[0, h + 3.1, 0]} size={0.7} opacity={0.2} rise={2} rate={0.3} /></group>)}
    {Array.from({ length: Math.min(3, 1 + Math.floor(level / 3)) }, (_, i) => <group key={i} position={[3.1 - i * 1.4, 0, 3.4]}><mesh position={[0, 1.1, 0]} castShadow><cylinderGeometry args={[0.55, 0.55, 2.2, 18]} /><meshStandardMaterial color="#c5ccd1" metalness={0.75} roughness={0.3} /></mesh><mesh position={[0, 2.4, 0]}><coneGeometry args={[0.6, 0.45, 18]} /><meshStandardMaterial color="#9aa3a8" metalness={0.75} roughness={0.35} /></mesh></group>)}
    <Sign at={[0, 2.75, 2.42]} w={3.4} text="GINGER TEA WORKS" color="#27407a" /><Halo position={[-1.5, 0, 3.4]} size={7} />
  </At>;
}

const SHOPS = [['TAILOR', '#b83a6b'], ['PHONES', '#27407a'], ['SUYA', '#c0392b'], ['FASHION', '#7a4a8f']] as const;
/** Shops at street level, offices stacked on top. */
function Plaza() {
  const h = 3.2 + useSize('plaza').floors * FLOOR;
  return <At id="plaza" people={<VenturePeople jobs="shops" />}>
    <Yard w={9.6} d={9} />
    <BlockBuilding w={8.4} d={4} h={h} wall="#f0e6d2" band="#d9a441" roof="#27407a" flat door="open" doors={[-3.1, -1.05, 1.05, 3.1]} windows={h > 4 ? [-3.1, -1.05, 1.05, 3.1] : []} />
    {[-2.07, 0, 2.07].map(x => <Box key={x} at={[x, 1.1, 2.06]} size={[0.3, 2.2, 0.16]} color="#f0e6d2" />)}
    {SHOPS.map(([name, c], i) => <group key={name} position={[[-3.1, -1.05, 1.05, 3.1][i], 2.45, 2.35]}><Box at={[0, 0, 0.2]} size={[1.9, 0.06, 0.9]} rot={[0.35, 0, 0]} color={c} /><Text position={[0, 0.34, -0.26]} fontSize={0.22} color={c}>{name}</Text></group>)}
    <Sign at={[0, h + 0.75, 1.9]} w={4.4} text="HARVEST PLAZA" color="#27407a" />
    <Halo position={[-2, 0, 3.4]} size={7} /><Halo position={[2.4, 0, 3.4]} size={7} />
  </At>;
}

/** Starts at three storeys and keeps climbing. */
function Hotel({ farm }: { farm: string }) {
  const h = 6.6 + useSize('hotel').floors * FLOOR;
  return <At id="hotel" people={<VenturePeople jobs="lobby" />}>
    <Yard w={8.8} d={9.4} color="#c9bda2" />
    <BlockBuilding w={6.6} d={4.2} h={h} wall="#f6f1e6" band="#8a6a2f" roof="#27407a" flat windows={[-2.6, -1.35, 1.35, 2.6]} />
    {Array.from({ length: Math.floor(h / FLOOR) - 1 }, (_, f) => <mesh key={f} position={[0, 1.55 + (f + 1) * FLOOR, 2.14]} material={windowGlow}><boxGeometry args={[1.2, 1.1, 0.05]} /></mesh>)}
    <Box at={[0, 2.5, 3]} size={[3.4, 0.16, 1.9]} color="#27407a" />{[-1.5, 1.5].map(x => <Post key={x} at={[x, 0, 3.7]} h={2.45} r={0.09} color="#d9b44a" />)}
    <Sign at={[0, 2.85, 3.95]} w={3} text="HARBOR GRAND" color="#8a6a2f" /><Text position={[0, h + 0.75, 1.6]} fontSize={0.55} color="#ffd25a" outlineWidth={0.02} outlineColor="#27407a">HOTEL</Text><Text position={[0, h + 0.14, 2.32]} fontSize={0.2} color="#ffffff" maxWidth={6}>{farm}</Text>
    {[-3.6, 3.6].map(x => <Plant key={x} kind="oilPalm" position={[x, 0, 3.2]} scale={3.8} />)}<Halo position={[0, 0, 4]} size={9} />
  </At>;
}

/** A columned main hall with a wing on each side, and trial beds on the lawn. */
function University() {
  const h = 3.4 + useSize('university').floors * FLOOR;
  return <At id="university" people={<VenturePeople jobs="students" />}>
    <mesh position={[0, 0.03, 0]} receiveShadow><boxGeometry args={[17, 0.06, 12.4]} /><meshStandardMaterial color="#6f9a45" map={grain(5, 0.3)} roughness={1} /></mesh>
    <Box at={[0, 0.05, 4]} size={[2.2, 0.08, 4.2]} color="#c9bda2" />
    <BlockBuilding w={5} d={4.8} h={h + 0.8} wall="#f4ead2" band="#27407a" roof="#a34d35" windows={[-1.7, 1.7]} />
    {[-4.5, 4.5].map(x => <group key={x} position={[x, 0, -0.4]}><BlockBuilding w={4} d={3.8} h={h} wall="#efe2c4" band="#27407a" roof="#a34d35" windows={[-1.25, 1.25]} /></group>)}
    {[-1.9, -0.7, 0.7, 1.9].map(x => <Post key={x} at={[x, 0, 3.1]} h={2.9} r={0.14} color="#fffaf0" />)}<Box at={[0, 3, 2.85]} size={[4.6, 0.24, 1.1]} color="#fffaf0" />
    <Sign at={[0, 3.35, 3.35]} w={4.4} text="COLLEGE OF AGRICULTURE" color="#27407a" />
    {[-6, -3.6, 3.6, 6].map((x, i) => <group key={x} position={[x, 0, 4.3]}><Box at={[0, 0.1, 0]} size={[1.8, 0.14, 1.8]} color="#5d4029" />{[-0.5, 0, 0.5].map(k => <Plant key={k} kind="shrub" position={[k, 0.15, (i % 2 ? 1 : -1) * k * 0.5]} scale={1.1} />)}</group>)}
    <Post at={[2.4, 0, 5.4]} h={5} color="#e8e2d0" /><Flag position={[2.5, 4.62, 5.4]} /><Halo position={[0, 0, 4.4]} size={9} />
  </At>;
}

const SEATS = ['#0f7a45', '#f4f4ef', '#e3b04b', '#27407a'];
/** Pitch, floodlights, and a tier of seats all the way round for every storey. */
function Stadium() {
  const tiers = 3 + Math.min(9, useSize('stadium').floors * 2), W = 11.4, D = 7.6, step = Math.min(0.55, 2.2 / tiers), rise = 0.55;
  return <At id="stadium" people={<VenturePeople jobs="match" />}>
    <mesh position={[0, 0.05, 0]} receiveShadow><boxGeometry args={[W, 0.1, D]} /><meshStandardMaterial color="#4f9a3c" map={grain(6, 0.25)} roughness={1} /></mesh>
    {[[0, -D / 2 + 0.4, W - 0.8, 0.06], [0, D / 2 - 0.4, W - 0.8, 0.06], [-W / 2 + 0.4, 0, 0.06, D - 0.8], [W / 2 - 0.4, 0, 0.06, D - 0.8], [0, 0, 0.06, D - 0.8]].map(([x, z, w, d], i) => <Box key={i} at={[x, 0.11, z]} size={[w, 0.02, d]} color="#ffffff" />)}
    <mesh position={[0, 0.115, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[1, 1.07, 32]} /><meshStandardMaterial color="#ffffff" /></mesh>
    {[-1, 1].map(s => <group key={s} position={[s * (W / 2 - 0.4), 0, 0]}>{[-0.7, 0.7].map(z => <Post key={z} at={[0, 0, z]} h={0.95} r={0.04} color="#ffffff" />)}<Box at={[0, 0.95, 0]} size={[0.08, 0.08, 1.45]} color="#ffffff" /></group>)}
    {Array.from({ length: tiers }, (_, i) => { const tall = (i + 1) * rise, y = tall / 2, off = (i + 0.5) * step, c = SEATS[i % 4]; return <group key={i}>
      <Box at={[0, y, -D / 2 - off]} size={[W + off * 2, tall, step]} color={c} />
      {[-1, 1].map(s => <Box key={s} at={[s * (W / 2 + off), y, 0]} size={[step, tall, D + off * 2]} color={c} />)}
      {/* The near side stays low, so the pitch can be seen. */}
      {i < 2 && [-1, 1].map(s => <Box key={s} at={[s * (W / 4 + 0.8), y, D / 2 + off]} size={[W / 2 - 1.6 + off, tall, step]} color={c} />)}
    </group>; })}
    <Box at={[0, tiers * rise + 2, -D / 2 - tiers * step + 0.6]} size={[W + 1, 0.14, 2.4]} rot={[-0.12, 0, 0]} color="#e9ecef" />{[-5, -1.7, 1.7, 5].map(x => <Post key={x} at={[x, tiers * rise, -D / 2 - tiers * step + 0.1]} h={2} color="#9aa3a8" />)}
    {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => <group key={`${a}${b}`} position={[a * (W / 2 + 1.9), 0, b * (D / 2 + 1.4)]}><Post at={[0, 0, 0]} h={7 + tiers * 0.3} r={0.1} color="#9aa3a8" /><mesh position={[0, 7 + tiers * 0.3, 0]} rotation={[0.3 * -b, Math.atan2(-a, -b), 0]} material={windowGlow}><boxGeometry args={[1.5, 0.8, 0.12]} /></mesh></group>)}
    <Sign at={[0, 1.7, D / 2 + 1.5]} w={5} text="KAFANCHAN UNITED" color="#0f7a45" /><Halo position={[0, 0.1, 0]} size={14} />
  </At>;
}

/** Two more lamps for every level: along the highway, round the farm loop, then down to the far fields. */
const MORE_LAMPS: V3[] = [[-9.6, 0, -20.4], [6, 0, -20.4], [17.6, 0, -14], [17.6, 0, 2], [-14.4, 0, 8.6], [-14.4, 0, -20], [-2, 0, 22], [12, 0, 22], [17.6, 0, 16], [-9.8, 0, 12], [-9.8, 0, 21], [6, 0, 26], [-14.4, 0, 25], [-9.8, 0, 32], [-9.8, 0, 42], [-9.8, 0, 52]];

/** Everything bought in the Estate tab, standing where it was built. */
export default function Estate() {
  const estate = useGameStore(s => s.estate), owned = estate.owned, level = (id: string) => estateLevel(estate, id), farm = useGameStore(s => s.profile.farmName), riding = useGameStore(s => s.riding);
  const has = (id: string) => owned.includes(id);
  return (
    <Pieces>
      {has('okada') && !riding && <Okada position={[-6.6, 0, -8.3]} rotation={[0, 2.2, 0]} color="#0f7a45" />}
      {has('garden') && <Garden size={sizeAt(level('garden'), 1.8)} />}
      {has('lights') && ([[-8.6, 0, -11.4], [1.4, 0, -10.2], [8.1, 0, -10.6], [-8.6, 0, 4.6], [14.2, 0, -4], [2.2, 0, 5.4]] as V3[]).concat(MORE_LAMPS.slice(0, (level('lights') - 1) * 2)).map((p, i) => <group key={i} position={p} scale={[1, sizeAt(level('lights'), 1.5), 1]}><LampPost position={[0, 0, 0]} /></group>)}
      {has('villa') && <Villa />}
      {has('fountain') && <Fountain />}
      {has('statue') && <At id="statue">
        <mesh position={[0, 0.5, 0]} castShadow receiveShadow><cylinderGeometry args={[0.7, 0.95, 1, 8]} /><meshStandardMaterial color="#3a3a40" roughness={0.3} /></mesh>
        <group position={[0, 1.75, 0]}>{([[0, 0, 0, 0.42, 1.5], [0.38, 0.25, 0, 0.3, 1.2], [-0.36, 0.12, 0.05, 0.3, 1.15], [0.12, 0.62, 0, 0.27, 1.3], [-0.2, 0.7, 0.08, 0.2, 1.2], [0.6, 0.55, 0, 0.18, 1.3]] as const).map(([x, y, z, r, s], i) => <mesh key={i} position={[x, y, z]} scale={[1, s, 0.85]} rotation={[0, 0, -x * 1.2]} castShadow><sphereGeometry args={[r, 16, 12]} /><meshStandardMaterial color="#f2bf3a" metalness={0.95} roughness={0.22} envMapIntensity={2} /></mesh>)}</group>
        <Text position={[0, 0.55, 0.92]} fontSize={0.16} color="#ffd25a" maxWidth={1.3} textAlign="center">{farm}</Text>
      </At>}
      {has('hens') && <At id="hens" people={<><Hens count={herdSize(5, level('hens'), 21)} /><HenKeeper /></>}>
        {[[-1, -0.7], [1, -0.7], [-1, 0.7], [1, 0.7]].map(([x, z]) => <Post key={`${x}${z}`} at={[x, 0, z]} h={0.7} />)}
        <Box at={[0, 1.15, 0]} size={[2.3, 0.95, 1.7]} color="#c98b4d" /><mesh position={[0, 1.15, 0.87]}><planeGeometry args={[1.8, 0.6]} /><meshStandardMaterial color="#3a2a1c" /></mesh>
        <GableRoof w={2.3} d={1.7} y={1.6} /><Box at={[0.7, 0.35, 1.15]} size={[0.4, 0.05, 1]} rot={[0.6, 0, 0]} color="#8a6238" />
      </At>}
      {has('bees') && <Bees />}
      {has('goats') && <At id="goats" people={<Goatherd />}><Herd colors={['#8a4a2a', '#a45a32', '#e9e0cf', '#6b3a24']} count={herdSize(4, level('goats'), 14)} radius={2.1} seed={0} /></At>}
      {has('fishpond') && <Fishpond />}
      {has('cattle') && <At id="cattle" people={<Herder />}><Herd big colors={['#f1ece0', '#e8e1d2', '#f6f2e8', '#ddd3c0', '#efe9db']} count={herdSize(5, level('cattle'), 17)} radius={3.6} seed={3} /></At>}
      {has('stall') && <At id="stall" people={<group rotation={[0, Math.PI / 2, 0]}><StallPeople /></group>}><group rotation={[0, Math.PI / 2, 0]}>
        {[[-1, -0.7], [1, -0.7], [-1, 0.7], [1, 0.7]].map(([x, z]) => <Post key={`${x}${z}`} at={[x, 0, z]} h={2} />)}
        {[0, 1, 2, 3, 4].map(i => <Box key={i} at={[-1 + i * 0.5, 2.1, 0]} size={[0.5, 0.06, 1.9]} rot={[0.15, 0, 0]} color={i % 2 ? '#fff6dc' : '#d9582b'} />)}
        <Box at={[0, 0.75, 0.35]} size={[2, 0.1, 0.7]} color="#9a6a3a" />{[0, 1, 2, 3, 4, 5].map(i => <mesh key={i} position={[-0.75 + i * 0.3, 0.88, 0.35]} castShadow><capsuleGeometry args={[0.07, 0.14, 4, 8]} /><meshStandardMaterial color="#e0b56a" /></mesh>)}
        <Sign at={[0, 1.75, 0.95]} w={1.9} text="FRESH GINGER" color="#2f6b3a" />
      </group></At>}
      {has('kitchen') && <At id="kitchen" people={<KitchenPeople />}>
        {[[-1.5, -1], [1.5, -1], [-1.5, 1], [1.5, 1]].map(([x, z]) => <Post key={`${x}${z}`} at={[x, 0, z]} h={2.3} />)}
        <Box at={[0, 0.9, -1]} size={[3, 1.8, 0.1]} color="#e2b04a" /><GableRoof w={3.1} d={2.2} y={2.3} roof="#c4553a" />
        <Box at={[0, 0.8, 0.7]} size={[2.6, 0.1, 0.6]} color="#9a6a3a" />{[-0.8, 0, 0.8].map((x, i) => <mesh key={x} position={[x, 0.98, 0.7]} castShadow><cylinderGeometry args={[0.2, 0.17, 0.25, 14]} /><meshStandardMaterial color={['#b8bdc0', '#d9582b', '#b8bdc0'][i]} metalness={0.5} roughness={0.35} /></mesh>)}
        <Sign at={[0, 2.1, 1.2]} w={2.6} text="MAMA PUT" color="#a02a5a" /><Halo position={[0, 0, 1.4]} />
      </At>}
      {has('guesthouse') && <At id="guesthouse" people={<GuestPeople />}><Storeyed id="guesthouse" w={5.6} d={3.8} h={2.9} wall="#dfe9ea" band="#1f5f7a" roof="#2b6f8c" /><Sign at={[0, 2.55, 2]} w={3.4} text="HARBOR GUEST HOUSE" color="#123a5a" /><Halo position={[0, 0, 2.8]} size={7} /></At>}
      {has('villageWell') && <At id="villageWell" people={<WellPeople />}>
        <mesh position={[0, 0.08, 0]} receiveShadow><cylinderGeometry args={[1.05, 1.1, 0.16, 20]} /><meshStandardMaterial color="#a9a292" map={grain(2, 0.4)} /></mesh><Post at={[0, 0, 0]} h={1.1} r={0.1} color="#2f7fa8" />
        <mesh position={[0.35, 1.1, 0]} rotation={[0, 0, -1.3]}><cylinderGeometry args={[0.03, 0.03, 0.9, 6]} /><meshStandardMaterial color="#2f7fa8" /></mesh><mesh position={[-0.2, 0.85, 0]} rotation={[0, 0, 1.2]}><cylinderGeometry args={[0.04, 0.04, 0.35, 8]} /><meshStandardMaterial color="#2f7fa8" /></mesh>
        {[0, 1, 2].map(i => <Model key={i} model="bucket" position={[-0.6 + i * 0.5, 0.15, 0.85]} scale={2.3} tint={['#e8c02e', '#4f9ad0', '#d9582b'][i]} />)}
      </At>}
      {has('school') && <At id="school" people={<SchoolPeople />}><Storeyed id="school" w={6.4} d={3.6} h={2.6} wall="#f2e3b0" band="#2f6bb0" /><Sign at={[0, 2.3, 1.9]} w={4.4} text={`${farm} Primary School`} color="#2f4f8a" /><Post at={[3.8, 0, 2.4]} h={4} color="#e8e2d0" /><Flag position={[3.9, 3.62, 2.4]} /></At>}
      {has('clinic') && <At id="clinic" people={<ClinicPeople />}><Storeyed id="clinic" w={4.8} d={3.6} h={2.6} wall="#ffffff" band="#3aa38c" roof="#e4e9ea" /><Sign at={[0.3, 2.3, 1.9]} w={2.4} text="CLINIC" color="#1f8a72" /><Box at={[-1.9, 2.35, 1.92]} size={[0.6, 0.18, 0.06]} color="#d33030" /><Box at={[-1.9, 2.35, 1.93]} size={[0.18, 0.6, 0.06]} color="#d33030" /><Halo position={[0, 0, 2.6]} size={6} /></At>}
      {has('fuelStation') && <FuelStation />}
      {has('teaFactory') && <TeaFactory />}
      {has('plaza') && <Plaza />}
      {has('hotel') && <Hotel farm={farm} />}
      {has('university') && <University />}
      {has('stadium') && <Stadium />}
    </Pieces>
  );
}
