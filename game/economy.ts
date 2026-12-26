import {
  BUYERS, CUT, DRYING_COST_PER_KG, DRYING_RACK_KG, ENERGY, FACTORY_SEALED_DISCOUNT, GRIND_COST_PER_KG, GRIND_FUEL_PER_KG, GRIND_MAX_MOISTURE, GRIND_YIELD,
  HIRE_COST, IRRIGATION_REPAIR_COST, landLease, compoundSite, PACKAGING, PRODUCTS, RECIPES, SAFE_MOISTURE, SORT, UPGRADES, WAGE_PER_DAY, WASH, WATER_PER_PLOT, WORKER_ENERGY, type Recipe, type RecipeId, type UpgradeId,
} from './config';
import { lockedReason, staffPlaces, type UnlockId } from './levels';
import { checkSale, gradeForBatch, gradeLabel, inspectBatchReport } from './quality';
import { addXp, blocked, clamp, compoundPlots, earn, fail, formatKg, fuelPrice, leasedPlots, log, money, pumpCost, spend, tankCapacity } from './state';
import type { Batch, CompoundSiteId, DryingJob, GameState, Packaging, PrepChoices, Product, WorkerProfile } from './types';
import { autoIrrigate } from './irrigation';
import { farmHand, findHand } from './roster';
import { ROLE_DETAILS } from './workers';
import { equipmentLevel, extraLevels, isMachine, levelPrice, millCare, rackCapacity, recipeMakes, runningCost, sealedCost } from './machines';
import { recordLedgerEntry } from './ledger';

export const productName = (p: Product) => PRODUCTS[p].label.toLowerCase();

/** True only while the batch is held for a contract that is still open. Leftover tags from shipped/failed contracts don't count. */
export function isReservedNow(s: Pick<GameState, 'contracts'>, b: Pick<Batch, 'reservedFor'>): boolean {
  return b.reservedFor != null && s.contracts.some(c => c.id === b.reservedFor && c.status === 'active');
}

export function sellBatch(s: GameState, batchId: number, buyerId: string): GameState {
  const batch = s.batches.find(b => b.id === batchId), buyer = BUYERS.find(b => b.id === buyerId);
  if (!batch || !buyer) return fail(s, 'That sale is no longer available.');
  if (isReservedNow(s, batch)) return fail(s, 'This batch is reserved for an active contract. Release the reservation before selling.');
  const check = checkSale(s, batch, buyer);
  if (!check.ok) {
    const rejected = check.reason.startsWith('Rejected');
    const next = rejected ? log({ ...s, reputation: Math.max(0, s.reputation - 1) }, { text: `${buyer.name}: ${check.reason}`, severity: 'warning' }) : s;
    return { ...next, toast: check.reason, lastInspection: rejected ? inspectBatchReport(batch, s.day) : s.lastInspection };
  }
  const grade = gradeForBatch(batch), label = gradeLabel(grade);
  const stats = batch.product === 'fresh' ? { ...s.stats, freshSoldKg: s.stats.freshSoldKg + batch.kg } : s.stats;
  let next = earn({ ...s, stats, batches: s.batches.filter(b => b.id !== batchId) }, check.revenue);
  next = recordLedgerEntry(next, {
    id: `sale-batch-${batch.id}-${s.day}`,
    day: s.day,
    category: 'domesticSales',
    amount: check.revenue,
    referenceId: batch.id,
    description: `Sold ${formatKg(batch.kg)} ${label} ${productName(batch.product)} to ${buyer.name}`,
  });
  const logged = log(next, { text: `Sold ${formatKg(batch.kg)} ${label} ${productName(batch.product)} to ${buyer.name} for ${money(check.revenue)}.`, severity: 'good' });
  const rep = { ...logged, reputation: s.reputation + (grade === 'C' ? 0 : grade === 'B' ? 1 : 2), toast: `${buyer.name} paid ${money(check.revenue)} for ${label} ${productName(batch.product)}.` };
  return addXp(rep, batch.product === 'fresh' ? 30 : 60);
}

export const rackLoadKg = (s: GameState) => s.dryingJobs.reduce((sum, j) => sum + j.freshKg, 0);
export const rackSpaceKg = (s: GameState) => Math.max(0, rackCapacity(s) - rackLoadKg(s));

export const DEFAULT_PREP: PrepChoices = { wash: 'thorough', sort: 'standard', cut: 'sliced' };

/** What the washing, sorting and slicing stations will do to `kg` of a fresh batch. Used for the UI preview too. */
export function prepPlan(b: Batch, c: PrepChoices, kg = b.kg) {
  return {
    kg,
    keptKg: kg * SORT[c.sort].keep,
    cost: Math.round(kg * (DRYING_COST_PER_KG + WASH[c.wash].costPerKg + SORT[c.sort].costPerKg + CUT[c.cut].costPerKg)),
    litres: Math.round(kg * WASH[c.wash].litresPerKg),
    quality: clamp(b.quality + SORT[c.sort].quality + CUT[c.cut].quality, 5, 100),
    dryMatterKg: kg * SORT[c.sort].keep * (1 - b.moisture / 100) * CUT[c.cut].dryMatter,
    rate: CUT[c.cut].rate,
    soiled: c.wash === 'rinse',
  };
}

/** Wash → sort → slice, then onto the drying racks. Processes as much of the batch as the racks can hold. */
export function startProcessing(s: GameState, batchId: number, choices: PrepChoices = DEFAULT_PREP): GameState {
  const batch = s.batches.find(b => b.id === batchId);
  if (!batch || batch.product !== 'fresh') return fail(s, 'Only fresh ginger can be washed, sliced and dried.');
  const kg = Math.min(batch.kg, rackSpaceKg(s));
  if (kg < 50) return fail(s, `The drying racks are full (${rackCapacity(s).toLocaleString()} kg). Bag a batch first.`);
  const plan = prepPlan(batch, choices, kg);
  if (plan.litres > s.water) return fail(s, `A thorough wash needs ${plan.litres.toLocaleString()} L of clean water; the tank has ${s.water.toLocaleString()} L. Pump the borehole, or just rinse.`);
  const why = blocked(s, { energy: ENERGY.dry, cash: plan.cost });
  if (why) return fail(s, why);
  const job: DryingJob = { id: s.nextId, freshKg: plan.keptKg, dryMatterKg: plan.dryMatterKg, moisture: batch.moisture, quality: plan.quality, days: 0, covered: false, rate: plan.rate, soiled: plan.soiled };
  const rest = batch.kg - kg;
  const batches = rest > 1 ? s.batches.map(b => (b.id === batchId ? { ...b, kg: rest } : b)) : s.batches.filter(b => b.id !== batchId);
  let next: GameState = {
    ...spend(s, plan.cost, ENERGY.dry), water: s.water - plan.litres, nextId: s.nextId + 1, batches, dryingJobs: [...s.dryingJobs, job],
    stats: { ...s.stats, processedKg: s.stats.processedKg + kg },
  };
  if (plan.cost > 0) {
    next = recordLedgerEntry(next, {
      id: `process-job-${job.id}`,
      day: s.day,
      category: 'processingPackaging',
      amount: plan.cost,
      referenceId: job.id,
      description: `Washing, sorting & slicing fresh ginger into rack #${job.id}`,
    });
  }
  const culled = kg - plan.keptKg;
  return { ...next, toast: `${WASH[choices.wash].label}, ${SORT[choices.sort].label.toLowerCase()}${culled > 1 ? ` (${Math.round(culled)} kg culled)` : ''}, ${CUT[choices.cut].label.toLowerCase()}: ${Math.round(plan.keptKg)} kg on the racks for ${money(plan.cost)}.${rest > 1 ? ` ${Math.round(rest)} kg left in store.` : ''}` };
}
/** Kept for callers that only need the default processing choices. */
export const startDrying = (s: GameState, batchId: number) => startProcessing(s, batchId);

export function toggleCover(s: GameState, jobId: number): GameState {
  const job = s.dryingJobs.find(j => j.id === jobId);
  if (!job) return s;
  const why = blocked(s, { energy: ENERGY.cover });
  if (why) return fail(s, why);
  const dryingJobs = s.dryingJobs.map(j => (j.id === jobId ? { ...j, covered: !j.covered } : j));
  return { ...spend(s, 0, ENERGY.cover), dryingJobs, toast: job.covered ? 'Tarpaulin off: the slices are drying again.' : 'Racks covered: protected from rain, but no drying while covered.' };
}

export const dryKgOf = (j: DryingJob) => j.dryMatterKg / (1 - j.moisture / 100);
/** The factory packaging line makes sealed bags cheaper. */
export const packagingCost = (s: GameState, kg: number, p: Packaging) =>
  Math.round(kg * PACKAGING[p].costPerKg * (p === 'sealed' ? sealedCost(s) : 1));

/** Quality control and packing: take a rack off, inspect it, and bag it. */
export function finishDrying(s: GameState, jobId: number, packaging: Packaging = 'bulk'): GameState {
  const job = s.dryingJobs.find(j => j.id === jobId);
  if (!job) return s;
  const kg = dryKgOf(job), cost = packagingCost(s, kg, packaging);
  const why = blocked(s, { energy: ENERGY.bag, cash: cost });
  if (why) return fail(s, why);
  const batch: Batch = { id: s.nextId, product: 'dried', kg, quality: job.quality, moisture: job.moisture, createdDay: s.day, packaging, soiled: job.soiled };
  const report = inspectBatchReport(batch, s.day);
  const damp = job.moisture > SAFE_MOISTURE;
  let next: GameState = {
    ...spend(s, cost, ENERGY.bag), nextId: s.nextId + 1, dryingJobs: s.dryingJobs.filter(j => j.id !== jobId), batches: [...s.batches, batch], lastInspection: report,
    stats: damp ? s.stats : { ...s.stats, safeDriedKg: s.stats.safeDriedKg + kg },
  };
  if (cost > 0) {
    next = recordLedgerEntry(next, {
      id: `bag-batch-${batch.id}`,
      day: s.day,
      category: 'processingPackaging',
      amount: cost,
      referenceId: batch.id,
      description: `Bagging dried batch into ${PACKAGING[packaging].label}`,
    });
  }
  const logged = log(next, { text: `Bagged ${Math.round(kg)} kg dried ginger in ${PACKAGING[packaging].label.toLowerCase()} at ${job.moisture.toFixed(1)}% moisture (${gradeLabel(report.grade)}).`, severity: damp ? 'warning' : 'good' });
  return addXp({ ...logged, toast: damp ? `Bagged too early: ${job.moisture.toFixed(1)}% moisture.` : `Bagged ${Math.round(kg)} kg ${gradeLabel(report.grade)} dried ginger.` }, 35);
}

/** Total cost of grinding a dried batch: labour, diesel for the mill, and packaging. */
export function grindCost(s: GameState, b: Batch, packaging: Packaging) {
  return Math.round((b.kg * GRIND_COST_PER_KG + b.kg * GRIND_FUEL_PER_KG * fuelPrice(s)) * runningCost(s, 'mill') + packagingCost(s, b.kg * GRIND_YIELD, packaging));
}

/** Grinding dried ginger into powder on the hammer mill. Damp slices cake and clog. */
export function grindBatch(s: GameState, batchId: number, packaging: Packaging = 'sealed'): GameState {
  if (!s.upgrades.mill) return fail(s, 'You need a hammer mill to make powder. Buy one in Business.');
  const b = s.batches.find(x => x.id === batchId);
  if (!b || b.product !== 'dried') return fail(s, 'Only dried ginger can be milled.');
  if (isReservedNow(s, b)) return fail(s, 'This batch is reserved for an active contract and cannot be milled.');
  const cost = grindCost(s, b, packaging);
  const why = blocked(s, { energy: ENERGY.grind, cash: cost });
  if (why) return fail(s, why);
  const caking = b.moisture > GRIND_MAX_MOISTURE ? 8 + (b.moisture - GRIND_MAX_MOISTURE) * 4 : 0;
  const powder: Batch = {
    id: s.nextId, product: 'powder', kg: b.kg * GRIND_YIELD, quality: clamp(b.quality - 2 + millCare(s) - caking, 5, 100),
    moisture: Math.max(6, b.moisture - 1), createdDay: s.day, packaging, soiled: b.soiled,
  };
  const report = inspectBatchReport(powder, s.day);
  if (caking) report.warnings.unshift(`Ginger went into the mill at ${b.moisture.toFixed(1)}% moisture: the powder caked and clumped.`);
  let next: GameState = {
    ...spend(s, cost, ENERGY.grind), nextId: s.nextId + 1, batches: [...s.batches.filter(x => x.id !== batchId), powder], lastInspection: report,
    stats: { ...s.stats, powderKg: s.stats.powderKg + powder.kg },
  };
  if (cost > 0) {
    next = recordLedgerEntry(next, {
      id: `mill-batch-${powder.id}`,
      day: s.day,
      category: 'processingPackaging',
      amount: cost,
      referenceId: powder.id,
      description: `Milling batch #${batchId} into powder`,
    });
  }
  const logged = log(next, { text: `Milled ${Math.round(powder.kg)} kg ginger powder (${gradeLabel(report.grade)}) for ${money(cost)}.`, severity: caking ? 'warning' : 'good' });
  return addXp({ ...logged, toast: `Milled ${Math.round(powder.kg)} kg ${gradeLabel(report.grade)} ginger powder.` }, 50);
}

/** What running a batch through a recipe costs and makes. Used for the buttons too. */
export function recipePlan(s: GameState, b: Batch, id: RecipeId) {
  const r: Recipe = RECIPES[id];
  const damp = Math.max(0, b.moisture - r.maxMoisture);
  const out = (Object.entries(recipeMakes(s, id)) as [Product, number][]).map(([product, per]) => ({ product, kg: b.kg * per }));
  return {
    out, damp,
    cost: Math.round(b.kg * (r.costPerKg + r.fuelPerKg * fuelPrice(s)) * runningCost(s, r.needs)),
    quality: clamp(b.quality - 1 - (damp ? 6 + damp * 4 : 0), 5, 100),
    /** Worth at today's market price, before grade and buyer. */
    value: Math.round(out.reduce((sum, o) => sum + o.kg * s.market[o.product], 0)),
  };
}

/** Mill soya flour, press soya oil and cake, or distil ginger oil from a whole batch. */
export function runRecipe(s: GameState, batchId: number, id: RecipeId): GameState {
  const r: Recipe = RECIPES[id], b = s.batches.find(x => x.id === batchId);
  if (!s.upgrades[r.needs]) return fail(s, `You need a ${UPGRADES[r.needs].label.toLowerCase()} for this. Buy one in Business.`);
  if (!b || b.product !== r.from) return fail(s, `This needs ${productName(r.from)}.`);
  if (isReservedNow(s, b)) return fail(s, 'This batch is reserved for an active contract. Release it first.');
  const plan = recipePlan(s, b, id);
  const why = blocked(s, { energy: ENERGY.grind, cash: plan.cost });
  if (why) return fail(s, why);
  const made: Batch[] = plan.out.map((o, i) => ({
    id: s.nextId + i, product: o.product, kg: o.kg, quality: plan.quality, moisture: PRODUCTS[o.product].liquid ? 0 : 9,
    createdDay: s.day, packaging: 'sealed', soiled: PRODUCTS[o.product].liquid ? false : b.soiled,
  }));
  const report = inspectBatchReport(made[0], s.day);
  if (plan.damp) report.warnings.unshift(`It went in at ${b.moisture.toFixed(1)}% moisture. Damp stock makes poorer goods.`);
  const text = made.map(m => `${formatKg(m.kg)} ${productName(m.product)}`).join(' and ');
  const next = recordLedgerEntry({
    ...spend(s, plan.cost, ENERGY.grind), nextId: s.nextId + made.length, batches: [...s.batches.filter(x => x.id !== batchId), ...made], lastInspection: report,
  }, { id: `recipe-${made[0].id}`, day: s.day, category: 'processingPackaging', amount: plan.cost, referenceId: made[0].id, description: `${r.label} from batch #${batchId}` });
  const logged = log(next, { text: `Made ${text} (${gradeLabel(report.grade)}) for ${money(plan.cost)}.`, severity: plan.damp ? 'warning' : 'good' });
  return addXp({ ...logged, toast: `Made ${text}, ${gradeLabel(report.grade)}.` }, 50);
}

export function inspectBatch(s: GameState, batchId: number): GameState {
  const b = s.batches.find(x => x.id === batchId);
  return b ? { ...s, lastInspection: inspectBatchReport(b, s.day) } : s;
}

export function pumpWater(s: GameState): GameState {
  const litres = tankCapacity(s) - s.water;
  if (litres <= 0) return fail(s, 'The tank is already full.');
  const cost = pumpCost(s, litres);
  const why = blocked(s, { energy: ENERGY.pump, cash: cost });
  if (why) return fail(s, why);
  const how = s.upgrades.solarPump ? 'free, on solar power' : `for ${money(cost)} in fuel`;
  let nextState = { ...spend(s, cost, ENERGY.pump), water: tankCapacity(s), toast: `Borehole pump filled the tank: ${litres.toLocaleString()} L ${how}.` };
  if (cost > 0) {
    nextState = recordLedgerEntry(nextState, {
      id: `pump-water-${s.day}-${s.nextId}`,
      day: s.day,
      category: 'fuelUtilities',
      amount: cost,
      description: `Fuel for borehole pump (${litres.toLocaleString()} L pumped)`,
    });
  }
  return nextState;
}

export function hireCandidate(s: GameState, candidateId: number): GameState {
  if (s.workers >= staffPlaces(s)) return fail(s, `You can manage ${staffPlaces(s)} workers for now. Grow the business or lease more land to take on more.`);
  const cand = (s.candidates ?? []).find(c => c.id === candidateId);
  if (!cand) return fail(s, 'That specialist candidate is no longer available.');
  const why = blocked(s, { cash: cand.hireCost });
  if (why) return fail(s, why);

  const profile: WorkerProfile = {
    id: s.nextId,
    name: cand.name,
    role: cand.role,
    level: cand.level,
    xp: 0,
    dailyWage: cand.dailyWage,
    daysEmployed: 0,
    trait: cand.trait,
    morale: 100,
  };

  const crew = [...(s.crew ?? []), profile];
  const candidates = (s.candidates ?? []).filter(c => c.id !== candidateId);

  let fieldWorkers = s.automation.fieldWorkers ?? 0;
  let processingWorkers = s.automation.processingWorkers ?? 0;
  if (fieldWorkers === 0 && processingWorkers === 0) fieldWorkers = 1;
  else if (cand.role === 'masterProcessor') processingWorkers++;
  else fieldWorkers++;

  const spent = spend(s, cand.hireCost);
  let hiredState: GameState = {
    ...spent,
    nextId: s.nextId + 1,
    workers: crew.length,
    crew,
    candidates,
    automation: { ...s.automation, fieldWorkers, processingWorkers },
    toast: `${farmHand(cand.name).hello} ${cand.name} joins as ${ROLE_DETAILS[cand.role].title}: +${WORKER_ENERGY} energy from tomorrow.`,
  };
  hiredState = recordLedgerEntry(hiredState, {
    id: `hire-candidate-${cand.id}`,
    day: s.day,
    category: 'wages',
    amount: cand.hireCost,
    referenceId: cand.id,
    description: `Recruitment fee for ${cand.name} (${ROLE_DETAILS[cand.role].title})`,
  });
  return hiredState;
}

export function dismissWorkerById(s: GameState, workerId: number): GameState {
  if (!s.workers || !(s.crew ?? []).some(w => w.id === workerId)) return s;
  const dismissed = (s.crew ?? []).find(w => w.id === workerId);
  const crew = (s.crew ?? []).filter(w => w.id !== workerId);
  const newCount = crew.length;

  let fieldWorkers = s.automation.fieldWorkers ?? 0;
  let processingWorkers = s.automation.processingWorkers ?? 0;
  while (fieldWorkers + processingWorkers > newCount && fieldWorkers + processingWorkers > 0) {
    if (processingWorkers > 0) processingWorkers--;
    else if (fieldWorkers > 0) fieldWorkers--;
  }

  return {
    ...s,
    workers: newCount,
    crew,
    automation: { ...s.automation, fieldWorkers, processingWorkers },
    reputation: Math.max(0, s.reputation - 1),
    toast: `${dismissed?.name ?? 'Worker'} let go. Lower daily payroll, less labour capacity.`,
  };
}

export function hireWorker(s: GameState): GameState {
  if (s.workers >= staffPlaces(s)) return fail(s, `You can manage ${staffPlaces(s)} workers for now. Grow the business or lease more land to take on more.`);
  const why = blocked(s, { cash: HIRE_COST });
  if (why) return fail(s, why);

  const fallbackWorker: WorkerProfile = {
    id: s.nextId,
    name: findHand('general', (s.nextId % 7) / 7, [...s.crew, ...s.candidates].map(p => p.name)).name,
    role: 'general',
    level: 'rookie',
    xp: 0,
    dailyWage: WAGE_PER_DAY,
    daysEmployed: 0,
    trait: 'carefulHandler',
    morale: 100,
  };

  const crew = [...(s.crew ?? []), fallbackWorker];
  let fieldWorkers = s.automation.fieldWorkers ?? 0;
  let processingWorkers = s.automation.processingWorkers ?? 0;
  if (fieldWorkers === 0 && processingWorkers === 0) fieldWorkers = 1;
  else if (processingWorkers === 0 && s.workers === 1) processingWorkers = 1;

  let hiredState: GameState = {
    ...spend(s, HIRE_COST),
    nextId: s.nextId + 1,
    workers: crew.length,
    crew,
    automation: { ...s.automation, fieldWorkers, processingWorkers },
    toast: `Worker hired: +${WORKER_ENERGY} energy from tomorrow. Wages are paid every evening.`,
  };
  hiredState = recordLedgerEntry(hiredState, {
    id: `hire-worker-${fallbackWorker.id}`,
    day: s.day,
    category: 'wages',
    amount: HIRE_COST,
    referenceId: fallbackWorker.id,
    description: `Recruitment fee for general labourer ${fallbackWorker.name}`,
  });
  return hiredState;
}

export function dismissWorker(s: GameState): GameState {
  if (!s.workers) return s;
  if (s.crew && s.crew.length > 0) {
    return dismissWorkerById(s, s.crew[s.crew.length - 1].id);
  }
  const newCount = s.workers - 1;
  let fieldWorkers = s.automation.fieldWorkers ?? 0;
  let processingWorkers = s.automation.processingWorkers ?? 0;
  while (fieldWorkers + processingWorkers > newCount && fieldWorkers + processingWorkers > 0) {
    if (processingWorkers > 0) processingWorkers--;
    else if (fieldWorkers > 0) fieldWorkers--;
  }
  return { ...s, workers: newCount, crew: [], automation: { ...s.automation, fieldWorkers, processingWorkers }, reputation: Math.max(0, s.reputation - 1), toast: 'Worker let go. Lower wages, less labour.' };
}

/** Which level unlock (if any) gates each upgrade. */
export const UPGRADE_UNLOCK: Partial<Record<UpgradeId, UnlockId>> = {
  solarDryer: 'solarDryer', mill: 'mill', oilPress: 'oilPress', still: 'still', warehouse: 'warehouse', factory: 'factory', land: 'landExpansion',
  solarPump: 'solarPump', tractor: 'tractor', digger: 'digger', companyTruck: 'companyTruck', exportOffice: 'exportOffice',
};

export function ownsUpgrade(s: GameState, id: UpgradeId): boolean {
  return isMachine(id) && !!s.upgrades[id];
}

/** What an upgrade, or the next level of a machine, costs right now (or `ahead` purchases from now). Each extra hectare is dearer than the one before. */
export const upgradeCost = (s: GameState, id: UpgradeId, ahead = 0) => {
  const have = equipmentLevel(s, id) + ahead;
  return Math.round(UPGRADES[id].cost * (id === 'land' ? landLease(have).mult : isMachine(id) ? levelPrice(have) : 1));
};
/** The price of the next `n` in one go. */
export const upgradesCost = (s: GameState, id: UpgradeId, n: number) => Array.from({ length: n }, (_, i) => upgradeCost(s, id, i)).reduce((a, b) => a + b, 0);
/** What the next purchase is called: the machine itself, or its next level. */
export const upgradeName = (s: GameState, id: UpgradeId) => (isMachine(id) && s.upgrades[id] ? `${UPGRADES[id].label}, level ${equipmentLevel(s, id) + 1}` : UPGRADES[id].label);

/** Why an upgrade can't be bought right now (ignoring cash), or null. */
export function upgradeBlocked(s: GameState, id: UpgradeId): string | null {
  if (id === 'land' && s.upgrades.landLeased > 0 && s.level < landLease(s.upgrades.landLeased).level) return `Unlocks at Level ${landLease(s.upgrades.landLeased).level}`;
  const unlock = UPGRADE_UNLOCK[id];
  return unlock ? lockedReason(s, unlock) : null;
}

/** Install an upgrade without charging for it (callers handle payment or financing). */
export function applyUpgrade(s: GameState, id: UpgradeId): GameState {
  if (isMachine(id) && s.upgrades[id]) return { ...s, upgrades: { ...s.upgrades, marks: { ...s.upgrades.marks, [id]: extraLevels(s, id) + 1 } } };
  const upgrades = { ...s.upgrades };
  let plots = s.plots;
  if (id === 'warehouse') upgrades.warehouseLevel++;
  else if (id === 'tank') upgrades.tankLevel++;
  else if (id === 'racks') upgrades.rackLevel = (upgrades.rackLevel ?? 0) + 1;
  else if (id === 'land') { plots = [...s.plots, ...leasedPlots(s.plots.length, upgrades.landLeased++)]; }
  else if (id === 'exportOffice') { upgrades.exportOffice = true; return { ...s, upgrades, automation: { ...s.automation, autoShip: true }, reputation: s.reputation + 1 }; }
  else upgrades[id] = true;
  return { ...s, upgrades, plots, reputation: s.reputation + 1 };
}

export function buyUpgrade(s: GameState, id: UpgradeId): GameState {
  const u = { label: upgradeName(s, id), cost: upgradeCost(s, id) };
  const no = upgradeBlocked(s, id);
  if (no) return fail(s, no);
  const why = blocked(s, { cash: u.cost });
  if (why) return fail(s, why);
  let next = applyUpgrade(spend(s, u.cost), id);
  next = recordLedgerEntry(next, {
    id: `buy-upgrade-${id}-${s.day}-${equipmentLevel(next, id)}`,
    day: s.day,
    category: 'capitalExpenditure',
    amount: u.cost,
    referenceId: id,
    description: `Invested in ${u.label}`,
  });
  const irrigation = id === 'irrigation' ? autoIrrigate(next) : { state: next, irrigated: 0 };
  next = irrigation.state;
  const installLine = irrigation.irrigated
    ? ` Drip lines started on ${irrigation.irrigated} dry plot${irrigation.irrigated > 1 ? 's' : ''}, using ${(irrigation.irrigated * WATER_PER_PLOT).toLocaleString()} L.`
    : '';
  next = log(next, { text: `Invested in ${u.label.toLowerCase()} (${money(u.cost)}).${installLine}`, severity: 'info' });
  return addXp({ ...next, toast: `${u.label} ready.${installLine}` }, 40);
}

/** Several at once, all or nothing, with one line in the log. */
export function buyUpgrades(s: GameState, id: UpgradeId, n: number): GameState {
  if (n <= 1) return buyUpgrade(s, id);
  const cost = upgradesCost(s, id, n);
  const why = upgradeBlocked(s, id) ?? blocked(s, { cash: cost });
  if (why) return fail(s, why);
  let next = s;
  for (let i = 0; i < n; i++) {
    const after = buyUpgrade(next, id);
    if (equipmentLevel(after, id) === equipmentLevel(next, id)) return fail(s, after.toast);
    next = after;
  }
  const what = isMachine(id) ? `${UPGRADES[id].label} is now level ${equipmentLevel(next, id)}` : id === 'land' ? `${n * 8} new beds on your home farm` : `${UPGRADES[id].label}, ${n} times`;
  return { ...log({ ...next, log: s.log }, { text: `${what} (${money(cost)}).`, severity: 'info' }), toast: `${what}.` };
}

export function repairIrrigation(s: GameState): GameState {
  if (!s.upgrades.irrigation) return fail(s, 'Install drip irrigation before servicing it.');
  if (s.irrigationCondition >= 100) return fail(s, 'Drip lines are already in good condition.');
  if (s.cash < IRRIGATION_REPAIR_COST) return fail(s, `You need ${money(IRRIGATION_REPAIR_COST)} to service the drip lines.`);
  let next = spend(s, IRRIGATION_REPAIR_COST);
  next = recordLedgerEntry(next, {
    id: `service-irrigation-${s.day}`,
    day: s.day,
    category: 'equipmentMaintenance',
    amount: IRRIGATION_REPAIR_COST,
    description: `Serviced drip irrigation emitters`,
  });
  return { ...next, irrigationCondition: 100, toast: `Drip lines serviced for ${money(IRRIGATION_REPAIR_COST)}. Automatic watering is ready.` };
}

export function toggleInsurance(s: GameState): GameState {
  const insurance = !s.upgrades.insurance;
  return { ...s, upgrades: { ...s.upgrades, insurance }, toast: insurance ? 'Crop insurance active: premium charged daily, storm and flood losses partly covered.' : 'Insurance cancelled. Your crop is exposed to weather losses.' };
}

// ---- More farms: buying whole compounds and leasing land beside them ----

export const ownsCompound = (s: GameState, site: CompoundSiteId) => (s.compounds ?? []).some(c => c.site === site);

/** Why a compound can't be bought right now (ignoring cash), or null. */
export function compoundBlocked(s: GameState, site: CompoundSiteId): string | null {
  const c = compoundSite(site);
  if (ownsCompound(s, site)) return `You already own ${c.name}.`;
  return s.level < c.minLevel ? `Unlocks at Level ${c.minLevel}` : null;
}

/** Buy a whole new farm: 16 beds with their own soil, run by your crew and visited by travelling there. */
export function buyCompound(s: GameState, site: CompoundSiteId): GameState {
  const c = compoundSite(site);
  const no = compoundBlocked(s, site);
  if (no) return fail(s, no);
  const why = blocked(s, { cash: c.cost });
  if (why) return fail(s, why);
  let next: GameState = {
    ...spend(s, c.cost),
    plots: [...s.plots, ...compoundPlots(s.plots.length, site)],
    compounds: [...(s.compounds ?? []), { site, boughtDay: s.day, leases: 0 }],
    reputation: s.reputation + 3,
  };
  next = recordLedgerEntry(next, {
    id: `buy-compound-${site}-${s.day}`, day: s.day, category: 'capitalExpenditure', amount: c.cost, referenceId: site,
    description: `Bought ${c.name} (${c.place})`,
  });
  const first = (s.compounds ?? []).length === 0;
  next = log(next, { text: `Bought ${c.name} at ${c.place} for ${money(c.cost)}: 16 new beds. ${c.lesson}`, severity: 'good' });
  return addXp({
    ...next,
    toast: `${c.name} is yours. Travel there with the farm switcher.`,
    story: {
      speaker: 'baba',
      title: first ? 'A second farm' : c.name,
      text: first
        ? `Two farms, my child! Your father farmed one hectare his whole life. Remember: you cannot stand in two fields at once. Put good hands on the field crew and they will plant, tend and harvest ${c.place} while you are away. ${c.lesson}`
        : `Another compound, at ${c.place}. ${c.lesson} Watch your daily upkeep: land that sits empty still costs money.`,
    },
  }, 150);
}

/** Each extra hectare beside a compound costs a quarter of the first price more than the last. There is always another. */
export const compoundLeaseCost = (s: GameState, site: CompoundSiteId, n = 1) => {
  const had = (s.compounds ?? []).find(c => c.site === site)?.leases ?? 0;
  return Array.from({ length: n }, (_, i) => Math.round(UPGRADES.land.cost * (1 + 0.25 * (had + i)))).reduce((a, b) => a + b, 0);
};

/** Lease `n` more hectares beside a bought compound: two more columns first, then new fields going south. */
export function leaseCompoundLand(s: GameState, site: CompoundSiteId, n = 1): GameState {
  const owned = (s.compounds ?? []).find(c => c.site === site);
  if (!owned) return fail(s, 'Buy the compound first.');
  const cost = compoundLeaseCost(s, site, n), farm = compoundSite(site).name, what = n > 1 ? `${n} more hectares` : 'another hectare';
  const why = blocked(s, { cash: cost });
  if (why) return fail(s, why);
  const plots = [...s.plots];
  for (let i = 0; i < n; i++) plots.push(...leasedPlots(plots.length, owned.leases + i, site));
  const next = recordLedgerEntry({
    ...spend(s, cost), plots, compounds: s.compounds.map(c => (c.site === site ? { ...c, leases: c.leases + n } : c)),
  }, { id: `lease-${site}-${s.day}-${owned.leases}`, day: s.day, category: 'capitalExpenditure', amount: cost, referenceId: site, description: `Leased ${what} at ${farm}` });
  return addXp(log({ ...next, toast: `+${plots.length - s.plots.length} beds at ${farm}.` }, { text: `Leased ${what} at ${farm} (${money(cost)}).`, severity: 'info' }), 40 * n);
}

/** Caretakers, security and trucking the harvest home, for every bought compound. */
export const compoundUpkeep = (s: GameState) => (s.compounds ?? []).reduce((t, c) => t + compoundSite(c.site).upkeep, 0);
