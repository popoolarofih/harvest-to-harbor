import { describe, expect, it } from 'vitest';
import {
  INVESTORS, JOBS, OWN_THINGS, SHARE_NIGHTS, TRADE_BUYERS, acceptInvestor, advanceDay, buyBackPrice, buyBackShares, buyOwnThing, canShare, cashToKeep, checkSale, dailyFixedCosts, dispatchCosts, farmValue,
  generateFinancialReport, getInputUnitPrice, giveTreat, initialOwner, initialState, investorBlocked, investorById, investorOffer, investorPerk, maxEnergy, netProfitBetween, ownIncome, profitLeft, putMoneyIn,
  recordLedgerEntry, setJob, setLiving, setOwnerPay, setShareOut, sharePlan, shareProfit, soldPct,
} from './simulation';
import { parseSave, serializeSave } from './save';
import type { Contract, GameState, OwnerState } from './types';

const own = (s: GameState, o: Partial<OwnerState>): GameState => ({ ...s, owner: { ...s.owner, ...o } });
/** A farm that has sold `profit` naira of ginger at no cost. */
const earned = (profit: number, over: Partial<GameState> = {}): GameState => {
  const s = initialState(7);
  return { ...recordLedgerEntry({ ...s, cash: s.cash + profit }, { id: 'sale', day: 1, category: 'domesticSales', amount: profit, description: 'Ginger' }), ...over };
};
const nights = (s: GameState, n: number) => { for (let i = 0; i < n; i++) s = advanceDay(s); return s; };

describe('taking profit out', () => {
  it('has nothing to share on day one, and never counts borrowed or invested money as profit', () => {
    const s = initialState(7);
    expect(profitLeft(s)).toBe(0);
    expect(shareProfit(s, 1_000).owner).toEqual(s.owner);
    expect(profitLeft({ ...s, cash: s.cash + 900_000, loans: [{ id: 'l', balance: 900_000, dueDay: 40 } as never] })).toBe(0);
    expect(profitLeft(acceptInvestor({ ...s, level: 5 }, 'danjuma'))).toBe(0);
    expect(profitLeft(putMoneyIn(own(s, { purse: 400_000 }), 400_000))).toBe(0);
  });
  it('pays the farmer after tax and moves exactly that much out of the farm', () => {
    const s = earned(1_000_000), next = shareProfit(s, 400_000);
    expect(next.cash).toBe(s.cash - 400_000);
    expect(next.owner.purse).toBe(s.owner.purse + 360_000);
    expect(profitLeft(next)).toBe(600_000);
  });
  it('keeps back cash for bills, loans and orders, and refuses more than the farm can spare', () => {
    const s = earned(1_000_000, { cash: 300_000 });
    expect(canShare(s)).toBe(300_000 - cashToKeep(s));
    expect(shareProfit(s, 300_001).cash).toBe(300_000);
    expect(canShare({ ...s, loans: [{ id: 'l', balance: 400_000, dueDay: 5 } as never] })).toBe(0);
  });
  it('is a move between owners, not a cost: profit is unchanged and the cash flow still adds up', () => {
    const s = shareProfit(acceptInvestor(earned(2_000_000, { level: 5 }), 'danjuma'), 500_000);
    const r = generateFinancialReport(s), first = initialState(7).cash;
    expect(r.incomeStatement.netProfit).toBe(2_000_000);
    expect(netProfitBetween(s, 1, s.day)).toBe(r.incomeStatement.netProfit);
    expect(first + r.cashFlow.netCashFlow).toBe(s.cash);
    expect(r.cashFlow.ownersCashFlow).toBe(s.owner.investors[0].paid - 500_000);
  });
  it('pays a nightly wage as a running cost, and skips it when wages would be at risk', () => {
    const s = setOwnerPay(earned(500_000), 15_000), next = advanceDay(s);
    expect(dailyFixedCosts(s) - dailyFixedCosts(earned(500_000))).toBe(15_000);
    expect(next.owner.purse).toBe(s.owner.purse + 13_500);
    expect(generateFinancialReport(next).incomeStatement.ownerPay).toBe(15_000);
    const broke = advanceDay({ ...s, cash: 10_000 });
    expect(broke.owner.purse).toBe(s.owner.purse);
    expect(broke.cash).toBeGreaterThanOrEqual(0);
    expect(setOwnerPay(s, 77).owner.pay).toBe(15_000);
  });
  it('shares profit out by itself every two weeks', () => {
    let s = setShareOut(earned(2_000_000), 0.5);
    s = nights(s, SHARE_NIGHTS - 1);
    expect(s.owner.shared).toBe(0);
    s = nights(s, 2);
    expect(s.owner.shared).toBeGreaterThan(800_000);
    expect(s.owner.lastShareDay).toBe(1 + SHARE_NIGHTS);
  });
});

describe('investors', () => {
  const rich = earned(20_000_000, { level: 30 });
  it('only talk to farms that have grown enough', () => {
    expect(investorBlocked(initialState(7), investorById('priya')!)).toMatch(/Level 9/);
    expect(acceptInvestor(initialState(7), 'priya').owner.investors).toEqual([]);
  });
  it('pay a fair price for their part, up to what they have', () => {
    for (const i of INVESTORS) {
      const { stake, amount } = investorOffer(rich, i);
      expect(amount).toBeLessThanOrEqual(i.most);
      expect(stake).toBeLessThanOrEqual(i.stake);
      // What they pay for their part against what that part is worth once their money is in.
      expect(amount / ((farmValue(rich) * i.offer + amount) * (stake / 100))).toBeCloseTo(1, 1);
    }
  });
  it('never take control, even all together, and selling to one does not lower what the farm is worth', () => {
    let s: GameState = earned(200_000, { level: 30 });
    for (const i of INVESTORS) { const before = farmValue(s); s = acceptInvestor(s, i.id); expect(farmValue(s)).toBeGreaterThanOrEqual(before); }
    expect(soldPct(s)).toBeLessThanOrEqual(49);
    expect(s.owner.investors.length).toBeGreaterThanOrEqual(3);
  });
  it('get their part of every share-out', () => {
    const s = own(rich, { investors: [{ id: 'danjuma', stake: 10, paid: 1e6, sinceDay: 1, lastPaidDay: 1, received: 0, waiting: true }, { id: 'nkechi', stake: 8, paid: 1e6, sinceDay: 1, lastPaidDay: 1, received: 0, waiting: false }] });
    const plan = sharePlan(s, 1_000_000), next = shareProfit(s, 1_000_000);
    expect(plan).toMatchObject({ toInvestors: 180_000, mine: 820_000, tax: 82_000, net: 738_000 });
    expect(next.owner.investors.map(i => [i.received, i.waiting])).toEqual([[100_000, false], [80_000, false]]);
    expect(next.cash).toBe(s.cash - 1_000_000);
  });
  it('help the farm while they are happy', () => {
    const base = earned(5_000_000, { level: 30 });
    expect(getInputUnitPrice(acceptInvestor(base, 'danjuma'), 'local')).toBeLessThan(getInputUnitPrice(base, 'local'));
    const c = { id: 'c', kg: 1_000, buyerId: TRADE_BUYERS[0].id } as unknown as Contract;
    expect(dispatchCosts(acceptInvestor(base, 'aicha'), c, 'standard', false).total).toBeLessThan(dispatchCosts(base, c, 'standard', false).total);
    expect(investorPerk(acceptInvestor(base, 'effiong'), 'market')).toBe(true);
  });
  it('stop helping when profit is never shared, and come back once paid', () => {
    let s = nights(acceptInvestor(earned(5_000_000, { level: 5 }), 'danjuma'), 29);
    expect(s.owner.investors[0].waiting).toBe(true);
    expect(investorPerk(s, 'supplies')).toBe(false);
    s = shareProfit(s, 200_000);
    expect(investorPerk(s, 'supplies')).toBe(true);
  });
  it('can be bought out at a gain, which leaves the farm wholly owned', () => {
    const s = acceptInvestor(earned(5_000_000, { level: 5 }), 'danjuma'), price = buyBackPrice(s, 'danjuma'), next = buyBackShares(s, 'danjuma');
    expect(price).toBeGreaterThanOrEqual(s.owner.investors[0].paid * 1.14);
    expect(next.cash).toBe(s.cash - price);
    expect(soldPct(next)).toBe(0);
    expect(next.owner.capital).toBe(0);
    expect(buyBackShares({ ...s, cash: 100 }, 'danjuma').owner.investors).toHaveLength(1);
  });
});

describe('life outside the farm', () => {
  it('leaves a farmer who changes nothing exactly as before', () => {
    const s = initialState(7), next = nights(s, 5);
    expect(next.owner.purse).toBe(s.owner.purse);
    expect(maxEnergy(next)).toBe(maxEnergy(s));
  });
  it('pays the farmer, not the farm, for work outside it, and costs energy', () => {
    const s = initialState(7), working = setJob(s, 'classes'), next = advanceDay(working);
    expect(next.owner.purse).toBe(s.owner.purse + JOBS[0].pay);
    expect(next.cash).toBe(advanceDay(s).cash);
    expect(maxEnergy(working)).toBe(maxEnergy(s) - JOBS[0].energy);
    expect(setJob(s, 'board').owner.job).toBeNull();
    expect(setJob(s, 'rides').owner.job).toBeNull();
    expect(setJob({ ...s, estate: { owned: ['okada'] } }, 'rides').owner.job).toBe('rides');
    expect(setJob(working, null).owner.job).toBeNull();
  });
  it('buys businesses with the farmer’s own money only', () => {
    const s = initialState(7);
    expect(buyOwnThing({ ...s, cash: 9e7 }, 'pos').owner.things).toEqual([]);
    const next = buyOwnThing(own(s, { purse: 250_000 }), 'pos');
    expect([next.cash, next.owner.purse, ownIncome(next)]).toEqual([s.cash, 50_000, OWN_THINGS[0].income]);
    expect(buyOwnThing(next, 'pos')).toBe(next);
    expect(advanceDay(next).owner.purse).toBe(53_800);
  });
  it('has vehicles earn more than their repairs cost over time, and never puts the purse below zero', () => {
    const s = own({ ...initialState(7), level: 20 }, { things: ['keke', 'minibus'], purse: 0 });
    let t = s;
    for (let i = 0; i < 60; i++) { t = advanceDay(t); expect(t.owner.purse).toBeGreaterThanOrEqual(0); }
    expect(t.owner.purse).toBeGreaterThan(60 * 150_000);
  });
  it('lifts the mood with good living and treats, and wears it down with too much work', () => {
    const s = own({ ...initialState(7), level: 25 }, { purse: 900_000 });
    const good = nights(setLiving(s, 'well'), 15);
    expect(good.owner.mood).toBeGreaterThanOrEqual(75);
    expect(maxEnergy(good)).toBe(maxEnergy(s) + 10);
    const treated = giveTreat(s, 'jollof');
    expect(treated.owner).toMatchObject({ mood: 60, purse: 888_000 });
    expect(giveTreat(treated, 'jollof').owner).toEqual(treated.owner);
    expect(nights(setJob(s, 'board'), 20).owner.mood).toBeLessThan(30);
  });
  it('falls back to simple living when the purse runs dry', () => {
    const s = advanceDay(advanceDay(own(initialState(7), { purse: 5_000, living: 'comfortable' })));
    expect(s.owner).toMatchObject({ living: 'simple', purse: 1_000 });
  });
});

describe('saves', () => {
  const pack = (g: GameState) => JSON.parse(serializeSave(g, { reportSeenDay: 0, tutorial: { step: 0, status: 'done' } as never }));
  const load = (raw: unknown) => { const r = parseSave(JSON.stringify(raw)); if (r.kind !== 'ok') throw new Error(r.kind); return r.save.game; };
  it('gives farms saved before this a purse, without back-dating the first share-out', () => {
    const raw = pack({ ...initialState(7), day: 80 }); delete raw.game.owner;
    expect(load(raw).owner).toEqual({ ...initialOwner(), lastShareDay: 80 });
  });
  it('keeps investors and drops anything it does not know', () => {
    const raw = pack(buyOwnThing(own(acceptInvestor(earned(1e6, { level: 5 }), 'danjuma'), { purse: 1e6 }), 'pos'));
    expect(load(raw).owner).toEqual(raw.game.owner);
    Object.assign(raw.game.owner, { job: 'astronaut', living: 'palace', things: ['pos', 'yacht'] }); raw.game.owner.investors.push({ id: 'nobody', stake: 40 });
    const o = load(raw).owner;
    expect([o.job, o.living, o.things, o.investors.length]).toEqual([null, 'simple', ['pos'], 1]);
  });
});
