import { Vector3 } from 'three';
import { isNpc, type FolkId, type GameState, type NpcId, type PersonId } from '../../game/simulation';
import type { Place, StationId, Target } from '../../stores/gameStore';
import { estateSize, officeSize, tankSize, warehouseSize, type Footprint } from './growth';

// World units: a character is ~1.5 units tall. +z points south (toward the stream), +x east.

export const PLOT_SPACING = 2.2;
/** Rows A-D are the home field; rows E-H (z >= 4) lie across the stream in the South Field; from row I the fields run on past the south road. */
const SOUTH_FIELD_SHIFT = 5.8, FAR_START = 28.8, FAR_LANE = 1.6;
/** First row beyond the south road, and how many rows go between two farm lanes there. */
export const FAR_ROW = 8, FAR_BLOCK = 4;
const rowPosition = (z: number) => (z >= FAR_ROW ? FAR_START + (z - FAR_ROW) * PLOT_SPACING + Math.floor((z - FAR_ROW) / FAR_BLOCK) * FAR_LANE : (z - 1.5) * PLOT_SPACING + (z >= 4 ? SOUTH_FIELD_SHIFT : 0));
export const plotPosition = (x: number, z: number): [number, number, number] => [(x - 1.5) * PLOT_SPACING, 0, rowPosition(z)];
export const SOUTH_FIELD = { minX: -4.9, maxX: 9.3, minZ: 9.9, maxZ: 19.4 };

export const STREAM_Z = 7.6;
export const ROAD_X = -12;
export const FARM_BOUNDS = { minX: -9.5, maxX: 15, minZ: -17.5, maxZ: 6.2 };
/** The open world: the farm, Kafanchan Junction to the west, the homestead to the east, the foothills north, the South Field south. */
export const WORLD_BOUNDS = { minX: -34, maxX: 34, minZ: -46, maxZ: 27 };
/** What the overview map frames in each 3D scene: [centre x, centre z, width, depth]. */
const MAP_FRAME = { world: [0, -11, 72, 70], farm: [2.5, 1, 32, 42], port: [0, 0, 46, 24] } as const;
/** The same frame, stretched to take in land bought further south. */
export function mapFrame(view: keyof typeof MAP_FRAME, south: number): readonly [number, number, number, number] {
  const [x, z, w, d] = MAP_FRAME[view], top = z - d / 2, bottom = Math.max(z + d / 2, view === 'port' ? 0 : south);
  return view === 'farm' && south > WORLD_BOUNDS.maxZ ? [12, (top + bottom) / 2, 50, bottom - top] : [x, (top + bottom) / 2, w, bottom - top];
}
export const PORT_BOUNDS = { minX: -21, maxX: 21, minZ: -6.6, maxZ: 11 };
/** Roads as [x0, z0, x1, z1, width], axis-aligned. Together they make a loop around the farm. */
export const NORTH_ROAD_Z = -22, EAST_ROAD_X = 19.5, SOUTH_ROAD_Z = 24;
export const ROADS: { from: [number, number]; to: [number, number]; width: number; main?: boolean }[] = [
  { from: [ROAD_X, -80], to: [ROAD_X, 80], width: 3.8, main: true },
  { from: [-80, NORTH_ROAD_Z], to: [80, NORTH_ROAD_Z], width: 3.6 },
  { from: [EAST_ROAD_X, NORTH_ROAD_Z], to: [EAST_ROAD_X, SOUTH_ROAD_Z], width: 3 },
  { from: [ROAD_X, SOUTH_ROAD_Z], to: [EAST_ROAD_X, SOUTH_ROAD_Z], width: 3 },
  // Foot tracks: into the foothills, and through the village.
  { from: [0.3, NORTH_ROAD_Z], to: [0.3, -34], width: 2 },
  { from: [0.3, -34], to: [22, -34], width: 1.8 },
  { from: [ROAD_X, -8], to: [-32, -8], width: 2.4 },
];
/** The highway runs on as far as the farm does, with a lane down the side of the far fields. */
export function roadsTo(south: number): typeof ROADS {
  if (south <= WORLD_BOUNDS.maxZ) return ROADS;
  return [{ ...ROADS[0], to: [ROAD_X, Math.max(80, south + 40)] }, ...ROADS.slice(1), { from: [-7, SOUTH_ROAD_Z], to: [-7, south - 2], width: 2.4 }];
}
/** Tunde's circuit: once round the farm. The last checkpoint is the finish line. */
export const RACE_START: [number, number] = [ROAD_X, -7];
export const RACE_CHECKPOINTS: [number, number][] = [[ROAD_X, NORTH_ROAD_Z], [4, NORTH_ROAD_Z], [EAST_ROAD_X, NORTH_ROAD_Z], [EAST_ROAD_X, 0], [EAST_ROAD_X, SOUTH_ROAD_Z], [4, SOUTH_ROAD_Z], [ROAD_X, SOUTH_ROAD_Z], RACE_START];
export const GATE = { x: FARM_BOUNDS.minX, z0: -10.5, z1: -7.5 };

export const BUILDINGS = {
  office: { pos: [-3.5, 0, -13.5] as const, size: [5.5, 4.2] as const, label: 'Farmhouse & office' },
  warehouse: { pos: [4.5, 0, -13.5] as const, size: [6, 4.6] as const, label: 'Warehouse' },
  shed: { pos: [11, 0, -6] as const, size: [5.2, 4.4] as const, label: 'Processing shed' },
};
export const TANK_POS = [12.2, 0, -0.6] as const;
export const BOREHOLE_POS = [13.6, 0, 1.4] as const;
export const TRUCK_POS = [-7.2, 0, -4.5] as const;

export const NPC_SPOTS: Record<NpcId, { pos: [number, number, number]; facing: number; variant: string; tone: number }> = {
  baba: { pos: [-6.5, 0, -10], facing: Math.PI * 0.8, variant: 'male-f', tone: 1 },
  amaka: { pos: [9.8, 0, -3.3], facing: -Math.PI * 0.6, variant: 'female-d', tone: 2 },
  chinedu: { pos: [-5.2, 0, -2.8], facing: Math.PI * 0.25, variant: 'male-c', tone: 3 },
  hauwa: { pos: [6.9, 0, -8.3], facing: Math.PI * 0.5, variant: 'female-a', tone: 1 },
};

export const FOLK_SPOTS: Record<FolkId, { pos: [number, number, number]; facing: number; variant: string; tone: number }> = {
  zara: { pos: [-3.6, 0, -31], facing: 0.4, variant: 'female-f', tone: 1 },
  danladi: { pos: [8.4, 0, -30.4], facing: -0.4, variant: 'male-a', tone: 3 },
  ngozi: { pos: [18.4, 0, -37.8], facing: 2.4, variant: 'female-c', tone: 0 },
  tunde: { pos: [-15, 0, -4.6], facing: 1.2, variant: 'male-d', tone: 2 },
  titi: { pos: [-16.6, 0, -11.2], facing: 0.7, variant: 'female-e', tone: 3 },
  bulus: { pos: [18.2, 0, -25.4], facing: -0.4, variant: 'male-f', tone: 2 },
  folake: { pos: [-6.5, 0, -4.6], facing: 0.3, variant: 'female-b', tone: 1 },
  emeka: { pos: [5.5, 0, -2.6], facing: -0.3, variant: 'male-b', tone: 2 },
  ibrahim: { pos: [0, 0, 1.6], facing: 0, variant: 'male-f', tone: 3 },
};
const PORT_FOLK = new Set<PersonId>(['folake', 'emeka', 'ibrahim']);
export const personSpot = (id: PersonId) => (isNpc(id) ? NPC_SPOTS[id] : FOLK_SPOTS[id]);
/** Which 3D place somebody lives in. */
export const personPlace = (id: PersonId): Place => (PORT_FOLK.has(id) ? 'port' : 'farm');

/** Hidden relics lying in the open world. Ids match game/expeditions.ts. */
export const RELIC_SPOTS: Record<string, [number, number]> = {
  cowrie: [2.6, 9.3], ironHoe: [15.6, 21], talkingDrum: [-24.6, -4.6], indigoCloth: [-33, -12.6],
  claybird: [22.4, 5.4], tinMask: [-10.4, -38], stoneAxe: [29.5, -39.6], lanternGlass: [-30, -35.5],
};

/** Where each homestead, business and community purchase is built. */
export const ESTATE_SPOTS = {
  villa: [27.5, -14.5], fountain: [27.5, -8.4], hens: [23.8, -3.6], goats: [24.4, 1.6], fishpond: [30, -1.6], bees: [32, -18.6], cattle: [27.5, 14.5],
  statue: [-16.2, -18.4], stall: [-16.4, -1.4], kitchen: [-18.2, -12.8], guesthouse: [-23.5, -16.6], villageWell: [-20.4, -5.4], school: [-30.3, -17], clinic: [-29.5, 0.6],
  fuelStation: [-18.6, 15.4], teaFactory: [-29, 15.6], plaza: [-19.6, 30.5], hotel: [-29.6, 30.5], university: [-24.6, 45.5], stadium: [-24.4, 62],
} as const satisfies Record<string, readonly [number, number]>;
/** Kantiok Farms, across the north road, and the ground it stands on: [half width, half depth]. */
export const RIVAL_SPOT: [number, number] = [23.6, -28.2], RIVAL_GROUND: [number, number] = [8.8, 3.7];
/** His house: the only solid thing on it. */
export const RIVAL_HOUSE: [number, number] = [29.2, -29.4];
/** Open ground south of the village track, where festivals are held. */
export const FESTIVAL_GROUND: [number, number] = [-26, -11.4];
export const BAOBAB: [number, number] = [-24.5, -3];
export const HOUSES: { pos: [number, number]; rot: number; wall: string; band: string }[] = [
  { pos: [-31.5, -11.4], rot: 0.5, wall: '#d9b98a', band: '#7c4a2c' },
  { pos: [-20, 2.6], rot: 0, wall: '#cfd8c6', band: '#3f7a63' },
  { pos: [-32, -5], rot: 1.2, wall: '#e6cfa5', band: '#a0563a' },
];
/** Ground each big venture stands on: [half width, half depth]. */
export const VENTURE_GROUND = { fuelStation: [4.6, 4.6], teaFactory: [4.8, 4.8], plaza: [5, 5], hotel: [4.6, 5], university: [9, 6.6], stadium: [9.4, 7.8] } as const satisfies Partial<Record<keyof typeof ESTATE_SPOTS, readonly [number, number]>>;
export type VentureId = keyof typeof VENTURE_GROUND;
export const isVenture = (id: string): id is VentureId => id in VENTURE_GROUND;

/** How far south this farm reaches: its last row of beds or its last venture. The open world ends a few steps beyond. */
export function southEdge(s: Pick<GameState, 'plots' | 'estate'>, site: string | undefined): number {
  let row = 0, edge: number = WORLD_BOUNDS.maxZ;
  for (const p of s.plots) if (p.compound === site && p.z > row) row = p.z;
  if (row >= FAR_ROW) edge = Math.max(edge, rowPosition(row) + 5);
  if (!site) for (const id of s.estate.owned) if (isVenture(id)) edge = Math.max(edge, ESTATE_SPOTS[id][1] + VENTURE_GROUND[id][1] + 3);
  return edge;
}

export const WATERFALL: [number, number] = [24, -46];
export const POOL = { x: 24, z: -42, r: 4.2 };

/** Washing troughs beside the shed: processing hands carry rhizomes from here to the racks. */
export const TROUGH_POS = [11.4, 0, -9.3] as const;
/** Where the haulage lorry stops inside the gate to load (facing east), and the pile it loads from. */
export const LORRY_STOP = [-5.4, 0, -8.5] as const;
export const LOAD_PILE = [-5.0, 0, -6.9] as const;

export const SIGNBOARD_POS = [-9.2, 0, -6.8] as const;

export const STATIONS: Record<StationId, { pos: [number, number, number]; radius: number; label: string; place?: Place }> = {
  office: { pos: [-3.5, 0, -10.8], radius: 1.7, label: 'Open the farm office (business)' },
  warehouse: { pos: [4.5, 0, -10.6], radius: 1.9, label: 'Check the warehouse (storage & sales)' },
  shed: { pos: [11, 0, -6], radius: 3, label: 'Work the processing shed (drying)' },
  tank: { pos: [11.6, 0, 2.2], radius: 2, label: 'Use the water tank & borehole' },
  truck: { pos: [-7.2, 0, -4.5], radius: 2.5, label: 'Load the truck (buyers & market)' },
  signboard: { pos: [-9.2, 0, -6.8], radius: 2.2, label: 'Farm signboard (identity & branding)' },
  home: { pos: [27.5, 0, -10.9], radius: 1.9, label: 'Go home (your own life and money)' },
  bus: { pos: [-15.4, 0, 3.2], radius: 1.9, label: 'Take the bus to Lagos port' },
  portBus: { pos: [-17, 0, 7.6], radius: 2.2, label: 'Take the bus home', place: 'port' },
  portOffice: { pos: [14, 0, 4.4], radius: 2.2, label: 'Shipping office (contracts & shipments)', place: 'port' },
};

export const PLOT_RADIUS = 1.25;
export const NPC_RADIUS = 1.6;

type Box = [number, number, number, number];
const boxAt = ([x, z]: readonly [number, number], w: number, d = w): Box => [x - w / 2, z - d / 2, x + w / 2, z + d / 2];
const FENCE = 0.12, F = FARM_BOUNDS;
/** Gaps in the farm fence besides the main gate: the back gate to the north road, and the footbridge gate. */
export const BACK_GATE = { x0: -0.7, x1: 1.4 }, BRIDGE_GATE = { x0: -1.3, x1: 1.3 };
const wallX = (z: number, x0: number, x1: number): Box => [x0, z - FENCE, x1, z + FENCE];
const wallZ = (x: number, z0: number, z1: number): Box => [x - FENCE, z0, x + FENCE, z1];
/** Fences and the stream block the way on every farm. The stream is crossed on three bridges. */
export const FENCE_COLLIDERS: Box[] = [
  wallZ(F.minX, F.minZ, GATE.z0), wallZ(F.minX, GATE.z1, F.maxZ), wallZ(F.maxX, F.minZ, F.maxZ),
  wallX(F.minZ, F.minX, BACK_GATE.x0), wallX(F.minZ, BACK_GATE.x1, F.maxX), wallX(F.maxZ, F.minX, BRIDGE_GATE.x0), wallX(F.maxZ, BRIDGE_GATE.x1, F.maxX),
  [-90, STREAM_Z - 0.7, ROAD_X - 1.7, STREAM_Z + 0.7], [ROAD_X + 1.7, STREAM_Z - 0.7, -1, STREAM_Z + 0.7],
  [1, STREAM_Z - 0.7, EAST_ROAD_X - 1.5, STREAM_Z + 0.7], [EAST_ROAD_X + 1.5, STREAM_Z - 0.7, 90, STREAM_Z + 0.7],
];
/** The village, the pool and the big tree: only near the home farm. */
export const VILLAGE_COLLIDERS: Box[] = [boxAt(ESTATE_SPOTS.villa, 5.6, 4), ...HOUSES.map(h => boxAt(h.pos, 3.6)), boxAt(BAOBAB, 1.8), boxAt([-16.8, 4.2], 1.9, 4.2), boxAt(RIVAL_HOUSE, 4.8, 3.4), boxAt([POOL.x, POOL.z - 1], 7.4, 7)];
/** Solid once built. */
export const ESTATE_COLLIDERS: Partial<Record<string, Box>> = {
  villa: boxAt(ESTATE_SPOTS.villa, 6.4, 5), fountain: boxAt(ESTATE_SPOTS.fountain, 2.6), hens: boxAt(ESTATE_SPOTS.hens, 2.4, 2), fishpond: boxAt(ESTATE_SPOTS.fishpond, 4.4),
  statue: boxAt(ESTATE_SPOTS.statue, 1.8), stall: boxAt(ESTATE_SPOTS.stall, 2.2, 1.6), kitchen: boxAt(ESTATE_SPOTS.kitchen, 3.4, 2.4), guesthouse: boxAt(ESTATE_SPOTS.guesthouse, 6, 4.2),
  teaFactory: boxAt(ESTATE_SPOTS.teaFactory, 7, 4.6), plaza: boxAt(ESTATE_SPOTS.plaza, 8.4, 4), hotel: boxAt(ESTATE_SPOTS.hotel, 6.6, 4.2), university: boxAt(ESTATE_SPOTS.university, 13, 4.8),
  stadium: boxAt(ESTATE_SPOTS.stadium, 15.6, 12.4), fuelStation: boxAt([ESTATE_SPOTS.fuelStation[0] - 2.6, ESTATE_SPOTS.fuelStation[1] - 2.6], 3, 2),
  villageWell: boxAt(ESTATE_SPOTS.villageWell, 1.6), school: boxAt(ESTATE_SPOTS.school, 6.6, 3.8), clinic: boxAt(ESTATE_SPOTS.clinic, 5, 3.8),
};
/** The same box, grown with the building in it. */
export function estateCollider(estate: GameState['estate'], id: string): Box[] {
  const box = ESTATE_COLLIDERS[id];
  if (!box) return [];
  const { wide, dz } = estateSize(estate, id), [x, z] = ESTATE_SPOTS[id as keyof typeof ESTATE_SPOTS];
  return [[x + (box[0] - x) * wide, z + dz + (box[1] - z) * wide, x + (box[2] - x) * wide, z + dz + (box[3] - z) * wide]];
}
/** Bought drying racks stand along the east road, one by one from the north. Any more go up as shelves in the shed. */
export const ROADSIDE_RACKS: [number, number][] = [-9, -6.6, -4.2, -1.8, 0.6, 3].map(z => [16.35, z]);
export const rackColliders = (n: number): Box[] => (n > 0 ? [boxAt([16.35, (ROADSIDE_RACKS[0][1] + ROADSIDE_RACKS[Math.min(n, ROADSIDE_RACKS.length) - 1][1]) / 2], 1.4, Math.min(n, ROADSIDE_RACKS.length) * 2.4 - 0.4)] : []);
/** The golden ginger statue in the yard, once it is up. */
export const STATUE_POS: [number, number] = [2.5, -7.5];
export const STATUE_COLLIDER: Box = boxAt(STATUE_POS, 1.2);
export const PORT_COLLIDERS: Box[] = [boxAt([-15.5, -1], 5.4, 5.4), boxAt([15.5, -2], 5.4, 5.4), boxAt([14, 7.4], 5, 3)];

/** Axis-aligned blockers on the ground plane: [minX, minZ, maxX, maxZ]. */
const footing = (b: { pos: readonly [number, number, number] }, f: Footprint): Box => boxAt([b.pos[0] + f.dx, b.pos[2] + f.dz], f.w, f.d);
export const yardColliders = (warehouse: number, office: number, tank: number): Box[] => [
  footing(BUILDINGS.warehouse, warehouseSize(warehouse)), footing(BUILDINGS.office, officeSize(office)), boxAt([TANK_POS[0], TANK_POS[2]], 1.8 * tankSize(tank)),
  [TRUCK_POS[0] - 1.2, TRUCK_POS[2] - 2.3, TRUCK_POS[0] + 1.2, TRUCK_POS[2] + 2.3],
  [BUILDINGS.shed.pos[0] - 1.9, BUILDINGS.shed.pos[2] - 1.4, BUILDINGS.shed.pos[0] + 1.9, BUILDINGS.shed.pos[2] + 0.6],
];

export function targetPosition(t: Target, plots: { x: number; z: number }[]): Vector3 {
  if (t.kind === 'plot') return new Vector3(...plotPosition(plots[t.id].x, plots[t.id].z));
  if (t.kind === 'npc') return new Vector3(...personSpot(t.id).pos);
  return new Vector3(...STATIONS[t.id].pos);
}

export function targetRadius(t: Target) {
  return t.kind === 'plot' ? PLOT_RADIUS : t.kind === 'npc' ? NPC_RADIUS : STATIONS[t.id].radius;
}
