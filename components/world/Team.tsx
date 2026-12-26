'use client';
import { Billboard } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Vector3, type Group } from 'three';
import { FARM_HANDS, crewByPost, farmHand, managerOf, type FarmHand } from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import { hatFor } from './Accessories';
import Text from './Label';
import { STATIONS, TROUGH_POS, plotPosition } from './layout';
import { Character, type CharacterAnim } from './models';
import { Clods, Puffs, Routine, heldTool, type Step, type Tool } from './People';
import { player, walkTo } from './playerState';

// The people on your payroll, as themselves: the same faces you hire in the Business section.

/** Shown over someone's head once the player is close enough to read it. */
export function NameTag({ name, role, y = 2.05, far = 4.6 }: { name: string; role: string; y?: number; far?: number }) {
  const ref = useRef<Group>(null), at = useMemo(() => new Vector3(), []);
  useFrame(() => { const g = ref.current; if (g?.parent) g.visible = g.parent.getWorldPosition(at).distanceTo(player.pos) < far; });
  return <group ref={ref} position={[0, y, 0]}><Billboard>
    <Text fontSize={0.2} color="#ffffff" outlineWidth={0.018} outlineColor="#17264a">{name}</Text>
    <Text position={[0, -0.19, 0]} fontSize={0.12} color="#e6ecf6" outlineWidth={0.013} outlineColor="#17264a">{role}</Text>
  </Billboard></group>;
}

const S = STATIONS.shed.pos, TROUGH: [number, number] = [TROUGH_POS[0], TROUGH_POS[2] + 0.95];
/** The processing round: wash, carry round the end of the shed, spread on the racks, feed the machines, sew sacks. */
function factoryRound(own: { mill: boolean; press: boolean; still: boolean }): Step[] {
  const corner: [number, number] = [8, -8.6], front: [number, number] = [8, -4.2];
  return [
    { to: TROUGH, face: Math.PI, do: 'stir', for: 7, tool: 'brush' },
    { to: [TROUGH[0] + 1.5, TROUGH[1]], face: Math.PI, do: 'stir', for: 5, tool: 'brush' },
    { to: corner, do: 'walk', for: 0, load: 'crate' }, { to: front, do: 'walk', for: 0, load: 'crate' },
    { to: [S[0] - 1.5, S[2] + 1.55], face: Math.PI, do: 'stir', for: 6, load: 'crate' },
    { to: [S[0] + 0.1, S[2] + 1.55], face: Math.PI, do: 'stir', for: 5 },
    ...(own.mill ? [{ to: [S[0] + 3.4, S[2] + 1.6], face: Math.PI, do: 'pump', for: 7, load: 'crate' } as Step] : []),
    ...(own.press ? [{ to: [S[0] + 2.75, S[2] + 1.9], face: Math.PI * 0.8, do: 'write', for: 4, tool: 'clipboard' } as Step] : []),
    ...(own.still ? [{ to: [S[0] - 4.4, S[2] + 0.75], face: Math.PI, do: 'stir', for: 6, tool: 'ladle' } as Step] : []),
    { to: [7.7, -3.9], face: Math.PI, do: 'hammer', for: 6, tool: 'hammer' },
    { to: front, do: 'walk', for: 0, load: 'sack' }, { to: corner, do: 'walk', for: 0, load: 'sack' },
    { to: [5.6, -9.2], face: Math.PI, do: 'pick-up', for: 3, load: 'sack' },
    { to: [6.6, -8.9], face: 0.4, do: 'stretch', for: 3 },
  ];
}

function FactoryHand({ who, index }: { who: FarmHand; index: number }) {
  const u = useGameStore(s => s.upgrades);
  const steps = useMemo(() => factoryRound({ mill: !!u.mill, press: !!u.oilPress, still: !!u.still }), [u.mill, u.oilPress, u.still]);
  return <Routine key={steps.length} variant={who.look.variant} tone={who.look.tone} head={hatFor(who.look)} steps={steps} from={index * 4} pace={1.7}><NameTag name={who.name} role="Factory" /></Routine>;
}

type Job = { anim: CharacterAnim; tool?: Tool; secs: number };
/** What a bed needs, so hands do the right thing to it. */
const jobFor = (status: string, moisture: number, n: number): Job =>
  status === 'ready' ? { anim: 'pick-up', secs: 5 } : status === 'growing' ? (moisture < 55 || n % 3 === 0 ? { anim: 'water', tool: 'can', secs: 4.5 } : { anim: 'interact-right', tool: 'hoe', secs: 5 }) : { anim: 'interact-right', tool: 'hoe', secs: 6 };

/** A field hand moves from bed to bed doing what each one needs, and answers when the harvest crew is called. */
function FieldHand({ who, index, team }: { who: FarmHand; index: number; team: number }) {
  const ref = useRef<Group>(null);
  const [now, setNow] = useState<{ anim: CharacterAnim; tool?: Tool; basket?: boolean }>({ anim: 'walk' });
  const st = useRef({ pos: new Vector3(-2 + index * 1.1, 0, -6), goal: new Vector3(-2 + index * 1.1, 0, -5.5), wait: 0.4 + index * 0.5, call: 0, queue: [] as number[], running: false, job: { anim: 'interact-right', secs: 4 } as Job, picked: false, delivering: false, n: index, greeted: 0, yaw: 0 });
  const d = useMemo(() => new Vector3(), []);
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.05), s = st.current, g = ref.current; if (!g) return;
    const { fx, plots: all, site } = useGameStore.getState();
    if (fx?.kind === 'crew' && fx.at !== s.call) { s.call = fx.at; s.wait = 0.01 + index * 0.12; s.delivering = false; s.queue = (fx.plots ?? []).filter((_, i) => i % team === index % team).slice(0, 4); }
    if (s.wait > 0) {
      s.wait -= dt;
      if (s.wait > 0) { if (s.greeted > 0) { s.greeted -= dt; const y = Math.atan2(player.pos.x - s.pos.x, player.pos.z - s.pos.z); s.yaw += Math.atan2(Math.sin(y - s.yaw), Math.cos(y - s.yaw)) * Math.min(1, dt * 7); g.rotation.y = s.yaw; } return; }
      s.n++;
      const plots = all.filter(p => p.compound === site), called = s.queue.length ? all[s.queue.shift()!] : null;
      s.running = !!called;
      if (s.picked && !called && !site && s.pos.z < 26) {
        // A full basket goes up on the head and over to the store.
        s.picked = false; s.delivering = true; s.goal.set(5.2 + (index % 3) * 0.5, 0, -8.9); s.job = { anim: 'pick-up', secs: 2 }; setNow({ anim: 'headload', basket: true });
      } else {
        const ripe = plots.filter(p => p.status === 'ready'), busy = plots.filter(p => p.status !== 'empty'), pool = ripe.length && index % 2 === 0 ? ripe : busy.length ? busy : plots;
        // On a big farm they take the closest of a few beds, not a walk from one end to the other.
        const away = (b: (typeof pool)[number]) => { const [bx, , bz] = plotPosition(b.x, b.z); return Math.hypot(bx - s.pos.x, bz - s.pos.z); };
        const p = called ?? Array.from({ length: pool.length > 60 ? 6 : 1 }, () => pool[Math.floor(Math.random() * pool.length)]).sort((a, b) => away(a) - away(b))[0]; if (!p) { s.wait = 2; return; }
        const [x, , z] = plotPosition(p.x, p.z);
        s.delivering = false; s.goal.set(x + (Math.random() - 0.5) * 1.4, 0, z + 0.95); s.job = called ? { anim: 'pick-up', secs: 1.3 } : jobFor(p.status, p.moisture, s.n); s.picked = p.status === 'ready' || !!called;
        setNow({ anim: s.running ? 'sprint' : 'walk', tool: s.job.tool });
      }
    } else {
      d.subVectors(s.goal, s.pos).setY(0);
      if (d.length() < 0.12) {
        s.wait = s.job.secs * (0.8 + Math.random() * 0.5);
        // Work facing the bed; say hello if the boss is standing right there.
        s.yaw = Math.PI; g.rotation.y = s.yaw;
        const hello = !s.running && Math.hypot(player.pos.x - s.pos.x, player.pos.z - s.pos.z) < 2.6 && Math.random() < 0.6;
        if (hello) { s.greeted = 2.2; s.wait = 2.2; setNow({ anim: s.job.tool ? 'wave-left' : 'wave', tool: s.job.tool }); }
        else setNow({ anim: s.job.anim, tool: s.job.tool });
      } else {
        d.normalize(); s.yaw = Math.atan2(d.x, d.z); s.pos.addScaledVector(d, (s.running ? 5.5 : s.delivering ? 1.7 : 2.1) * dt); g.rotation.y = s.yaw;
      }
    }
    g.position.set(s.pos.x, 0, s.pos.z); void clock;
  });
  const working = now.anim !== 'walk' && now.anim !== 'sprint' && now.anim !== 'wave-left', held = heldTool(now.tool, working);
  return (
    <group ref={ref}>
      <Character variant={who.look.variant} tone={who.look.tone} anim={now.anim} head={hatFor(who.look)} hold={held.hold} load={now.basket ? BASKET : undefined} />
      <Clods on={now.anim === 'interact-right'} />
      {now.anim === 'water' && <Sprinkle />}
      <NameTag name={who.name} role="Field crew" />
    </group>
  );
}
const BASKET = <group>
  <mesh position={[0, 0.06, 0]} castShadow><cylinderGeometry args={[0.22, 0.15, 0.16, 18]} /><meshStandardMaterial color="#b98a4a" roughness={1} /></mesh>
  {[0, 1, 2, 3, 4, 5, 6].map(i => <mesh key={i} position={[Math.sin(i * 2.4) * 0.11, 0.16 + (i % 3) * 0.02, Math.cos(i * 2.4) * 0.11]} rotation={[0.4, i * 1.3, 1.2]}><capsuleGeometry args={[0.034, 0.09, 3, 7]} /><meshStandardMaterial color={i % 2 ? '#dcb46a' : '#c99a50'} /></mesh>)}
</group>;

/** Water falling from the can's rose. */
function Sprinkle() {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => ref.current?.children.forEach((c, i) => { const k = (clock.elapsedTime * 1.9 + i / 8) % 1; c.position.set((i % 4 - 1.5) * 0.03 * (1 + k), 0.62 - k * k * 0.58, 0.78 + k * 0.16); }));
  return <group ref={ref}>{Array.from({ length: 8 }, (_, i) => <mesh key={i}><sphereGeometry args={[0.013, 5, 4]} /><meshStandardMaterial color="#a9dcf5" emissive="#5fb4e0" emissiveIntensity={0.4} /></mesh>)}</group>;
}

const SHOWN = 8;
/** Everyone on the payroll turns up as themselves, at the post they were given. */
export function Workers() {
  const crew = useGameStore(s => s.crew), hired = useGameStore(s => s.workers), away = useGameStore(s => !!s.site), wanted = useGameStore(s => s.automation.processingWorkers ?? 0);
  const sent = useGameStore(s => (s.fx?.kind === 'crew' ? s.fx.at : 0));
  // Someone always turns up when a harvest crew is called: day labourers make up the numbers, then go home.
  const [day, setDay] = useState(false);
  useEffect(() => { if (!sent) return; setDay(true); const t = setTimeout(() => setDay(false), 16_000); return () => clearTimeout(t); }, [sent]);
  const people = useMemo(() => {
    const names = crewByPost(crew ?? []).map(w => w.name), spare = FARM_HANDS.filter(p => !names.includes(p.name));
    const own = Array.from({ length: Math.min(SHOWN, hired) }, (_, i) => (names[i] ? farmHand(names[i]) : spare[i % spare.length]));
    const casual = day ? spare.slice(-3).slice(0, Math.max(0, 3 - own.length)) : [];
    return { own, casual };
  }, [crew, hired, day]);
  // At a bought compound there is no shed: everyone works the field.
  const inFactory = away ? 0 : Math.min(wanted, people.own.length), field = [...people.own.slice(inFactory), ...people.casual];
  return <>
    {people.own.slice(0, inFactory).map((p, i) => <FactoryHand key={p.name} who={p} index={i} />)}
    {field.map((p, i) => <FieldHand key={p.name} who={p} index={i} team={field.length} />)}
  </>;
}

const MANAGER_ROUND: Step[] = [
  { to: [-1.6, -10.3], face: 0, do: 'write', for: 6, tool: 'clipboard' },
  { to: [-4.6, -6], face: 0.5, do: 'point', for: 4, tool: 'clipboard' },
  { to: [-0.4, -5.6], face: 0, do: 'write', for: 7, tool: 'clipboard' },
  { to: [4.6, -5.7], face: 0.1, do: 'phone', for: 6, tool: 'phone' },
  { to: [7.7, -6.4], face: 1.5, do: 'write', for: 7, tool: 'clipboard' },
  { to: [3.4, -9.1], face: Math.PI, do: 'write', for: 5, tool: 'clipboard' },
  { to: [1.2, -8.4], face: 0.3, do: 'hips', for: 4 },
];
/** The farm manager on their rounds. Tap them to talk terms. */
export function FarmManager() {
  const m = useGameStore(s => managerOf(s));
  const ref = useRef<Group>(null), at = useMemo(() => new Vector3(), []);
  if (!m) return null;
  return (
    <group onClick={e => { e.stopPropagation(); ref.current?.getWorldPosition(at); walkTo(at.clone()); useGameStore.getState().openPanel('business', 'team'); }}
      onPointerOver={() => { document.body.style.cursor = 'pointer'; }} onPointerOut={() => { document.body.style.cursor = ''; }}>
      <Routine key={m.id} variant={m.look.variant} tone={m.look.tone} head={hatFor(m.look)} steps={MANAGER_ROUND} pace={1.55} chair={m.id === 'dele'}>
        <group ref={ref}><NameTag name={m.name} role="Farm manager" far={14} y={m.id === 'dele' ? 1.75 : 2.05} /></group>
      </Routine>
    </group>
  );
}

/** Smoke from the drying-yard fire and mill whenever factory hands are on. */
export function FactoryAir() {
  const on = useGameStore(s => !s.site && (s.automation.processingWorkers ?? 0) > 0 && s.workers > 0 && !!s.upgrades.mill);
  return on ? <Puffs position={[S[0] + 3.5, 1.35, S[2] + 0.6]} color="#e8cf8a" size={0.3} rise={0.9} rate={0.6} opacity={0.2} /> : null;
}
