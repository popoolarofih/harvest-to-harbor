'use client';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type ReactNode } from 'react';
import { Vector3, type Group } from 'three';
import { useGameStore } from '../../stores/gameStore';
import { BlockBuilding, GableRoof, Halo, LampPost, Okada } from './Buildings';
import { windowGlow } from './glow';
import Text from './Label';
import { BUILDINGS, ESTATE_SPOTS } from './layout';
import { Character, Model } from './models';
import { bumps, grain } from './textures';

type V3 = [number, number, number];
const At = ({ id, children }: { id: keyof typeof ESTATE_SPOTS; children: ReactNode }) => <group position={[ESTATE_SPOTS[id][0], 0, ESTATE_SPOTS[id][1]]}>{children}</group>;
const Box = ({ at, size, color, rot }: { at: V3; size: V3; color: string; rot?: V3 }) => <mesh position={at} rotation={rot} castShadow receiveShadow><boxGeometry args={size} /><meshStandardMaterial color={color} map={grain(1, 0.3)} roughness={0.9} /></mesh>;
const Post = ({ at, h, color = '#6b4a2e', r = 0.06 }: { at: V3; h: number; color?: string; r?: number }) => <mesh position={[at[0], at[1] + h / 2, at[2]]} castShadow><cylinderGeometry args={[r, r, h, 10]} /><meshStandardMaterial color={color} roughness={0.8} /></mesh>;
const Sign = ({ at, text, color, w = 2.6 }: { at: V3; text: string; color: string; w?: number }) => <group position={at}><mesh castShadow><boxGeometry args={[w, 0.5, 0.07]} /><meshStandardMaterial color={color} /></mesh><Text position={[0, 0, 0.045]} fontSize={0.23} color="#fff6dc" maxWidth={w - 0.2} textAlign="center">{text}</Text></group>;

/** A grazing animal built from a few rounded shapes: goats and long-horned White Fulani cattle. */
function Grazer({ big, seed, radius, color }: { big?: boolean; seed: number; radius: number; color: string }) {
  const ref = useRef<Group>(null), head = useRef<Group>(null), legs = useRef<Group>(null);
  const st = useMemo(() => ({ pos: new Vector3(Math.cos(seed * 2.4) * radius * 0.6, 0, Math.sin(seed * 2.4) * radius * 0.6), goal: new Vector3(), wait: 1 + seed, n: seed }), [seed, radius]);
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
  return <At id="bees">
    {[-0.9, 0, 0.9].flatMap(x => [-0.5, 0.5].map(z => <group key={`${x}${z}`} position={[x, 0, z]}><Box at={[0, 0.2, 0]} size={[0.5, 0.06, 0.5]} color="#6b4a2e" />{[0.4, 0.66].map((y, i) => <Box key={y} at={[0, y, 0]} size={[0.56, 0.25, 0.56]} color={i ? '#f2d88a' : '#e9b949'} />)}<Box at={[0, 0.82, 0]} size={[0.66, 0.06, 0.66]} color="#9aa3a8" /><Box at={[0, 0.33, 0.29]} size={[0.25, 0.04, 0.02]} color="#2b2118" /></group>))}
    <group ref={swarm}>{Array.from({ length: 9 }, (_, i) => <mesh key={i}><sphereGeometry args={[0.035, 5, 5]} /><meshBasicMaterial color="#e8a51e" /></mesh>)}</group>
  </At>;
}

function Fishpond() {
  const fish = useRef<Group>(null);
  useFrame(({ clock }) => fish.current?.children.forEach((f, i) => { const a = clock.elapsedTime * (0.35 + i * 0.05) + i * 1.6, r = 0.7 + (i % 3) * 0.35; f.position.set(Math.cos(a) * r, 0.2, Math.sin(a) * r); f.rotation.y = -a; }));
  return <At id="fishpond">
    <mesh position={[0, 0.16, 0]} castShadow receiveShadow><cylinderGeometry args={[2.2, 2.35, 0.32, 32]} /><meshStandardMaterial color="#9c9484" map={grain(3, 0.5)} normalMap={bumps(4, 1, 3)} /></mesh>
    <mesh position={[0, 0.33, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[1.95, 32]} /><meshStandardMaterial color="#2c6b62" roughness={0.07} normalMap={bumps(2, 2, 1.2, 6)} transparent opacity={0.72} envMapIntensity={1.5} /></mesh>
    <group ref={fish} position={[0, 0.16, 0]}>{[0, 1, 2, 3, 4, 5].map(i => <mesh key={i} scale={[0.5, 0.45, 1.6]}><sphereGeometry args={[0.13, 8, 6]} /><meshStandardMaterial color="#3a3f42" /></mesh>)}</group>
    {[0, 1, 2].map(i => <mesh key={i} position={[-0.9 + i * 0.4, 0.35, 0.9 + (i % 2) * 0.3]} rotation={[-Math.PI / 2, 0, i]}><circleGeometry args={[0.2, 14, 0.4, 5.6]} /><meshStandardMaterial color="#5f9a3f" /></mesh>)}
  </At>;
}

function Villa() {
  return <At id="villa">
    <group>
      <mesh position={[0, 1.4, 0]} castShadow receiveShadow><boxGeometry args={[6, 2.8, 4.4]} /><meshStandardMaterial color="#f1e3c6" map={grain(2, 0.2)} normalMap={bumps(3, 2, 1)} /></mesh>
      <mesh position={[0, 4, -0.3]} castShadow receiveShadow><boxGeometry args={[5.4, 2.4, 3.6]} /><meshStandardMaterial color="#f7eedb" map={grain(2, 0.2)} /></mesh>
      <Box at={[0, 2.86, 0.2]} size={[6.5, 0.16, 5.2]} color="#c9bda2" />
      <group position={[0, 0, -0.3]}><GableRoof w={5.4} d={3.6} y={5.2} roof="#a34d35" /></group>
      {[-2.6, -0.9, 0.9, 2.6].map(x => <Post key={x} at={[x, 0, 2.6]} h={2.8} r={0.11} color="#fffaf0" />)}
      {/* balcony */}
      {Array.from({ length: 17 }, (_, i) => <Box key={i} at={[-3 + i * 0.375, 3.25, 2.65]} size={[0.05, 0.6, 0.05]} color="#fffaf0" />)}<Box at={[0, 3.58, 2.65]} size={[6.2, 0.08, 0.1]} color="#fffaf0" />
      {[-2, 2].map(x => <mesh key={x} position={[x, 1.45, 2.22]} material={windowGlow}><boxGeometry args={[1.2, 1.2, 0.05]} /></mesh>)}
      {[-1.7, 0, 1.7].map(x => <mesh key={x} position={[x, 4, 1.52]} material={windowGlow}><boxGeometry args={[0.95, 1.4, 0.05]} /></mesh>)}
      <Box at={[0, 1.05, 2.24]} size={[1.1, 2.1, 0.08]} color="#6b3a22" />
      <Box at={[0, 0.08, 3]} size={[2.4, 0.16, 1]} color="#c9bda2" />
      <Model model="palm" position={[-3.9, 0, 2.4]} scale={3.2} /><Model model="palm" position={[3.9, 0, 2.4]} scale={3.2} rotation={[0, 2, 0]} />
      <Halo position={[0, 0, 3.4]} size={8} />
    </group>
  </At>;
}

const PETALS = ['#e6325a', '#f7a51e', '#f5f0e6', '#d13ca0', '#ff6a3d'];
function Garden() {
  const o = BUILDINGS.office, beds: [number, number, number][] = [[o.pos[0] - 1.75, o.pos[2] + 3.5, 1.7], [o.pos[0] + 1.9, o.pos[2] + 3.5, 1.7], [-7.5, -7, 1.6]];
  return <>{beds.map(([x, z, w], b) => (
    <group key={b} position={[x, 0, z]}>
      <Box at={[0, 0.1, 0]} size={[w, 0.2, 0.7]} color="#a0563a" /><Box at={[0, 0.17, 0]} size={[w - 0.14, 0.12, 0.56]} color="#4d3524" />
      {Array.from({ length: 12 }, (_, i) => { const fx = (i / 11 - 0.5) * (w - 0.3), fz = Math.sin(i * 7) * 0.18, h = 0.32 + (i % 3) * 0.09; return (
        <group key={i} position={[fx, 0.2, fz]}>
          <mesh position={[0, h / 2, 0]}><cylinderGeometry args={[0.012, 0.016, h, 5]} /><meshStandardMaterial color="#3f7a34" /></mesh>
          <mesh position={[0, h * 0.4, 0]} scale={[1.3, 0.5, 1.3]}><icosahedronGeometry args={[0.1, 0]} /><meshStandardMaterial color="#4e8a3c" flatShading /></mesh>
          <mesh position={[0, h, 0]} rotation={[0.35, i, 0]} castShadow><coneGeometry args={[0.1, 0.09, 6, 1, true]} /><meshStandardMaterial color={PETALS[(i + b) % 5]} side={2} roughness={0.6} /></mesh>
          <mesh position={[0, h + 0.03, 0.01]}><sphereGeometry args={[0.025, 6, 5]} /><meshStandardMaterial color="#ffe27a" /></mesh>
        </group>); })}
    </group>
  ))}</>;
}

/** Everything bought in the Estate tab, standing where it was built. */
export default function Estate() {
  const owned = useGameStore(s => s.estate.owned), farm = useGameStore(s => s.profile.farmName), riding = useGameStore(s => s.riding);
  const has = (id: string) => owned.includes(id);
  return (
    <>
      {has('okada') && !riding && <Okada position={[-6.6, 0, -8.3]} rotation={[0, 2.2, 0]} color="#0f7a45" />}
      {has('garden') && <Garden />}
      {has('lights') && ([[-8.6, 0, -11.4], [1.4, 0, -10.2], [8.1, 0, -10.6], [-8.6, 0, 4.6], [14.2, 0, -4], [2.2, 0, 5.4]] as V3[]).map((p, i) => <LampPost key={i} position={p} />)}
      {has('villa') && <Villa />}
      {has('fountain') && <Fountain />}
      {has('statue') && <At id="statue">
        <mesh position={[0, 0.5, 0]} castShadow receiveShadow><cylinderGeometry args={[0.7, 0.95, 1, 8]} /><meshStandardMaterial color="#3a3a40" roughness={0.3} /></mesh>
        <group position={[0, 1.75, 0]}>{([[0, 0, 0, 0.42, 1.5], [0.38, 0.25, 0, 0.3, 1.2], [-0.36, 0.12, 0.05, 0.3, 1.15], [0.12, 0.62, 0, 0.27, 1.3], [-0.2, 0.7, 0.08, 0.2, 1.2], [0.6, 0.55, 0, 0.18, 1.3]] as const).map(([x, y, z, r, s], i) => <mesh key={i} position={[x, y, z]} scale={[1, s, 0.85]} rotation={[0, 0, -x * 1.2]} castShadow><sphereGeometry args={[r, 16, 12]} /><meshStandardMaterial color="#f2bf3a" metalness={0.95} roughness={0.22} envMapIntensity={2} /></mesh>)}</group>
        <Text position={[0, 0.55, 0.92]} fontSize={0.16} color="#ffd25a" maxWidth={1.3} textAlign="center">{farm}</Text>
      </At>}
      {has('hens') && <At id="hens">
        {[[-1, -0.7], [1, -0.7], [-1, 0.7], [1, 0.7]].map(([x, z]) => <Post key={`${x}${z}`} at={[x, 0, z]} h={0.7} />)}
        <Box at={[0, 1.15, 0]} size={[2.3, 0.95, 1.7]} color="#c98b4d" /><mesh position={[0, 1.15, 0.87]}><planeGeometry args={[1.8, 0.6]} /><meshStandardMaterial color="#3a2a1c" /></mesh>
        <GableRoof w={2.3} d={1.7} y={1.6} /><Box at={[0.7, 0.35, 1.15]} size={[0.4, 0.05, 1]} rot={[0.6, 0, 0]} color="#8a6238" />
        {[0, 1, 2, 3].map(i => <mesh key={i} position={[-0.6 + i * 0.4, 1.05, 0.9]} scale={[0.8, 0.8, 1]}><sphereGeometry args={[0.15, 9, 7]} /><meshStandardMaterial color={['#f3ead6', '#b5651d', '#8a4a22', '#f3ead6'][i]} /></mesh>)}
      </At>}
      {has('bees') && <Bees />}
      {has('goats') && <At id="goats">{['#8a4a2a', '#a45a32', '#e9e0cf', '#6b3a24'].map((c, i) => <Grazer key={i} seed={i} radius={2.1} color={c} />)}</At>}
      {has('fishpond') && <Fishpond />}
      {has('cattle') && <At id="cattle">{['#f1ece0', '#e8e1d2', '#f6f2e8', '#ddd3c0', '#efe9db'].map((c, i) => <Grazer key={i} big seed={i + 3} radius={3.6} color={c} />)}<Character variant="male-f" tone={1} position={[-3.6, 0, 3]} rotation={[0, 2, 0]} /></At>}
      {has('stall') && <At id="stall"><group rotation={[0, Math.PI / 2, 0]}>
        {[[-1, -0.7], [1, -0.7], [-1, 0.7], [1, 0.7]].map(([x, z]) => <Post key={`${x}${z}`} at={[x, 0, z]} h={2} />)}
        {[0, 1, 2, 3, 4].map(i => <Box key={i} at={[-1 + i * 0.5, 2.1, 0]} size={[0.5, 0.06, 1.9]} rot={[0.15, 0, 0]} color={i % 2 ? '#fff6dc' : '#d9582b'} />)}
        <Box at={[0, 0.75, 0.35]} size={[2, 0.1, 0.7]} color="#9a6a3a" />{[0, 1, 2, 3, 4, 5].map(i => <mesh key={i} position={[-0.75 + i * 0.3, 0.88, 0.35]} castShadow><capsuleGeometry args={[0.07, 0.14, 4, 8]} /><meshStandardMaterial color="#e0b56a" /></mesh>)}
        <Character variant="female-c" tone={2} position={[0, 0, -0.35]} /><Sign at={[0, 1.75, 0.95]} w={1.9} text="FRESH GINGER" color="#2f6b3a" />
      </group></At>}
      {has('kitchen') && <At id="kitchen">
        {[[-1.5, -1], [1.5, -1], [-1.5, 1], [1.5, 1]].map(([x, z]) => <Post key={`${x}${z}`} at={[x, 0, z]} h={2.3} />)}
        <Box at={[0, 0.9, -1]} size={[3, 1.8, 0.1]} color="#e2b04a" /><GableRoof w={3.1} d={2.2} y={2.3} roof="#c4553a" />
        <Box at={[0, 0.8, 0.7]} size={[2.6, 0.1, 0.6]} color="#9a6a3a" />{[-0.8, 0, 0.8].map((x, i) => <mesh key={x} position={[x, 0.98, 0.7]} castShadow><cylinderGeometry args={[0.2, 0.17, 0.25, 14]} /><meshStandardMaterial color={['#b8bdc0', '#d9582b', '#b8bdc0'][i]} metalness={0.5} roughness={0.35} /></mesh>)}
        <Sign at={[0, 2.1, 1.2]} w={2.6} text="MAMA PUT" color="#a02a5a" /><Halo position={[0, 0, 1.4]} />
      </At>}
      {has('guesthouse') && <At id="guesthouse"><BlockBuilding w={5.6} d={3.8} h={2.9} wall="#dfe9ea" band="#1f5f7a" roof="#2b6f8c" /><Sign at={[0, 2.55, 2]} w={3.4} text="HARBOR GUEST HOUSE" color="#123a5a" /><Halo position={[0, 0, 2.8]} size={7} /></At>}
      {has('villageWell') && <At id="villageWell">
        <mesh position={[0, 0.08, 0]} receiveShadow><cylinderGeometry args={[1.05, 1.1, 0.16, 20]} /><meshStandardMaterial color="#a9a292" map={grain(2, 0.4)} /></mesh><Post at={[0, 0, 0]} h={1.1} r={0.1} color="#2f7fa8" />
        <mesh position={[0.35, 1.1, 0]} rotation={[0, 0, -1.3]}><cylinderGeometry args={[0.03, 0.03, 0.9, 6]} /><meshStandardMaterial color="#2f7fa8" /></mesh><mesh position={[-0.2, 0.85, 0]} rotation={[0, 0, 1.2]}><cylinderGeometry args={[0.04, 0.04, 0.35, 8]} /><meshStandardMaterial color="#2f7fa8" /></mesh>
        {[0, 1, 2].map(i => <Model key={i} model="bucket" position={[-0.6 + i * 0.5, 0.15, 0.85]} scale={2.3} tint={['#e8c02e', '#4f9ad0', '#d9582b'][i]} />)}
      </At>}
      {has('school') && <At id="school"><BlockBuilding w={6.4} d={3.6} h={2.6} wall="#f2e3b0" band="#2f6bb0" /><Sign at={[0, 2.3, 1.9]} w={4.4} text={`${farm} Primary School`} color="#2f4f8a" /><Post at={[3.8, 0, 2.4]} h={4} color="#e8e2d0" />{['#0f7a45', '#ffffff', '#0f7a45'].map((c, i) => <Box key={i} at={[4.02 + i * 0.3, 3.65, 2.4]} size={[0.3, 0.6, 0.03]} color={c} />)}
        {[0, 1, 2].map(i => <Character key={i} variant={['female-a', 'male-c', 'female-f'][i]} tone={i + 1} scale={0.68} position={[-1.6 + i * 1.3, 0, 3.1 + (i % 2) * 0.5]} rotation={[0, i, 0]} />)}</At>}
      {has('clinic') && <At id="clinic"><BlockBuilding w={4.8} d={3.6} h={2.6} wall="#ffffff" band="#3aa38c" roof="#e4e9ea" /><Sign at={[0.3, 2.3, 1.9]} w={2.4} text="CLINIC" color="#1f8a72" /><Box at={[-1.9, 2.35, 1.92]} size={[0.6, 0.18, 0.06]} color="#d33030" /><Box at={[-1.9, 2.35, 1.93]} size={[0.18, 0.6, 0.06]} color="#d33030" /><Halo position={[0, 0, 2.6]} size={6} /></At>}
    </>
  );
}
