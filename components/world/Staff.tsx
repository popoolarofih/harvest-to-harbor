'use client';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { hatFor } from './Accessories';
import { Character } from './models';
import { Puffs, Routine, type Step } from './People';

// Whoever works at, buys from or plays around the places you have built. Steps are in each building's own space.
const S = Math.PI, seat = <mesh position={[0, 0.2, 0]} castShadow><cylinderGeometry args={[0.2, 0.17, 0.4, 14]} /><meshStandardMaterial color="#8a6238" roughness={0.9} /></mesh>;

/** Someone sitting on a stool, chatting. */
export function Sitter({ variant, tone, at, face, head, size = 1 }: { variant: string; tone: number; at: [number, number]; face: number; head?: ReturnType<typeof hatFor>; size?: number }) {
  return <group position={[at[0], 0, at[1]]} rotation={[0, face, 0]}>{seat}<Character variant={variant} tone={tone} anim="chair" head={head} scale={size} position={[0, 0.02, 0]} /></group>;
}

const seller: Step[] = [{ to: [0, -0.35], face: 0, do: 'emote-yes', for: 6 }, { to: [-0.7, -0.3], face: 0.2, do: 'stir', for: 5 }, { to: [0.7, -0.35], face: -0.1, do: 'wave', for: 3 }, { to: [0.5, -0.5], face: 0, do: 'write', for: 4, tool: 'clipboard' }];
const buyer = (x: number, load: Step['load']): Step[] => [{ to: [x, 1.25], face: S, do: 'emote-yes', for: 7 }, { to: [x, 1.25], face: S, do: 'pick-up', for: 2 }, { to: [x * 3.4, 2.1], face: x, do: 'idle', for: 6, load }, { to: [x * 2.6, 1.7], face: 0.5, do: 'phone', for: 5, tool: 'phone' }];
export const StallPeople = () => <>
  <Routine variant="female-c" tone={2} head={hatFor({ hat: 'scarf', hatColor: '#b83a6b' })} steps={seller} pace={0.9} />
  <Routine variant="male-a" tone={3} steps={buyer(-0.6, 'fruit')} /><Routine variant="female-e" tone={1} head={hatFor({ hat: 'hijab', hatColor: '#2c6e8f' })} steps={buyer(0.7, 'basin')} from={2} />
</>;

export const KitchenPeople = () => <>
  <Routine variant="female-d" tone={3} head={hatFor({ hat: 'scarf', hatColor: '#e3b04b' })} pace={0.9} steps={[{ to: [0, 0.2], face: 0, do: 'stir', for: 8, tool: 'ladle' }, { to: [-0.85, 0.2], face: 0, do: 'stir', for: 6, tool: 'ladle' }, { to: [0.9, 0.1], face: 0.4, do: 'point', for: 3 }]} />
  <Routine variant="male-c" tone={2} head={hatFor({ hat: 'cap', hatColor: '#a02a5a' })} steps={[{ to: [1.1, 1.3], face: S, do: 'emote-yes', for: 3 }, { to: [1.9, 2.7], face: 0.6, do: 'pick-up', for: 2.5 }, { to: [-1.2, 2.5], face: 0, do: 'stir', for: 3, tool: 'brush' }]} />
  <Sitter variant="male-f" tone={1} at={[1.5, 3.5]} face={1.7} /><Sitter variant="female-b" tone={2} at={[2.7, 3.4]} face={-1.6} />
  <mesh position={[2.1, 0.55, 3.45]} castShadow><cylinderGeometry args={[0.36, 0.36, 0.05, 20]} /><meshStandardMaterial color="#9a6a3a" /></mesh><mesh position={[2.1, 0.27, 3.45]}><cylinderGeometry args={[0.05, 0.12, 0.54, 10]} /><meshStandardMaterial color="#6b4a2e" /></mesh>
  <Puffs position={[-0.8, 1.15, 0.7]} size={0.3} opacity={0.17} /><Puffs position={[0.8, 1.15, 0.7]} size={0.28} opacity={0.15} rate={0.3} />
</>;

export const WellPeople = () => <>
  <Routine variant="male-b" tone={4} pace={1.2} steps={[{ to: [1.02, 0], face: -S / 2, do: 'pump', for: 10 }, { to: [1.3, 0.8], face: 0.6, do: 'stretch', for: 3 }]} />
  <Routine variant="female-a" tone={1} steps={[{ to: [-0.6, 1.4], face: S, do: 'pick-up', for: 4 }, { to: [-1, 3.6], face: 0, do: 'idle', for: 1, load: 'basin' }, { to: [1.4, 6], face: 0, do: 'pick-up', for: 3, load: 'basin' }, { to: [0.6, 3.4], do: 'walk', for: 0 }]} />
  <Routine variant="female-f" tone={3} head={hatFor({ hat: 'hijab', hatColor: '#7a4a8f' })} from={1} steps={[{ to: [0.3, 1.6], face: S, do: 'emote-yes', for: 6 }, { to: [0.1, 1.4], face: S, do: 'pick-up', for: 3 }, { to: [-2.2, 2.4], face: 1, do: 'stretch', for: 3, load: 'basin' }]} />
</>;

/** Ball game in the yard, and a teacher keeping half an eye on it. */
export function SchoolPeople() {
  const ball = useRef<Group>(null);
  useFrame(({ clock }) => { const k = clock.elapsedTime * 0.55, leg = Math.floor(k) % 3, u = k % 1, p = [[-1.8, 3.6], [1.3, 3.3], [0.2, 5.4]], a = p[leg], b = p[(leg + 1) % 3]; ball.current?.position.set(a[0] + (b[0] - a[0]) * u, 0.13 + Math.abs(Math.sin(u * Math.PI * 2)) * 0.5 * (1 - u), a[1] + (b[1] - a[1]) * u); if (ball.current) ball.current.rotation.x += 0.12; });
  const kid = (i: number): Step[] => { const a = [[-2.2, 3.7], [1.7, 3.1], [0.2, 5.9]][i]; return [{ to: [a[0], a[1]], face: [1.6, -1.8, 3.1][i], do: 'cheer', for: 2.4 }, { to: [a[0] + 0.7, a[1] + 0.3], face: [1.4, -1.5, 3][i], do: 'idle', for: 1.6, run: true }, { to: [a[0] - 0.4, a[1] + 0.8], face: [1.8, -2, 2.8][i], do: 'wave', for: 1.8, run: true }]; };
  return <>
    {[0, 1, 2].map(i => <Routine key={i} variant={['female-a', 'male-c', 'female-f'][i]} tone={i + 1} size={0.68} pace={1.2} from={i} head={i === 2 ? KID_HIJAB : undefined} steps={kid(i)} />)}
    <group ref={ball}><mesh castShadow><icosahedronGeometry args={[0.13, 1]} /><meshStandardMaterial color="#f4f4ef" flatShading /></mesh></group>
    <Routine variant="female-d" tone={2} steps={[{ to: [-2.9, 2.6], face: 0.7, do: 'write', for: 7, tool: 'clipboard' }, { to: [-1.4, 2.5], face: 0.3, do: 'point', for: 3 }, { to: [2.8, 2.7], face: -0.6, do: 'hips', for: 5 }]} />
  </>;
}
const KID_HIJAB = hatFor({ hat: 'hijab', hatColor: '#ffffff' });

export const ClinicPeople = () => <>
  <Routine variant="female-b" tone={1} head={hatFor({ hat: 'hijab', hatColor: '#f4fbfa' })} steps={[{ to: [1.7, 2.7], face: 0.4, do: 'write', for: 7, tool: 'clipboard' }, { to: [-0.6, 3], face: -1.2, do: 'emote-yes', for: 6 }, { to: [0.4, 2.6], face: 0, do: 'phone', for: 5, tool: 'phone' }]} />
  <Sitter variant="male-f" tone={2} at={[-1.9, 3]} face={1.2} head={hatFor({ hat: 'fila', hatColor: '#27407a' })} />
</>;

export const Herder = () => <Routine variant="male-f" tone={1} head={hatFor({ hat: 'malafa' })} pace={1} steps={[{ to: [-3.9, 3], face: 2, do: 'cane', for: 8, tool: 'cane' }, { to: [-4, -1.5], face: 1.5, do: 'cane', for: 6, tool: 'cane' }, { to: [0, -4.2], face: 0, do: 'point', for: 4 }, { to: [-3.4, -2.6], face: 1, do: 'cane', for: 5, tool: 'cane' }]} />;
export const Goatherd = () => <Routine variant="female-e" tone={2} steps={[{ to: [2.6, 1.2], face: -2, do: 'pick-up', for: 4, tool: 'bucket' }, { to: [1.4, 2.6], face: S, do: 'stir', for: 6, tool: 'bucket' }, { to: [-2.2, 2.3], face: 2.4, do: 'hips', for: 5 }]} />;
export const Beekeeper = () => <Routine variant="male-e" tone={0} head={hatFor({ hat: 'brimTan' })} pace={0.8} steps={[{ to: [-0.9, 1.4], face: S, do: 'stir', for: 7, tool: 'brush' }, { to: [0.9, 1.4], face: S, do: 'write', for: 5, tool: 'clipboard' }, { to: [0, 1.4], face: S, do: 'pick-up', for: 5 }]} />;
export const PondKeeper = () => <Routine variant="male-d" tone={2} head={hatFor({ hat: 'brimGreen' })} steps={[{ to: [-2.3, 1.4], face: 2.1, do: 'water', for: 7, tool: 'net' }, { to: [0.3, 2.7], face: S, do: 'stir', for: 6, tool: 'bucket' }, { to: [2.4, 1.4], face: -2.1, do: 'write', for: 5, tool: 'clipboard' }, { to: [0.3, 2.7], face: S, do: 'hips', for: 3 }]} />;
export const HenKeeper = () => <Routine variant="female-b" tone={3} head={hatFor({ hat: 'scarf', hatColor: '#2f7d4f' })} steps={[{ to: [-0.5, 2.7], face: 0.3, do: 'stir', for: 7, tool: 'bucket' }, { to: [0.2, 1.7], face: S, do: 'pick-up', for: 5 }, { to: [1.7, 2.4], face: -1, do: 'sweep', for: 6, tool: 'broom' }]} />;
export const GuestPeople = () => <>
  <Routine variant="male-a" tone={1} head={hatFor({ hat: 'cap', hatColor: '#1f5f7a' })} steps={[{ to: [0.4, 2.7], face: 0, do: 'wave', for: 4 }, { to: [-1.8, 3], face: 0.4, do: 'sweep', for: 7, tool: 'broom' }, { to: [1.7, 3.2], face: 1, do: 'idle', for: 1, load: 'crate' }]} />
  <Routine variant="female-c" tone={0} from={1} steps={[{ to: [2.6, 3.6], face: 0.3, do: 'phone', for: 8, tool: 'phone' }, { to: [1.2, 4.4], face: 0.8, do: 'photo', for: 5, tool: 'camera' }, { to: [2.9, 4.6], face: 0, do: 'stretch', for: 3 }]} />
</>;
export const Gardener = () => <Routine variant="male-e" tone={3} head={hatFor({ hat: 'brimTan' })} steps={[{ to: [-3, 3.3], face: -1.8, do: 'water', for: 7, tool: 'can' }, { to: [3, 3.3], face: 1.8, do: 'water', for: 7, tool: 'can' }, { to: [1.8, 4.2], face: 0.4, do: 'sweep', for: 7, tool: 'broom' }]} />;

/** The village parliament: two elders arguing on the benches and one who has got up to make a point. */
export const Elders = () => <>
  {[0.7, 2.5].map((a, i) => <group key={a} position={[Math.cos(a) * 1.9, 0, Math.sin(a) * 1.9]} rotation={[0, [0.9, -0.6][i], 0]}><Character variant={['male-f', 'male-a'][i]} tone={i + 1} anim="chair" head={ELDER_HATS[i]} position={[0, -0.02, 0]} /></group>)}
  <Routine variant="male-b" tone={2} head={ELDER_HATS[2]} pace={0.9} steps={[{ to: [0.3, 3.3], face: S, do: 'emote-yes', for: 8, tool: 'cane' }, { to: [-0.6, 3.6], face: 2.6, do: 'cane', for: 6, tool: 'cane' }, { to: [0.9, 3.7], face: 3.4, do: 'point', for: 4 }]} />
</>;
const ELDER_HATS = [hatFor({ hat: 'fila', hatColor: '#a8472b' }), hatFor({ hat: 'fila', hatColor: '#2f4f8a' }), hatFor({ hat: 'fila', hatColor: '#d9c08a' })];

/** Hens scratching about in front of the house: a few steps, then peck, peck. */
const PLUMAGE = ['#f3ead6', '#b5651d', '#8a4a22', '#f3ead6', '#c98a4a'];
export function Hens({ count = 5 }: { count?: number }) {
  const ref = useRef<Group>(null);
  const birds = useMemo(() => Array.from({ length: count }, (_, i) => ({ x: Math.cos(i * 1.3) * 1.2, z: 1.9 + Math.sin(i * 2.2) * 0.8, a: i * 1.7, wait: i * 0.7, step: 0, n: i })), [count]);
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.05), t = clock.elapsedTime;
    ref.current?.children.forEach((g, i) => {
      const b = birds[i]; if (!b) return;
      if (b.step > 0) { b.step -= dt; b.x += Math.sin(b.a) * dt * 0.7; b.z += Math.cos(b.a) * dt * 0.7; if (b.step <= 0) b.wait = 1.2 + (Math.sin(b.n * 5) + 1) * 1.5; }
      else if ((b.wait -= dt) <= 0) { b.n += 1.3; b.step = 0.6 + Math.abs(Math.sin(b.n * 3)); b.a = Math.hypot(b.x, b.z - 2.1) > 1.7 ? Math.atan2(-b.x, 2.1 - b.z) : b.n * 4.1; }
      g.position.set(b.x, b.step > 0 ? Math.abs(Math.sin(t * 16 + i)) * 0.03 : 0, b.z); g.rotation.set(b.step > 0 ? 0 : Math.max(0, Math.sin(t * 5 + i * 2)) * 0.7, b.a, 0);
    });
  });
  return <group ref={ref}>{birds.map((_, i) => { const c = PLUMAGE[i % 5]; return <group key={i}>
    <mesh position={[0, 0.2, 0]} scale={[0.75, 0.8, 1.1]} castShadow><sphereGeometry args={[0.15, 12, 9]} /><meshStandardMaterial color={c} roughness={0.9} /></mesh>
    <mesh position={[0, 0.27, -0.16]} rotation={[-0.7, 0, 0]}><coneGeometry args={[0.07, 0.17, 7]} /><meshStandardMaterial color={c} /></mesh>
    <mesh position={[0, 0.35, 0.11]} castShadow><sphereGeometry args={[0.062, 10, 8]} /><meshStandardMaterial color={c} /></mesh>
    <mesh position={[0, 0.42, 0.1]} scale={[0.4, 1, 1]}><sphereGeometry args={[0.034, 6, 5]} /><meshStandardMaterial color="#c8281e" /></mesh><mesh position={[0, 0.345, 0.185]} rotation={[Math.PI / 2, 0, 0]}><coneGeometry args={[0.018, 0.06, 6]} /><meshStandardMaterial color="#e3a92a" /></mesh>
    {[-0.04, 0.04].map(x => <mesh key={x} position={[x, 0.05, 0]}><cylinderGeometry args={[0.008, 0.008, 0.12, 5]} /><meshStandardMaterial color="#d99a2a" /></mesh>)}
  </group>; })}</group>;
}

/** The green-white-green, moving in the wind. */
export function Flag({ position }: { position: [number, number, number] }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => ref.current?.children.forEach((c, i) => { const k = i / 11, w = Math.sin(clock.elapsedTime * 5 - i * 0.62) * 0.13 * k; c.position.set(i * 0.1, -k * 0.06, w); c.rotation.y = -Math.cos(clock.elapsedTime * 5 - i * 0.62) * 0.55 * k; }));
  return <group position={position}><group ref={ref}>{Array.from({ length: 12 }, (_, i) => <mesh key={i} castShadow><boxGeometry args={[0.108, 0.68, 0.015]} /><meshStandardMaterial color={i < 4 || i > 7 ? '#0f7a45' : '#ffffff'} /></mesh>)}</group></group>;
}

const PORT = hatFor({ hat: 'hardhat', hatColor: '#e8e4d8' }), PORT2 = hatFor({ hat: 'hardhat', hatColor: '#e8a51e' });
/** Stevedores, a tally clerk and a signaller keep the quay moving. */
export const PortPeople = () => <>
  <Routine variant="male-c" tone={1} head={PORT} pace={1.6} steps={[{ to: [3.2, -3.7], face: S, do: 'pick-up', for: 3 }, { to: [-3.4, -4.4], do: 'walk', for: 0, load: 'sack' }, { to: [-6, 8.6], face: 0, do: 'pick-up', for: 3, load: 'sack' }, { to: [-4.6, 6.8], face: 1.4, do: 'stretch', for: 3 }]} />
  <Routine variant="male-a" tone={3} head={PORT} pace={1.5} from={2} steps={[{ to: [10.5, 3.4], face: S, do: 'pick-up', for: 3 }, { to: [8.4, -1], do: 'walk', for: 0, load: 'sack' }, { to: [3.8, -3.7], face: S, do: 'pick-up', for: 3, load: 'sack' }, { to: [7.6, 0.6], face: 0.6, do: 'hips', for: 3 }]} />
  <Routine variant="female-d" tone={2} head={PORT2} steps={[{ to: [8.8, -4.9], face: 2.6, do: 'write', for: 7, tool: 'clipboard' }, { to: [5.2, -4.6], face: -1.6, do: 'write', for: 6, tool: 'clipboard' }, { to: [7, -5.4], face: 3, do: 'phone', for: 5, tool: 'phone' }]} />
  <Routine variant="male-b" tone={4} head={PORT2} pace={1} steps={[{ to: [-9.4, -1.6], face: -1.8, do: 'wave', for: 6, tool: 'baton' }, { to: [-8.6, 0.4], face: -1.6, do: 'point', for: 5, tool: 'baton' }]} />
  <Routine variant="female-e" tone={1} head={PORT} from={1} steps={[{ to: [-7.2, 11], face: S, do: 'hammer', for: 7, tool: 'hammer' }, { to: [-4.7, 10.4], face: -2, do: 'sweep', for: 7, tool: 'broom' }]} />
</>;

const VENTURE_JOBS = {
  pumps: [[{ to: [-0.4, 3], face: 2.4, do: 'pump', for: 8 }, { to: [1.4, 3.2], face: S, do: 'emote-yes', for: 3 }], [{ to: [3.2, 4.2], face: 0.6, do: 'wave', for: 5 }, { to: [1.2, 4.3], face: 0, do: 'phone', for: 5, tool: 'phone' }]],
  factory: [[{ to: [-1.6, 3.2], face: 0.3, do: 'write', for: 6, tool: 'clipboard' }, { to: [0.8, 3.3], face: S, do: 'point', for: 3 }], [{ to: [1, 4.3], face: S, do: 'pick-up', for: 3 }, { to: [-3, 4.4], face: 0, do: 'pick-up', for: 3, load: 'sack' }]],
  shops: [[{ to: [-3, 3.4], face: S, do: 'emote-yes', for: 5 }, { to: [1, 3.6], face: S, do: 'point', for: 4 }], [{ to: [3, 3.3], face: 0, do: 'wave', for: 5 }, { to: [2, 4.4], face: 0.8, do: 'photo', for: 5, tool: 'camera' }], [{ to: [0, 4.6], face: 0, do: 'phone', for: 6, tool: 'phone' }, { to: [-2, 4.8], face: 1, do: 'idle', for: 3, load: 'fruit' }]],
  lobby: [[{ to: [0.9, 4.4], face: 0, do: 'wave', for: 5 }, { to: [-0.8, 4.4], face: 0.4, do: 'hips', for: 5 }], [{ to: [-2.4, 4.6], face: 0.4, do: 'photo', for: 5, tool: 'camera' }, { to: [2.6, 4.7], face: 0, do: 'phone', for: 6, tool: 'phone' }]],
  students: [[{ to: [-4.8, 5.4], face: S, do: 'write', for: 7, tool: 'clipboard' }, { to: [-3.6, 5.6], face: S, do: 'pick-up', for: 4 }], [{ to: [4.8, 5.4], face: S, do: 'water', for: 6, tool: 'can' }, { to: [3, 5.7], face: 0, do: 'stretch', for: 3 }], [{ to: [0.6, 5], face: 0, do: 'point', for: 5 }, { to: [-1, 4.6], face: 0.5, do: 'emote-yes', for: 5 }]],
  match: [[{ to: [-3, 1], face: 1.4, do: 'cheer', for: 1.5, run: true }, { to: [2, -1.6], face: 1.4, do: 'idle', for: 0.8, run: true }, { to: [4, 1.4], face: 2, do: 'cheer', for: 2, run: true }], [{ to: [3, -0.6], face: -1.4, do: 'idle', for: 1, run: true }, { to: [-2.4, 2], face: -1.4, do: 'cheer', for: 1.6, run: true }], [{ to: [0, 0.8], face: 0, do: 'point', for: 3, run: true }, { to: [-4, -2], face: 1, do: 'idle', for: 1, run: true }], [{ to: [1, 2.4], face: 1, do: 'idle', for: 1.2, run: true }, { to: [-1, -2.2], face: 0, do: 'cheer', for: 2, run: true }]],
} satisfies Record<string, Step[][]>;
/** Staff and customers at a big venture. */
export const VenturePeople = ({ jobs }: { jobs: keyof typeof VENTURE_JOBS }) => <>{(VENTURE_JOBS[jobs] as Step[][]).map((steps, i) => <Routine key={i} variant={['male-c', 'female-d', 'male-a', 'female-b'][i]} tone={(i + 1) % 5} from={i % 2} pace={jobs === 'match' ? 1.7 : 1} steps={steps} />)}</>;
