import { describe, expect, it } from 'vitest';
import {
  UPGRADES, calculateEquipmentValuation, dispatchCosts, equipmentLevel, factoryCapacity, farmSnapshot, financeUpgrade, buyUpgrade, grindCost, initialState, isMachine, levelText, levelsWorth, levelPrice, maintenanceCost, packagingCost,
  rackCapacity, recipePlan, tankCapacity, upgradeCost, upgradeName, visitFarm, warehouseCapacity, cleanCard, advanceDay, type Batch, type GameState, type MachineId, type UpgradeId,
} from './simulation';
import { harvestCapacity } from './crew';
import { harvestEnergy, prepCost } from './farm';
import { parseSave, restoreGame, serializeSave } from './save';
import { TUTORIAL_START } from './tutorial';

const rich = (over: Partial<GameState> = {}): GameState => ({ ...initialState(7), cash: 1e12, level: 40, energy: 100, ...over });
const buy = (s: GameState, id: UpgradeId, times = 1) => { for (let i = 0; i < times; i++) s = buyUpgrade(s, id); return s; };
const MACHINES = (Object.keys(UPGRADES) as UpgradeId[]).filter(isMachine) as MachineId[];
const batch: Batch = { id: 1, product: 'dried', kg: 100, quality: 70, moisture: 9, createdDay: 1, packaging: 'bulk', soiled: false } as Batch;

describe('equipment without a top level', () => {
  it('adds drying racks for as long as they are bought', () => {
    let s = rich();
    const start = rackCapacity(s);
    s = buy(s, 'racks', 60);
    expect(equipmentLevel(s, 'racks')).toBe(60);
    expect(rackCapacity(s)).toBe(start + 60_000);
    expect(upgradeCost(s, 'racks')).toBe(UPGRADES.racks.cost);
  });

  it.each(MACHINES)('%s can always be improved, costs more each time and says what changes', id => {
    let s = rich(), last = 0;
    for (let level = 1; level <= 25; level++) {
      const price = upgradeCost(s, id), cash = s.cash;
      expect(price).toBeGreaterThan(last === 0 ? 0 : last * 0.99);
      last = price;
      s = buyUpgrade(s, id);
      expect(equipmentLevel(s, id)).toBe(level);
      expect(cash - s.cash).toBe(price);
      const { now, next } = levelText(s, id);
      expect(next).not.toBe(now);
      expect(`${now}${next}`).not.toMatch(/NaN|undefined|Infinity/);
    }
    expect(upgradeName(s, id)).toContain('level 26');
    expect(new Set(s.ledger!.map(e => e.id)).size).toBe(s.ledger!.length);
  });

  it('makes each machine really do more', () => {
    const work = (s: GameState) => ({
      racks: rackCapacity(s), hands: factoryCapacity(s, 2), harvest: harvestCapacity(s, 2), mill: -grindCost(s, batch, 'bulk'), bags: -packagingCost(s, 1_000, 'sealed'), prep: -prepCost(s, 'ridge'),
      oil: recipePlan(s, { ...batch, product: 'soybean' }, 'soyOil').out.find(o => o.product === 'soyOil')!.kg, still: recipePlan(s, batch, 'gingerOil').out[0].kg,
    });
    const once = MACHINES.reduce((s, id) => buy(s, id), rich()), more = MACHINES.reduce((s, id) => buy(s, id, 4), once), most = MACHINES.reduce((s, id) => buy(s, id, 40), more);
    const a = work(once), b = work(more), c = work(most);
    for (const k of Object.keys(a) as (keyof typeof a)[]) { expect(b[k], k).toBeGreaterThan(a[k]); expect(c[k], k).toBeGreaterThan(b[k]); }
    expect(-c.mill).toBeGreaterThan(0);
    expect(-c.prep).toBeGreaterThan(0);
    expect(c.oil).toBeLessThan(100 * 0.21);
    expect(harvestEnergy(most)).toBeGreaterThan(0);
  });

  it('never turns more goods out of a press than went in', () => {
    const s = buy(rich(), 'oilPress', 500), out = recipePlan(s, { ...batch, product: 'soybean' }, 'soyOil').out;
    expect(out.reduce((t, o) => t + o.kg, 0)).toBeLessThanOrEqual(100);
  });

  it('cuts haulage and export paperwork without making them free', () => {
    const s = rich(), c = { kg: 1_000, buyerId: 'rotterdam', product: 'dried', pricePerKg: 1, destination: 'abroad' } as unknown as Parameters<typeof dispatchCosts>[1];
    const own = buy(s, 'companyTruck'), better = buy(own, 'companyTruck', 30);
    expect(dispatchCosts(better, c, 'standard', false).haulage).toBeLessThan(dispatchCosts(own, c, 'standard', false).haulage);
    expect(dispatchCosts(better, c, 'standard', false).haulage).toBeGreaterThan(0);
    const office = buy(s, 'exportOffice'), bigger = buy(office, 'exportOffice', 5);
    expect(dispatchCosts(bigger, c, 'standard', false).exportFees).toBeLessThan(dispatchCosts(office, c, 'standard', false).exportFees);
    expect(dispatchCosts(bigger, c, 'standard', false).exportFees).toBeGreaterThan(0);
  });

  it('pumps into the tank at night once the solar pump is improved', () => {
    const base = rich({ water: 0, forecast: Array(7).fill('sunny') as GameState['forecast'], weather: 'sunny' as GameState['weather'] });
    const plain = advanceDay(buy(base, 'solarPump')), better = advanceDay(buy(base, 'solarPump', 2));
    expect(better.water - plain.water).toBe(800);
    expect(advanceDay(buy(base, 'solarPump', 50)).water).toBeLessThanOrEqual(tankCapacity(base));
  });

  it('counts levels in upkeep and in what the farm is worth', () => {
    const one = buy(rich(), 'tractor'), five = buy(one, 'tractor', 4);
    expect(maintenanceCost(five)).toBeGreaterThan(maintenanceCost(one));
    expect(calculateEquipmentValuation(five)).toBe(Math.round(UPGRADES.tractor.cost * levelsWorth(5)));
    expect(levelsWorth(5)).toBeCloseTo([0, 1, 2, 3, 4].reduce((t, n) => t + levelPrice(n), 0));
  });

  it('still sells warehouse room and water tanks one after another', () => {
    const s = rich(), t = buy(buy(s, 'warehouse', 12), 'tank', 12);
    expect(warehouseCapacity(t)).toBeGreaterThan(warehouseCapacity(s) + 25_000);
    expect(tankCapacity(t)).toBeGreaterThan(tankCapacity(s) + 30_000);
  });

  it('can be paid for over time, level by level', () => {
    const s = financeUpgrade({ ...buy(rich(), 'factory'), cash: 5_000_000, reputation: 500 }, 'factory');
    expect(equipmentLevel(s, 'factory')).toBe(2);
    expect(s.loans.at(-1)!.label).toContain('level 2');
  });

  it('keeps its levels through a save, and older saves open without any', () => {
    const s = buy(buy(rich(), 'mill', 7), 'racks', 3);
    const saved = JSON.parse(serializeSave(s, { reportSeenDay: 0, tutorial: TUTORIAL_START }));
    const open = () => { const r = parseSave(JSON.stringify(saved)); if (r.kind !== 'ok') throw new Error(r.kind); return restoreGame(r.save); };
    const game = open();
    expect(equipmentLevel(game, 'mill')).toBe(7);
    expect(equipmentLevel(game, 'racks')).toBe(3);
    delete saved.game.upgrades.rackLevel; delete saved.game.upgrades.marks;
    const oldGame = open();
    expect(equipmentLevel(oldGame, 'mill')).toBe(1);
    expect(rackCapacity(oldGame)).toBe(1_500);
  });

  it('shows up on the farm a friend visits', () => {
    const seen = visitFarm(cleanCard('u', { snapshot: farmSnapshot(buy(rich(), 'racks', 40)) }))!;
    expect(seen.upgrades.rackLevel).toBe(40); // as big as it really is
  });
});
