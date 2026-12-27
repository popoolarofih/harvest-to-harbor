import {
  COMPOUND_SITES, compoundSite, BASE_ENERGY, BASE_PRICES, DEFAULT_PROFILE, FX_BASE, FUEL_PRICE, LITRES_PER_FUEL_LITRE, PLOT_COLS, PLOT_ROWS, PREP, STARTING_CASH, TANK_BASE_LITRES, TANK_UPGRADE_LITRES,
  WAREHOUSE_BASE_KG, WAREHOUSE_UPGRADE_KG, WORKER_ENERGY,
} from './config';
import { createRng } from './rng';
import { initialMissions } from './campaign';
import { describeLevelUp, levelFromXp } from './levels';
import { CAMPAIGN } from './missions';
import type { AdventureState, CompoundSiteId, GameState, LogLine, PlayerProfile, Plot } from './types';
import { estateEnergy, estatePerk } from './estateData';
import { initialOwner, ownerEnergy } from './ownerData';
import { initialShop } from './shopData';
import { initialVillage } from './villageStart';
import { buildForecast, initialWeatherQueue } from './weather';
import { calculateCrewPerks, generateInitialCandidates } from './workers';

const LOG_LIMIT = 60;

/** Terrain is fixed: row D sits low by the stream (wet, fertile), row A is upland (dry, lean). */
const ROWS = [
  { drainage: 0.85, fertility: 45, moisture: 38 },
  { drainage: 0.65, fertility: 55, moisture: 45 },
  { drainage: 0.45, fertility: 62, moisture: 55 },
  { drainage: 0.25, fertility: 72, moisture: 65 },
  // The South Field across the stream: rich silt by the water, rising to sandy upland.
  { drainage: 0.35, fertility: 78, moisture: 62 },
  { drainage: 0.5, fertility: 70, moisture: 54 },
  { drainage: 0.65, fertility: 62, moisture: 47 },
  { drainage: 0.8, fertility: 54, moisture: 40 },
];

export function makePlot(id: number, x: number, z: number, compound?: CompoundSiteId): Plot {
  // Past the first eight rows the land keeps rolling: the same rise from wet silt to dry upland, over and over.
  const r = z % ROWS.length, site = compound ? compoundSite(compound).rows[r < PLOT_ROWS ? r : 2 * PLOT_ROWS - 1 - r] : null;
  const row = site ?? ROWS[z < ROWS.length ? z : PLOT_ROWS + (z % PLOT_ROWS)];
  const plot: Plot = {
    id, x, z, status: 'empty', drainage: row.drainage, fertility: row.fertility + (x % 2 ? 4 : -3), moisture: row.moisture,
    health: 100, growth: 0, ridged: false, seed: null, stand: 0, germinated: false, daysReady: 0, issue: null,
    organicMatter: (site?.organicMatter ?? 35 + (z < ROWS.length ? z : PLOT_ROWS + (z % PLOT_ROWS)) * 3) + (x % 2 ? 2 : -2),
    compaction: 20 - ((z % PLOT_ROWS) * 2),
    diseasePressure: { rot: 0, leafSpot: 0, pest: 0 },
    cropHistory: [],
  };
  return compound ? { ...plot, compound } : plot;
}

export function createInitialPlots(): Plot[] {
  return Array.from({ length: PLOT_COLS * PLOT_ROWS }, (_, id) => makePlot(id, id % PLOT_COLS, Math.floor(id / PLOT_COLS)));
}

const block = (cols: number[], rows: number[]) => cols.flatMap(x => rows.map(z => ({ x, z })));
const NORTH = [0, 1, 2, 3], SOUTH_NEAR = [4, 5], SOUTH_FAR = [6, 7];
/** Where each leased hectare's 8 beds go, in the order the land is leased. Rows E-H are the South Field across the stream. */
const HOME_HECTARES = [block([4, 5], NORTH), block([0, 1, 2, 3], SOUTH_NEAR), block([0, 1, 2, 3], SOUTH_FAR), block([4, 5], [...SOUTH_NEAR, ...SOUTH_FAR])];
const COMPOUND_HECTARES = [block([4, 5], NORTH), block([6, 7], NORTH), ...HOME_HECTARES.slice(1)];

/** Columns across the open land past the south road, and beds along a hectare there. */
export const FAR_COLS = 16;
/** Once the land round the farm is full, hectares go down four to a strip, west to east, strip after strip going south. */
const farHectare = (n: number) => { const col = (n % (FAR_COLS / 4)) * 4, row = 2 * PLOT_ROWS + 2 * Math.floor(n / (FAR_COLS / 4)); return block([col, col + 1, col + 2, col + 3], [row, row + 1]); };

/** The beds of the `lease`-th (0-based) extra hectare. Plot ids always equal their index in `plots`. */
export function leasedPlots(startId: number, lease: number, compound?: CompoundSiteId): Plot[] {
  const near = compound ? COMPOUND_HECTARES : HOME_HECTARES;
  return (near[lease] ?? farHectare(lease - near.length)).map(({ x, z }, i) => makePlot(startId + i, x, z, compound));
}

/** The 16 beds of a newly bought compound. */
export function compoundPlots(startId: number, compound: CompoundSiteId): Plot[] {
  return Array.from({ length: PLOT_COLS * PLOT_ROWS }, (_, i) => makePlot(startId + i, i % PLOT_COLS, Math.floor(i / PLOT_COLS), compound));
}

/** Beds on one farm: the home farm when `compound` is undefined. */
export const plotsAt = (plots: Plot[], compound?: CompoundSiteId) => plots.filter(p => p.compound === compound);

export const initialAdventure = (): AdventureState => ({
  bonds: {}, lastChat: {}, lastGift: {}, milestones: [], relics: [], expedition: null, lastExpeditionDay: 0, completed: {},
  lastRaceDay: 0, bestRace: null, lastCraneDay: 0, bestCrane: 0,
});

export function initialState(seed = 20261010): GameState {
  const rng = createRng(seed);
  const weatherQueue = initialWeatherQueue(rng);
  const forecast = buildForecast(rng, weatherQueue, 1);
  return {
    day: 1, cash: STARTING_CASH, energy: BASE_ENERGY, xp: 0, reputation: 10, level: 1,
    rng: rng.state(),
    plots: createInitialPlots(), batches: [], dryingJobs: [], nextId: 1,
    water: TANK_BASE_LITRES, irrigationCondition: 100,
    automation: {
      irrigationThreshold: 45,
      irrigationDailyLimit: 4,
      autoPump: false,
      autoFertilize: false,
      fertilizerDailyLimit: 2,
      autoCoverRacks: false,
      fieldWorkers: 0,
      autoPlant: false,
      prepMethod: 'ridge',
      plantSeed: 'improved',
      autoMaintain: true,
      autoWater: true,
      autoTreat: true,
      autoGapFill: true,
      autoHarvest: true,
      processingWorkers: 0,
      autoOpenRacks: true,
      autoBagRacks: false,
      bagPackaging: 'bulk',
      autoMill: false,
      millPackaging: 'sealed',
      autoReserve: false,
      workContracts: true,
      autoShip: false,
    },
    stock: { local: 0, improved: 0, certified: 0, soybean: 0, fertilizer: 0, compost: 0 },
    opSeq: 1,
    crewShift: { day: 0, beds: 0 },
    workers: 0,
    crew: [],
    candidates: generateInitialCandidates(rng),
    ledger: [],
    prestige: [],
    recurringGoals: [],
    cooperativeEvents: [],
    coopRoadBenefitDays: 0,
    sandboxMode: false,
    difficulty: 'normal',
    upgrades: {
      irrigation: false, warehouseLevel: 0, tankLevel: 0, insurance: false, mill: false, solarDryer: false, factory: false, landLeased: 0, rackLevel: 0,
      oilPress: false, still: false, solarPump: false, tractor: false, digger: false, companyTruck: false, exportOffice: false,
    },
    weather: 'sunny', weatherQueue, forecast,
    market: { ...BASE_PRICES }, fxRate: FX_BASE, priceHistory: [{ day: 1, ...BASE_PRICES }],
    events: [], log: [{ day: 1, text: 'Your uncle hands you 2 hectares outside Kafanchan. The season starts now.', severity: 'info' }],
    lastReport: null, lastInspection: null,
    finance: { revenue: 0, expenses: 0, wages: 0, insurancePremiums: 0, insurancePayouts: 0, interest: 0, maintenance: 0, logistics: 0 },
    missions: initialMissions(),
    stats: { harvestedKg: 0, freshSoldKg: 0, processedKg: 0, safeDriedKg: 0, powderKg: 0, exportedKg: 0 },
    flags: { talked: { baba: 0, amaka: 0, chinedu: 0, hauwa: 0 }, stormDay: null, stormOutcome: null, exportUnlocked: false, shipments: 0 },
    missionBase: 0,
    story: { speaker: CAMPAIGN[0].npc, title: `Mission 1: ${CAMPAIGN[0].title}`, text: CAMPAIGN[0].intro },
    contracts: [], shipments: [], loans: [], compounds: [], creditBlocked: false, levelUp: null,
    toast: 'Welcome to your first ginger season.',
    profile: { ...DEFAULT_PROFILE },
    adventure: initialAdventure(), estate: { owned: [] }, manager: null, owner: initialOwner(),
    shop: initialShop(), season: { id: '', points: 0, xp: 0, got: [], pass: false }, week: { id: 0, base: 0, best: 0 }, village: initialVillage(),
  };
}

/** The bed your uncle left ready to dig. */
export const FIRST_RIPE_BED = 4;
/** What a new player starts with: the opening farm, plus one ripe bed so the first harvest and sale take a minute, not weeks. */
export function newSeason(seed?: number): GameState {
  const s = initialState(seed);
  return {
    ...s,
    plots: s.plots.map(p => (p.id === FIRST_RIPE_BED ? { ...p, status: 'ready', crop: 'ginger', seed: 'improved', growth: 100, germinated: true, stand: 0.88, ridged: true } : p)),
    // The welcome card already says hello, so the first mission's message would be a second one to close.
    story: null, toast: '',
  };
}

/** A to Z, then AA, AB and on, like the columns of a spreadsheet. */
const rowLetters = (z: number): string => (z < 26 ? '' : rowLetters(Math.floor(z / 26) - 1)) + String.fromCharCode(65 + (z % 26));
export const plotName = (p: Pick<Plot, 'x' | 'z'> & { compound?: CompoundSiteId }) =>
  `${p.compound ? `${compoundSite(p.compound).code}-` : ''}${rowLetters(p.z)}${p.x + 1}`;
/** A few names spelled out, and a count for the rest: a big farm would fill the page. */
export const listSome = (names: string[], most = 8) => names.slice(0, most).join(', ') + (names.length > most ? ` and ${names.length - most} more` : '');
export const COMPOUND_IDS = COMPOUND_SITES.map(c => c.id);
export const effectiveDrainage = (p: Plot) =>
  Math.max(0.1, Math.min(1, (p.drainage + (p.ridged ? PREP.ridge.drainageBonus : 0)) * (1 - (p.compaction ?? 20) * 0.003)));
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const money = (n: number) => `₦${Math.round(n).toLocaleString()}`;

export const tankCapacity = (s: GameState) => TANK_BASE_LITRES + s.upgrades.tankLevel * TANK_UPGRADE_LITRES;
export const warehouseCapacity = (s: GameState) => WAREHOUSE_BASE_KG + s.upgrades.warehouseLevel * WAREHOUSE_UPGRADE_KG;
export const stockKg = (s: GameState) =>
  s.stock
    ? (s.stock.local ?? 0) * 20 +
      (s.stock.improved ?? 0) * 20 +
      (s.stock.certified ?? 0) * 20 +
      (s.stock.soybean ?? 0) * 15 +
      (s.stock.fertilizer ?? 0) * 50 +
      (s.stock.compost ?? 0) * 25
    : 0;
export const storedKg = (s: GameState) => s.batches.reduce((sum, b) => sum + b.kg, 0) + stockKg(s);
export const hasEvent = (s: GameState, kind: GameState['events'][number]['kind']) => s.events.find(e => e.kind === kind);
/** Diesel to refill the tank from empty-ish; zero with a solar pump. */
/** Weights as players read them: whole kilos, but a few kilos of ginger oil keep a decimal. */
export const formatKg = (kg: number) => `${(kg < 20 ? Math.round(kg * 10) / 10 : Math.round(kg)).toLocaleString()} kg`;
export const pumpCost = (s: GameState, litres: number) => (s.upgrades.solarPump ? 0 : Math.round(Math.ceil(litres / LITRES_PER_FUEL_LITRE) * fuelPrice(s) * (s.manager?.id === 'dele' ? 0.5 : 1)));
export const fuelPrice = (s: GameState) => FUEL_PRICE * (hasEvent(s, 'fuelSpike')?.magnitude ?? 1) * (estatePerk(s, 'fuelStation') ? 0.7 : 1);
export const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;
export const availableWorkers = (s: GameState) => Math.floor(s.workers * (hasEvent(s, 'workerShortage')?.magnitude ?? 1));
export const maxEnergy = (s: GameState) => BASE_ENERGY + availableWorkers(s) * WORKER_ENERGY + calculateCrewPerks(s.crew ?? []).extraEnergy + estateEnergy(s.estate ?? { owned: [] }) + ownerEnergy(s);

/** Returns a reason the action can't happen, or null. */
export function blocked(s: GameState, need: { energy?: number; cash?: number }): string | null {
  if (need.energy && s.energy < need.energy) return 'Not enough energy. Eat something, hire workers or end the day.';
  if (need.cash && s.cash < need.cash) return `Not enough cash. You need ${money(need.cash)}.`;
  return null;
}
export const fail = (s: GameState, toast: string): GameState => ({ ...s, toast });

export function spend(s: GameState, cash: number, energy = 0): GameState {
  return { ...s, cash: s.cash - cash, energy: s.energy - energy, finance: { ...s.finance, expenses: s.finance.expenses + cash } };
}
export function earn(s: GameState, cash: number): GameState {
  return { ...s, cash: s.cash + cash, finance: { ...s.finance, revenue: s.finance.revenue + cash } };
}
/** Adds XP; crossing a level queues a level-up card listing what it unlocked. */
export function addXp(s: GameState, xp: number): GameState {
  const level = levelFromXp(s.xp + xp);
  if (level <= s.level) return { ...s, xp: s.xp + xp };
  const up = describeLevelUp(s.level, level);
  const merged = s.levelUp ? { ...up, unlocks: [...s.levelUp.unlocks, ...up.unlocks], title: up.title ?? s.levelUp.title } : up;
  return log({ ...s, xp: s.xp + xp, level, levelUp: merged }, { text: `Level ${level}${up.title ? `: ${up.title}` : ''}.${up.unlocks.length ? ` Unlocked: ${up.unlocks.join(', ')}.` : ''}`, severity: 'good' });
}
export function log(s: GameState, ...lines: LogLine[]): GameState {
  return { ...s, log: [...lines.map(l => ({ ...l, day: s.day })).reverse(), ...s.log].slice(0, LOG_LIMIT) };
}
export function updatePlot(s: GameState, id: number, patch: Partial<Plot>): GameState {
  return { ...s, plots: s.plots.map(p => (p.id === id ? { ...p, ...patch } : p)) };
}

export function updateProfile(s: GameState, patch: Partial<PlayerProfile>): GameState {
  return { ...s, profile: { ...s.profile, ...patch }, toast: 'Profile updated.' };
}
