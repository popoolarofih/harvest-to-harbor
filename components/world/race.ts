import { create } from 'zustand';
import { useGameStore } from '../../stores/gameStore';
import { RACE_CHECKPOINTS, RACE_START } from './layout';
import { player, setCameraMode, view } from './playerState';

/** Tunde's lap: a 3-second countdown, then checkpoints in order until the finish line. Times come from game time, not the wall clock. */
export const useRace = create<{ phase: 'idle' | 'countdown' | 'running'; next: number; count: number }>(() => ({ phase: 'idle', next: 0, count: 3 }));
/** Seconds on the clock, updated every frame. The HUD reads it directly so it doesn't re-render React at 60 fps. */
export const raceClock = { seconds: 0 };
export const CHECKPOINT_RADIUS = 3.4;

export function startRace() {
  const s = useGameStore.getState();
  s.closeOverlays();
  useGameStore.setState({ riding: true });
  setCameraMode('follow');
  player.pos.set(RACE_START[0], 0, RACE_START[1]); player.heading = Math.PI; player.speed = 0; player.goal = null; player.goalTarget = null;
  view.yaw = Math.round(view.yaw / (Math.PI * 2)) * Math.PI * 2;
  raceClock.seconds = 0;
  useRace.setState({ phase: 'countdown', next: 0, count: 3 });
}

export function cancelRace() {
  if (useRace.getState().phase === 'idle') return;
  useRace.setState({ phase: 'idle' });
  if (!useGameStore.getState().estate.owned.includes('okada')) useGameStore.setState({ riding: false });
}

/** Called by the player every frame while a race is on. Returns false while the rider must wait on the line. */
export function tickRace(dt: number): boolean {
  const r = useRace.getState();
  if (r.phase === 'idle') return true;
  raceClock.seconds += dt;
  if (r.phase === 'countdown') {
    const count = 3 - Math.floor(raceClock.seconds);
    if (count <= 0) { raceClock.seconds = 0; useRace.setState({ phase: 'running' }); return true; }
    if (count !== r.count) useRace.setState({ count });
    return false;
  }
  const [x, z] = RACE_CHECKPOINTS[r.next];
  if (Math.hypot(player.pos.x - x, player.pos.z - z) < CHECKPOINT_RADIUS) {
    if (r.next === RACE_CHECKPOINTS.length - 1) { const time = Math.round(raceClock.seconds * 10) / 10; cancelRace(); useGameStore.getState().finishRace(time); }
    else useRace.setState({ next: r.next + 1 });
  }
  return true;
}
