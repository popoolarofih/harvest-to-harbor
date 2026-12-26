import { diggerPace } from './machines';
import { CASUAL_HARVEST_COST, HARVEST_BEDS_PER_WORKER } from './config';
import { estatePerk } from './estateData';
import { managerOf } from './manager';
import { harvestPlot } from './farm';
import { recordLedgerEntry } from './ledger';
import { availableWorkers, blocked, fail, formatKg, plural, storedKg, warehouseCapacity } from './state';
import type { GameState } from './types';

/** A well-fed crew, or one with a good organiser, gets through more in a day. */
export const crewPace = (s: GameState) => (estatePerk(s, 'kitchen') ? 1.2 : 1) * (estatePerk(s, 'plaza') ? 1.1 : 1) * (managerOf(s)?.strength === 'field' ? 1.25 : 1);

/** Beds a crew of this size can lift in one day. */
export const harvestCapacity = (s: GameState, workers: number) => Math.floor(workers * HARVEST_BEDS_PER_WORKER * diggerPace(s) * crewPace(s));

/** What one bed costs when day labourers lift it. Neighbours with clean water come for less. */
export const dayLabourCost = (s: GameState) => (estatePerk(s, 'villageWell') ? 1_000 : CASUAL_HARVEST_COST) * (managerOf(s)?.strength === 'savings' ? 0.5 : 1);

/** Beds already lifted by the crew today, by hand-off or on their own in the morning. */
export const crewBedsToday = (s: GameState) => (s.crewShift.day === s.day ? s.crewShift.beds : 0);

/** Counts beds against today's crew, so sending them out twice doesn't double their day. */
export const spendCrewDay = (s: GameState, beds: number): GameState => ({ ...s, crewShift: { day: s.day, beds: crewBedsToday(s) + beds } });

export interface HarvestPlan {
  /** Ready beds that would be lifted. */
  ids: number[];
  /** How many your own workers lift (already covered by wages), and how many need day labourers. */
  own: number;
  casual: number;
  cost: number;
}

/** Who would lift these ready beds right now, and what it costs. Drying staff stay at the racks. */
export function planHarvest(s: GameState, ids: number[]): HarvestPlan {
  const ready = ids.filter(id => s.plots[id]?.status === 'ready');
  const hands = Math.max(0, availableWorkers(s) - (s.automation.processingWorkers ?? 0));
  const own = Math.min(ready.length, Math.max(0, harvestCapacity(s, hands) - crewBedsToday(s)));
  const casual = ready.length - own;
  return { ids: ready, own, casual, cost: casual * dayLabourCost(s) };
}

/**
 * Sends people out to lift ready beds now. Same yield, soil and crop-history effects as harvesting by hand,
 * without the player's energy. Anything beyond what the hired crew can manage today goes to paid day labourers.
 */
export function sendHarvestCrew(s: GameState, ids: number[]): GameState {
  const plan = planHarvest(s, ids);
  if (!plan.ids.length) return fail(s, 'No beds are ready to harvest here yet.');
  const why = blocked(s, { cash: plan.cost });
  if (why) return fail(s, `Day labourers for ${plural(plan.casual, 'bed')}: ${why}`);
  const kgOf = (g: GameState) => g.batches.reduce((t, b) => t + b.kg, 0);
  let next = s;
  // Lend each harvest the energy it asks for, then hand the player's own back untouched.
  for (const id of plan.ids) next = { ...harvestPlot({ ...next, energy: Number.MAX_SAFE_INTEGER }, id), energy: s.energy };
  if (plan.own) next = spendCrewDay(next, plan.own);
  if (plan.cost) {
    next = { ...next, cash: next.cash - plan.cost, finance: { ...next.finance, expenses: next.finance.expenses + plan.cost } };
    next = recordLedgerEntry(next, { category: 'wages', amount: plan.cost, description: `Day labourers harvesting ${plural(plan.casual, 'bed')}` });
  }
  const who = plan.casual === 0 ? 'Your workers' : plan.own === 0 ? 'Day labourers' : 'Your workers and day labourers';
  const full = storedKg(next) > warehouseCapacity(next) ? ' The warehouse is over capacity: sell or process some today.' : '';
  return { ...next, toast: `${who} harvested ${plural(plan.ids.length, 'bed')}: ${formatKg(kgOf(next) - kgOf(s))}.${full}` };
}
