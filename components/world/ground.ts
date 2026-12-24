import type { Vector3 } from 'three';
import { useGameStore } from '../../stores/gameStore';
import { COLLIDERS, ESTATE_COLLIDERS, FENCE_COLLIDERS, PORT_BOUNDS, PORT_COLLIDERS, STATUE_COLLIDER, rackColliders, VILLAGE_COLLIDERS, WORLD_BOUNDS } from './layout';
import { findPath } from './path';
import { player } from './playerState';

export const WALK_SPEED = 4.2, SPRINT_SPEED = 7, RIDE_SPEED = 13.5, BODY_RADIUS = 0.35;

/** Everything solid where the player is standing, rebuilt only when that changes. */
let solidKey = '', solids: [number, number, number, number][] = [];
export function currentSolids() {
  const { place, site, estate, shop, upgrades } = useGameStore.getState(), racks = Math.min(6, upgrades.rackLevel ?? 0), statue = shop.decor.includes('decor-statue'), key = `${place}:${site ?? ''}:${estate.owned.join()}:${statue}:${racks}`;
  if (key === solidKey) return solids;
  solidKey = key;
  // Bought compounds have no office, village or homestead to walk around.
  solids = place === 'port' ? PORT_COLLIDERS : site ? FENCE_COLLIDERS
    : [...FENCE_COLLIDERS, ...COLLIDERS, ...VILLAGE_COLLIDERS, ...estate.owned.flatMap(id => { const box = ESTATE_COLLIDERS[id]; return box ? [box] : []; }), ...(statue ? [STATUE_COLLIDER] : []), ...rackColliders(racks)];
  return solids;
}

const currentBounds = () => (useGameStore.getState().place === 'port' ? PORT_BOUNDS : WORLD_BOUNDS);
/** Corner points from the player to a spot, walking round everything solid. */
export const routeTo = (x: number, z: number) => findPath([player.pos.x, player.pos.z], [x, z], currentSolids(), currentBounds(), BODY_RADIUS + 0.1);
export const travelSeconds = (length: number, riding: boolean) => Math.max(1, Math.round(length / (riding ? RIDE_SPEED * 0.8 : WALK_SPEED)));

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
