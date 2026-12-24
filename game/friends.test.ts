import { describe, expect, it } from 'vitest';
import {
  buyFromFriend, cleanCard, cleanOffer, farmSnapshot, initialState, isCode, makeCode, offerBlocked, offerRange, openGift, paidByFriend, publicName, putUpBatch, takeBackOffer, tankCapacity, tidyCode, visitFarm, weekSales, type GameState, type Offer,
} from './simulation';

const farm = (over: Partial<GameState> = {}): GameState => ({ ...initialState(5), cash: 5_000_000, batches: [{ id: 41, product: 'fresh', kg: 200, quality: 80, moisture: 78, createdDay: 1 }], nextId: 100, ...over });
const card = (s: GameState, over: object = {}) => cleanCard('ada', { name: 'Ada', farm: 'Ada Farm', avatar: 'female-c', skin: 2, level: 4, day: 30, value: 900, snapshot: farmSnapshot(s), ...over });

describe('codes and names', () => {
  it('makes codes that survive being typed badly', () => {
    for (let i = 0; i < 50; i++) expect(isCode(makeCode())).toBe(true);
    expect(tidyCode(' abc-234 ')).toBe('ABC234');
    expect(isCode('ABC10O')).toBe(false);
  });
  it('gives strangers an invented name that never changes', () => {
    expect(publicName('u1')).toBe(publicName('u1'));
    expect(publicName('u1')).toMatch(/ Farm \d{3}$/);
  });
});

describe('visiting', () => {
  it('shows the farm but never its money or people', () => {
    const s = farm({ workers: 3 }), text = farmSnapshot(s);
    expect(text).not.toMatch(/cash|contracts|loans/);
    const seen = visitFarm(card(s))!;
    expect(seen.plots.map(p => [p.x, p.z, p.status])).toEqual(s.plots.filter(p => !p.compound).map(p => [p.x, p.z, p.status]));
    expect(seen.profile.farmName).toBe('Ada Farm');
    expect(seen.workers).toBe(3);
  });
  it('survives a card someone has tampered with', () => {
    expect(visitFarm(card(farm(), { snapshot: 'nonsense' }))).toBeNull();
    expect(visitFarm(card(farm(), { snapshot: '{"plots":4}' }))).toBeNull();
    const bad = visitFarm(card(farm(), { avatar: '../x', skin: 99, level: 1e9, snapshot: JSON.stringify({ plots: [[1e9, -4, 'boom', NaN], 'x', null], upgrades: { tractor: 'yes', __proto__: 1 }, estate: ['castle', 7], decor: ['hat-crown'], workers: 1e9 }) }))!;
    expect(bad.plots).toHaveLength(1);
    expect(bad.plots[0].status).toBe('empty');
    expect(bad.estate.owned).toEqual([]);
    expect(bad.shop.decor).toEqual([]);
    expect(bad.workers).toBeLessThanOrEqual(12);
    expect(bad.profile.avatar).toMatch(/^(fe)?male-[a-f]$/);
  });
});

describe('presents', () => {
  it('adds what was sent', () => {
    const s = farm();
    expect(openGift(s, 'seed', 'Ada').stock.improved).toBe(s.stock.improved + 2);
    expect(openGift(s, 'meal', 'Ada').energy).toBe(s.energy + 20);
    expect(openGift(s, 'gold', 'Ada')).toBe(s);
    expect(openGift({ ...s, water: tankCapacity(s) }, 'help', 'Ada').water).toBe(tankCapacity(s));
  });
});

describe('trading', () => {
  it('moves a batch from one farm to the other and pays for it once', () => {
    const seller = farm(), up = putUpBatch(seller, 41, 1e9)!, o: Offer = { ...up.offer, id: 'o1', seller: 'ada' };
    expect(up.state.batches).toHaveLength(0);
    expect(o.price).toBe(offerRange(seller, o).high);
    const buyer = farm({ batches: [] }), got = buyFromFriend(buyer, o, 'Ada');
    expect(got.batches[0]).toMatchObject({ product: 'fresh', kg: 200, quality: 80 });
    expect(got.cash).toBe(buyer.cash - o.price);
    const paid = paidByFriend(up.state, o);
    expect(paid.cash).toBe(up.state.cash + o.price);
    expect(weekSales(paid)).toBe(weekSales(up.state));
    expect(takeBackOffer(up.state, o).batches[0]).toMatchObject({ product: 'fresh', kg: 200 });
  });
  it('refuses goods set aside, prices far from the market and empty pockets', () => {
    expect(putUpBatch(farm({ batches: [{ id: 41, product: 'fresh', kg: 200, quality: 80, moisture: 78, createdDay: 1, reservedFor: 1 } as never] }), 99, 1)).toBeNull();
    const s = farm(), r = offerRange(s, { product: 'fresh', kg: 100 }), o: Offer = { id: 'o', seller: 'b', product: 'fresh', kg: 100, quality: 70, moisture: 78, price: r.fair };
    expect(offerBlocked(s, o)).toBeNull();
    expect(offerBlocked(s, { ...o, price: 1 })).toMatch(/market/);
    expect(offerBlocked({ ...s, cash: 0 }, o)).toMatch(/more$/);
    expect(cleanOffer('x', 'b', { product: 'gold', kg: 1, price: 1 })).toBeNull();
    expect(cleanOffer('x', 'b', { product: 'fresh', kg: -5, price: 1 })).toBeNull();
  });
});
