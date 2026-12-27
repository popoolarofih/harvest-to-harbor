'use client';
import { Billboard, RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, type Group, type Mesh } from 'three';
import { useGameStore } from '../../stores/gameStore';

import { BlockBuilding, Halo } from './Buildings';
import Text from './Label';
import { BAOBAB, FOLK_SPOTS, HOUSES, RACE_START, RELIC_SPOTS, ROAD_X } from './layout';
import { hatFor } from './Accessories';
import { Model } from './models';
import { Routine, type Step } from './People';
import { Elders } from './Staff';
import { player } from './playerState';
import { bumps, emojiTexture, glowTexture, grain } from './textures';
import { RELICS } from '../../game/simulation';
import Pieces from './Pieces';
import FestivalVillage from './Festival';
import RivalFarm from './Rival';

type V3 = [number, number, number];
const Box = ({ at, size, color, rot }: { at: V3; size: V3; color: string; rot?: V3 }) => <mesh position={at} rotation={rot} castShadow receiveShadow><boxGeometry args={size} /><meshStandardMaterial color={color} map={grain(1, 0.3)} roughness={0.9} /></mesh>;
const Pole = ({ at, h, r = 0.05, color = '#6b4a2e', rot }: { at: V3; h: number; r?: number; color?: string; rot?: V3 }) => <mesh position={[at[0], at[1] + h / 2, at[2]]} rotation={rot} castShadow><cylinderGeometry args={[r, r * 1.15, h, 8]} /><meshStandardMaterial color={color} roughness={0.95} /></mesh>;

/** The old baobab at the junction: a swollen trunk, bare fingers and small green tufts. */
function Baobab() {
  const limbs = useMemo(() => Array.from({ length: 9 }, (_, i) => ({ a: i * 2.4, tilt: 0.5 + (i % 3) * 0.22, len: 2 + (i % 4) * 0.45 })), []);
  return (
    <group position={[BAOBAB[0], 0, BAOBAB[1]]}>
      <mesh position={[0, 1.5, 0]} castShadow receiveShadow><cylinderGeometry args={[0.72, 1.12, 3.1, 14]} /><meshStandardMaterial color="#9a8574" map={grain(2, 0.6)} normalMap={bumps(3, 1, 6)} roughness={1} /></mesh>
      {[0, 1, 2, 3, 4, 5].map(i => <mesh key={i} position={[Math.cos(i * 1.05) * 0.9, 0.25, Math.sin(i * 1.05) * 0.9]} rotation={[0, -i * 1.05, 0.5]} castShadow><capsuleGeometry args={[0.2, 0.7, 4, 8]} /><meshStandardMaterial color="#8c7867" roughness={1} /></mesh>)}
      {limbs.map((l, i) => (
        <group key={i} position={[0, 2.85, 0]} rotation={[0, l.a, 0]}><group rotation={[0, 0, -l.tilt]}>
          <mesh position={[0, l.len / 2, 0]} castShadow><cylinderGeometry args={[0.08, 0.26, l.len, 8]} /><meshStandardMaterial color="#9a8574" roughness={1} /></mesh>
          <mesh position={[0, l.len, 0]} scale={[1.3, 0.7, 1.3]} castShadow><icosahedronGeometry args={[0.62, 1]} /><meshStandardMaterial color={i % 2 ? '#6f8f3a' : '#5d7f34'} flatShading roughness={0.9} /></mesh>
          <mesh position={[0.35, l.len * 0.85, 0.2]} castShadow><icosahedronGeometry args={[0.36, 1]} /><meshStandardMaterial color="#7fa045" flatShading roughness={0.9} /></mesh>
        </group></group>
      ))}
      {/* Benches in the shade: the village parliament. */}
      {[0.7, 2.5].map(a => <Box key={a} at={[Math.cos(a) * 1.9, 0.3, Math.sin(a) * 1.9]} size={[1.3, 0.12, 0.35]} rot={[0, -a + Math.PI / 2, 0]} color="#8a6238" />)}
      <Elders />
    </group>
  );
}

/** Zara's trench: squared pits, sieves, flags and a canvas shelter. */
function DigSite() {
  const [x, , z] = FOLK_SPOTS.zara.pos;
  return (
    <group position={[x - 1, 0, z - 1.6]}>
      {[[-1.4, 0], [0.7, 0], [-1.4, -1.7], [0.7, -1.7]].map(([px, pz], i) => (
        <group key={i} position={[px, 0, pz]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} receiveShadow><planeGeometry args={[1.6, 1.3]} /><meshStandardMaterial color={['#5a3a26', '#6b4630', '#4c3222', '#5f3e29'][i]} map={grain(1, 0.7)} normalMap={bumps(1, 1, 7)} roughness={1} /></mesh>
          {[[-0.8, -0.65], [0.8, -0.65], [-0.8, 0.65], [0.8, 0.65]].map(([a, b]) => <Pole key={`${a}${b}`} at={[a, 0, b]} h={0.45} r={0.025} color="#e8e2d0" />)}
          {[-0.65, 0.65].map(b => <Box key={b} at={[0, 0.38, b]} size={[1.6, 0.012, 0.012]} color="#f2c230" />)}
          {[-0.8, 0.8].map(a => <Box key={a} at={[a, 0.38, 0]} size={[0.012, 0.012, 1.3]} color="#f2c230" />)}
        </group>
      ))}
      {/* A half-buried terracotta head. */}
      <group position={[-1.4, 0.1, 0.1]} rotation={[-0.5, 0.6, 0.2]}><mesh castShadow scale={[0.8, 1, 0.8]}><sphereGeometry args={[0.24, 14, 12]} /><meshStandardMaterial color="#b5623a" roughness={0.85} normalMap={bumps(2, 2, 3)} /></mesh>{[-0.07, 0.07].map(e => <mesh key={e} position={[e, 0.03, 0.18]}><coneGeometry args={[0.035, 0.05, 3]} /><meshStandardMaterial color="#3a1c10" /></mesh>)}</group>
      <group position={[2.9, 0, -1.6]}>
        {[[-0.9, -0.8], [0.9, -0.8], [-0.9, 0.8], [0.9, 0.8]].map(([a, b]) => <Pole key={`${a}${b}`} at={[a, 0, b]} h={1.9} />)}
        <mesh position={[0, 2, 0]} rotation={[0.12, 0, 0]} castShadow><boxGeometry args={[2.3, 0.05, 2.1]} /><meshStandardMaterial color="#d8c79a" roughness={1} side={2} /></mesh>
        <Model model="boxLarge" position={[-0.3, 0, -0.2]} scale={2.6} /><Model model="box" position={[0.6, 0, 0.2]} scale={2.6} />
      </group>
      <Model model="shovel" position={[1.9, 0, 0.6]} rotation={[0.2, 0.5, 0.1]} scale={3.4} /><Model model="bucket" position={[-2.7, 0, 0.6]} scale={2.6} />
    </group>
  );
}

/** Danladi's camp: a ridge tent, a flickering fire and drying racks. */
function Camp() {
  const [x, , z] = FOLK_SPOTS.danladi.pos, flame = useRef<Group>(null);
  useFrame(({ clock }) => { if (flame.current) { const t = clock.elapsedTime; flame.current.scale.set(1 + Math.sin(t * 13) * 0.12, 1 + Math.sin(t * 17) * 0.2, 1 + Math.cos(t * 11) * 0.12); flame.current.rotation.y = t * 2; } });
  return (
    <group position={[x + 1.6, 0, z - 1]}>
      <group position={[1, 0, -1]}>
        {[-1, 1].map(s => <mesh key={s} position={[s * 0.6, 0.75, 0]} rotation={[0, 0, s * 0.68]} castShadow receiveShadow><boxGeometry args={[0.05, 1.95, 2.4]} /><meshStandardMaterial color={s > 0 ? '#5f7148' : '#6c7f52'} roughness={1} /></mesh>)}
        <mesh position={[0, 0.72, -1.18]}><coneGeometry args={[1.1, 1.45, 3, 1]} /><meshStandardMaterial color="#4d5d3b" /></mesh>
      </group>
      <group position={[-0.7, 0, 0.6]}>
        {Array.from({ length: 9 }, (_, i) => <mesh key={i} position={[Math.cos(i * 0.7) * 0.42, 0.07, Math.sin(i * 0.7) * 0.42]} castShadow><dodecahedronGeometry args={[0.12]} /><meshStandardMaterial color="#77706a" roughness={1} /></mesh>)}
        {[0, 1, 2].map(i => <mesh key={i} position={[0, 0.12, 0]} rotation={[Math.PI / 2 - 0.25, i * 1.05, 0]} castShadow><cylinderGeometry args={[0.05, 0.06, 0.65, 7]} /><meshStandardMaterial color="#4a3324" /></mesh>)}
        <group ref={flame} position={[0, 0.15, 0]}>
          <mesh position={[0, 0.25, 0]}><coneGeometry args={[0.18, 0.55, 7]} /><meshBasicMaterial color={[2.6, 0.9, 0.15]} transparent opacity={0.85} /></mesh>
          <mesh position={[0, 0.18, 0]}><coneGeometry args={[0.1, 0.35, 6]} /><meshBasicMaterial color={[3, 2.2, 0.7]} /></mesh>
        </group>
        <Halo position={[0, 0, 0]} size={6} />
      </group>
      <Model model="logs" position={[-2.3, 0, -0.9]} scale={2.4} rotation={[0, 0.5, 0]} />
    </group>
  );
}

/** Old narrow-gauge line to Jos: rusty rails, rotten sleepers and one tin wagon that never left. */
function Railway() {
  return (
    <group position={[-26, 0, -36.5]} rotation={[0, 0.18, 0]}>
      {Array.from({ length: 13 }, (_, i) => <Box key={i} at={[-5.4 + i * 0.9, 0.05, 0]} size={[0.24, 0.09, 1.7]} rot={[0, Math.sin(i * 5) * 0.07, 0]} color="#5c4634" />)}
      {[-0.5, 0.5].map(z => <mesh key={z} position={[0, 0.14, z]} castShadow><boxGeometry args={[11.6, 0.09, 0.07]} /><meshStandardMaterial color="#8a4a28" metalness={0.5} roughness={0.7} /></mesh>)}
      <group position={[3, 0.3, 0]} rotation={[0, 0, 0.05]}>
        {[-0.8, 0.8].flatMap(x => [-0.5, 0.5].map(z => <mesh key={`${x}${z}`} position={[x, 0.1, z]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.26, 0.26, 0.08, 14]} /><meshStandardMaterial color="#5e3520" metalness={0.5} roughness={0.7} /></mesh>))}
        <mesh position={[0, 0.75, 0]} castShadow><boxGeometry args={[2.7, 0.95, 1.4]} /><meshStandardMaterial color="#9a5230" map={grain(1, 0.7)} normalMap={bumps(2, 1, 3)} metalness={0.25} roughness={0.85} /></mesh>
        <mesh position={[0, 1.24, 0]}><boxGeometry args={[2.4, 0.04, 1.1]} /><meshStandardMaterial color="#3a2a1e" /></mesh>
      </group>
    </group>
  );
}

const CHECKER = Array.from({ length: 24 }, (_, i) => i);
/** Tunde's painted start line and banner across the highway. */
function RaceArch() {
  return (
    <group position={[RACE_START[0], 0, RACE_START[1] - 1.6]}>
      {CHECKER.map(i => <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-1.65 + (i % 12) * 0.3, 0.055, Math.floor(i / 12) * 0.3]} renderOrder={12}><planeGeometry args={[0.3, 0.3]} /><meshStandardMaterial color={(i + Math.floor(i / 12)) % 2 ? '#f4f1e6' : '#26231f'} transparent opacity={0.8} depthWrite={false} /></mesh>)}
      {[-2.3, 2.3].map(x => <Pole key={x} at={[x, 0, 0]} h={3.9} r={0.07} color="#e8e2d0" />)}
      <mesh position={[0, 3.55, 0]} castShadow><boxGeometry args={[4.6, 0.7, 0.06]} /><meshStandardMaterial color="#0f7a45" /></mesh>
      <Text position={[0, 3.58, 0.05]} fontSize={0.34} color="#fff6dc">LIGHTNING LAP</Text>
      <Text position={[0, 3.58, -0.05]} rotation={[0, Math.PI, 0]} fontSize={0.34} color="#fff6dc">LIGHTNING LAP</Text>
      {Array.from({ length: 9 }, (_, i) => <mesh key={i} position={[-2 + i * 0.5, 3.08, 0]} rotation={[0, 0, Math.PI]}><coneGeometry args={[0.13, 0.28, 3]} /><meshStandardMaterial color={['#e8b93a', '#d9367c', '#f4f1e6'][i % 3]} /></mesh>)}
    </group>
  );
}

/** A Lagos danfo: yellow, boxy, two black stripes and a roof rack that has seen things. */
function Danfo() {
  const yellow = <meshStandardMaterial color="#f7b90f" roughness={0.35} metalness={0.15} envMapIntensity={1.2} />, glass = <meshStandardMaterial color="#22323a" roughness={0.08} metalness={0.4} envMapIntensity={1.8} />;
  return (
    <group>
      <RoundedBox args={[1.9, 1, 4.1]} radius={0.16} position={[0, 0.85, 0]} castShadow receiveShadow>{yellow}</RoundedBox>
      <RoundedBox args={[1.8, 0.95, 3.5]} radius={0.2} position={[0, 1.68, -0.22]} castShadow>{yellow}</RoundedBox>
      {[1.02, 0.8].map(y => <mesh key={y} position={[0, y, 0]}><boxGeometry args={[1.93, 0.08, 3.86]} /><meshStandardMaterial color="#1b1b1b" /></mesh>)}
      {[-1.3, -0.25, 0.8].map(z => <mesh key={z} position={[0, 1.7, z]}><boxGeometry args={[1.83, 0.5, 0.85]} />{glass}</mesh>)}
      {[1.5, -1.95].map((z, i) => <mesh key={z} position={[0, 1.7, z]}><boxGeometry args={[1.5, 0.55, 0.06]} />{glass}</mesh>)}
      {[-0.65, 0.65].map(x => <group key={x}><mesh position={[x, 0.85, 2.04]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.15, 0.15, 0.08, 16]} /><meshStandardMaterial color="#fff6d8" roughness={0.1} emissive="#ffe9a8" emissiveIntensity={0.3} /></mesh><mesh position={[x, 0.85, -2.04]}><boxGeometry args={[0.2, 0.26, 0.06]} /><meshStandardMaterial color="#c42a1e" /></mesh></group>)}
      <Box at={[0, 0.45, 2.05]} size={[1.9, 0.2, 0.14]} color="#3a3d40" />
      {[-0.86, 0.86].flatMap(x => [-1.25, 1.25].map(z => <mesh key={`${x}${z}`} position={[x, 0.36, z]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.36, 0.36, 0.26, 20]} /><meshStandardMaterial color="#18191b" roughness={0.95} /></mesh>))}
      {[-0.7, 0.7].map(x => <mesh key={x} position={[x, 2.25, -0.3]}><boxGeometry args={[0.05, 0.05, 2.6]} /><meshStandardMaterial color="#3a3d40" metalness={0.6} /></mesh>)}
      {[[-0.3, -0.9, '#8a4a2a'], [0.35, -0.2, '#2f6b8a'], [-0.2, 0.4, '#b8412d']].map(([x, z, c]) => <Box key={z as number} at={[x as number, 2.42, z as number]} size={[0.75, 0.32, 0.55]} color={c as string} />)}
    </group>
  );
}

/** The Lagos bus, waiting under the junction sign. */
export function BusStop({ to }: { to: string }) {
  return (
    <group>
      <group position={[-16.8, 0, 4.2]}>
        <Danfo />
      </group>
      <Pole at={[-15.2, 0, 1.9]} h={2.4} color="#e8e2d0" />
      <group position={[-15.2, 2.3, 1.93]}><mesh castShadow><boxGeometry args={[1.7, 0.62, 0.06]} /><meshStandardMaterial color="#17456b" /></mesh>
        <Text position={[0, 0.12, 0.04]} fontSize={0.2} color="#ffd25a">BUS STOP</Text><Text position={[0, -0.13, 0.04]} fontSize={0.15} color="#ffffff">{to}</Text></group>
      <Box at={[-17.6, 0.35, 1.2]} size={[1.8, 0.1, 0.4]} color="#8a6238" />
    </group>
  );
}

/** Titi's cooking corner: three stones, a big black pot and steam. */
function TitiPot() {
  const [x, , z] = FOLK_SPOTS.titi.pos, steam = useRef<Group>(null);
  useFrame(({ clock }) => steam.current?.children.forEach((c, i) => { const k = (clock.elapsedTime * 0.35 + i / 4) % 1; c.position.set(Math.sin(k * 5 + i) * 0.12, 0.8 + k * 1.3, 0); c.scale.setScalar(0.1 + k * 0.4); (c as Mesh).visible = k < 0.95; }));
  return (
    <group position={[x + 1.4, 0, z - 0.5]}>
      <mesh position={[0, 0.42, 0]} castShadow><sphereGeometry args={[0.42, 18, 12, 0, Math.PI * 2, Math.PI * 0.32, Math.PI * 0.68]} /><meshStandardMaterial color="#1e1c1b" roughness={0.5} metalness={0.4} side={2} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.6, 0]}><circleGeometry args={[0.36, 20]} /><meshStandardMaterial color="#c8501e" roughness={0.35} /></mesh>
      {[0, 1, 2].map(i => <mesh key={i} position={[Math.cos(i * 2.1) * 0.38, 0.1, Math.sin(i * 2.1) * 0.38]} castShadow><dodecahedronGeometry args={[0.16]} /><meshStandardMaterial color="#6d655d" /></mesh>)}
      <group ref={steam}>{[0, 1, 2, 3].map(i => <mesh key={i}><sphereGeometry args={[0.5, 8, 6]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.13} depthWrite={false} /></mesh>)}</group>
    </group>
  );
}

const SCARF = hatFor({ hat: 'scarf', hatColor: '#c8752f' }), HIJAB = hatFor({ hat: 'hijab', hatColor: '#4a6b8f' }), FILA = hatFor({ hat: 'fila', hatColor: '#8a2f4a' });
/** Villagers on their daily rounds: loads to carry, calls to make, people to greet. */
const ROUTES: { variant: string; tone: number; pace: number; head?: ReturnType<typeof hatFor>; steps: Step[] }[] = [
  { variant: 'female-a', tone: 1, pace: 1.4, head: SCARF, steps: [{ to: [-15, -8.6], face: 1.4, do: 'emote-yes', for: 3 }, { to: [-30, -8.8], do: 'walk', for: 0, load: 'fruit' }, { to: [-30, -14], face: 3, do: 'pick-up', for: 3, load: 'fruit' }, { to: [-19, -14.8], face: 0.4, do: 'hips', for: 3 }] },
  { variant: 'male-e', tone: 4, pace: 1.7, steps: [{ to: [-14.4, -20], face: 1.5, do: 'phone', for: 5, tool: 'phone' }, { to: [-14.4, 5.6], face: 2, do: 'idle', for: 3 }, { to: [-19, -0.4], do: 'walk', for: 0 }, { to: [-26, 0.4], face: 2.8, do: 'emote-yes', for: 5 }] },
  { variant: 'female-e', tone: 2, pace: 1.3, head: HIJAB, steps: [{ to: [-27, -7.4], face: 1, do: 'sweep', for: 6, tool: 'broom' }, { to: [-17, -7.2], face: 0.6, do: 'wave', for: 2 }, { to: [-14.6, -14], do: 'walk', for: 0, load: 'basin' }, { to: [-26.6, -13], face: 3, do: 'pick-up', for: 3, load: 'basin' }] },
  { variant: 'male-c', tone: 0, pace: 1.5, head: FILA, steps: [{ to: [1.6, -33.2], face: 1.5, do: 'photo', for: 4, tool: 'camera' }, { to: [18, -33.4], face: 2.4, do: 'point', for: 3 }, { to: [21, -36.6], face: 2.8, do: 'stretch', for: 4 }, { to: [2, -35], face: 0, do: 'write', for: 4, tool: 'clipboard' }] },
  { variant: 'female-b', tone: 3, pace: 1.35, steps: [{ to: [-17.4, 1.9], face: 0.3, do: 'phone', for: 9, tool: 'phone' }, { to: [-16, 1.6], face: 0.2, do: 'idle', for: 6 }, { to: [-18.4, 0.6], face: 1.4, do: 'idle', for: 3 }] },
  { variant: 'male-a', tone: 2, pace: 1.35, steps: [{ to: [-16.4, 0.6], face: -1.3, do: 'emote-yes', for: 6 }, { to: [-14.8, 1], face: -0.6, do: 'stretch', for: 3 }, { to: [-17, -0.4], face: 0, do: 'pick-up', for: 3, load: 'sack' }] },
];

/** Relics not yet found, glinting where they lie. Walk over one to pick it up. */
export function Relics() {
  const found = useGameStore(s => s.adventure.relics);
  return <>{RELICS.filter(r => RELIC_SPOTS[r.id] && !found.includes(r.id)).map(r => <Relic key={r.id} id={r.id} icon={r.icon} at={RELIC_SPOTS[r.id]} />)}</>;
}
function Relic({ id, icon, at }: { id: string; icon: string; at: [number, number] }) {
  const ref = useRef<Group>(null), taken = useRef(false);
  useFrame(({ clock }) => {
    if (ref.current) { ref.current.position.y = 0.75 + Math.sin(clock.elapsedTime * 2) * 0.1; }
    if (!taken.current && Math.hypot(player.pos.x - at[0], player.pos.z - at[1]) < 1.3) { taken.current = true; useGameStore.getState().collectRelic(id); }
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]} renderOrder={12}><planeGeometry args={[2.4, 2.4]} /><meshBasicMaterial map={glowTexture()} color="#ffd25a" transparent opacity={0.75} depthWrite={false} blending={AdditiveBlending} /></mesh>
      <group ref={ref}><Billboard><mesh><planeGeometry args={[0.7, 0.7]} /><meshBasicMaterial map={emojiTexture(icon)} transparent /></mesh></Billboard></group>
    </group>
  );
}

export default function Village() {
  return (
    <Pieces>
      {HOUSES.map((h, i) => <group key={i} position={[h.pos[0], 0, h.pos[1]]} rotation={[0, h.rot, 0]}><BlockBuilding w={3.4} d={3} h={2.3} wall={h.wall} band={h.band} roof={['#8e4a35', undefined, '#7f8f86'][i]} /></group>)}
      <Baobab /><DigSite /><Camp /><Railway /><RaceArch /><TitiPot />
      <BusStop to="LAGOS · APAPA" />
      <JunctionSign />
      {ROUTES.map((r, i) => <Routine key={i} {...r} from={i} />)}
      <Relics />
      <RivalFarm />
      <FestivalVillage />
    </Pieces>
  );
}

/** The junction's name board. */
function JunctionSign() {
  return (
    <group position={[ROAD_X - 3.2, 0, -24.6]}>
      {[-1.1, 1.1].map(x => <Pole key={x} at={[x, 0, 0]} h={1.9} />)}
      <mesh position={[0, 1.65, 0]} castShadow><boxGeometry args={[2.6, 0.7, 0.07]} /><meshStandardMaterial color="#1f5b3a" /></mesh>
      <Text position={[0, 1.76, 0.05]} fontSize={0.22} color="#ffffff">KAFANCHAN JUNCTION</Text>
      <Text position={[0, 1.48, 0.05]} fontSize={0.14} color="#ffd25a">Jos 98 km · Kaduna 210 km</Text>
    </group>
  );
}
