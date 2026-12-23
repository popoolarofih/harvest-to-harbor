'use client';
import { useFrame, type ThreeElements } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { InstancedMesh, Object3D, Vector3, type Group } from 'three';
import { isPlaying, reducedMotion } from '../../stores/session';
import { Character, Model, type CharacterAnim } from './models';
import { player } from './playerState';
import { grain } from './textures';

// Everyone who isn't the player lives here: what they hold, what they carry, and the round they walk.

const M = ({ c, m = 0, r = 0.8 }: { c: string; m?: number; r?: number }) => <meshStandardMaterial color={c} metalness={m} roughness={r} />;
/** A long handle through the fist. Working, it slopes down to the ground; walking, it is carried level. */
const Long = ({ working, slope, len = 1.35, children }: { working: boolean; slope: number; len?: number; children?: ReactNode }) => (
  <group rotation={[working ? slope : 1.45, 0, 0]}><group position={[0, working ? -len * 0.3 : -len * 0.08, 0]}>
    <mesh castShadow><cylinderGeometry args={[0.016, 0.019, len, 8]} /><M c="#9a7146" /></mesh>
    <group position={[0, -len / 2, 0]}>{children}</group>
  </group></group>
);
const Pail = ({ c, lean, spout }: { c: string; lean: number; spout?: boolean }) => (
  <group rotation={[lean, 0, 0]}>
    <mesh position={[0, -0.05, 0]} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[0.09, 0.007, 6, 18, Math.PI]} /><M c="#55595c" m={0.6} r={0.4} /></mesh>
    <mesh position={[0, -0.18, 0]} castShadow><cylinderGeometry args={[0.105, 0.082, 0.24, 16]} /><M c={c} m={0.2} r={0.5} /></mesh>
    {spout && <><mesh position={[0, -0.15, 0.19]} rotation={[0.95, 0, 0]} castShadow><cylinderGeometry args={[0.014, 0.024, 0.26, 8]} /><M c={c} m={0.2} r={0.5} /></mesh><mesh position={[0, -0.07, 0.3]} rotation={[1, 0, 0]}><cylinderGeometry args={[0.042, 0.016, 0.05, 12]} /><M c={c} /></mesh></>}
  </group>
);

export type Tool = 'hoe' | 'broom' | 'ladle' | 'can' | 'bucket' | 'hammer' | 'cane' | 'phone' | 'clipboard' | 'camera' | 'baton' | 'brush' | 'spanner' | 'net' | 'chalk';
/** Drawn in the fist: down the forearm is -y, and +z points up when the elbow is bent square. */
function toolNode(tool: Tool, working: boolean): ReactNode {
  switch (tool) {
    case 'hoe': return <Long working={working} slope={0.86} len={1.25}><mesh position={[0, 0.02, -0.07]} rotation={[-0.45, 0, 0]} castShadow><boxGeometry args={[0.17, 0.02, 0.2]} /><M c="#5d6166" m={0.7} r={0.4} /></mesh></Long>;
    case 'net': return <Long working={working} slope={0.7} len={1.7}><mesh rotation={[0.4, 0, 0]}><torusGeometry args={[0.2, 0.012, 6, 22]} /><M c="#8a8f92" m={0.5} /></mesh><mesh position={[0, -0.05, 0.06]} rotation={[Math.PI * 0.62, 0, 0]}><coneGeometry args={[0.19, 0.34, 14, 3, true]} /><meshStandardMaterial color="#d9e2df" wireframe /></mesh></Long>;
    case 'broom': return <Long working={working} slope={0.5} len={1.2}><mesh position={[0, -0.05, 0]} castShadow><coneGeometry args={[0.1, 0.3, 10]} /><M c="#c9a45c" r={1} /></mesh><mesh position={[0, 0.08, 0]}><cylinderGeometry args={[0.03, 0.035, 0.06, 10]} /><M c="#a4382b" /></mesh></Long>;
    case 'ladle': return <group rotation={[1.15, 0, 0]}><mesh position={[0, -0.2, 0]}><cylinderGeometry args={[0.011, 0.014, 0.56, 7]} /><M c="#a97b48" /></mesh><mesh position={[0, -0.48, 0]} scale={[1, 1.3, 0.5]}><sphereGeometry args={[0.042, 10, 8]} /><M c="#a97b48" /></mesh></group>;
    case 'can': return <Pail c="#3f7f8f" lean={working ? 0.62 : 0.35} spout />;
    case 'bucket': return <Pail c="#c9a227" lean={working ? 1 : 0.35} />;
    case 'hammer': return <group rotation={[0.25, 0, 0]}><mesh position={[0, 0, 0.1]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.013, 0.015, 0.3, 8]} /><M c="#9a7146" /></mesh><mesh position={[0, -0.02, 0.25]} castShadow><boxGeometry args={[0.045, 0.13, 0.05]} /><M c="#55595e" m={0.8} r={0.35} /></mesh></group>;
    case 'spanner': return <mesh position={[0, -0.04, 0.09]} rotation={[Math.PI / 2 + 0.3, 0, 0]}><boxGeometry args={[0.032, 0.26, 0.012]} /><M c="#aeb4b8" m={0.9} r={0.25} /></mesh>;
    case 'cane': return <group rotation={[working ? 1.27 : 0.35, 0, 0]}><mesh position={[0, -0.36, 0]} castShadow><cylinderGeometry args={[0.014, 0.012, 1, 8]} /><M c="#5b3a22" /></mesh><mesh position={[0, 0.15, 0]}><sphereGeometry args={[0.028, 10, 8]} /><M c="#c9a24a" m={0.6} r={0.35} /></mesh></group>;
    case 'phone': return <group position={[0.02, -0.02, 0.02]} rotation={[0.2, 0.3, 0]}><mesh><boxGeometry args={[0.052, 0.13, 0.012]} /><M c="#16191d" r={0.3} /></mesh></group>;
    case 'clipboard': return <group position={[0, -0.06, 0.035]} rotation={[-0.35, 0, 0]}><mesh castShadow><boxGeometry args={[0.2, 0.27, 0.012]} /><M c="#7a5330" /></mesh><mesh position={[0, -0.008, 0.008]}><boxGeometry args={[0.175, 0.225, 0.004]} /><M c="#fbfaf4" /></mesh><mesh position={[0, -0.12, 0.012]}><boxGeometry args={[0.07, 0.025, 0.012]} /><M c="#9aa0a5" m={0.8} r={0.3} /></mesh></group>;
    case 'camera': return <group position={[0.13, -0.07, 0.02]} rotation={[2.45, 0, 0]}><mesh castShadow><boxGeometry args={[0.15, 0.1, 0.06]} /><M c="#1b1b1d" r={0.4} /></mesh><mesh position={[0, 0, 0.06]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.036, 0.042, 0.08, 14]} /><M c="#2d3a52" m={0.6} r={0.2} /></mesh></group>;
    case 'baton': return <mesh position={[0, -0.18, 0]}><cylinderGeometry args={[0.02, 0.026, 0.34, 10]} /><meshStandardMaterial color="#ff5a1f" emissive="#ff5a1f" emissiveIntensity={0.7} /></mesh>;
    case 'brush': return <group rotation={[0.5, 0, 0]}><mesh position={[0, -0.06, 0]}><boxGeometry args={[0.035, 0.2, 0.02]} /><M c="#a97b48" /></mesh><mesh position={[0, -0.18, 0]}><boxGeometry args={[0.07, 0.07, 0.03]} /><M c="#e9dfc6" r={1} /></mesh></group>;
    case 'chalk': return <mesh position={[0, -0.04, 0.03]}><cylinderGeometry args={[0.008, 0.008, 0.07, 6]} /><M c="#ffffff" /></mesh>;
  }
}
const tools = new Map<string, ReactNode>();
/** What a hand is holding. Kept between renders so nothing is rebuilt as people move about. */
export function heldTool(tool: Tool | undefined, working: boolean): { hold?: ReactNode; holdL?: ReactNode } {
  if (!tool) return {};
  const key = `${tool}:${working}`;
  if (!tools.has(key)) tools.set(key, toolNode(tool, working));
  // The board rests on the left arm and the right hand writes.
  return tool === 'clipboard' ? { holdL: tools.get(key), hold: heldTool('chalk', true).hold } : { hold: tools.get(key) };
}

const Rhizomes = ({ n = 7, y = 0 }: { n?: number; y?: number }) => <>{Array.from({ length: n }, (_, i) => <mesh key={i} position={[Math.sin(i * 2.4) * 0.1, y + (i % 3) * 0.025, Math.cos(i * 2.4) * 0.1]} rotation={[0.4, i * 1.3, 1.2]} castShadow><capsuleGeometry args={[0.032, 0.09, 3, 7]} /><M c={i % 2 ? '#dcb46a' : '#c99a50'} /></mesh>)}</>;
const Basket = ({ children }: { children?: ReactNode }) => <group><mesh position={[0, 0.06, 0]} castShadow><cylinderGeometry args={[0.21, 0.14, 0.15, 18]} /><meshStandardMaterial color="#b98a4a" map={grain(2, 0.6)} roughness={1} /></mesh><mesh position={[0, 0.135, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.205, 0.016, 6, 24]} /><M c="#8f6632" /></mesh><group position={[0, 0.15, 0]}>{children}</group></group>;

export type Load = 'ginger' | 'fruit' | 'basin' | 'sack' | 'crate' | 'books';
/** Head loads ride on the head bone; crates are carried in both arms. */
const LOADS: Record<Load, { onHead?: ReactNode; inArms?: ReactNode }> = {
  ginger: { onHead: <Basket><Rhizomes /></Basket> },
  fruit: { onHead: <Basket>{Array.from({ length: 7 }, (_, i) => <mesh key={i} position={[Math.sin(i * 2.4) * 0.1 * (i ? 1 : 0), i ? 0.02 : 0.07, Math.cos(i * 2.4) * 0.1 * (i ? 1 : 0)]} castShadow><sphereGeometry args={[0.055, 10, 8]} /><M c={['#e07a2a', '#d9a02a', '#c8452e'][i % 3]} r={0.5} /></mesh>)}</Basket> },
  basin: { onHead: <group><mesh position={[0, 0.07, 0]} castShadow><cylinderGeometry args={[0.24, 0.15, 0.16, 20]} /><M c="#dfe5e8" m={0.4} r={0.35} /></mesh><mesh position={[0, 0.145, 0]}><cylinderGeometry args={[0.225, 0.225, 0.01, 20]} /><M c="#5aa7c8" r={0.1} /></mesh></group> },
  sack: { onHead: <mesh position={[0, 0.08, 0]} scale={[1.6, 0.62, 1]} castShadow><sphereGeometry args={[0.17, 14, 10]} /><M c="#c9ae7c" r={1} /></mesh> },
  crate: { inArms: <group position={[0, 0.9, 0.36]}><Model model="box" scale={0.95} /><group position={[0, 0.27, 0]} scale={0.8}><Rhizomes /></group></group> },
  books: { inArms: <group position={[0, 1, 0.3]}>{['#a8472b', '#27407a', '#2f7d4f'].map((c, i) => <mesh key={c} position={[0, i * 0.045, 0]} rotation={[0, i * 0.2, 0]}><boxGeometry args={[0.2, 0.04, 0.15]} /><M c={c} /></mesh>)}</group> },
};

/** One stop on somebody's round: walk `to` it, turn to `face`, and do something `for` a few seconds. */
export interface Step { to?: [number, number]; face?: number; do: CharacterAnim; for: number; tool?: Tool; /** Carried on the way here. */ load?: Load; run?: boolean }

interface RoutineProps extends Omit<ThreeElements['group'], 'children'> {
  variant: string; tone?: number; head?: ReactNode; steps: Step[];
  /** Walking pace in units a second. */
  pace?: number;
  /** Which stop to begin at, so neighbours are never in step. */
  from?: number;
  size?: number;
  /** While true, they come back to where they are met and face the player. */
  attending?: RefObject<boolean>; talking?: boolean;
  greets?: boolean;
  chair?: boolean;
  children?: ReactNode;
}
const GREET = 2.3, turnBy = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * A person with a day to get on with. They work their way round `steps`, wave when the player comes by,
 * and wait rather than walk through them. Steps are in the parent's own space.
 */
export function Routine({ variant, tone, head, steps, pace = 1.35, from = 0, size = 1, attending, talking, greets = true, chair, children, ...props }: RoutineProps) {
  const ref = useRef<Group>(null), start = from % steps.length;
  const [now, setNow] = useState<{ i: number; mode: 'go' | 'do' | 'greet' | 'wait' | 'meet' }>({ i: start, mode: 'do' });
  const st = useRef({ i: start, mode: 'do' as (typeof now)['mode'], left: 1 + (from % 3), rest: 3, pos: new Vector3(steps[start].to?.[0] ?? 0, 0, steps[start].to?.[1] ?? 0), yaw: steps[start].face ?? 0 });
  const me = useMemo(() => new Vector3(), []);
  useFrame((_, raw) => {
    const g = ref.current, s = st.current; if (!g?.parent) return;
    const dt = Math.min(raw, 0.05), step = steps[s.i];
    me.copy(player.pos); g.parent.worldToLocal(me);
    const dx = me.x - s.pos.x, dz = me.z - s.pos.z, near = Math.hypot(dx, dz), toPlayer = Math.atan2(dx, dz);
    let mode = s.mode, face = s.yaw;
    s.rest -= dt;
    const walk = (x: number, z: number, v: number) => {
      const ax = x - s.pos.x, az = z - s.pos.z, far = Math.hypot(ax, az);
      if (far < 0.08) return true;
      face = Math.atan2(ax, az); const k = Math.min(far, v * dt) / far; s.pos.x += ax * k; s.pos.z += az * k;
      return false;
    };
    if (attending?.current) { mode = walk(0, 0, pace * 1.5) ? 'meet' : 'go'; if (mode === 'meet') face = toPlayer; s.left = 0.6; }
    else if (mode === 'meet') { mode = 'do'; s.left = 0.8; }
    else if (mode === 'greet') { face = toPlayer; if ((s.left -= dt) <= 0) { mode = 'go'; } }
    else if (mode === 'wait') { face = toPlayer; if (near > 1.1 * size) mode = 'go'; }
    else if (greets && s.rest <= 0 && near < 3 && isPlaying()) { mode = 'greet'; s.left = GREET; s.rest = 16; face = toPlayer; }
    else if (mode === 'go') {
      const [x, z] = step.to ?? [s.pos.x, s.pos.z];
      // Stand aside instead of walking through whoever is in the way.
      if (near < 0.75 * size && isPlaying() && Math.abs(turnBy(Math.atan2(x - s.pos.x, z - s.pos.z), toPlayer)) < 1.2) mode = 'wait';
      else if (walk(x, z, pace * (step.run ? 2.3 : 1))) { mode = 'do'; s.left = step.for * (0.8 + Math.random() * 0.4); }
    } else {
      if (step.face !== undefined) face = step.face;
      if ((s.left -= dt) <= 0) { s.i = (s.i + 1) % steps.length; mode = 'go'; const to = steps[s.i].to; if (!to || Math.hypot(to[0] - s.pos.x, to[1] - s.pos.z) < 0.1) { mode = 'do'; s.left = steps[s.i].for; } }
    }
    s.yaw += turnBy(s.yaw, face) * Math.min(1, dt * 7);
    g.position.copy(s.pos); g.rotation.y = s.yaw;
    if (mode !== s.mode || s.i !== now.i) { s.mode = mode; setNow({ i: s.i, mode }); }
  });
  const step = steps[now.i], going = now.mode === 'go', met = now.mode === 'greet' || now.mode === 'wait' || now.mode === 'meet';
  const load = going && step.load ? LOADS[step.load] : undefined;
  // Tools stay in hand between two stops that both use them.
  const tool = step.tool, held = load?.inArms ? {} : heldTool(tool, !going && !met);
  const anim: CharacterAnim = chair ? (going ? 'roll' : now.mode === 'greet' ? 'chair' : 'chair')
    : now.mode === 'greet' ? (tool && tool !== 'clipboard' ? 'wave-left' : 'wave') : now.mode === 'meet' ? (talking ? 'emote-yes' : tool === 'cane' ? 'cane' : 'idle') : now.mode === 'wait' ? 'idle'
      : going ? (load?.inArms ? 'carry' : load ? 'headload' : step.run ? 'sprint' : 'walk') : step.do;
  return (
    <group {...props}><group ref={ref}>
      {chair && <Wheelchair moving={going} />}
      <Character variant={variant} tone={tone} anim={anim} head={head} load={load?.onHead} hold={held.hold} holdL={held.holdL} scale={size} />
      {load?.inArms}
      {children}
    </group></group>
  );
}

/** A sturdy field wheelchair: big back wheels, small casters in front. */
function Wheelchair({ moving }: { moving: boolean }) {
  const wheels = useRef<Group>(null);
  useFrame((_, dt) => { if (moving) wheels.current?.children.forEach(w => { w.rotation.x += dt * 4; }); });
  return (
    <group>
      <group ref={wheels}>{[-0.25, 0.25].map(x => <group key={x} position={[x, 0.31, -0.06]}><mesh rotation={[0, Math.PI / 2, 0]} castShadow><torusGeometry args={[0.29, 0.02, 8, 28]} /><M c="#1b1d20" /></mesh>{[0, 1, 2, 3].map(i => <mesh key={i} rotation={[i * Math.PI / 4, 0, 0]}><boxGeometry args={[0.008, 0.56, 0.008]} /><M c="#c4cace" m={0.8} r={0.3} /></mesh>)}</group>)}</group>
      {[-0.18, 0.18].map(x => <mesh key={x} position={[x, 0.08, 0.34]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.075, 0.075, 0.035, 14]} /><M c="#1b1d20" /></mesh>)}
      <mesh position={[0, 0.37, 0.04]} castShadow><boxGeometry args={[0.42, 0.045, 0.42]} /><M c="#27407a" /></mesh>
      <mesh position={[0, 0.66, -0.2]} rotation={[-0.1, 0, 0]} castShadow><boxGeometry args={[0.42, 0.52, 0.035]} /><M c="#27407a" /></mesh>
      {[-0.2, 0.2].map(x => <mesh key={x} position={[x, 0.2, 0.3]} rotation={[0.25, 0, 0]}><cylinderGeometry args={[0.012, 0.012, 0.36, 7]} /><M c="#aab1b6" m={0.8} r={0.3} /></mesh>)}
      <mesh position={[0, 0.05, 0.42]}><boxGeometry args={[0.36, 0.015, 0.14]} /><M c="#30343a" /></mesh>
    </group>
  );
}

const CLODS = 7;
/** Soil flying off a working hoe. */
export function Clods({ on }: { on: boolean }) {
  const ref = useRef<InstancedMesh>(null), o = useMemo(() => new Object3D(), []);
  useFrame(({ clock }) => {
    const m = ref.current; if (!m) return;
    m.visible = on && !reducedMotion(); if (!m.visible) return;
    for (let i = 0; i < CLODS; i++) {
      const k = (clock.elapsedTime * 0.83 + (i % 3) * 0.04) % 1, a = i * 0.9 - 2.6;
      o.position.set(Math.cos(a) * k * 0.4, Math.max(0.02, 0.08 + k * 1.15 - k * k * 1.9), 0.85 + Math.sin(a) * k * 0.3); o.rotation.set(i, k * 6, 0); o.scale.setScalar(0.022 + (i % 3) * 0.009); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, CLODS]} frustumCulled={false} visible={false}><dodecahedronGeometry args={[1, 0]} /><M c="#7a4a2c" r={1} /></instancedMesh>;
}

/** Steam, smoke or exhaust: soft puffs that rise, spread and fade. */
export function Puffs({ color = '#ffffff', size = 0.35, rise = 1.3, rate = 0.35, opacity = 0.16, n = 4, active, ...props }: ThreeElements['group'] & { color?: string; size?: number; rise?: number; rate?: number; opacity?: number; n?: number; active?: () => boolean }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.visible = active?.() ?? true;
    ref.current.children.forEach((c, i) => { const k = (clock.elapsedTime * rate + i / n) % 1; c.position.set(Math.sin(k * 5 + i) * 0.1 * rise, k * rise, Math.cos(k * 4 + i) * 0.05); c.scale.setScalar(size * (0.25 + k)); c.visible = k < 0.96; });
  });
  return <group {...props}><group ref={ref}>{Array.from({ length: n }, (_, i) => <mesh key={i}><sphereGeometry args={[0.5, 9, 7]} /><meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} /></mesh>)}</group></group>;
}

/** Tells whether the player is within `r` of a spot in the parent's space, without re-rendering. */
export function useNear(spot: readonly [number, number, number], r: number) {
  const near = useRef(false);
  useFrame(() => { near.current = isPlaying() && Math.hypot(player.pos.x - spot[0], player.pos.z - spot[2]) < r; });
  useEffect(() => () => { near.current = false; }, []);
  return near;
}
