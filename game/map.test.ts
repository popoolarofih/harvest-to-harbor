import { afterEach, describe, expect, it } from 'vitest';
import { FENCE_COLLIDERS, VILLAGE_COLLIDERS, WORLD_BOUNDS, STATIONS, personSpot, yardColliders } from '../components/world/layout';
import { mapPins, peopleNear } from '../components/world/mapPins';
import { clearLine, findPath, pathLength } from '../components/world/path';
import { MAP_PITCH, MAP_ZOOM_MAX, MAP_ZOOM_MIN, player, setCameraMode, useCameraMode, view, walkTo, zoomBy } from '../components/world/playerState';
import { useGameStore, type Store } from '../stores/gameStore';
import { initialState } from './simulation';

type Point = [number, number];
const WORLD = [...FENCE_COLLIDERS, ...yardColliders(0, 0, 0), ...VILLAGE_COLLIDERS], R = 0.45;
const store = (over: Partial<Store> = {}): Store => ({ ...useGameStore.getState(), ...initialState(3), ...over });

describe('walking routes', () => {
  const box = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
  it('goes straight when nothing is in the way', () => {
    expect(findPath([0, 0], [5, 3], [], box)).toEqual([[5, 3]]);
  });
  it('walks round a wall without touching it', () => {
    const wall = [[-4, -0.2, 4, 0.2]] as const, path = findPath([0, -3], [0, 3], wall, box);
    expect(path.length).toBeGreaterThan(1);
    expect(path.at(-1)).toEqual([0, 3]);
    let here: Point = [0, -3];
    for (const p of path) { expect(clearLine(here, p, wall, 0.4)).toBe(true); here = p; }
    expect(pathLength([0, -3], path)).toBeGreaterThan(6);
  });
  it('gets as close as it can to somewhere closed off', () => {
    const path = findPath([-8, 0], [5, 0], [[3, -10, 3.4, 10]], box);
    expect(path.at(-1)![0]).toBeLessThan(3);
    expect(path.at(-1)![0]).toBeGreaterThan(1.5);
  });
  it('reaches every pin on the farm map from the farmhouse yard', () => {
    for (const pin of mapPins(store())) {
      const end = findPath([0, -7.5], [pin.pos[0], pin.pos[2]], WORLD, WORLD_BOUNDS, R).at(-1)!;
      // Some pins sit on a solid thing (a tank, a truck): standing beside it is arriving.
      expect(Math.hypot(end[0] - pin.pos[0], end[1] - pin.pos[2]), pin.label).toBeLessThan(3.5);
    }
  });
});

describe('map pins', () => {
  it('shows fields, places and people, with ready beds counted', () => {
    const s = store();
    s.plots = s.plots.map((p, i) => (i < 2 ? { ...p, status: 'ready' as const } : p));
    const pins = mapPins(s), home = pins.find(p => p.id === 'home-field')!;
    expect(home.ready).toEqual([s.plots[0].id, s.plots[1].id]);
    expect(home.target).toEqual({ kind: 'plot', id: s.plots[0].id });
    expect(pins.find(p => p.id === 'warehouse')!.pos).toEqual(STATIONS.warehouse.pos);
    expect(pins.find(p => p.id === 'baba')!.pos).toEqual(personSpot('baba').pos);
    expect(new Set(pins.map(p => p.id)).size).toBe(pins.length);
  });
  it('shows only what is built on the estate, by name', () => {
    expect(mapPins(store()).some(p => p.kind === 'estate')).toBe(false);
    const s = store(); s.estate = { ...s.estate, owned: ['okada', 'villa'] };
    expect(mapPins(s).filter(p => p.kind === 'estate').map(p => p.id)).toEqual(['estate-villa']);
  });
  it('has its own pins at the port', () => {
    const pins = mapPins(store({ place: 'port' }));
    expect(pins.map(p => p.id)).toEqual(expect.arrayContaining(['portOffice', 'portBus', 'folake']));
    expect(pins.some(p => p.kind === 'field')).toBe(false);
  });
  it('lists who is standing near a place', () => {
    const pins = mapPins(store()), shed = pins.find(p => p.id === 'shed')!;
    expect(peopleNear(pins, shed).map(p => p.id)).toContain('amaka');
  });
});

describe('map camera', () => {
  afterEach(() => { setCameraMode('follow'); player.goal = null; });
  it('looks down while open and puts the old view back', () => {
    view.pitch = 0.5;
    setCameraMode('map');
    expect(useCameraMode.getState().mode).toBe('map');
    expect(view.pitch).toBe(MAP_PITCH);
    const zoom = view.zoom;
    for (let i = 0; i < 30; i++) zoomBy(0.8);
    expect(view.mapZoom).toBe(MAP_ZOOM_MIN);
    for (let i = 0; i < 30; i++) zoomBy(1.3);
    expect(view.mapZoom).toBe(MAP_ZOOM_MAX);
    setCameraMode('follow');
    expect(view.pitch).toBe(0.5);
    expect(view.zoom).toBe(zoom);
  });
  it('does not walk the farmer when the map is dragged or tapped', () => {
    setCameraMode('map');
    walkTo(player.pos.clone().setX(4));
    expect(player.goal).toBeNull();
    setCameraMode('follow');
    walkTo(player.pos.clone().setX(4));
    expect(player.goal!.x).toBe(4);
  });
});
