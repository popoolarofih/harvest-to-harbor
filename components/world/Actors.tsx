'use client';
import { Billboard } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Object3D, Vector3, type Group, type InstancedMesh, type PerspectiveCamera } from 'three';
import { PEOPLE, chattedToday, currentMission, isNpc, lookById, person, sagaPerson, type PersonId } from '../../game/simulation';
import { useGameStore, type StationId, type Target } from '../../stores/gameStore';
import { isPlaying, reducedMotion, screenTurn } from '../../stores/session';
import { Okada } from './Buildings';
import { BODY_RADIUS, SPRINT_SPEED, WALK_SPEED, currentBounds, currentSolids, currentSouth, resolveCollisions, rideSpeed, routeTo } from './ground';
import { HEADGEAR, lookHat } from './Accessories';
import { Decorations, Host, NameStar } from './Looks';
import { CompanyTruck, FarmTruck, Vehicle, WorkingTractor } from './Fleet';
import { Routine, heldTool, useNear, type Step, type Tool } from './People';
import { Family, VisitingInvestor } from './Family';
import { FactoryAir, FarmManager, Workers } from './Team';
import { PLOT_RADIUS, RACE_CHECKPOINTS, STATIONS, TANK_POS, mapFrame, plotPosition, personPlace, personSpot, targetPosition, targetRadius } from './layout';
import Text from './Label';
import { DripDroplets, Egrets, HaulageLorry, Poultry, Porter, WashTroughs } from './Life';
import { Character, type CharacterAnim } from './models';
import { player, rotateBy, rotateStep, setCameraMode, tiltBy, toggleCameraMode, view, walkTo, zoomBy } from './playerState';
import { clearLine } from './path';
import { cancelRace, tickRace, useRace } from './race';
import Pieces from './Pieces';

/** What the camera circles behind the title screen: roughly the middle of the farm. */
const TITLE_CENTER = new Vector3(2, 0, -5);
const KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'] };
const ACTION_ANIM: Partial<Record<string, CharacterAnim>> = { harvest: 'pick-up', plant: 'pick-up', prepare: 'interact-right', water: 'water', fertilize: 'stir', treat: 'water', inspect: 'pick-up', pump: 'pump' };
const ACTION_TOOL: Partial<Record<CharacterAnim, Tool>> = { 'interact-right': 'hoe', water: 'can' };
/** Radians of camera turn per pixel of right/middle-mouse drag. */
const DRAG_ROTATE = 0.008, DRAG_TILT = 0.005;
/** A two-finger gesture only starts turning the camera after this much twist, so a plain pinch doesn't wobble it. */
const TWIST_DEADZONE = 0.12;

const userDy = (dx: number, dy: number) => { const turn = screenTurn(); return turn === 90 ? -dx : turn === -90 ? dx : dy; };
/** Horizontal drag distance as the player sees it, even when the whole game is turned sideways by the orientation setting. */
function userDx(dx: number, dy: number) {
  const turn = screenTurn();
  return turn === 90 ? dy : turn === -90 ? -dy : dx;
}

function nearestTarget(pos: Vector3): Target | null {
  const { plots, site, place } = useGameStore.getState();
  const targets: Target[] = [
    // Stations and characters only exist on the home farm and at the port.
    ...(site ? [] : (Object.keys(STATIONS) as StationId[]).filter(id => (STATIONS[id].place ?? 'farm') === place).map(id => ({ kind: 'station', id }) as Target)),
    ...(site ? [] : PEOPLE.filter(id => personPlace(id) === place).map(id => ({ kind: 'npc', id }) as Target)),
  ];
  let best: Target | null = null, bestD = Infinity;
  // Every frame, over what may be hundreds of beds: plain sums, nothing allocated until one is in reach.
  if (place !== 'port') for (const p of plots) {
    if (p.compound !== site) continue;
    const [x, , z] = plotPosition(p.x, p.z), d = Math.hypot(x - pos.x, z - pos.z) / PLOT_RADIUS;
    if (d < 1 && d < bestD) { best = { kind: 'plot', id: p.id }; bestD = d; }
  }
  for (const t of targets) {
    let d = targetPosition(t, plots).distanceTo(pos) / targetRadius(t);
    if (d >= 1) continue;
    // Whoever the current mission sends you to wins over a doorway or bed that happens to be nearer.
    if (t.kind === 'npc' && ((isNpc(t.id) && currentMission(useGameStore.getState())?.npc === t.id) || sagaPerson(useGameStore.getState()) === t.id)) d *= 0.3;
    if (d < bestD) { best = t; bestD = d; }
  }
  return best;
}

export function Player() {
  const ref = useRef<Group>(null);
  const keys = useRef(new Set<string>());
  const animRef = useRef<CharacterAnim>('idle');
  const [anim, setAnim] = useState<CharacterAnim>('idle');
  const { camera, gl } = useThree();
  const fx = useGameStore(s => s.fx);

  useEffect(() => { if (fx && ACTION_ANIM[fx.kind]) player.busy = 1.6; }, [fx]);
  // Travelling to another farm puts the farmer at its gate path, facing the field.
  const site = useGameStore(s => s.site), place = useGameStore(s => s.place), riding = useGameStore(s => s.riding);
  const firstSite = useRef(true), lastPlace = useRef(place);
  useEffect(() => {
    if (firstSite.current) { firstSite.current = false; return; }
    cancelRace();
    // The bus stops at the junction and on the quay; between farms the farmer arrives in the yard.
    if (place === 'port') { player.pos.set(-13.5, 0, 7.4); player.heading = Math.PI * 0.75; view.yaw = view.yawNow = 0; view.pitch = 0.42; }
    else if (lastPlace.current === 'port') { player.pos.set(-13.6, 0, 3.4); player.heading = Math.PI / 2; view.pitch = 0.7; }
    else { player.pos.set(0, 0, -7.5); player.heading = 0; }
    lastPlace.current = place;
    player.goal = null; player.goalTarget = null; player.speed = 0;
    setCameraMode('follow');
  }, [site, place]);
  // Arriving at a friend's farm, and coming home again, both start in the yard.
  const host = useGameStore(s => s.visiting?.friend.uid), wasHost = useRef(host);
  useEffect(() => {
    if (wasHost.current === host) return;
    wasHost.current = host;
    cancelRace();
    player.pos.set(-0.4, 0, -6.6); player.heading = -Math.PI / 2; player.goal = null; player.goalTarget = null; player.speed = 0;
    setCameraMode('follow');
  }, [host]);

  useEffect(() => {
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    const down = (e: KeyboardEvent) => {
      // Menus and the story intro own the keyboard until the game is being played.
      if (typing(e) || !isPlaying()) return;
      keys.current.add(e.code);
      const s = useGameStore.getState();
      if (e.code === 'KeyE' || e.code === 'Enter') { if (s.nearby) s.interact(s.nearby); }
      if (e.code === 'Escape') {
        cancelRace();
        if (view.mode !== 'follow') setCameraMode('follow');
        s.closeOverlays();
      }
      if (e.code === 'Equal' || e.code === 'NumpadAdd') zoomBy(1 / 1.15);
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoomBy(1.15);
      const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
      if (plain && e.code === 'KeyC') toggleCameraMode();
      if (plain && e.code === 'KeyF' && !e.repeat && useRace.getState().phase === 'idle') s.toggleRide();
      if (plain && e.code === 'KeyQ') rotateStep(-1);
      if (plain && e.code === 'KeyR') rotateStep(1);
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur = () => keys.current.clear();
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!isPlaying()) return;
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      // Trackpad pinch arrives as ctrl+wheel with small deltas.
      zoomBy(Math.exp(dy * (e.ctrlKey ? 0.01 : 0.0012)));
    };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    const el = gl.domElement;
    el.addEventListener('wheel', wheel, { passive: false });

    // Right- or middle-button drag turns the camera. Left clicks stay free for walking and using things.
    let drag: { id: number; x: number; y: number } | null = null;
    // On the map, one finger or the left button slides the world about.
    let pan: { id: number; x: number; y: number } | null = null;
    const contextMenu = (e: Event) => e.preventDefault();

    // Two fingers: pinch to zoom, twist to turn.
    const touches = new Map<number, { x: number; y: number }>();
    let pinchDist = 0, midY = 0, twistAngle = 0, twistAcc = 0, twisting = false;
    const pair = () => { const [a, b] = [...touches.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x), y: userDy(a.x + b.x, a.y + b.y) / 2 }; };
    const pDown = (e: PointerEvent) => {
      if (view.mode === 'map' && isPlaying() && e.button === 0 && !pan) pan = { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (e.pointerType === 'mouse' && (e.button === 1 || e.button === 2)) {
        e.preventDefault();
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
        el.setPointerCapture?.(e.pointerId);
        return;
      }
      if (e.pointerType !== 'touch') return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        pan = null;
        const p = pair();
        pinchDist = p.d; midY = p.y; twistAngle = p.angle; twistAcc = 0; twisting = false;
        player.goal = null; player.goalTarget = null;
      }
    };
    const pMove = (e: PointerEvent) => {
      if (pan && e.pointerId === pan.id && view.mode === 'map') {
        const dx = userDx(e.clientX - pan.x, e.clientY - pan.y) * view.mapUnits, dy = (userDy(e.clientX - pan.x, e.clientY - pan.y) * view.mapUnits) / Math.sin(view.pitchNow);
        const sin = Math.sin(view.yawNow), cos = Math.cos(view.yawNow);
        view.mapFocus.x -= dx * cos + dy * sin; view.mapFocus.z -= dy * cos - dx * sin;
        pan.x = e.clientX; pan.y = e.clientY;
      }
      if (drag && e.pointerId === drag.id) {
        if (isPlaying()) { rotateBy(userDx(e.clientX - drag.x, e.clientY - drag.y) * DRAG_ROTATE); tiltBy(userDy(e.clientX - drag.x, e.clientY - drag.y) * DRAG_TILT); }
        drag.x = e.clientX; drag.y = e.clientY;
        return;
      }
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size !== 2 || !isPlaying()) return;
      const { d, angle, y } = pair();
      // Two fingers sliding up or down together tilt the camera.
      tiltBy((y - midY) * DRAG_TILT * 0.6); midY = y;
      if (pinchDist > 0 && d > 0) zoomBy(pinchDist / d);
      pinchDist = d;
      // Fingers turning clockwise on screen turn the world clockwise with them, like a map.
      const turn = Math.atan2(Math.sin(angle - twistAngle), Math.cos(angle - twistAngle));
      twistAngle = angle;
      if (twisting) rotateBy(turn);
      else if (Math.abs(twistAcc += turn) > TWIST_DEADZONE) { twisting = true; rotateBy(twistAcc); }
      view.ignoreTapsUntil = performance.now() + 400;
    };
    const pUp = (e: PointerEvent) => {
      if (pan && e.pointerId === pan.id) pan = null;
      if (drag && e.pointerId === drag.id) { drag = null; return; }
      if (!touches.delete(e.pointerId)) return;
      if (touches.size < 2) { pinchDist = 0; twisting = false; twistAcc = 0; }
      if (touches.size > 0) view.ignoreTapsUntil = performance.now() + 400;
    };
    // iOS Safari fires its own gesture events; stop them from zooming the page.
    const gesture = (e: Event) => e.preventDefault();
    el.addEventListener('pointerdown', pDown); el.addEventListener('pointermove', pMove);
    el.addEventListener('pointerup', pUp); el.addEventListener('pointercancel', pUp);
    el.addEventListener('gesturestart', gesture); el.addEventListener('gesturechange', gesture);
    el.addEventListener('contextmenu', contextMenu);
    return () => {
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('pointerdown', pDown); el.removeEventListener('pointermove', pMove);
      el.removeEventListener('pointerup', pUp); el.removeEventListener('pointercancel', pUp);
      el.removeEventListener('gesturestart', gesture); el.removeEventListener('gesturechange', gesture);
      el.removeEventListener('contextmenu', contextMenu);
    };
  }, [gl]);

  const speedZoom = useRef(1);
  /** Where the feet go next on the way to player.goal. */
  const route = useRef({ goal: null as Vector3 | null, path: [] as [number, number][], stuck: 0 });
  const swoop = useRef(0), gaze = useMemo(() => new Vector3(), []);
  const camGoal = useMemo(() => new Vector3(), []), look = useMemo(() => new Vector3(), []), vel = useMemo(() => new Vector3(), []);
  useFrame(({ size, clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    if (!isPlaying()) {
      // Title screen: a slow orbit of the farm. Play resumes by easing back to the follow camera.
      keys.current.clear();
      const a = reducedMotion() ? 0.45 : 0.45 + clock.elapsedTime * 0.04;
      camera.position.set(TITLE_CENTER.x + Math.sin(a) * 19, 7.5, TITLE_CENTER.z + Math.cos(a) * 19);
      camera.lookAt(TITLE_CENTER.x, 2.2, TITLE_CENTER.z);
      if (ref.current) { ref.current.position.copy(player.pos); ref.current.rotation.y = player.heading; }
      return;
    }
    const map = view.mode === 'map', inspect = view.mode !== 'follow';
    const k = keys.current, held = (codes: string[]) => codes.some(c => k.has(c));
    // Ease the camera heading toward where the player turned it.
    view.yawNow = reducedMotion() ? view.yaw : view.yawNow + (view.yaw - view.yawNow) * (1 - Math.exp(-dt * 9));
    if (Math.abs(view.yaw - view.yawNow) < 1e-4) view.yawNow = view.yaw;
    const sinY = Math.sin(view.yawNow), cosY = Math.cos(view.yawNow);

    // Keys are read as screen directions (up = away from the camera), then turned into world directions.
    const ix = (held(KEYS.right) ? 1 : 0) - (held(KEYS.left) ? 1 : 0), iz = (held(KEYS.down) ? 1 : 0) - (held(KEYS.up) ? 1 : 0);
    const sprint = k.has('ShiftLeft') || k.has('ShiftRight');

    const canMove = tickRace(dt);
    if (inspect) {
      if (ix !== 0 || iz !== 0) {
        const panSpeed = (sprint ? 16 : 9) * (map ? 3 * view.mapZoom : 1) * dt, at = map ? view.mapFocus : view.inspectFocus, edge = currentBounds();
        at.x = Math.max(edge.minX, Math.min(edge.maxX, at.x + (ix * cosY + iz * sinY) * panSpeed));
        at.z = Math.max(edge.minZ, Math.min(edge.maxZ, at.z + (iz * cosY - ix * sinY) * panSpeed));
      }
    } else {
      vel.set(ix * cosY + iz * sinY, 0, iz * cosY - ix * sinY);
      if (vel.lengthSq() > 0) { player.goal = null; player.goalTarget = null; player.busy = 0; }
      else if (player.goal) {
        vel.subVectors(player.goal, player.pos).setY(0);
        const stop = player.goalTarget ? targetRadius(player.goalTarget) * 0.55 : riding ? 1 : 0.12, far = vel.length(), r = route.current;
        if (r.goal !== player.goal) { r.goal = player.goal; r.path = routeTo(player.goal.x, player.goal.z); r.stuck = 0; }
        while (r.path.length > 1 && (Math.hypot(r.path[0][0] - player.pos.x, r.path[0][1] - player.pos.z) < (riding ? 1.4 : 0.25)
          || (riding && clearLine([player.pos.x, player.pos.z], r.path[1], currentSolids(), BODY_RADIUS + 0.1)))) r.path.shift();
        const [wx, wz] = r.path[0] ?? [player.goal.x, player.goal.z];
        const ended = r.path.length <= 1 && Math.hypot(wx - player.pos.x, wz - player.pos.z) < (riding ? 1 : 0.15);
        if (far <= stop || ended || r.stuck > 1) {
          const t = player.goalTarget;
          player.goal = null; player.goalTarget = null; vel.set(0, 0, 0);
          if (t && far <= targetRadius(t)) useGameStore.getState().interact(t);
        } else vel.set(wx - player.pos.x, 0, wz - player.pos.z);
      }
      if (player.busy > 0) player.busy -= dt;
      const moving = canMove && vel.lengthSq() > 0;
      if (moving) {
        const target = Math.atan2(vel.x, vel.z);
        let diff = target - player.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        if (riding) {
          // A bike turns in arcs, slows into tight corners and needs a moment to reach full speed.
          const brake = player.goal ? Math.min(1, 0.2 + vel.length() / 7) : 1;
          const want = rideSpeed() * brake * Math.max(0.3, Math.cos(diff));
          player.speed += Math.sign(want - player.speed) * Math.min(Math.abs(want - player.speed), (want > player.speed ? 13 : 26) * dt);
          player.heading += diff * Math.min(1, dt * 7);
          vel.set(Math.sin(player.heading), 0, Math.cos(player.heading)).multiplyScalar(player.speed * dt);
        } else {
          player.speed = sprint ? SPRINT_SPEED : WALK_SPEED;
          player.heading += diff * Math.min(1, dt * 12);
          vel.normalize().multiplyScalar(player.speed * dt);
        }
      } else if (riding && player.speed > 0.1 && canMove) {
        player.speed = Math.max(0, player.speed - 18 * dt);
        vel.set(Math.sin(player.heading), 0, Math.cos(player.heading)).multiplyScalar(player.speed * dt);
      } else { player.speed = 0; vel.set(0, 0, 0); }
      if (vel.lengthSq() > 0) {
        const fx = player.pos.x, fz = player.pos.z, step = vel.length();
        player.pos.add(vel);
        resolveCollisions(player.pos);
        const blocked = Math.hypot(player.pos.x - fx, player.pos.z - fz) < step * 0.4;
        route.current.stuck = blocked ? route.current.stuck + dt : 0;
        // Bumping into something takes the speed off.
        if (riding && blocked) player.speed = Math.min(player.speed, 2.5);
      }
      const next: CharacterAnim = riding ? 'sit' : moving ? (sprint ? 'sprint' : 'walk') : player.busy > 0 ? ACTION_ANIM[useGameStore.getState().fx?.kind ?? ''] ?? 'interact-right' : 'idle';
      if (next !== animRef.current) { animRef.current = next; setAnim(next); }
    }
    if (ref.current) { ref.current.position.copy(player.pos); ref.current.rotation.y = player.heading; }

    const s = useGameStore.getState();
    s.setNearby(inspect ? null : nearestTarget(player.pos));
    if (!inspect) {
      // Riding off closes whatever card was open.
      if (s.selectedPlot !== null && targetPosition({ kind: 'plot', id: s.selectedPlot }, s.plots).distanceTo(player.pos) > 3.2) s.select(null);
      if (s.talkingTo && targetPosition({ kind: 'npc', id: s.talkingTo }, s.plots).distanceTo(player.pos) > 3.2) s.select(null);
      if (s.tankOpen && targetPosition({ kind: 'station', id: 'tank' }, s.plots).distanceTo(player.pos) > 3.5) s.select(null);
    }

    // Tall, narrow (portrait phone) screens see less of the farm side to side, so pull back a little.
    const fit = Math.min(1.45, Math.max(1, Math.sqrt(size.height / Math.max(1, size.width))));
    // Ease back a little at speed on the okada so the road ahead is visible.
    speedZoom.current += ((riding && !inspect ? 1 + player.speed * 0.022 : 1) - speedZoom.current) * Math.min(1, dt * 2);
    view.pitchNow += (view.pitch - view.pitchNow) * (reducedMotion() ? 1 : 1 - Math.exp(-dt * 9));
    let dist = 15.2 * view.zoom * fit * speedZoom.current;
    if (map) {
      // Far enough back to see the whole place; on a tall phone, most of it, with the rest a swipe away.
      const [cx, cz, w, d] = mapFrame(s.place === 'port' ? 'port' : s.site ? 'farm' : 'world', currentSouth()), half = Math.tan((camera as PerspectiveCamera).fov * Math.PI / 360);
      const deep = (d * Math.sin(view.pitchNow)) / (2 * half), wide = w / (2 * half * (size.width / Math.max(1, size.height)));
      dist = Math.min(150, Math.min(Math.max(deep, wide), deep * 1.6) * 1.12) * view.mapZoom;
      view.mapUnits = (2 * dist * half) / size.height;
      view.mapFocus.x = Math.max(cx - w / 2, Math.min(cx + w / 2, view.mapFocus.x)); view.mapFocus.z = Math.max(cz - d / 2, Math.min(cz + d / 2, view.mapFocus.z));
    }
    const flat = Math.cos(view.pitchNow) * dist;
    const focus = map ? view.mapFocus : inspect ? view.inspectFocus : player.pos;
    camGoal.set(focus.x + sinY * flat, 0.8 + Math.sin(view.pitchNow) * dist, focus.z + cosY * flat);
    camera.position.lerp(camGoal, 1 - Math.exp(-dt * (map ? 5 : inspect ? 6 : riding ? 7 : 4)));
    // Ease what the camera looks at too, so opening and closing the map swoops instead of snapping round.
    look.set(focus.x, 0.8, focus.z);
    gaze.lerp(look, map || swoop.current > 0 ? 1 - Math.exp(-dt * 7) : 1);
    swoop.current = map ? 1 : swoop.current - dt;
    camera.lookAt(gaze);
  });

  const profile = useGameStore(s => s.visiting?.me.profile ?? s.profile);
  const hat = useGameStore(s => (s.visiting?.me ?? s.shop).hat), paint = useGameStore(s => (s.visiting?.me ?? s.shop).ride), tag = useGameStore(s => (s.visiting?.me ?? s.shop).tag);
  return (
    <group ref={ref}>
      {riding && <Okada color={lookById(paint)?.color ?? '#0f7a45'} speed={() => player.speed} />}
      <Character variant={profile.avatar} tone={profile.skinTone} head={lookHat(hat)} anim={anim} hold={heldTool(ACTION_TOOL[anim], true).hold} position={riding ? [0, 0.35, -0.2] : [0, 0, 0]} />
      <DustTrail />
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.45, 20]} /><meshBasicMaterial color="#b4e16e" transparent opacity={0.35} /></mesh>
      <Billboard position={[0, 2.05, 0]}>
        <Text fontSize={0.22} color={lookById(tag)?.color ?? '#fff6dc'} outlineWidth={0.02} outlineColor="#1a120b">{profile.farmerName}</Text>
        {tag && <NameStar color={lookById(tag)?.color ?? '#ffd25a'} />}
      </Billboard>
    </group>
  );
}

const PUFFS = 14;
/** Dust kicked up behind running feet and the okada's back wheel. */
function DustTrail() {
  const mesh = useRef<InstancedMesh>(null), dummy = useMemo(() => new Object3D(), []);
  useFrame(({ clock }) => {
    const m = mesh.current; if (!m) return;
    m.visible = player.speed > 6 && !reducedMotion();
    if (!m.visible) return;
    for (let i = 0; i < PUFFS; i++) {
      const k = (clock.elapsedTime * 1.6 + i / PUFFS) % 1;
      dummy.position.set(Math.sin(i * 5) * 0.25 * (1 + k), 0.1 + k * 0.5, -0.5 - k * player.speed * 0.28);
      dummy.scale.setScalar((0.08 + k * 0.32) * (1 - k)); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[undefined, undefined, PUFFS]} frustumCulled={false} visible={false}><sphereGeometry args={[1, 7, 6]} /><meshBasicMaterial color="#c79268" transparent opacity={0.4} depthWrite={false} /></instancedMesh>;
}

function Npc({ id }: { id: PersonId }) {
  const spot = personSpot(id), who = person(id);
  const talking = useGameStore(s => s.talkingTo === id);
  const hasMission = useGameStore(s => (isNpc(id) && currentMission(s)?.npc === id) || sagaPerson(s) === id);
  const wantsChat = useGameStore(s => !chattedToday(s, id));
  const marker = useRef<Group>(null), tag = useRef<Group>(null);
  const home = useMemo(() => new Vector3(...spot.pos), [spot]);
  // They come back to where you meet them as you walk up, and get on with their day when you leave.
  const attending = useNear(spot.pos, 4.2);
  useFrame(({ clock }) => {
    if (marker.current) marker.current.position.y = 2.75 + Math.sin(clock.elapsedTime * 3.3) * 0.08;
    // Name tags only for people close by, so the junction doesn't turn into a wall of text.
    if (tag.current) tag.current.visible = player.pos.distanceTo(home) < 13;
  });
  return (
    <group position={spot.pos} onClick={e => { e.stopPropagation(); walkTo(home, { kind: 'npc', id }); }}>
      <Routine variant={spot.variant} tone={spot.tone} head={HEADGEAR[id]} steps={ROUNDS[id]} attending={attending} talking={talking} greets={false} pace={1.1}>
        <group ref={tag}><Billboard position={[0, 2.1, 0]}>
          <Text fontSize={0.26} color="#ffffff" outlineWidth={0.02} outlineColor="#17264a">{who.name}</Text>
          <Text position={[0, -0.24, 0]} fontSize={0.14} color="#e6ecf6" outlineWidth={0.015} outlineColor="#17264a">{who.role}</Text>
        </Billboard></group>
        {/* Gold marker over whoever is giving the current campaign mission; a small bubble when someone wants a chat. */}
        {(hasMission || wantsChat) && <group ref={marker} position={[0, 2.75, 0]}><Billboard><Text fontSize={hasMission ? 0.55 : 0.36} color={hasMission ? '#ffd25a' : '#ffffff'} outlineWidth={0.03} outlineColor={hasMission ? '#3a2a00' : '#27407a'}>{hasMission ? '!' : '...'}</Text></Billboard></group>}
      </Routine>
    </group>
  );
}

/** How each of them fills the day, a step or two either side of where you meet them. */
const ROUNDS: Record<PersonId, Step[]> = {
  baba: [{ to: [0, 0], face: 2.5, do: 'cane', for: 6, tool: 'cane' }, { to: [1.3, 0.2], face: 0.5, do: 'cane', for: 5, tool: 'cane' }, { to: [-0.9, -0.4], face: 0.3, do: 'point', for: 4 }, { to: [-0.5, 0.3], face: 1, do: 'stretch', for: 4 }],
  amaka: [{ to: [0, 0], face: -1.9, do: 'write', for: 7, tool: 'clipboard' }, { to: [1.2, 0.5], face: 0.4, do: 'phone', for: 7, tool: 'phone' }, { to: [-0.9, 0.9], face: -0.6, do: 'point', for: 3 }],
  chinedu: [{ to: [0, 0], face: 0.8, do: 'phone', for: 7, tool: 'phone' }, { to: [0.9, 0.7], face: 1.2, do: 'write', for: 6, tool: 'clipboard' }, { to: [-0.4, -1.1], face: -1.6, do: 'hammer', for: 5, tool: 'spanner' }],
  hauwa: [{ to: [0, 0], face: 1.57, do: 'write', for: 6, tool: 'clipboard' }, { to: [1, 0.9], face: 1.4, do: 'stir', for: 6, tool: 'brush' }, { to: [0.6, -0.5], face: 0.8, do: 'point', for: 3 }, { to: [-0.8, 0.5], face: 0, do: 'hips', for: 4 }],
  zara: [{ to: [0, 0], face: 3.1, do: 'pick-up', for: 7, tool: 'brush' }, { to: [-1.2, -0.2], face: 2.8, do: 'pick-up', for: 6, tool: 'brush' }, { to: [0.9, 0.4], face: 0.5, do: 'write', for: 6, tool: 'clipboard' }, { to: [0.1, 0.8], face: 0.2, do: 'stretch', for: 3 }],
  danladi: [{ to: [0, 0], face: -0.4, do: 'point', for: 4 }, { to: [0.25, -0.45], face: 1.6, do: 'stir', for: 7, tool: 'ladle' }, { to: [-1.1, 0.5], face: -1.2, do: 'hips', for: 5 }, { to: [-0.4, 1], face: 0.3, do: 'pick-up', for: 4 }],
  ngozi: [{ to: [0, 0], face: 2.2, do: 'photo', for: 6, tool: 'camera' }, { to: [1, 0.7], face: 2.5, do: 'photo', for: 5, tool: 'camera' }, { to: [-0.9, 0.4], face: 1.8, do: 'hips', for: 3, tool: 'camera' }, { to: [0.3, -0.8], face: 2.1, do: 'photo', for: 5, tool: 'camera' }],
  tunde: [{ to: [0, 0], face: -1.2, do: 'hammer', for: 6, tool: 'spanner' }, { to: [0.6, 0.7], face: 1.2, do: 'cheer', for: 2.5 }, { to: [0.1, -0.6], face: -1, do: 'stir', for: 5, tool: 'brush' }, { to: [1, 0], face: 1.5, do: 'phone', for: 5, tool: 'phone' }],
  titi: [{ to: [0.72, -0.4], face: 1.7, do: 'stir', for: 9, tool: 'ladle' }, { to: [0, 0], face: 0.7, do: 'hips', for: 4 }, { to: [-0.8, 0.6], face: 0.4, do: 'sweep', for: 6, tool: 'broom' }],
  bulus: [{ to: [0, 0], face: -0.4, do: 'hips', for: 7 }, { to: [1, 0.2], face: 0.2, do: 'point', for: 5 }, { to: [-0.6, 0.3], face: 0, do: 'phone', for: 6, tool: 'phone' }, { to: [0.6, -0.4], face: 2.9, do: 'point', for: 4 }],
  folake: [{ to: [0, 0], face: 0.3, do: 'phone', for: 6, tool: 'phone' }, { to: [0.6, -1], face: 3.1, do: 'point', for: 5 }, { to: [-1, 0.4], face: 2.8, do: 'write', for: 5, tool: 'clipboard' }],
  emeka: [{ to: [0, 0], face: 3.1, do: 'wave', for: 4, tool: 'baton' }, { to: [1.1, 0.2], face: 2.8, do: 'point', for: 4, tool: 'baton' }, { to: [-0.8, 0.7], face: -0.3, do: 'stretch', for: 4 }, { to: [0.2, 0.9], face: 0.2, do: 'write', for: 5, tool: 'clipboard' }],
  ibrahim: [{ to: [0, 0], face: 0, do: 'write', for: 6, tool: 'clipboard' }, { to: [1.2, 0.4], face: 1.3, do: 'pick-up', for: 5 }, { to: [-1, 0.6], face: -0.7, do: 'write', for: 5, tool: 'clipboard' }],
};

/** Race gates: the next one glows gold, the one after it is faint. */
function RaceGates() {
  const { phase, next } = useRace();
  const ring = useRef<Group>(null);
  useFrame(({ clock }) => { if (ring.current) ring.current.position.y = 0.2 + Math.sin(clock.elapsedTime * 4) * 0.12; });
  if (phase === 'idle') return null;
  return <>{[0, 1].map(ahead => {
    const c = RACE_CHECKPOINTS[next + ahead];
    if (!c) return null;
    return (
      <group key={ahead} position={[c[0], 0, c[1]]} scale={ahead ? 0.8 : 1}>
        <group ref={ahead ? undefined : ring}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[2.3, 2.7, 40]} /><meshBasicMaterial color={ahead ? '#ffffff' : '#ffd25a'} transparent opacity={ahead ? 0.25 : 0.95} depthWrite={false} /></mesh>
          <mesh position={[0, 1.4, 0]}><cylinderGeometry args={[2.5, 2.5, 2.8, 32, 1, true]} /><meshBasicMaterial color={ahead ? '#ffffff' : '#ffd25a'} transparent opacity={ahead ? 0.05 : 0.2} side={2} depthWrite={false} /></mesh>
        </group>
      </group>
    );
  })}</>;
}

/** Invisible click targets for buildings, so the player can click a building to walk over and use it. */
function StationHitboxes() {
  return <>{(['office', 'warehouse', 'shed', 'tank', 'signboard', 'home', 'bus'] as StationId[]).map(id => {
    const s = STATIONS[id];
    return (
      <mesh key={id} position={id === 'bus' ? [-16.8, 1.4, 4.2] : id === 'signboard' ? [-9.2, 1.4, -6.8] : id === 'tank' ? [TANK_POS[0], 2.5, TANK_POS[2]] : [s.pos[0], 1.5, s.pos[2] - (id === 'office' || id === 'warehouse' ? 2.4 : id === 'home' ? 3.4 : 0)]}
        onClick={e => { e.stopPropagation(); walkTo(new Vector3(...s.pos), { kind: 'station', id }); }}
        onPointerOver={() => { document.body.style.cursor = 'pointer'; }} onPointerOut={() => { document.body.style.cursor = ''; }}>
        <boxGeometry args={id === 'signboard' ? [2.4, 1.8, 1.2] : id === 'shed' ? [5, 3, 4.4] : id === 'tank' ? [3.4, 5, 3] : id === 'bus' ? [2.6, 2.8, 4.6] : [5.6, 3.4, 4.6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    );
  })}</>;
}

export default function Actors() {
  const home = useGameStore(s => !s.site), truck = useGameStore(s => !!s.upgrades.companyTruck), tractor = useGameStore(s => !!s.upgrades.tractor), port = useGameStore(s => s.place === 'port');
  const folk = PEOPLE.filter(id => personPlace(id) === (port ? 'port' : 'farm'));
  if (port) return <Pieces><Player />{folk.map(id => <Npc key={id} id={id} />)}</Pieces>;
  return (
    <Pieces>
      <Player />
      {home && folk.map(id => <Npc key={id} id={id} />)}
      <RaceGates />
      <Workers />
      {home && <><Decorations /><Host /></>}
      {home && <><FarmManager /><Family /><VisitingInvestor /></>}
      {home && <FactoryAir />}
      {home && <FarmTruck />}
      {home && truck && <CompanyTruck />}
      {home && tractor && <WorkingTractor />}
      {home && <HaulageLorry />}
      {home && <Porter />}
      {home && <WashTroughs />}
      <Poultry />
      <Egrets />
      <DripDroplets />
      {home && <StationHitboxes />}
      <Vehicle model="van" lane={0.85} speed={6} offset={0} />
      <Vehicle model="pickup" lane={-0.85} speed={-5} offset={50} />
      <Vehicle model="okada" lane={-0.85} speed={-8.5} offset={95} />
      <Vehicle model="truck" lane={0.85} speed={4.5} offset={80} scale={1.6} />
      <Vehicle road="north" model="pickup" lane={0.8} speed={5.5} offset={20} tint="#9fc3e0" />
      <Vehicle road="north" model="truck" lane={-0.8} speed={-4.6} offset={70} scale={1.6} tint="#c9b06a" />
      <Vehicle road="north" model="okada" lane={-0.8} speed={-8} offset={10} />
      <Vehicle road="east" model="van" lane={0} speed={5} offset={40} tint="#ffd23f" />
      <Vehicle road="east" model="okada" lane={0} speed={7} offset={120} />
    </Pieces>
  );
}
