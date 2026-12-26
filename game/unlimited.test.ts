import { describe, expect, it } from 'vitest';
import {
  ESTATE_ITEMS, advanceDay, buyCompound, buyEstate, buyUpgrade, buyUpgrades, compoundLeaseCost, equipmentLevel, estateCost, estateIncome, estateItem, estateLevel, farmSnapshot, farmValue, initialState,
  leaseCompoundLand, maxEnergy, plotName, rideTune, runAutomation, upgradeCost, staffPlaces, upgradesCost, visitFarm,
} from './simulation';
import { createRng } from './rng';
import { parseSave, serializeSave } from './save';
import { findPath } from '../components/world/path';
import { estateSize, officeSize, shedSize, sizeAt, tankSize, warehouseSize } from '../components/world/growth';
import { ESTATE_SPOTS, FENCE_COLLIDERS, STATIONS, VENTURE_GROUND, VILLAGE_COLLIDERS, WORLD_BOUNDS, estateCollider, isVenture, mapFrame, plotPosition, southEdge, yardColliders } from '../components/world/layout';

const meta = { reportSeenDay: 1, tutorial: { status: 'done', step: 0 } as never };
const tycoon = () => ({ ...initialState(4), level: 40, cash: 5e10 });
const all = () => ESTATE_ITEMS.reduce((s, i) => buyEstate(s, i.id), tycoon());

describe('buying several at once', () => {
  it('costs exactly what buying them one by one does', () => {
    const s = tycoon(), one = [1, 2, 3, 4, 5].reduce(x => buyUpgrade(x, 'land'), s), five = buyUpgrades(s, 'land', 5);
    expect(five.cash).toBe(one.cash);
    expect(s.cash - five.cash).toBe(upgradesCost(s, 'land', 5));
    expect(five.plots).toEqual(one.plots);
    expect(five.log.length).toBe(s.log.length + 1);
    expect(new Set(five.ledger.map(l => l.id)).size).toBe(five.ledger.length);
  });
  it('is all or nothing', () => {
    const s = { ...tycoon(), cash: 1_000_000 }, after = buyUpgrades(s, 'land', 10);
    expect(after.cash).toBe(s.cash); expect(after.plots).toHaveLength(s.plots.length);
    const low = { ...tycoon(), level: 5 }; // the second hectare needs level 7
    expect(buyUpgrades(low, 'land', 5).plots).toHaveLength(low.plots.length);
  });
  it('works for compounds too', () => {
    const s = buyCompound(tycoon(), 'jos'), price = compoundLeaseCost(s, 'jos', 10), after = leaseCompoundLand(s, 'jos', 10);
    expect(s.cash - after.cash).toBe(price);
    expect(after.compounds[0].leases).toBe(10);
  });
});

describe('an estate without a last level', () => {
  it('everything can be improved again and again, for more each time', () => {
    let s = all();
    for (const i of ESTATE_ITEMS) for (let n = 0; n < 3; n++) { const cost = estateCost(s, i.id), cash = s.cash; s = buyEstate(s, i.id); expect(cash - s.cash).toBe(cost); expect(estateCost(s, i.id)).toBeGreaterThan(cost); }
    expect(estateLevel(s.estate, 'hens')).toBe(4);
    expect(estateIncome(s.estate)).toBe(4 * estateIncome(all().estate));
    expect(maxEnergy(s)).toBeGreaterThan(maxEnergy(all()));
    expect(farmValue({ ...s, cash: 0 })).toBeGreaterThan(farmValue({ ...all(), cash: 0 }));
    expect(new Set(s.ledger.map(l => l.id)).size).toBe(s.ledger.length);
    expect(rideTune(50)).toBeLessThan(1.4);
    const back = parseSave(serializeSave(advanceDay(s), meta));
    expect(back.kind === 'ok' && back.save.game.estate.levels).toEqual(s.estate.levels);
  });
  it('odd levels in a save are dropped, not the save', () => {
    const raw = JSON.parse(serializeSave(all(), meta)); raw.game.estate.levels = { hens: 2, goats: -4, nothing: 9, villa: 'x' };
    const back = parseSave(JSON.stringify(raw));
    expect(back.kind === 'ok' && back.save.game.estate.levels).toEqual({ hens: 2 });
  });
  it('the tea factory buys spare dried ginger every night', () => {
    const batch = { id: 900, product: 'dried', kg: 500, quality: 90, moisture: 9, age: 0 };
    const s = buyEstate(tycoon(), 'teaFactory'), sample = parseSave(serializeSave(s, meta));
    expect(sample.kind).toBe('ok');
    const next = advanceDay({ ...s, batches: [{ ...batch, packaging: 'none', reservedFor: null, foreignMatter: 1, mould: false } as never] });
    expect(next.ledger.some(l => l.description.includes('Tea factory'))).toBe(true);
    expect(estateItem('teaFactory').cost).toBeLessThan(estateItem('stadium').cost);
  });
});

describe('a very big farm', () => {
  const big = () => buyUpgrades(tycoon(), 'land', 60);
  it('saves, reloads and still gets through a night quickly', () => {
    const s = big(), back = parseSave(serializeSave(s, meta));
    expect(back.kind === 'ok' && back.save.game.plots.length).toBe(496);
    const t = performance.now(); runAutomation({ ...s, workers: 10 }, 'sunny', createRng(1)); advanceDay(s);
    expect(performance.now() - t).toBeLessThan(1500);
  });
  it('still fits on a friend card', () => {
    const card = farmSnapshot({ ...big(), estate: all().estate });
    expect(card.length).toBeLessThan(18_000);
    expect(visitFarm({ snapshot: card } as never)).toBeTruthy();
  });
  it('has room for staff to match the land', () => {
    expect(plotName(big().plots[495])).toMatch(/^[A-Z]+\d+$/);
    expect(upgradeCost(big(), 'land')).toBeGreaterThan(upgradeCost(tycoon(), 'land'));
    expect(staffPlaces(big())).toBeGreaterThan(staffPlaces(tycoon()) + 50);
    expect(staffPlaces(initialState(4))).toBe(2);
  });
});

describe('the world grows with the farm', () => {
  it('stretches south as land is bought, and never overlaps itself', () => {
    const s = tycoon(), big = buyUpgrades(s, 'land', 30);
    expect(southEdge(s, undefined)).toBe(27);
    const edge = southEdge(big, undefined);
    expect(edge).toBeGreaterThan(50);
    expect(big.plots.every(p => plotPosition(p.x, p.z)[2] < edge)).toBe(true);
    expect(mapFrame('world', edge)[3]).toBeGreaterThan(mapFrame('world', 27)[3]);
    const at = big.plots.map(p => plotPosition(p.x, p.z));
    at.forEach(([x, , z], i) => at.slice(i + 1).forEach(([a, , b]) => expect(Math.abs(x - a) > 2 || Math.abs(z - b) > 2).toBe(true)));
  });
  it('every level is bigger than the last', () => {
    for (let n = 0; n < 200; n++) {
      for (const f of [warehouseSize, officeSize, shedSize]) { expect(f(n + 1).h).toBeGreaterThan(f(n).h); expect(f(n + 1).w).toBeGreaterThanOrEqual(f(n).w); }
      expect(tankSize(n + 1)).toBeGreaterThan(tankSize(n)); if (n) expect(sizeAt(n + 1)).toBeGreaterThan(sizeAt(n));
    }
    expect(warehouseSize(0)).toEqual({ w: 6, d: 4.6, h: 3.2, dx: 0, dz: -0 });
    expect(equipmentLevel(buyUpgrades(tycoon(), 'warehouse', 10), 'warehouse')).toBe(10);
  });
  it('the biggest estate buildings still leave each other room', () => {
    const levels = Object.fromEntries(ESTATE_ITEMS.map(i => [i.id, 500])), estate = { owned: ESTATE_ITEMS.map(i => i.id as string), levels };
    const boxes = estate.owned.flatMap(id => estateCollider(estate, id).map(b => ({ id, b })));
    for (const p of boxes) for (const q of boxes) if (p.id < q.id) expect(p.b[0] >= q.b[2] || p.b[2] <= q.b[0] || p.b[1] >= q.b[3] || p.b[3] <= q.b[1], `${p.id} and ${q.id}`).toBe(true);
    for (const id of estate.owned.filter(isVenture)) expect(ESTATE_SPOTS[id][0] + VENTURE_GROUND[id][0]).toBeLessThan(-13);
    expect(estateSize(estate, 'hotel').floors).toBeGreaterThan(5);
  });
  it('nothing grown to any size shuts a way through', () => {
    const levels = Object.fromEntries(ESTATE_ITEMS.map(i => [i.id, 500])), estate = { owned: ESTATE_ITEMS.map(i => i.id as string), levels };
    const s = buyUpgrades(tycoon(), 'land', 40), bounds = { ...WORLD_BOUNDS, maxZ: southEdge({ ...s, estate }, undefined) };
    const solids = [...FENCE_COLLIDERS, ...yardColliders(500, 500, 500), ...VILLAGE_COLLIDERS, ...estate.owned.flatMap(id => estateCollider(estate, id))];
    const far = plotPosition(s.plots.at(-1)!.x, s.plots.at(-1)!.z);
    const goals: [string, number, number][] = [['last bed', far[0], far[2]], ['foothills', 0.3, -26], ...(['office', 'warehouse', 'tank', 'home', 'bus'] as const).map((k): [string, number, number] => [k, STATIONS[k].pos[0], STATIONS[k].pos[2]])];
    for (const [name, x, z] of goals) {
      const end = findPath([0, -7.5], [x, z], solids, bounds, 0.45).at(-1);
      expect(end && Math.hypot(end[0] - x, end[1] - z), name).toBeLessThan(1.2);
    }
  });
});
