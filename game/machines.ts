// Equipment never tops out. The first purchase installs a machine; every one after that makes it a level better.
// Capacities and speeds climb by the same step for ever. Savings and extraction close in on a limit that is never
// quite reached, so another level always helps but nothing ever becomes free.
import { COMPANY_TRUCK, DIGGER_YIELD_BONUS, DRYING_RACK_KG, EXPORT_OFFICE_FEE_DISCOUNT, FACTORY_SEALED_DISCOUNT, RACK_UPGRADE_KG, RECIPES, TANK_UPGRADE_LITRES, TRACTOR_PREP_DISCOUNT, WAREHOUSE_UPGRADE_KG, WATER_PER_PLOT, type Recipe, type RecipeId, type UpgradeId } from './config';
import type { GameState, Product, Upgrades } from './types';

type Has = { upgrades: Upgrades };
/** Bought by the piece rather than by level: each one simply adds more room. */
const COUNTED = { warehouse: 'warehouseLevel', tank: 'tankLevel', racks: 'rackLevel' } as const;
export type MachineId = Exclude<UpgradeId, keyof typeof COUNTED | 'land'>;
export const isCounted = (id: UpgradeId): id is keyof typeof COUNTED => id in COUNTED;
export const isMachine = (id: UpgradeId): id is MachineId => id !== 'land' && !isCounted(id);
/** Levels added since the machine was bought. */
export const extraLevels = (s: Has, id: MachineId) => s.upgrades.marks?.[id] ?? 0;
/** How many are owned, or which level a machine has reached. 0 means none. */
export const equipmentLevel = (s: Has, id: UpgradeId): number =>
  id === 'land' ? s.upgrades.landLeased : isCounted(id) ? s.upgrades[COUNTED[id]] ?? 0 : s.upgrades[id] ? 1 + extraLevels(s, id) : 0;
/** What the next level costs against the first price. Climbs steadily, so it stays within reach of a growing farm. */
export const levelPrice = (level: number) => (level < 1 ? 1 : 0.6 + 0.4 * level);
/** What everything bought for one kind of equipment cost in all. */
export const levelsWorth = (level: number) => (level < 1 ? 0 : 1 + (level - 1) * 0.6 + 0.2 * level * (level - 1));

/** Goes from 0 towards 1, a step each level, without arriving. */
const toward = (n: number, step: number) => 1 - (1 - step) ** n;

const RATES = {
  dripLitres: (n: number) => Math.round(160 + (WATER_PER_PLOT - 160) * (1 - toward(n, 0.12))),
  runningCost: (n: number) => 1 - 0.5 * toward(n, 0.12),
  extraction: (n: number) => 1 + 0.2 * toward(n, 0.12),
  millCare: (n: number) => 8 * toward(n, 0.12),
  sunDry: (n: number) => 1.3 + 0.15 * n,
  wetDry: (n: number) => 4 + n,
  factoryPace: (n: number) => 1 + 0.2 * n,
  sealedCost: (n: number) => (1 - FACTORY_SEALED_DISCOUNT) * (1 - 0.5 * toward(n, 0.1)),
  nightPump: (n: number) => 800 * n,
  tractorPace: (n: number) => 2 + 0.5 * n,
  prepCost: (n: number) => (1 - TRACTOR_PREP_DISCOUNT) * (1 - 0.5 * toward(n, 0.1)),
  diggerPace: (n: number) => 3 + n,
  diggerYield: (n: number) => 1 + DIGGER_YIELD_BONUS + 0.09 * toward(n, 0.15),
  truckCost: (n: number) => 1 - 0.5 * toward(n, 0.1),
  paperwork: (n: number) => (1 - EXPORT_OFFICE_FEE_DISCOUNT) * (1 - toward(n, 0.12)),
};
const rate = (id: MachineId, r: (n: number) => number) => (s: Has) => (s.upgrades[id] ? r(extraLevels(s, id)) : 1);

export const rackCapacity = (s: Has) => DRYING_RACK_KG * (s.upgrades.factory ? 2 + extraLevels(s, 'factory') : 1) + (s.upgrades.rackLevel ?? 0) * RACK_UPGRADE_KG;
export const dripLitres = (s: Has) => RATES.dripLitres(extraLevels(s, 'irrigation'));
/** Labour, diesel and upkeep of a run on the mill, the press or the still. */
export const runningCost = (s: Has, id: 'mill' | 'oilPress' | 'still') => rate(id, RATES.runningCost)(s);
/** Quality a finer mill saves. */
export const millCare = (s: Has) => (s.upgrades.mill ? RATES.millCare(extraLevels(s, 'mill')) : 0);
export const sunDrying = rate('solarDryer', RATES.sunDry);
/** Moisture a solar tunnel still takes out on a wet day. */
export const wetDayDrying = (s: Has) => RATES.wetDry(extraLevels(s, 'solarDryer'));
export const factoryPace = rate('factory', RATES.factoryPace);
export const sealedCost = rate('factory', RATES.sealedCost);
export const nightPumping = (s: Has) => (s.upgrades.solarPump ? RATES.nightPump(extraLevels(s, 'solarPump')) : 0);
export const tractorPace = rate('tractor', RATES.tractorPace);
export const tractorPrepCost = rate('tractor', RATES.prepCost);
export const diggerPace = rate('digger', RATES.diggerPace);
export const diggerYield = rate('digger', RATES.diggerYield);
export const truckRates = (s: Has) => { const k = RATES.truckCost(extraLevels(s, 'companyTruck')); return { base: COMPANY_TRUCK.baseMult * k, perKg: COMPANY_TRUCK.perKgMult * k, breakdown: COMPANY_TRUCK.breakdownMult * k }; };
export const paperworkCost = rate('exportOffice', RATES.paperwork);
/** Kilos out per kilo in. Better presses and stills draw more oil; nothing else can grow. */
export function recipeMakes(s: Has, id: RecipeId): Partial<Record<Product, number>> {
  const r: Recipe = RECIPES[id];
  if (id === 'soyFlour') return r.makes;
  const more = rate(r.needs, RATES.extraction)(s);
  return Object.fromEntries(Object.entries(r.makes).map(([p, per]) => [p, p === 'soyCake' ? per : per * more]));
}

const pct = (k: number) => { const n = Math.round(k * 1_000) / 10; return `${n}%`; };
const cost = (n: number) => (n ? `runs at ${pct(RATES.runningCost(n))} of the usual cost` : 'runs at the usual cost');
const times = (k: number) => `${Math.round(k * 100) / 100} times`;
const kg = (n: number) => `${n.toLocaleString()} kg`;
/** What a machine does with `n` levels on top of the first. Shown for today and for the next level, side by side. */
const DOES: Record<MachineId, (n: number) => string> = {
  irrigation: n => `${RATES.dripLitres(n)} L to water a bed`,
  mill: n => (n ? `milling costs ${pct(RATES.runningCost(n))} of the usual, powder quality up ${RATES.millCare(n).toFixed(1)}` : 'mills at the usual cost'),
  oilPress: n => `${pct(0.17 * RATES.extraction(n))} oil from the beans, ${cost(n)}`,
  still: n => `${(22 * RATES.extraction(n)).toFixed(1)} kg of oil a tonne, ${cost(n)}`,
  solarDryer: n => `dries ${times(RATES.sunDry(n))} as fast as open racks`,
  factory: n => `${kg(DRYING_RACK_KG * (2 + n))} of racks, ${n ? `hands work ${times(RATES.factoryPace(n))} as fast` : 'hands work at the usual speed'}, sealed bags at ${pct(RATES.sealedCost(n))} of the price`,
  solarPump: n => (n ? `pumps ${RATES.nightPump(n).toLocaleString()} L into the tank every night` : 'pumps for free when you ask'),
  tractor: n => `crews prepare and plant ${times(RATES.tractorPace(n))} as many beds, at ${pct(RATES.prepCost(n))} of the cost`,
  digger: n => `crews lift ${times(RATES.diggerPace(n))} as many beds, harvests weigh ${pct(RATES.diggerYield(n) - 1)} more`,
  companyTruck: n => `haulage at ${pct(COMPANY_TRUCK.perKgMult * RATES.truckCost(n))} of the usual rate`,
  exportOffice: n => `export paperwork at ${pct(RATES.paperwork(n))} of the usual fee`,
};
export function levelText(s: Has, id: MachineId, ahead = 1): { now: string; next: string } {
  const n = extraLevels(s, id);
  return { now: DOES[id](n), next: DOES[id](n + ahead) };
}
export const COUNTED_ADDS = { warehouse: `+${kg(WAREHOUSE_UPGRADE_KG)}`, tank: `+${TANK_UPGRADE_LITRES.toLocaleString()} L`, racks: `+${kg(RACK_UPGRADE_KG)}` };
