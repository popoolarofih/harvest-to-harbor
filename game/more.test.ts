import { describe, expect, it } from 'vitest';
import {
  CONTESTS, SAGA, TRADERS, bargain, bargainable, checkCampaign, cleanCard, contestGoals, contestScore, drivePay, endHaggle, farmSnapshot, finishDrive, friendScore, harvestByHand, harvestPlot, initialState, isPerfect, newSeason,
  readNews, sagaChoose, sagaDone, sagaMeet, sagaPerson, sagaProgress, sagaStep, settleContest, sitDown, tickCalendar, tickSaga, type GameState, type Move,
} from './simulation';
import { SAVE_VERSION, parseSave } from './save';

const done = (over: Partial<GameState> = {}): GameState => { const s = initialState(5); return { ...s, cash: 5_000_000, day: 40, missions: s.missions.map(m => ({ ...m, progress: m.target, complete: true })), ...over }; };
const ginger = (kg: number, quality = 90) => ({ id: 77, product: 'fresh' as const, kg, quality, moisture: 80, createdDay: 40 });
const WEEK = 7 * 86_400_000;

describe('the story after the first container', () => {
  it('waits for the campaign, then starts with Baba Musa', () => {
    expect(checkCampaign(initialState(5)).village.saga.started).toBe(false);
    const s = checkCampaign(done());
    expect(s.village.news[0].from?.face).toBe('baba'); expect(sagaPerson(s)).toBe('baba');
    expect(sagaMeet(s, 'titi')).toBe(s);
    expect(sagaPerson(sagaMeet(s, 'baba'))).toBe('danladi');
  });
  it('can be played to the end, whatever is chosen', () => {
    for (const pick of [0, 1, 2]) {
      let s = checkCampaign(done({ cash: 90_000_000 })), guard = 0;
      while (!sagaDone(s) && guard++ < 30) {
        const step = sagaStep(s)!;
        while (s.village.news.length) { expect(s.village.news[0].text).not.toMatch(/undefined|NaN|null/); s = readNews(s); }
        if (step.options) { step.options.forEach(o => expect(`${typeof o.label === 'function' ? o.label(s) : o.label}${o.note(s)}`).not.toMatch(/undefined|NaN/)); s = sagaChoose(s, pick); }
        else if (step.goal!.meet) s = sagaMeet(s, step.goal!.meet);
        else {
          expect(sagaProgress(s)).toMatchObject({ now: 0 }); expect(checkCampaign(s)).toBe(s);
          const more = s.village.saga.goal;
          s = checkCampaign({ ...s, finance: { ...s.finance, revenue: s.finance.revenue + (step.goal!.money ? more : 0) }, stats: { ...s.stats, harvestedKg: s.stats.harvestedKg + more, powderKg: s.stats.powderKg + more, exportedKg: s.stats.exportedKg + more } });
        }
      }
      expect(sagaDone(s)).toBe(true); expect(guard).toBe(SAGA.length);
      expect(s.village.saga.brand).toBeTruthy(); expect(s.village.news.at(-1)!.text).toMatch(/Milo tin/);
      expect(tickSaga(s).cash).toBeGreaterThan(s.cash); expect(checkCampaign(s)).toBe(s);
      expect(new Set(s.ledger.map(e => e.id)).size).toBe(s.ledger.length);
    }
  });
  it('does not take money you do not have', () => {
    let s = checkCampaign(done({ cash: 0 })); s = { ...s, village: { ...s.village, saga: { ...s.village.saga, step: SAGA.findIndex(x => x.id === 'door'), started: true } } };
    for (const i of [0, 1, 2]) expect(sagaChoose(s, i).toast).toMatch(/Not enough cash/);
  });
});

describe('bargaining', () => {
  const play = (s: GameState, moves: Move[]) => moves.reduce((x, m) => bargain(x, m), s);
  it('ends in a sale at the price on the table', () => {
    const s = done({ batches: [ginger(1500)] }), sat = sitDown(s, 77), h = sat.village.hands.haggle!;
    expect(h.kg).toBe(1000); expect(h.offer).toBeLessThan(1); expect(TRADERS[h.who].hello).toBe(h.line);
    const next = bargain(bargain(sat, 'little'), 'shake');
    expect(next.batches[0].kg).toBe(500); expect(next.cash).toBeGreaterThan(s.cash); expect(next.village.hands.haggle!.over).toBe('sold');
    expect(bargain(next, 'shake')).toBe(next);
    expect(sitDown(endHaggle(next), 77).toast).toMatch(/tomorrow/);
  });
  it('never goes over what they can pay, and always comes to an end', () => {
    for (let day = 1; day < 40; day++) for (const m of ['little', 'lot'] as Move[]) {
      let s = sitDown(done({ day, batches: [ginger(400)] }), 77), turns = 0;
      while (!s.village.hands.haggle!.over && turns++ < 9) { s = bargain(s, m); expect(s.village.hands.haggle!.offer).toBeLessThanOrEqual(s.village.hands.haggle!.limit + 1e-9); }
      expect(turns).toBeLessThan(7); expect(s.batches[0].kg).toBe(400);
    }
  });
  it('rewards reading the other side: patience beats pushing', () => {
    let clever = 0, rude = 0;
    for (let day = 1; day < 60; day++) {
      const s = sitDown(done({ day, batches: [ginger(400)] }), 77);
      const c = play(s, ['lot', 'quality', 'shake']), r = play(s, ['lot', 'lot', 'lot', 'lot', 'shake']);
      clever += c.cash - s.cash; rude += r.cash - s.cash;
    }
    expect(clever).toBeGreaterThan(rude);
  });
  it('leaves out what is spoken for or too little', () => { expect(bargainable(done({ batches: [ginger(4)] }))).toHaveLength(0); expect(bargainable(done({ batches: [ginger(40)] }))).toHaveLength(1); });
});

describe('driving and lifting', () => {
  it('pays for the drive once a day', () => {
    const s = done(), a = finishDrive(s, 90), b = finishDrive(a, 100);
    expect(a.cash - s.cash).toBe(Math.round(drivePay(s, 90))); expect(b.cash).toBe(a.cash); expect(b.village.hands.bestDrive).toBe(100);
    expect(finishDrive(s, NaN)).toBe(s);
  });
  it('lifts more and better ginger from a perfect bed, and only from one', () => {
    const fresh = newSeason(4), base = { ...fresh, plots: fresh.plots.map(p => ({ ...p, health: 80 })) }, ripe = base.plots.find(p => p.status === 'ready')!;
    expect(isPerfect(base, ripe.id)).toBe(true);
    const usual = harvestPlot(base, ripe.id), hand = harvestByHand(base, ripe.id, 100), poor = harvestByHand(base, ripe.id, 0);
    expect(hand.stats.harvestedKg).toBeGreaterThan(usual.stats.harvestedKg * 1.08); expect(hand.batches.at(-1)!.quality).toBeGreaterThan(usual.batches.at(-1)!.quality);
    expect(poor.stats.harvestedKg).toBe(usual.stats.harvestedKg);
    expect(harvestByHand(usual, ripe.id, 100).toast).toMatch(/no longer/);
  });
});

describe('the weekly contest', () => {
  const at = (week: number) => 1.79e12 + week * WEEK;
  it('starts from nothing each week and pays each medal once', () => {
    let s = tickCalendar(done({ stats: { ...done().stats, safeDriedKg: 5000, harvestedKg: 5000 } }), at(0));
    while (CONTESTS[s.village.contest.week % 6].id !== 'dry') s = tickCalendar(s, at(s.village.contest.week + 1 - tickCalendar(done(), at(0)).village.contest.week));
    expect(contestScore(s)).toBe(0);
    const goals = contestGoals(s), silver = checkCampaign({ ...s, stats: { ...s.stats, safeDriedKg: s.stats.safeDriedKg + goals[1] } });
    expect(silver.village.contest.got).toBe(2); expect(silver.cash).toBeGreaterThan(s.cash);
    expect(checkCampaign(silver).cash).toBe(silver.cash);
  });
  it('compares last week with friends once', () => {
    const s = done(); s.village = { ...s.village, contest: { ...s.village.contest, week: 13, last: { week: 12, score: 800 } } };
    expect(settleContest(s, [])).toBe(s);
    const won = settleContest(s, [{ name: 'Ada', score: 500 }]), lost = settleContest(s, [{ name: 'Ada', score: 900 }]);
    expect(won.cash).toBeGreaterThan(s.cash); expect(won.village.contest.won).toBe(1); expect(settleContest(won, [{ name: 'Ada', score: 500 }])).toBe(won);
    expect(lost.cash).toBe(s.cash); expect(lost.village.news[0].title).toMatch(/Ada/);
  });
  it('travels on the card friends read, and never trusts it', () => {
    const s = done({ week: { id: 13, base: 0, best: 0 } }); s.village = { ...s.village, contest: { ...s.village.contest, week: 13, best: 88, last: { week: 12, score: 800 } } };
    const card = cleanCard('u', { snapshot: farmSnapshot(s) });
    expect(friendScore(card, 13)).toBe(88); expect(friendScore(card, 12)).toBe(800); expect(friendScore(card, 11)).toBeNull();
    for (const bad of ['', '{', '{"contest":7}', '{"contest":[13,"x"]}']) expect(friendScore({ snapshot: bad }, 13) || 0).toBe(0);
  });
});

it('a farm saved before all this keeps going, and a bargain left open is dropped', () => {
  const s = done(), { saga: _a, contest: _b, hands: _c, ...old } = s.village, file = (village: object) => JSON.stringify({ version: SAVE_VERSION, savedAt: 1, game: { ...s, village }, meta: { reportSeenDay: 1, tutorial: { status: 'done', step: 0 } } });
  const r = parseSave(file(old)); expect(r.kind).toBe('ok'); if (r.kind === 'ok') expect(checkCampaign(r.save.game).village.saga.started).toBe(true);
  const open = parseSave(file(sitDown({ ...s, batches: [ginger(400)] }, 77).village)); expect(open.kind).toBe('ok'); if (open.kind === 'ok') expect(open.save.game.village.hands.haggle).toBeNull();
});
