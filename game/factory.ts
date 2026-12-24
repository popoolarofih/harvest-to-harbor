// Factory hands work through signed contracts, nearest deadline first: reserve what is ready, then make what is missing.
import { factoryPace, millCare, recipeMakes } from './machines';
import { FACTORY_KG_PER_WORKER, GRIND_MAX_MOISTURE, GRIND_YIELD, PRODUCTS, RECIPES, UPGRADES, type Recipe, type RecipeId } from './config';
import { buyerOf, exportReadiness, getReservedKg, isExport, repackForContract, reserveStock } from './contracts';
import { crewPace } from './crew';
import { DEFAULT_PREP, dryKgOf, finishDrying, grindBatch, isReservedNow, prepPlan, rackSpaceKg, recipePlan, runRecipe, startProcessing } from './economy';
import { managerOf } from './manager';
import { gradeAtLeast, gradeForBatch } from './quality';
import { availableWorkers, formatKg, storedKg, warehouseCapacity } from './state';
import type { Batch, Contract, GameState, Packaging, PrepChoices, Product, QualityGrade } from './types';

/** Kilos the factory can handle in a day: washing, bagging, milling and pressing all draw on it. */
export const factoryCapacity = (s: GameState, workers: number) =>
  Math.floor(workers * FACTORY_KG_PER_WORKER * factoryPace(s) * (managerOf(s)?.strength === 'factory' ? 1.25 : 1) * (crewPace(s) / (managerOf(s)?.strength === 'field' ? 1.25 : 1)));
export const factoryHands = (s: GameState) => Math.min(s.automation.processingWorkers ?? 0, availableWorkers(s));

export interface OrderWork {
  contractId: number;
  /** Set aside for this order after today's work. */
  readyKg: number;
  /** Dried weight on the racks that this order can expect. */
  racksKg: number;
  /** What the crew did for it today, in a few words each. */
  did: string[];
  /** The one thing holding it up, if anything. */
  problem: string | null;
}
export interface FactoryDay { state: GameState; orders: OrderWork[]; kgLeft: number }

/** Staff do the job: no player energy, pop-ups or log lines. Returns the same state when it could not be done. */
function byCrew(s: GameState, job: (s: GameState) => GameState): { state: GameState; why: string | null } {
  const lent = { ...s, energy: Number.MAX_SAFE_INTEGER }, after = job(lent);
  if (after.nextId === s.nextId) return { state: s, why: after.toast };
  return { state: { ...after, energy: s.energy, toast: s.toast, log: s.log, lastInspection: s.lastInspection }, why: null };
}

/** Takes `kg` off a batch into one of its own, so a job uses only what it needs. */
function takeFrom(s: GameState, b: Batch, kg: number): { state: GameState; id: number } {
  if (b.kg - kg < 1) return { state: s, id: b.id };
  return { state: { ...s, nextId: s.nextId + 1, batches: [...s.batches.map(x => (x.id === b.id ? { ...x, kg: x.kg - kg } : x)), { ...b, id: s.nextId, kg, reservedFor: null }] }, id: s.nextId };
}

export function workOnContracts(start: GameState, workers: number): FactoryDay {
  let s = start, left = factoryCapacity(start, workers);
  const free = (b: Batch) => !isReservedNow(s, b);
  const orders = s.contracts.filter(c => c.status === 'active').sort((a, b) => a.deadlineDay - b.deadlineDay);
  /** Kilos already drying that no earlier order is counting on, at the weight they will have when bagged. */
  const dryWeight = (dryMatterKg: number) => dryMatterKg / 0.9;
  let racksFree = 0;
  const countRacks = () => s.dryingJobs.reduce((t, j) => t + dryWeight(j.dryMatterKg), 0);
  racksFree = countRacks();

  /** Take finished racks down when an order is waiting for them. */
  const bagRacks = (packaging: Packaging, did: string[]) => {
    for (const job of s.dryingJobs.filter(j => j.moisture <= GRIND_MAX_MOISTURE)) {
      const kg = dryKgOf(job);
      if (left <= 0) return;
      if (storedKg(s) + kg > warehouseCapacity(s)) return 'The warehouse is full, so finished racks cannot be bagged.';
      const r = byCrew(s, x => finishDrying(x, job.id, packaging));
      if (r.why) return r.why;
      s = r.state; left -= kg; racksFree = Math.max(0, racksFree - dryWeight(job.dryMatterKg)); did.push(`bagged ${formatKg(kg)}`);
    }
  };

  /** Wash, slice and rack enough fresh ginger for `dryKg` of dried. */
  const dryMore = (dryKg: number, minGrade: QualityGrade, clean: boolean, did: string[]): string | undefined => {
    let need = dryKg, poor = false;
    const choices: PrepChoices[] = [DEFAULT_PREP, { ...DEFAULT_PREP, sort: 'strict' }];
    for (const b of s.batches.filter(x => x.product === 'fresh' && free(x)).sort((a, z) => z.quality - a.quality)) {
      if (need <= 1 || left < 50) break;
      const pass = (c: PrepChoices) => gradeAtLeast(gradeForBatch({ product: 'dried', quality: prepPlan(b, c, 1).quality, moisture: 10, packaging: 'sealed' }), minGrade);
      const choice = choices.find(pass);
      if (!choice) { poor = true; continue; }
      const perKg = dryWeight(prepPlan(b, choice, 1).dryMatterKg);
      const kg = Math.max(50, Math.min(b.kg, need / perKg, left, rackSpaceKg(s)));
      if (rackSpaceKg(s) < 50) return 'The drying racks are full. More can start when a rack is bagged.';
      if (b.kg < 50) continue;
      const go = (c: PrepChoices) => byCrew(s, x => { const t = takeFrom(x, b, kg); const n = startProcessing(t.state, t.id, c); return n.dryingJobs.length > x.dryingJobs.length ? n : { ...x, toast: n.toast }; });
      let r = go(choice);
      // Short of water, a rinse will do for buyers at home.
      if (r.why && !clean && prepPlan(b, choice, kg).litres > s.water && minGrade !== 'A' && minGrade !== 'Premium') r = go({ ...choice, wash: 'rinse' });
      if (r.why) return prepPlan(b, choice, kg).litres > s.water ? `Washing needs ${prepPlan(b, choice, kg).litres.toLocaleString()} L of water and the tank has ${Math.round(s.water).toLocaleString()} L.` : r.why;
      s = r.state; left -= kg; need -= kg * perKg; did.push(`put ${formatKg(kg)} of fresh ginger on the racks`);
    }
    if (need <= 1) return;
    if (left < 50) return 'The factory hands are at full stretch. Another pair of hands would speed this up.';
    return poor ? `Your fresh ginger is too poor for Grade ${minGrade}. The order needs a better harvest.` : `Needs about ${formatKg(need / dryWeight(prepPlan({ moisture: 80, quality: 80, kg: 1 } as Batch, DEFAULT_PREP, 1).dryMatterKg))} more fresh ginger from the fields.`;
  };

  const work = orders.map((c): OrderWork => {
    const did: string[] = [];
    const abroad = isExport(c);
    const setAside = () => {
      if (exportReadiness(s, c).repackKg > 0) { const before = s, after = repackForContract(s, c.id); if (after.cash < before.cash) { s = { ...after, toast: before.toast, log: before.log }; did.push('moved stock into sealed bags'); } }
      const had = getReservedKg(s, c.id), next = reserveStock(s, c.id);
      if (getReservedKg(next, c.id) > had) s = { ...next, toast: s.toast };
    };
    const short = () => Math.max(0, c.kg - getReservedKg(s, c.id));
    let problem: string | null = null, racksKg = 0;
    /** Make sure `dryKg` of dried ginger is on its way for this order. */
    const wantDried = (dryKg: number, grade: QualityGrade) => {
      const expected = Math.min(racksFree, dryKg);
      racksFree -= expected; racksKg = expected;
      if (dryKg - expected <= 1) return;
      const before = countRacks();
      problem = dryMore(dryKg - expected, grade, abroad, did) ?? null;
      racksKg += countRacks() - before;
    };
    setAside();
    if (short() <= 1) return { contractId: c.id, readyKg: Math.min(c.kg, Math.round(getReservedKg(s, c.id))), racksKg: 0, did, problem };

    if (c.product === 'dried') {
      const full = bagRacks(abroad ? 'sealed' : s.automation.bagPackaging, did);
      setAside();
      if (short() > 1) wantDried(short(), c.minGrade);
      problem = full ?? problem;
    } else {
      // Everything else is made from something: dried ginger or soybeans go in, the product comes out.
      const recipe = c.product === 'powder' ? null : (Object.keys(RECIPES) as RecipeId[]).find(id => (RECIPES[id] as Recipe).makes[c.product]);
      const spec: Recipe | null = recipe ? RECIPES[recipe] : null;
      const from: Product = spec?.from ?? 'dried', perKg = recipe ? recipeMakes(s, recipe)[c.product]! : GRIND_YIELD, machine = spec?.needs ?? 'mill';
      if (c.product === 'soybean') problem = `Needs ${formatKg(short())} more soybeans from the fields.`;
      else if (!s.upgrades[machine]) problem = `Needs a ${UPGRADES[machine].label.toLowerCase()} to make ${PRODUCTS[c.product].label.toLowerCase()}. Buy one in Business.`;
      else {
        const full = from === 'dried' ? bagRacks('sealed', did) : undefined;
        for (const b of s.batches.filter(x => x.product === from && free(x) && x.moisture <= (spec?.maxMoisture ?? GRIND_MAX_MOISTURE) && !(abroad && x.soiled)).sort((a, z) => z.quality - a.quality)) {
          const kg = Math.min(b.kg, short() / perKg, left);
          if (kg < 1) break;
          const quality = recipe ? recipePlan(s, b, recipe).quality : b.quality - 2 + millCare(s);
          if (!gradeAtLeast(gradeForBatch({ product: c.product, quality, moisture: PRODUCTS[c.product].liquid ? 0 : 9, packaging: 'sealed', soiled: b.soiled }), c.minGrade)) { problem = `Your ${PRODUCTS[from].label.toLowerCase()} is too poor for Grade ${c.minGrade}.`; continue; }
          const r = byCrew(s, x => { const t = takeFrom(x, b, kg); const n = recipe ? runRecipe(t.state, t.id, recipe) : grindBatch(t.state, t.id, 'sealed'); return n.batches.some(m => m.product === c.product && m.id >= t.state.nextId) ? n : { ...x, toast: n.toast }; });
          if (r.why) { problem = r.why; break; }
          s = r.state; left -= kg; did.push(`made ${formatKg(kg * perKg)} of ${PRODUCTS[c.product].label.toLowerCase()}`);
          setAside();
        }
        if (short() > 0.5) {
          const input = short() / perKg;
          if (from === 'soybean') problem ??= left < 1 ? 'The factory hands are at full stretch today.' : `Needs about ${formatKg(input)} more soybeans from the fields.`;
          else { const was: string | null = problem; wantDried(input, c.minGrade); problem ??= was; }
          problem = full ?? problem;
        }
      }
    }
    return { contractId: c.id, readyKg: Math.min(c.kg, Math.round(getReservedKg(s, c.id))), racksKg: Math.round(racksKg), did, problem };
  });
  return { state: s, orders: work, kgLeft: Math.max(0, left) };
}

/** What a morning in the factory would do from here. Nothing is changed: the Trade screen shows it as a plan. */
export const planFactory = (s: GameState, workers = Math.max(1, factoryHands(s))) => workOnContracts(s, workers).orders;

/** Rough kilos of handling left before every open order is filled, for deciding how many hands the factory needs. */
export function factoryBacklog(s: GameState): number {
  return s.contracts.filter(c => c.status === 'active' && c.product !== 'soybean').reduce((sum, c: Contract) => {
    const short = Math.max(0, c.kg - exportReadiness(s, c).readyKg);
    const recipe = (Object.keys(RECIPES) as RecipeId[]).find(id => (RECIPES[id] as Recipe).makes[c.product]);
    if (c.product === 'dried' || c.product === 'powder') return sum + short * (c.product === 'powder' ? 2 : 1);
    return sum + (recipe ? short / recipeMakes(s, recipe)[c.product]! : 0);
  }, 0);
}

export const orderSummary = (s: GameState, w: OrderWork) => {
  const c = s.contracts.find(x => x.id === w.contractId)!;
  return `Factory hands for ${buyerOf(c).name}: ${w.did.join(', ')}. ${w.readyKg.toLocaleString()} of ${c.kg.toLocaleString()} kg ready.`;
};
