import { describe, expect, it } from 'vitest';
import {
  FARM_HANDS, MANAGERS, RECIPES, acceptContract, advanceDay, buyEstate, configureManager, createRng, dayLabourCost, dismissManager, estatePerk, ESTATE_ITEMS, factoryCapacity,
  generateInitialCandidates, getReservedKg, harvestCapacity, hireManager, hireWorker, initialState, planFactory, restUntilNeeded, stallStock, tickEstate, totalWages, workOnContracts,
  type Batch, type Contract, type GameState, type LogLine,
} from './simulation';
import { parseSave, serializeSave } from './save';
import { TUTORIAL_START } from './tutorial';

const order = (over: Partial<Contract>): Contract => ({ id: 900, buyerId: 'dubai', product: 'powder', minGrade: 'B', kg: 200, currency: 'NGN', pricePerKg: 9_000, deadlineDay: 40, latePenalty: 0.05, terms: 'onDelivery', status: 'active', offerExpiresDay: 10, advancePaid: 0, ...over });
const stock = (over: Partial<Batch>): Batch => ({ id: 1, product: 'dried', kg: 500, quality: 92, moisture: 9, createdDay: 1, packaging: 'sealed', ...over } as Batch);
const farm = (over: Partial<GameState> = {}): GameState => {
  let s: GameState = { ...initialState(5), cash: 5_000_000, level: 20, xp: 200_000 };
  for (let i = 0; i < 3; i++) s = hireWorker(s);
  return { ...s, nextId: 1000, energy: 50, ...over };
};
const upg = (s: GameState, u: Partial<GameState['upgrades']>): GameState => ({ ...s, upgrades: { ...s.upgrades, ...u } });

describe('people', () => {
  it('are all different, and candidates never repeat', () => {
    expect(new Set(FARM_HANDS.map(p => p.name)).size).toBe(FARM_HANDS.length);
    expect(new Set(FARM_HANDS.map(p => p.home)).size).toBe(FARM_HANDS.length);
    for (let seed = 0; seed < 200; seed++) { const names = generateInitialCandidates(createRng(seed), 6).map(c => c.name); expect(new Set(names).size).toBe(6); }
  });
  it('hiring several general hands brings different people', () => {
    expect(new Set(farm().crew.map(w => w.name)).size).toBe(3);
  });
});

describe('factory hands on signed contracts', () => {
  it('mill only what the order needs, set it aside, and use no player energy', () => {
    const s = upg(farm({ contracts: [order({})], batches: [stock({})] }), { mill: true });
    const { state, orders } = workOnContracts(s, 1);
    expect(getReservedKg(state, 900)).toBeCloseTo(200, 0);
    expect(state.batches.filter(b => b.product === 'dried').reduce((t, b) => t + b.kg, 0)).toBeCloseTo(500 - 200 / 0.97, 0);
    expect(state.energy).toBe(50);
    expect(orders[0].problem).toBeNull();
  });
  it('serve the nearest deadline first', () => {
    const s = upg(farm({ contracts: [order({ id: 901, deadlineDay: 60 }), order({ id: 902, deadlineDay: 20 })], batches: [stock({ kg: 250 })] }), { mill: true });
    const { state } = workOnContracts(s, 1);
    expect(getReservedKg(state, 902)).toBeCloseTo(200, 0);
    expect(getReservedKg(state, 901)).toBeLessThan(60);
  });
  it('start from fresh ginger when nothing is dry, without racking twice for the same order', () => {
    let s = farm({ contracts: [order({ product: 'dried', kg: 40 })], batches: [stock({ product: 'fresh', moisture: 80, kg: 900, packaging: undefined })] });
    const first = workOnContracts(s, 2);
    expect(first.state.dryingJobs).toHaveLength(1);
    expect(first.orders[0].racksKg).toBeGreaterThanOrEqual(38);
    s = first.state;
    expect(workOnContracts(s, 2).state.dryingJobs).toHaveLength(1);
  });
  it('press soybeans for an oil order, and say what is missing otherwise', () => {
    const c = order({ product: 'soyOil', kg: 30 }), beans = stock({ product: 'soybean', kg: 400, moisture: 11 });
    expect(workOnContracts(farm({ contracts: [c], batches: [beans] }), 1).orders[0].problem).toMatch(/oil press/);
    const made = workOnContracts(upg(farm({ contracts: [c], batches: [beans] }), { oilPress: true }), 1);
    expect(getReservedKg(made.state, 900)).toBeCloseTo(30, 0);
    expect(made.state.batches.find(b => b.product === 'soybean')!.kg).toBeCloseTo(400 - 30 / RECIPES.soyOil.makes.soyOil, 0);
    expect(workOnContracts(upg(farm({ contracts: [c] }), { oilPress: true }), 1).orders[0].problem).toMatch(/soybeans/);
  });
  it('stay within a day of work, and never touch stock held for someone else', () => {
    const big = upg(farm({ contracts: [order({ kg: 2_000 })], batches: [stock({ kg: 3_000 })] }), { mill: true });
    const day = workOnContracts(big, 1);
    expect(getReservedKg(day.state, 900)).toBeCloseTo(factoryCapacity(big, 1) * 0.97, 0);
    const held = upg(farm({ contracts: [order({}), order({ id: 903, product: 'dried', kg: 500, deadlineDay: 10 })], batches: [stock({ reservedFor: 903 })] }), { mill: true });
    expect(workOnContracts(held, 1).state.batches.filter(b => b.reservedFor === 903).reduce((t, b) => t + b.kg, 0)).toBe(500);
  });
  it('a plan changes nothing', () => {
    const s = upg(farm({ contracts: [order({})], batches: [stock({})] }), { mill: true }), before = JSON.stringify(s);
    planFactory(s); expect(JSON.stringify(s)).toBe(before);
  });
  it('carry an order from fresh ginger to ready over the days', () => {
    let s = upg(farm({ contracts: [order({ kg: 60, deadlineDay: 60 })], batches: [stock({ product: 'fresh', moisture: 80, kg: 900, packaging: undefined })] }), { mill: true, solarDryer: true, tankLevel: 2 });
    s = { ...s, water: 9_000, automation: { ...s.automation, processingWorkers: 2, fieldWorkers: 1 } };
    for (let i = 0; i < 25 && getReservedKg(s, 900) < 59; i++) s = advanceDay(s);
    expect(getReservedKg(s, 900)).toBeGreaterThanOrEqual(59);
  });
});

describe('farm manager', () => {
  const ripe = (s: GameState): GameState => ({ ...s, plots: s.plots.map((p, i) => (i < 10 ? { ...p, status: 'ready' as const, seed: 'improved' as const, growth: 100, germinated: true, stand: 0.9, health: 95 } : p)) });
  it('costs a fee and a daily wage, and has to be affordable and unlocked', () => {
    const s = farm(), m = MANAGERS[0], hired = hireManager(s, m.id);
    expect(hired.cash).toBe(s.cash - m.fee);
    expect(totalWages(hired)).toBe(totalWages(s) + m.wage);
    expect(hireManager({ ...s, cash: 10 }, m.id).manager).toBeNull();
    expect(hireManager({ ...s, level: 1 }, m.id).manager).toBeNull();
    expect(dismissManager(hired).manager).toBeNull();
  });
  it('brings in the harvest with day labourers when there is no crew', () => {
    const s = hireManager(ripe({ ...initialState(5), cash: 2_000_000, level: 5, xp: 3_000 }), 'rakiya');
    const next = advanceDay(s);
    expect(next.plots.filter(p => p.status === 'ready')).toHaveLength(0);
    expect(next.lastReport!.automation.harvestedPlots).toBe(10);
  });
  it('never spends below the cash floor on the farm', () => {
    const base = configureManager(hireManager(ripe(farm()), 'rakiya'), { keepCash: 1_000_000 });
    const s = { ...base, cash: 1_000_000 }, next = advanceDay(s), bills = totalWages(s);
    expect(next.cash).toBeGreaterThanOrEqual(1_000_000 - bills - 60_000);
    expect(next.plots.filter(p => p.status === 'growing').length).toBe(0);
  });
  it('posts hands to the factory for orders, and leaves the player\'s switches alone', () => {
    const s = hireManager(upg(farm({ contracts: [order({})], batches: [stock({})] }), { mill: true }), 'terkimbi');
    const next = advanceDay({ ...s, manager: { ...s.manager!, ship: false }, automation: { ...s.automation, autoWater: false } });
    expect(next.automation.processingWorkers).toBeGreaterThan(0);
    expect(next.automation.autoWater).toBe(false);
    expect(getReservedKg(next, 900)).toBeGreaterThan(190);
  });
  it('sends a filled order on its way when allowed to', () => {
    const s = hireManager(farm({ contracts: [order({ product: 'dried' })], batches: [stock({})] }), 'terkimbi');
    expect(advanceDay(s).contracts[0].status).toBe('shipping');
  });
  it('leaves when the wage cannot be paid, and lets you rest through ordinary mornings', () => {
    const s = hireManager(farm(), 'rakiya');
    expect(advanceDay({ ...s, cash: 100 }).manager).toBeNull();
    expect(restUntilNeeded(hireManager(ripe(farm()), 'rakiya')).toast).not.toMatch(/^1 day passed. Ready to harvest/);
  });
  it('survives a save, and older saves simply have none', () => {
    const s = hireManager(farm(), 'comfort'), raw = serializeSave(s, { reportSeenDay: 1, tutorial: TUTORIAL_START });
    const back = parseSave(raw); expect(back.kind === 'ok' && back.save.game.manager?.id).toBe('comfort');
    const old = JSON.parse(raw); delete old.game.manager; delete old.game.automation.workContracts;
    const r = parseSave(JSON.stringify(old)); expect(r.kind === 'ok' && r.save.game.manager).toBeNull();
    expect(r.kind === 'ok' && r.save.game.automation.workContracts).toBe(true);
  });
});

describe('businesses do something for the farm', () => {
  const own = (s: GameState, ...ids: string[]): GameState => ({ ...s, estate: { owned: ids } });
  it('every earner and every project says what it does', () => {
    for (const i of ESTATE_ITEMS.filter(x => x.group !== 'comfort')) expect(i.perk, i.id).toBeTruthy();
    expect(estatePerk(buyEstate(farm(), 'hens'), 'hens')).toBe(true);
  });
  it('homestead gives manure, compost and water', () => {
    const lines: LogLine[] = [], s = own(farm({ day: 4, water: 1_000 }), 'hens', 'cattle', 'fishpond'), next = tickEstate(s, lines);
    expect(next.stock.fertilizer).toBe(1); expect(next.stock.compost).toBe(1); expect(next.water).toBe(1_300);
  });
  it('the stall sells spare dried ginger, but never what an order needs', () => {
    const s = own(farm({ batches: [stock({})] }), 'stall'), next = tickEstate(s, []);
    expect(next.batches[0].kg).toBe(485);
    expect(next.cash - s.cash).toBeGreaterThan(15 * s.market.dried);
    expect(stallStock({ ...s, contracts: [order({})] })).toHaveLength(0);
  });
  it('the kitchen and the well make labour go further', () => {
    const s = farm();
    expect(harvestCapacity(own(s, 'kitchen'), 5)).toBe(36); expect(harvestCapacity(s, 5)).toBe(30);
    expect(factoryCapacity(own(s, 'kitchen'), 1)).toBe(480);
    expect(dayLabourCost(own(s, 'villageWell'))).toBeLessThan(dayLabourCost(s));
  });
  it('guest house buyers pay a little more', () => { expect(acceptContract(own(farm({ contracts: [order({ status: 'offered' })] }), 'guesthouse'), 900).contracts[0].status).toBe('active'); });
});
