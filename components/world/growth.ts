import { equipmentLevel, estateLevel, type GameState } from '../../game/simulation';

// How big things stand for the level they have reached. Growth is quick at first and slows down, but never stops,
// and each thing grows away from the paths and doors in front of it.

/** Uniform size of a machine or a small building. Level 1 is its first size. */
export const sizeAt = (level: number, most = Infinity) => Math.min(most, 1 + 0.22 * Math.log(Math.max(1, level)));
/** Storeys of a building that grows upwards: a second at level 3, then one more each time the level doubles. */
export const floorsAt = (level: number) => (level < 3 ? 0 : 1 + Math.floor(Math.log2(level / 3)));

export interface Footprint { w: number; d: number; h: number; dx: number; dz: number }
/** The store spreads east along the back fence and rises. Its front wall and door stay where they are. */
export function warehouseSize(level: number): Footprint {
  const g = Math.log(1 + level), w = Math.min(12, 6 + 2.4 * g), d = Math.min(5.6, 4.6 + 0.5 * g);
  return { w, d, h: 3.2 + 0.9 * g, dx: (w - 6) / 2, dz: -(d - 4.6) / 2 };
}
/** The farmhouse gets taller with the export office in it. */
export function officeSize(level: number): Footprint {
  const g = Math.log(1 + level), d = Math.min(5.6, 4.2 + 0.5 * g);
  return { w: 5.5, d, h: 2.7 + 0.7 * g, dx: 0, dz: -(d - 4.2) / 2 };
}
/** The processing shed: factory lines and solar tunnels raise and widen the roof. */
export function shedSize(level: number): Footprint {
  const g = Math.log(1 + level);
  return { w: Math.min(5.7, 5.2 + 0.25 * g), d: Math.min(5.2, 4.4 + 0.3 * g), h: 2.8 + 0.6 * g, dx: 0, dz: 0 };
}
export const shedLevel = (s: Pick<GameState, 'upgrades'>) => equipmentLevel(s, 'factory') + Math.max(0, equipmentLevel(s, 'solarDryer') - 1);
export const tankSize = (level: number) => 1 + 0.16 * Math.log(1 + level);

/** Room each estate item has to spread: how many times its first width, and how far its front wall is from its middle. */
const ROOM: Record<string, { most: number; front: number }> = {
  villa: { most: 1.3, front: 2.2 }, fountain: { most: 1.3, front: 1.4 }, hens: { most: 1.45, front: 0.85 }, fishpond: { most: 1.45, front: 2.3 }, bees: { most: 1.25, front: 0.8 },
  statue: { most: 1.7, front: 0 }, stall: { most: 1.35, front: 0 }, kitchen: { most: 1.03, front: 1.1 }, guesthouse: { most: 1.1, front: 1.9 }, villageWell: { most: 1.25, front: 0.9 },
  school: { most: 1.04, front: 1.8 }, clinic: { most: 1.25, front: 1.8 }, teaFactory: { most: 1.25, front: 2.3 }, fuelStation: { most: 1.25, front: 0 }, plaza: { most: 1.2, front: 2 }, hotel: { most: 1.25, front: 2.1 },
  university: { most: 1.2, front: 2.4 }, stadium: { most: 1.15, front: 0 },
};
/** Buildings that add storeys instead of being stretched. */
const STOREYED = new Set(['villa', 'guesthouse', 'school', 'clinic', 'teaFactory', 'plaza', 'hotel', 'university', 'stadium']);
export interface EstateSize { level: number; wide: number; tall: number; dz: number; floors: number }
export function estateSize(estate: GameState['estate'], id: string): EstateSize {
  const level = estateLevel(estate, id), room = ROOM[id] ?? { most: 1, front: 0 }, storeys = STOREYED.has(id);
  const wide = storeys ? Math.min(room.most, 1 + 0.07 * Math.log(Math.max(1, level))) : sizeAt(level, room.most);
  return { level, wide, tall: storeys ? wide : sizeAt(level), dz: -(wide - 1) * room.front, floors: storeys ? floorsAt(level) : 0 };
}
/** Heads in a herd or flock: two more for every level, as many as the ground can show. */
export const herdSize = (first: number, level: number, most: number) => Math.min(most, first + 2 * (Math.max(1, level) - 1));
