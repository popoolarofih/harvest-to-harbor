'use client';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { MathUtils, Vector3, type Group } from 'three';
import { useGameStore } from '../../stores/gameStore';
import { Okada } from './Buildings';
import { equipmentLevel } from '../../game/simulation';
import { currentSouth } from './ground';
import { sizeAt } from './growth';
import { EAST_ROAD_X, NORTH_ROAD_Z, ROAD_X, SOUTH_ROAD_Z, TRUCK_POS, WORLD_BOUNDS } from './layout';
import { Character, RollingModel, type ModelId } from './models';
import { Puffs, Routine, type Step } from './People';
import { walkTo } from './playerState';
import { bumps, grain } from './textures';
import { hatFor } from './Accessories';

type Road = 'main' | 'north' | 'east';
/** Traffic on the Kafanchan road, the north road to Jos and the farm loop. */
export function Vehicle({ model, lane, speed, offset, scale = 1.4, road = 'main', tint }: { model: ModelId | 'okada'; lane: number; speed: number; offset: number; scale?: number; road?: Road; tint?: string }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const more = road === 'main' ? currentSouth() - WORLD_BOUNDS.maxZ : 0, wrap = (span: number) => ((((clock.elapsedTime * speed + offset) % span) + span) % span) - span / 2;
    if (road === 'main') { g.position.set(ROAD_X + lane, 0, wrap(140 + more) + more / 2); g.rotation.y = speed > 0 ? 0 : Math.PI; }
    else if (road === 'north') { g.position.set(wrap(150), 0, NORTH_ROAD_Z + lane); g.rotation.y = speed > 0 ? Math.PI / 2 : -Math.PI / 2; }
    else {
      // The farm loop: down the east road and back along the south road to the highway, over and over.
      const down = SOUTH_ROAD_Z - NORTH_ROAD_Z, across = EAST_ROAD_X - ROAD_X, d = (((clock.elapsedTime * speed + offset) % (2 * (down + across))) + 2 * (down + across)) % (2 * (down + across));
      if (d < across) { g.position.set(ROAD_X + d, 0, NORTH_ROAD_Z + 0.6); g.rotation.y = Math.PI / 2; }
      else if (d < across + down) { g.position.set(EAST_ROAD_X - 0.6, 0, NORTH_ROAD_Z + d - across); g.rotation.y = 0; }
      else if (d < 2 * across + down) { g.position.set(EAST_ROAD_X - (d - across - down), 0, SOUTH_ROAD_Z - 0.6); g.rotation.y = -Math.PI / 2; }
      else { g.position.set(ROAD_X + 0.7, 0, SOUTH_ROAD_Z - (d - 2 * across - down)); g.rotation.y = Math.PI; }
    }
  });
  const v = Math.abs(speed), bike = model === 'okada';
  return (
    <group ref={ref}>
      {bike ? <><Okada speed={() => v} /><Character variant="male-d" tone={3} anim="sit" position={[0, 0.35, -0.2]} scale={0.95} />{offset > 60 && <Character variant="female-a" tone={1} anim="sit" position={[0, 0.4, -0.62]} scale={0.9} />}</>
        : <RollingModel model={model} scale={scale} tint={tint} speed={() => v} />}
      {(bike || model === 'truck') && <Puffs position={[0.2, 0.3, bike ? -0.9 : -2]} rotation={[-Math.PI / 2 + 0.35, 0, 0]} color="#8d8a86" size={bike ? 0.16 : 0.34} rise={bike ? 0.6 : 1.2} rate={1.1} n={3} opacity={0.2} />}
    </group>
  );
}

const CHECK_TRUCK: Step[] = [
  { to: [1.35, 1.2], face: -Math.PI / 2, do: 'hammer', for: 6, tool: 'spanner' },
  { to: [1.35, -1.1], face: -Math.PI / 2, do: 'stir', for: 5, tool: 'brush' },
  { to: [0.2, -2.7], face: 0, do: 'pick-up', for: 4 },
  { to: [1.5, 0.2], face: 2.2, do: 'phone', for: 5, tool: 'phone' },
];
/** The farm's own truck, parked by the gate, with someone always finding something to fix on it. */
export function FarmTruck() {
  return (
    <group position={TRUCK_POS} rotation={[0, Math.PI, 0]} onClick={e => { e.stopPropagation(); walkTo(new Vector3(...TRUCK_POS), { kind: 'station', id: 'truck' }); }}>
      <RollingModel model="truck" scale={1.55} speed={() => 0} />
      <Routine variant="male-e" tone={2} head={hatFor({ hat: 'cap', hatColor: '#27407a' })} steps={CHECK_TRUCK} pace={1.1} />
    </group>
  );
}

const PARK = new Vector3(-1.2, 0, -8.6), GATE = new Vector3(ROAD_X + 0.85, 0, -8.6), OFF = new Vector3(ROAD_X + 0.85, 0, 78), ON = new Vector3(ROAD_X + 0.85, 0, -70);
/** The company truck runs deliveries: out through the gate, away down the road, and home again. It waits while an export lorry is loading. */
export function CompanyTruck() {
  const size = useGameStore(s => sizeAt(equipmentLevel(s, 'companyTruck'), 1.3));
  const ref = useRef<Group>(null), t = useRef(0), v = useRef(0), last = useMemo(() => PARK.clone(), []);
  useFrame((_, raw) => {
    const g = ref.current; if (!g) return;
    const dt = Math.min(raw, 0.05), fx = useGameStore.getState().fx, loading = fx?.kind === 'ship' && performance.now() - fx.at < 18_000;
    const PARKED = 26, k = t.current, ease = (a: number, b: number) => MathUtils.smootherstep(k, a, b);
    if (!(loading && (k < PARKED || (k > 48 && k < 52)))) t.current = (k + dt) % 66;
    if (k < PARKED) { g.position.copy(PARK); g.rotation.y = -Math.PI / 2; }
    else if (k < 31) { g.position.lerpVectors(PARK, GATE, ease(PARKED, 31)); g.rotation.y = -Math.PI / 2 + ease(29.6, 31) * Math.PI / 2; }
    else if (k < 44) { const u = (k - 31) / 13; OFF.z = 51 + currentSouth(); g.position.lerpVectors(GATE, OFF, u * u); g.rotation.y = 0; }
    else if (k < 58) { const u = 1 - (k - 44) / 14; g.position.lerpVectors(GATE, ON, u * u); g.rotation.y = 0; }
    else if (k < 59.4) { g.position.copy(GATE); g.rotation.y = ease(58, 59.4) * Math.PI / 2; }
    else if (k < 64) { g.position.lerpVectors(GATE, PARK, ease(59.4, 64)); g.rotation.y = Math.PI / 2; }
    else { g.position.copy(PARK); g.rotation.y = Math.PI / 2 + ease(64, 66) * Math.PI; }
    const moved = last.distanceTo(g.position); v.current = moved > 5 ? 0 : moved / Math.max(dt, 0.001); last.copy(g.position);
  });
  return <group ref={ref}><RollingModel model="truck" scale={1.55 * size} tint="#2f6b3a" speed={() => v.current} /><Puffs position={[0.4, 0.3, -2]} rotation={[-1.2, 0, 0]} color="#8d8a86" size={0.3} rise={1.1} rate={1} n={3} opacity={0.2} active={() => v.current > 0.4} /></group>;
}

const FIELD = { x0: 11.6, x1: 17.2, z0: 10.6, z1: 20.4, rows: 5 };
/** Your tractor at work on the block beyond the stream, turning over one furrow after another. */
export function WorkingTractor() {
  const size = useGameStore(s => sizeAt(equipmentLevel(s, 'tractor'), 1.4));
  const ref = useRef<Group>(null), birds = useRef<Group>(null), speed = 1.7;
  const rowX = (i: number) => FIELD.x0 + 0.5 + (i * (FIELD.x1 - FIELD.x0 - 1)) / (FIELD.rows - 1);
  useFrame(({ clock }, dt) => {
    const g = ref.current; if (!g) return;
    const len = FIELD.z1 - FIELD.z0 - 1.6, turn = 1.9, leg = len + turn, n = (FIELD.rows - 1) * 2, d = (clock.elapsedTime * speed) % (leg * n), i = Math.floor(d / leg), along = d - i * leg;
    const at = (r: number) => (r < FIELD.rows ? r : n - r), x = rowX(at(i % n)), next = rowX(at((i + 1) % n)), down = i % 2 === 0, z0 = FIELD.z0 + 0.8, u = Math.min(1, along / len), k = Math.max(0, (along - len) / turn);
    g.position.set(MathUtils.lerp(x, next, MathUtils.smoothstep(k, 0, 1)), 0, (down ? z0 + u * len : z0 + (1 - u) * len) + Math.sin(k * Math.PI) * (down ? 0.75 : -0.75));
    const want = k > 0 ? (down ? 0 : Math.PI) + (next > x === down ? 1 : -1) * k * Math.PI : down ? 0 : Math.PI;
    g.rotation.y += Math.atan2(Math.sin(want - g.rotation.y), Math.cos(want - g.rotation.y)) * Math.min(1, dt * 6);
    // Egrets follow the plough for worms.
    birds.current?.children.forEach((b, j) => { const t = clock.elapsedTime + j * 2.1; b.position.set(g.position.x - Math.sin(g.rotation.y) * (1.8 + j * 0.6) + Math.sin(t * 0.7) * 0.6, Math.max(0, Math.sin(t * 1.3)) * 0.35, g.position.z - Math.cos(g.rotation.y) * (1.8 + j * 0.6)); b.rotation.set(Math.max(0, Math.sin(t * 6)) * 0.5, g.rotation.y + Math.sin(t) * 0.6, 0); });
  });
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(FIELD.x0 + FIELD.x1) / 2, 0.035, (FIELD.z0 + FIELD.z1) / 2]} receiveShadow><planeGeometry args={[FIELD.x1 - FIELD.x0, FIELD.z1 - FIELD.z0]} /><meshStandardMaterial color="#6b432b" map={grain(3, 0.6)} normalMap={bumps(3, 5, 5)} roughness={1} /></mesh>
      {Array.from({ length: 13 }, (_, i) => <mesh key={`f${i}`} position={[FIELD.x0 + 0.3 + i * 0.42, 0.045, (FIELD.z0 + FIELD.z1) / 2]} receiveShadow castShadow><boxGeometry args={[0.17, 0.09, FIELD.z1 - FIELD.z0 - 0.5]} /><meshStandardMaterial color={i % 2 ? '#5c3823' : '#744a30'} roughness={1} /></mesh>)}
      <group ref={ref} scale={size}>
        <RollingModel model="tractor" scale={1.5} speed={() => speed} />
        <Character variant="male-e" tone={1} anim="chair" position={[0, 0.72, -0.35]} scale={0.92} head={hatFor({ hat: 'brimTan' })} />
        <group position={[0, 0.25, -1.75]}><mesh castShadow><boxGeometry args={[1.5, 0.09, 0.12]} /><meshStandardMaterial color="#a8472b" /></mesh>{[-0.6, -0.2, 0.2, 0.6].map(x => <mesh key={x} position={[x, -0.15, -0.05]} rotation={[0.5, 0, 0]}><boxGeometry args={[0.07, 0.34, 0.05]} /><meshStandardMaterial color="#6c7278" metalness={0.7} /></mesh>)}</group>
        <Puffs position={[0.18, 1.75, 0.75]} color="#6f6c69" size={0.24} rise={1} rate={0.9} n={4} opacity={0.24} />
        <Puffs position={[0, 0.1, -2]} rotation={[-1.1, 0, 0]} color="#a9764f" size={0.75} rise={1.5} rate={0.6} n={4} opacity={0.17} />
      </group>
      <group ref={birds}>{[0, 1, 2].map(i => <group key={i}><mesh position={[0, 0.24, 0]} scale={[0.6, 0.7, 1.3]} castShadow><sphereGeometry args={[0.12, 10, 8]} /><meshStandardMaterial color="#f7f7f3" /></mesh><mesh position={[0, 0.37, 0.13]} rotation={[0.3, 0, 0]}><capsuleGeometry args={[0.025, 0.16, 3, 7]} /><meshStandardMaterial color="#f7f7f3" /></mesh><mesh position={[0, 0.46, 0.2]} rotation={[Math.PI / 2, 0, 0]}><coneGeometry args={[0.014, 0.1, 6]} /><meshStandardMaterial color="#e3a92a" /></mesh>{[-0.03, 0.03].map(x => <mesh key={x} position={[x, 0.08, 0]}><cylinderGeometry args={[0.007, 0.007, 0.18, 5]} /><meshStandardMaterial color="#2b2b2b" /></mesh>)}</group>)}</group>
    </group>
  );
}
