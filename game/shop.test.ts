import { describe, expect, it } from 'vitest';
import {
  LOOKS, MONTHLY_LIMIT, SEASON_DAY_CAP, SEASON_STEPS, SHOP_ITEMS, advanceDay, applyPurchases, carryOver, collectReward, dayIdAt, initialState, isBoosted, lookById, newSeason, rewardState, rewardsWaiting, seasonDaysLeft, seasonIdAt, seasonPlan, tickCalendar, tickSeason,
  wear, wearing, weekDaysLeft, weekIdAt, weekSales, type GameState,
} from './simulation';
import { parseSave, restoreGame, serializeSave } from './save';

const at = (iso: string) => Date.parse(iso);
const NOW = at('2026-12-24T10:00:00Z');
const start = (over: Partial<GameState> = {}) => tickCalendar({ ...initialState(3), ...over }, NOW);

describe('the real calendar', () => {
  it('turns over at midnight in Nigeria, not in London', () => {
    expect(seasonIdAt(at('2026-12-31T22:59:00Z'))).toBe('2026-12');
    expect(seasonIdAt(at('2026-12-31T23:01:00Z'))).toBe('2027-01');
    // Monday 21 December 2026
    expect(weekIdAt(at('2026-12-20T22:59:00Z'))).toBe(weekIdAt(at('2026-12-14T12:00:00Z')));
    expect(weekIdAt(at('2026-12-20T23:01:00Z'))).toBe(weekIdAt(at('2026-12-14T12:00:00Z')) + 1);
    expect(dayIdAt(at('2026-12-24T23:30:00Z'))).toBe(dayIdAt(NOW) + 1);
  });
  it('counts the days left', () => {
    expect(seasonDaysLeft(at('2026-12-31T12:00:00Z'))).toBe(1);
    expect(weekDaysLeft(at('2026-12-27T12:00:00Z'))).toBe(1);
    expect(weekDaysLeft(at('2026-12-21T00:00:00Z'))).toBe(7);
  });
  it('starts a new season and week without touching the farm', () => {
    const s = { ...start(), season: { ...start().season, points: 900, got: ['f1'], pass: true } }, next = tickCalendar(s, at('2027-01-05T10:00:00Z'));
    expect(next.season).toEqual({ id: '2027-01', points: 0, xp: s.xp, got: [], pass: false });
    expect(next.cash).toBe(s.cash);
    expect(tickCalendar(next, at('2027-01-05T11:00:00Z'))).toBe(next);
  });
});

describe('what is for sale', () => {
  it('has a unique id, a whole-naira price under the monthly limit, and real looks behind it', () => {
    expect(new Set(SHOP_ITEMS.map(p => p.id)).size).toBe(SHOP_ITEMS.length);
    for (const p of SHOP_ITEMS) {
      expect(Number.isInteger(p.price) && p.price > 0 && p.price <= MONTHLY_LIMIT, p.id).toBe(true);
      p.looks?.forEach(id => expect(lookById(id), id).toBeDefined());
    }
  });
  it('gives every look a way to be had', () => {
    const had = new Set(SHOP_ITEMS.flatMap(p => p.looks ?? []));
    for (const m of [1, 2, 3]) { const plan = seasonPlan(`2027-0${m}`); [...Object.values(plan.free), ...Object.values(plan.pass)].forEach(r => 'look' in r! && had.add(r.look)); }
    const start = initialState(1).shop.looks;
    expect(LOOKS.filter(l => !had.has(l.id) && !start.includes(l.id)).map(l => l.id)).toEqual([]);
  });
  it('sells no advantage in the pass', () => {
    for (const m of [1, 2, 3]) for (const r of Object.values(seasonPlan(`2027-0${m}`).pass)) expect(r).toHaveProperty('look');
  });
});

describe('looks', () => {
  it('can be worn only once owned, one hat at a time, any number of decorations', () => {
    const s = start();
    expect(wear(s, 'hat-crown')).toBe(s);
    let own: GameState = { ...s, shop: { ...s.shop, looks: ['hat-crown', 'hat-malafa', 'decor-arch', 'decor-flowers'] } };
    own = wear(wear(wear(wear(own, 'hat-crown'), 'hat-malafa'), 'decor-arch'), 'decor-flowers');
    expect(own.shop.hat).toBe('hat-malafa');
    expect(own.shop.decor).toEqual(['decor-arch', 'decor-flowers']);
    expect(wearing(wear(own, 'decor-arch'), 'decor-arch')).toBe(false);
    expect(wear(own, 'hat-malafa').shop.hat).toBeNull();
  });
});

describe('season', () => {
  it('turns experience into points each night, with a daily cap', () => {
    const s = start();
    expect(tickSeason({ ...s, xp: s.xp + 60 }).season.points).toBe(60);
    const big = tickSeason({ ...s, xp: s.xp + 5_000 });
    expect(big.season.points).toBe(SEASON_DAY_CAP);
    expect(tickSeason(big).season.points).toBe(SEASON_DAY_CAP);
  });
  it('hands each reward over once, and pass rewards only with the pass', () => {
    const s: GameState = { ...start(), season: { ...start().season, points: SEASON_STEPS[1] } };
    expect(rewardsWaiting(s)).toBe(1);
    const got = collectReward(s, 1, 'free');
    expect(got.cash).toBeGreaterThan(s.cash);
    expect(collectReward(got, 1, 'free')).toBe(got);
    expect(rewardState(s, 2, 'pass')).toBe('pass');
    expect(collectReward(s, 2, 'pass')).toBe(s);
    const paid = collectReward({ ...s, season: { ...s.season, pass: true } }, 2, 'pass');
    expect(paid.shop.looks.length).toBe(s.shop.looks.length + 1);
  });
});

describe('purchases', () => {
  const season = seasonIdAt(NOW), buy = (product: string, ref = product, when = season) => ({ ref, product, season: when });
  it('hands over looks and packs, and changes nothing the second time', () => {
    const bought = [buy('supporter'), buy('hat-crown'), buy('boost-supplies')], once = applyPurchases(start(), bought);
    expect(once.shop.looks).toEqual(expect.arrayContaining(['tag-gold', 'decor-statue', 'hat-supporter', 'hat-crown']));
    expect(once.stock.fertilizer).toBe(start().stock.fertilizer + 6);
    expect(applyPurchases(once, bought)).toBe(once);
  });
  it('gives a boost bought twice, twice', () => {
    const s = start();
    expect(applyPurchases(s, [buy('boost-cash', 'a'), buy('boost-cash', 'b')]).cash).toBe(s.cash + 300_000);
  });
  it('opens the pass only for the month it was bought in', () => {
    expect(applyPurchases(start(), [buy('pass')]).season.pass).toBe(true);
    expect(applyPurchases(start(), [buy('pass', 'p', '2026-11')]).season.pass).toBe(false);
  });
  it('ignores things that are not in the shop', () => { const s = start(); expect(applyPurchases(s, [buy('everything')])).toBe(s); });
  it('takes a boosted farm out of the ranking until the next week', () => {
    const s = applyPurchases(start(), [buy('boost-cash')]);
    expect(isBoosted(s)).toBe(true);
    expect(isBoosted(applyPurchases(start(), [buy('supporter'), buy('pass')]))).toBe(false);
    expect(isBoosted(tickCalendar(s, NOW + 8 * 86_400_000))).toBe(false);
  });
  it('makes crops grow faster while a growing week lasts, and no longer', () => {
    const plot = { ...initialState(3).plots[0], status: 'growing' as const, crop: 'ginger' as const, seed: 'improved' as const, germinated: true, stand: 1, growth: 20, health: 100, moisture: 60, fertility: 90 };
    const base = start({ plots: [plot] }), fast = applyPurchases(base, [buy('boost-growth')]);
    expect(fast.shop.growthNights).toBe(7);
    const slow = advanceDay(base), quick = advanceDay(fast);
    expect(quick.plots[0].growth - 20).toBeCloseTo((slow.plots[0].growth - 20) * 1.25, 1);
    expect(quick.shop.growthNights).toBe(6);
  });
});

describe('a new farm', () => {
  it('keeps what belongs to the player, but not a running boost', () => {
    let s = applyPurchases(start(), [{ ref: 'x', product: 'supporter', season: '' }, { ref: 'g', product: 'boost-growth', season: '' }]);
    s = { ...s, finance: { ...s.finance, revenue: s.finance.revenue + 90_000 } };
    const next = carryOver(s, newSeason(9));
    expect(next.shop.looks).toEqual(s.shop.looks);
    expect(next.shop.growthNights).toBe(0);
    expect(applyPurchases(next, [{ ref: 'g', product: 'boost-growth', season: '' }])).toBe(next);
    expect(isBoosted(next)).toBe(true);
    expect(weekSales(next)).toBe(90_000);
  });
  it('is saved and opened again, and older saves get an empty wardrobe', () => {
    const s = wear(applyPurchases(start(), [{ ref: 'x', product: 'supporter', season: '' }]), 'hat-supporter');
    const raw = serializeSave(s, { reportSeenDay: 1, tutorial: { status: 'skipped', step: 0 } }, 5), open = (r: string) => { const p = parseSave(r); if (p.kind !== 'ok') throw new Error(p.kind); return restoreGame(p.save); };
    expect(open(raw).shop).toEqual(s.shop);
    expect(open(raw).season).toEqual(s.season);
    const old = JSON.parse(raw); delete old.game.shop; delete old.game.season; delete old.game.week;
    expect(open(JSON.stringify(old)).shop).toEqual(initialState(1).shop);
    const odd = JSON.parse(raw); odd.game.shop = { looks: ['nope', 4], hat: 'hat-crown', decor: 'x' };
    expect(open(JSON.stringify(odd)).shop.looks).not.toContain('nope');
    expect(open(JSON.stringify(odd)).shop.hat).toBeNull();
  });
});
