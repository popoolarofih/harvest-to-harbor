import { describe, expect, it } from 'vitest';
import { CHOICES, FESTIVALS, YEAR_DAYS, answerChoice, advanceDay, bigMoney, calendar, checkSale, dealBlocked, enterShow, farmValue, festivalOn, festivalPrice, initialState, newSeason, planFestival, rivalStage, settleRival, tickRival, type GameState } from './simulation';
import { BUYERS } from './config';
import { LATER_IDS, tickChoices } from './choices';
import { createRng } from './rng';
import { SAVE_VERSION, parseSave } from './save';

const farm = (over: Partial<GameState> = {}): GameState => ({ ...initialState(7), cash: 2_000_000, day: 10, story: null, ...over });
const ginger = (kg = 100, quality = 90) => ({ id: 1, product: 'dried' as const, kg, quality, moisture: 9, packaging: 'sealed' as const, createdDay: 9 });
const crew = [{ id: 1, name: 'Ene', role: 'agronomist' as const, level: 'rookie' as const, xp: 0, dailyWage: 4000, daysEmployed: 9, trait: 'stamina' as const, morale: 80 }];
const order = { id: 2, buyerId: 'london', product: 'dried' as const, minGrade: 'B' as const, kg: 100, currency: 'USD' as const, pricePerKg: 4, deadlineDay: 40, latePenalty: 0.08, terms: 'onDelivery' as const, offerExpiresDay: 16, advancePaid: 0 };
const rich = (): GameState => farm({
  nextId: 9, reputation: 40, water: 6000, workers: 1, crew, batches: [ginger()], weather: 'sunny',
  contracts: [{ ...order, status: 'offered' }, { ...order, id: 3, status: 'active' }], forecast: [{ day: 11, weather: 'rain', confidence: 0.9 }],
  shipments: [{ id: 4, contractId: 3, kg: 100, grade: 'A', stage: 'road', daysLeft: 2, stageDays: 2, haulage: 'standard', insured: false, damage: 0, dispatchedDay: 9, arrivedDay: null, payDay: null, payout: null, events: [] }],
  plots: initialState(7).plots.map(p => ({ ...p, status: 'growing' as const, seed: 'improved' as const, growth: 40 })),
});
const finite = (s: GameState) => expect(JSON.stringify(s)).not.toMatch(/NaN|"undefined"/);

describe('choices', () => {
  it('asks every question with real figures, and every answer leaves a sound farm', () => {
    for (const d of CHOICES) {
      const s = rich(), facts = d.when(s, createRng(3));
      expect(facts, d.id).toBeTruthy();
      expect(d.text(s, facts!), d.id).not.toMatch(/undefined|NaN/);
      d.options.forEach((o, i) => {
        expect(o.note(s, facts!), d.id).not.toMatch(/undefined|NaN/);
        for (let salt = 0; salt < 6; salt++) {
          const next = answerChoice({ ...s, rng: 1000 + salt * 77, village: { ...s.village, choice: { id: d.id, day: 10, until: 13, facts: facts! } } }, i);
          expect(next.village.choice, d.id).toBeNull();
          expect(next.village.news, d.id).toHaveLength(1);
          expect(next.cash).toBeGreaterThanOrEqual(0); expect(next.reputation).toBeGreaterThanOrEqual(0);
          expect(next.workers).toBe(next.crew.length);
          expect(new Set(next.ledger.map(e => e.id)).size).toBe(next.ledger.length);
          for (const l of next.village.later) expect(LATER_IDS, d.id).toContain(l.id);
          finite(next);
        }
      });
      // Ignoring somebody never costs money.
      expect(d.options[d.options.length - 1].blocked, d.id).toBeUndefined();
    }
  });
  it('brings an old answer back when its day comes', () => {
    for (const id of LATER_IDS) for (let salt = 0; salt < 4; salt++) {
      const s = { ...rich(), village: { ...rich().village, nextChoice: 99, later: [{ id, day: 10, facts: { sum: 50_000, worker: 1, name: 'Ene', buyer: 'London Spice Co.' } }] } };
      const next = tickChoices(s, createRng(salt), []);
      expect(next.village.later).toHaveLength(0); expect(next.village.news, id).toHaveLength(1);
      expect(next.village.news[0].text).not.toMatch(/undefined|NaN/); expect(next.cash).toBeGreaterThanOrEqual(0); finite(next);
    }
  });
  it('settles itself with the last option when nobody answers', () => {
    const s = { ...farm(), village: { ...farm().village, choice: { id: 'wedding', day: 6, until: 9, facts: { sum: 30_000 } } } };
    const next = tickChoices(s, createRng(1), []);
    expect(next.village.choice).toBeNull(); expect(next.cash).toBe(s.cash); expect(next.village.news[0].title).toMatch(/did not answer/);
  });
  it('says no to what you can’t afford, and keeps the question open', () => {
    const s = { ...farm({ cash: 10 }), village: { ...farm().village, choice: { id: 'wedding', day: 10, until: 13, facts: { sum: 30_000 } } } };
    const next = answerChoice(s, 0);
    expect(next.village.choice).not.toBeNull(); expect(next.toast).toMatch(/Not enough cash/);
  });
  it('comes every few days, starting once a new player has settled in', () => {
    let s: GameState = { ...newSeason(11), cash: 5e6 }; const asked: number[] = [];
    for (let i = 0; i < 60; i++) { s = advanceDay(s); if (s.village.choice?.day === s.day) asked.push(s.day); if (s.village.choice) s = answerChoice(s, s.village.choice.id.length % 2); s = { ...s, village: { ...s.village, news: [] } }; }
    expect(asked[0]).toBeGreaterThanOrEqual(6); expect(asked.length).toBeGreaterThan(5); expect(asked.length).toBeLessThan(13);
    asked.slice(1).forEach((d, i) => expect(d - asked[i]).toBeGreaterThanOrEqual(4));
  });
});

describe('Bulus', () => {
  it('keeps up with a growing farm and never shrinks', () => {
    let s = farm({ cash: 40_000_000 }); const start = s.village.rival.worth;
    for (let i = 0; i < 120; i++) { const was = s.village.rival.worth; s = tickRival({ ...s, day: s.day + 1 }, createRng(i), []); expect(s.village.rival.worth).toBeGreaterThanOrEqual(was); }
    expect(s.village.rival.worth).toBeGreaterThan(start * 4); expect(s.village.rival.worth).toBeLessThan(farmValue(s) * 1.6);
  });
  it('has something to say when you change places, once', () => {
    let s = tickRival(farm({ cash: 90_000_000, day: 20 }), createRng(1), []);
    expect(s.village.news[0].title).toMatch(/overtaken/); expect(s.village.rival.ahead).toBe(false);
    s = tickRival({ ...s, day: 21 }, createRng(2), []);
    expect(s.village.news).toHaveLength(1);
  });
  it('can be joined or bought, which ends the rivalry and pays every night', () => {
    expect(dealBlocked(farm())).toMatch(/level/);
    expect(dealBlocked(farm({ level: 20, cash: 0 }))).toMatch(/worth/);
    const s = farm({ level: 20, cash: 50_000_000 }), value = farmValue(s);
    const mate = settleRival(s, 'partner'), owned = settleRival(s, 'bought');
    expect(mate.cash).toBe(s.cash); expect(owned.cash).toBeLessThan(s.cash);
    expect(farmValue(owned)).toBeGreaterThan(value * 0.95);
    const a = tickRival({ ...mate, day: 11 }, createRng(1), []), b = tickRival({ ...owned, day: 11 }, createRng(1), []);
    expect(a.cash).toBeGreaterThan(mate.cash); expect(b.cash - owned.cash).toBeGreaterThan(a.cash - mate.cash);
    expect(settleRival(owned, 'partner').toast).toMatch(/already/);
    for (const id of ['rivalBid', 'poach', 'goats']) expect(CHOICES.find(c => c.id === id)!.when({ ...rich(), village: owned.village }, createRng(1))).toBeNull();
  });
  it('builds as he grows', () => { expect([1e6, 5e6, 2e7, 1e8, 1e9].map(rivalStage)).toEqual([0, 1, 2, 3, 4]); });
});

describe('festivals', () => {
  it('come round every farm year, in order, without overlapping', () => {
    for (let day = 1; day <= YEAR_DAYS * 3; day++) {
      const [next, ...rest] = calendar(day);
      expect(rest.every(c => c.day > next.day)).toBe(true); expect(next.on).toBe(festivalOn(day) !== null);
      expect(FESTIVALS.filter(f => { const d = ((day - 1) % YEAR_DAYS) + 1 - f.opens; return d >= 0 && d < f.lasts; }).length).toBeLessThan(2);
    }
  });
  it('lets you get ready in the days before, once', () => {
    expect(planFestival(farm({ day: 5 }), 'yam', 1).toast).toMatch(/too early/);
    const s = planFestival(farm({ day: 12 }), 'yam', 2);
    expect(s.cash).toBeLessThan(2_000_000); expect(planFestival(s, 'yam', 1).toast).toMatch(/already/);
    expect(advanceDay({ ...s, day: 17 }).reputation).toBeGreaterThan(advanceDay(farm({ day: 17 })).reputation + 4);
  });
  it('pays more at Christmas, and more again from a stall', () => {
    const buyer = BUYERS.find(b => b.id === 'processor')!, price = (s: GameState) => (checkSale(s, ginger(), buyer) as { price: number }).price;
    const usual = price(farm({ day: 50 })), open = farm({ day: 55 }), stall = { ...planFestival(farm({ day: 50 }), 'christmas', 1), day: 55 };
    expect(price(open) / usual).toBeCloseTo(1.2); expect(price(stall) / usual).toBeCloseTo(1.4); expect(festivalPrice(farm({ day: 58 }), 'dried')).toBe(1);
  });
  it('judges your best ginger against Bulus and gives the winner a trophy', () => {
    const entered = enterShow(farm({ day: 30, batches: [ginger(100, 100)] }), 1);
    expect(entered.batches[0].kg).toBe(95); expect(entered.village.fair.entry?.quality).toBe(100);
    const won = advanceDay({ ...entered, day: 37 });
    expect(won.village.news.map(n => n.title)).toContain('First prize!'); expect(won.village.fair.trophies).toBe(1); expect(won.village.rival.yours).toBe(1); expect(won.village.fair.entry).toBeNull();
    const none = advanceDay(farm({ day: 37 }));
    expect(none.village.news.find(n => n.board)!.board!.some(r => r.you)).toBe(false); expect(none.village.fair.trophies).toBe(0);
  });
});

describe('saves', () => {
  const file = (game: object) => JSON.stringify({ version: SAVE_VERSION, savedAt: 1, game, meta: { reportSeenDay: 1, tutorial: { status: 'done', step: 0 } } });
  it('gives an older farm a neighbour about its own size', () => {
    const { village: _, ...old } = farm({ cash: 60_000_000 }), r = parseSave(file(old));
    expect(r.kind).toBe('ok'); if (r.kind !== 'ok') return;
    expect(r.save.game.village.rival.worth).toBeGreaterThan(50_000_000); expect(r.save.game.village.nextChoice).toBe(12);
  });
  it('drops questions it does not know and keeps the rest', () => {
    const s = farm(), r = parseSave(file({ ...s, village: { ...s.village, choice: { id: 'ufo', day: 1, until: 2, facts: {} }, later: [{ id: 'ufo', day: 3, facts: {} }, { id: 'snails', day: 20, facts: { sum: 5 } }], rival: { worth: 9e6 } } }));
    expect(r.kind).toBe('ok'); if (r.kind !== 'ok') return;
    expect(r.save.game.village.choice).toBeNull(); expect(r.save.game.village.later).toHaveLength(1); expect(r.save.game.village.rival).toMatchObject({ worth: 9e6, deal: null });
  });
  it('money in the village grows with the farm', () => { expect(bigMoney(farm({ cash: 0 }), 30_000)).toBe(30_000); expect(bigMoney(farm({ cash: 250_000_000 }), 30_000)).toBeGreaterThan(200_000); });
});
