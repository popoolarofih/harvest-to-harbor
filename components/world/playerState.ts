import { Vector3 } from 'three';
import { create } from 'zustand';
import type { Target } from '../../stores/gameStore';

/**
 * Per-frame player data lives outside React/Zustand so movement doesn't re-render the tree.
 * The camera, proximity checks and click-to-move all read and write this object.
 */
export const player = {
  pos: new Vector3(0, 0, -7.5),
  heading: 0,
  /** Click-to-move destination, if any. */
  goal: null as Vector3 | null,
  /** Interact with this once the player arrives at `goal`. */
  goalTarget: null as Target | null,
  /** Seconds left in a one-shot action animation (watering, harvesting...). */
  busy: 0,
  /** Current ground speed, so the okada pulls away and brakes instead of snapping. */
  speed: 0,
};

export const ZOOM_MIN = 0.55, ZOOM_MAX = 1.7;
/** One press of a rotate key or button turns the camera by 45 degrees. */
export const ROTATE_STEP = Math.PI / 4;

export type CameraMode = 'follow' | 'inspect' | 'map';
/** The camera mode as React state, for the parts of the HUD that change with it. */
export const useCameraMode = create<{ mode: CameraMode }>(() => ({ mode: 'follow' }));

/** Map zoom multiplies the distance that fits the whole world on screen. */
export const MAP_ZOOM_MIN = 0.22, MAP_ZOOM_MAX = 1.1, MAP_PITCH = 1.05;

/** Camera framing, shared by the 3D camera rig, wheel/pinch/drag gestures and the HUD camera buttons. */
export const view = {
  zoom: 1.25,
  /**
   * Where the camera wants to be around the player, in radians. 0 = standing south of the player looking north;
   * positive values turn the world clockwise on screen. Never wrapped, so easing never takes the long way round.
   */
  yaw: 0,
  /** The eased heading the camera is actually at this frame. Movement and world prompts follow this one. */
  yawNow: 0,
  /** Camera height angle in radians: near 0 looks across the land to the hills, 1.2 is almost straight down. */
  pitch: 0.7,
  pitchNow: 0.7,
  /** Taps are ignored until this timestamp (ms) so the end of a pinch doesn't also walk the player. */
  ignoreTapsUntil: 0,
  /** Camera mode: follow the farmer, freely inspect the whole farm, or look down on the whole world. */
  mode: 'follow' as CameraMode,
  /** Focal center when orbiting in inspection mode. */
  inspectFocus: new Vector3(2, 0, -5),
  mapFocus: new Vector3(),
  mapZoom: 1,
  /** World units per screen pixel at the map's focus, set by the camera rig so drags track the finger. */
  mapUnits: 0.1,
  /** Tilt to go back to when the map closes. */
  pitchBeforeMap: 0.7,
};

export function setCameraMode(mode: CameraMode) {
  if (mode === 'map' && view.mode !== 'map') { view.pitchBeforeMap = view.pitch; view.pitch = MAP_PITCH; view.mapZoom = 1; faceNorth(); }
  if (mode !== 'map' && view.mode === 'map') view.pitch = view.pitchBeforeMap;
  view.mode = mode;
  useCameraMode.setState({ mode });
  if (mode === 'inspect') view.inspectFocus.copy(player.pos);
}

export function toggleCameraMode() {
  setCameraMode(view.mode === 'inspect' ? 'follow' : 'inspect');
}

/** Multiply the camera distance: factor < 1 zooms in, > 1 zooms out. */
export function zoomBy(factor: number) {
  if (view.mode === 'map') { view.mapZoom = Math.max(MAP_ZOOM_MIN, Math.min(MAP_ZOOM_MAX, view.mapZoom * factor)); return; }
  view.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, view.zoom * factor));
}

/** Free rotation (mouse drag, two-finger twist). */
export function rotateBy(radians: number) {
  view.yaw += radians;
}

export const PITCH_MIN = 0.2, PITCH_MAX = 1.2;
/** Tilt the camera up toward the horizon (negative) or down toward the ground. */
export function tiltBy(radians: number) {
  view.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, view.pitch + radians));
}

/** Turn to the next 45 degree heading: dir -1 turns the world anticlockwise, +1 clockwise. */
export function rotateStep(dir: -1 | 1) {
  view.yaw = (Math.round(view.yaw / ROTATE_STEP) + dir) * ROTATE_STEP;
}

/** Back to the nearest "north is up" heading. */
export function faceNorth() {
  view.yaw = Math.round(view.yaw / (Math.PI * 2)) * Math.PI * 2;
}

export function walkTo(point: Vector3, target: Target | null = null) {
  if (view.mode !== 'follow' || performance.now() < view.ignoreTapsUntil) return;
  player.goal = point.clone().setY(0);
  player.goalTarget = target;
}

if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') (window as unknown as { __player: typeof player }).__player = player;
