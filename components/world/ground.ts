import type { Vector3 } from 'three';
import { useGameStore } from '../../stores/gameStore';
import { equipmentLevel, estateLevel, rideTune } from '../../game/simulation';
import { FENCE_COLLIDERS, PORT_BOUNDS, PORT_COLLIDERS, STATUE_COLLIDER, estateCollider, rackColliders, southEdge, VILLAGE_COLLIDERS, WORLD_BOUNDS, yardColliders } from './layout';
import { findPath } from './path';
import { player } from './playerState';

const RIDE_SPEED = 13.5;
export const WALK_SPEED = 4.2, SPRINT_SPEED = 7, BODY_RADIUS = 0.35;

/** How far south the farm the player is on reaches, worked out again only when land or buildings change. */
let edgeOf: unknown[] = [], edge: number = WORLD_BOUNDS.maxZ;
export function currentSouth() {
  const { plots, estate, site } = useGameStore.getState();
  if (edgeOf[0] !== plots.length || edgeOf[1] !== estate || edgeOf[2] !== site) { edgeOf = [plots.length, estate, site]; edge = southEdge({ plots, estate }, site); }
  return edge;
}
/** The same as React state. */
export const useSouth = () => useGameStore(currentSouth);

/** Everything solid where the player is standing, rebuilt only when that changes. */
let solidKey = '', solids: [number, number, number, number][] = [];
export function currentSolids() {
  const s = useGameStore.getState(), { place, site, estate, shop, upgrades } = s, racks = Math.min(6, upgrades.rackLevel ?? 0), statue = shop.decor.includes('decor-statue');
  const store = upgrades.warehouseLevel, office = equipmentLevel(s, 'exportOffice'), tank = upgrades.tankLevel;
  const key = `${place}:${site ?? ''}:${estate.owned.map(id => estateLevel(estate, id) + id).join()}:${statue}:${racks}:${store}:${office}:${tank}`;
  if (key === solidKey) return solids;
  solidKey = key;
  // Bought compounds have no office, village or homestead to walk around.
  solids = place === 'port' ? PORT_COLLIDERS : site ? FENCE_COLLIDERS
    : [...FENCE_COLLIDERS, ...yardColliders(store, office, tank), ...VILLAGE_COLLIDERS, ...estate.owned.flatMap(id => estateCollider(estate, id)), ...(statue ? [STATUE_COLLIDER] : []), ...rackColliders(racks)];
  return solids;
}

export const currentBounds = () => (useGameStore.getState().place === 'port' ? PORT_BOUNDS : { ...WORLD_BOUNDS, maxZ: currentSouth() });
/** Full speed on the okada, tuned a little higher with every level. */
export const rideSpeed = () => RIDE_SPEED * rideTune(estateLevel(useGameStore.getState().estate, 'okada'));
/** Corner points from the player to a spot, walking round everything solid. */
export const routeTo = (x: number, z: number) => findPath([player.pos.x, player.pos.z], [x, z], currentSolids(), currentBounds(), BODY_RADIUS + 0.1);
export const travelSeconds = (length: number, riding: boolean) => Math.max(1, Math.round(length / (riding ? rideSpeed() * 0.8 : WALK_SPEED)));

export function resolveCollisions(p: Vector3) {
  for (const [x0, z0, x1, z1] of currentSolids()) {
    const a = x0 - BODY_RADIUS, b = z0 - BODY_RADIUS, c = x1 + BODY_RADIUS, d = z1 + BODY_RADIUS;
    if (p.x <= a || p.x >= c || p.z <= b || p.z >= d) continue;
    const push = [p.x - a, c - p.x, p.z - b, d - p.z];
    const min = Math.min(...push);
    if (min === push[0]) p.x = a; else if (min === push[1]) p.x = c; else if (min === push[2]) p.z = b; else p.z = d;
  }
  const bounds = currentBounds();
  p.x = Math.max(bounds.minX, Math.min(bounds.maxX, p.x));
  p.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, p.z));
}
