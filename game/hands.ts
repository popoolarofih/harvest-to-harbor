// Work the farmer does in person: bargaining at the market, driving the truck to Lagos, and lifting a perfect bed.
import { addBond, gain } from './adventure';
import { noteScore } from './contest';
import { harvestPlot } from './farm';
import { recordLedgerEntry } from './ledger';
import { isReservedNow, productName } from './economy';
import { BUYERS } from './config';
import { checkSale, gradeForBatch, gradeLabel } from './quality';
import type { Rng } from './rng';
import { addXp, clamp, earn, fail, formatKg, log, money } from './state';
import type { Batch, GameState, HaggleState, HandsState } from './types';
import { bigMoney } from './villageData';

const patch = (s: GameState, p: Partial<HandsState>): GameState => ({ ...s, village: { ...s.village, hands: { ...s.village.hands, ...p } } });

// ---- Bargaining ----

export interface Trader { face: string; name: string; role: string; hello: string; patience: number; /** What they can really pay, as a share of the usual price. */ top: [number, number]; quality: number; wide: string; close: string; done: string; gone: string }
export const TRADERS: Trader[] = [
  { face: 'alhaji-garba-danjuma', name: 'Alhaji Garba', role: 'Buys for three towns', hello: 'I have known this market since before you were born. Name something sensible.', patience: 5, top: [1.12, 1.3], quality: 0.05,
    wide: 'He laughs, but he does not put the bag down.', close: 'He starts folding his money back into his gown.', done: 'You bargain like your grandfather. Take it.', gone: 'He wishes your mother well and walks to the next stall.' },
  { face: 'comfort-asante', name: 'Madam Comfort', role: 'Down from Accra, bus leaves at noon', hello: 'My bus is at noon and I am not going home with an empty bag. Quickly, quickly.', patience: 3, top: [1.18, 1.36], quality: 0.03,
    wide: 'She looks at her watch, then at your ginger again.', close: 'She says that is the end of her purse, and shows you the purse.', done: 'Fine. Load it, load it, my bus!', gone: 'The bus horn goes. So does she.' },
  { face: 'victor-yohanna', name: 'Oga Victor', role: 'Cooks for a hotel in Abuja', hello: 'I can find ginger anywhere. Good ginger, no. Tell me why yours.', patience: 4, top: [1.06, 1.24], quality: 0.11,
    wide: 'He breaks a piece, smells it, and says nothing. That is a good sign.', close: 'He says his manager will ask questions about that price.', done: 'For this quality, all right.', gone: 'He thanks you politely, which is how you know it is over.' },
];
/** The most one trader carries away. */
export const HAGGLE_KG = 1_000;
export const LEAST_KG = 10;
/** What the usual buyer would give for it today, per kilo. */
export function usualPrice(s: GameState, b: Batch): number | null {
  const offers = BUYERS.flatMap(buyer => { const c = checkSale(s, { ...b, kg: Math.max(b.kg, buyer.minKg ?? 0) }, buyer); return c.ok ? [c.price] : []; });
  return offers.length ? Math.max(...offers) : null;
}
export const bargainable = (s: GameState) => s.batches.filter(b => b.kg >= LEAST_KG && !b.soiled && !isReservedNow(s, b) && usualPrice(s, b) !== null).sort((a, b) => b.kg * usualPrice(s, b)! - a.kg * usualPrice(s, a)!);

export function startHaggle(s: GameState, batchId: number, dice: Rng): GameState {
  const b = s.batches.find(x => x.id === batchId), fair = b && usualPrice(s, b);
  if (!b || !fair || b.kg < LEAST_KG || isReservedNow(s, b)) return fail(s, 'Nobody at the market wants that batch today.');
  if (s.village.hands.haggleDay === s.day) return fail(s, 'The market is packing up. Bargain again tomorrow.');
  const who = Math.min(TRADERS.length - 1, Math.floor(dice.next() * TRADERS.length)), t = TRADERS[who], kg = Math.min(HAGGLE_KG, Math.floor(b.kg));
  return patch(s, { haggleDay: s.day, haggle: { batchId, who, kg, fair, offer: 0.88 + dice.next() * 0.06, limit: t.top[0] + dice.next() * (t.top[1] - t.top[0]), patience: t.patience, used: [], line: t.hello, over: null } });
}

export type Move = 'little' | 'lot' | 'quality' | 'walk' | 'shake';
/** One thing said across the table. They never pay over their limit, and they show how close it is. */
export function haggle(s: GameState, move: Move, dice: Rng): GameState {
  const h = s.village.hands.haggle;
  if (!h || h.over) return s;
  const t = TRADERS[h.who], b = s.batches.find(x => x.id === h.batchId), room = h.limit - h.offer;
  const say = (p: Partial<HaggleState>): GameState => { const n = { ...h, ...p }; return patch(s, { haggle: n.patience <= 0 ? { ...n, over: 'gone', line: t.gone } : n }); };
  const tell = (left: number) => (left > 0.1 ? t.wide : left > 0.03 ? 'A long breath, a look at the sky, a little more.' : t.close);
  if (!b || b.kg < h.kg) return patch(s, { haggle: { ...h, over: 'gone', line: 'The ginger is no longer here, and nor is the buyer.' } });
  if (move === 'shake') return closeDeal(s, h, b);
  if (move === 'little') {
    const up = Math.min(room, 0.03 + dice.next() * 0.03);
    return say({ offer: h.offer + up, patience: h.patience - 1, line: tell(room - up) });
  }
  if (move === 'lot') {
    // Asking for a lot works while there is a lot left. Near the end it insults them.
    if (room > 0.09) { const up = 0.07 + dice.next() * 0.05; return say({ offer: Math.min(h.limit, h.offer + up), patience: h.patience - 1, line: tell(room - up) }); }
    return say({ patience: h.patience - 2, line: 'The smile goes. “Do I look like a bank?”' });
  }
  if (h.used.includes(move)) return s;
  const used = [...h.used, move];
  if (move === 'quality') {
    return b.quality >= 80 ? say({ used, limit: h.limit + t.quality, offer: h.offer + Math.min(room + t.quality, t.quality), line: `You break a piece open. The smell does the talking. “${gradeLabel(gradeForBatch(b))}, eh?”` })
      : say({ used, patience: h.patience - 1, line: 'They turn it over and find the soft side. That was a mistake.' });
  }
  return room > 0.07 ? say({ used, offer: h.offer + room * 0.55, line: 'You get four steps away. “Come back, come back! We are talking!”' }) : say({ used, patience: 0 });
}

function closeDeal(s: GameState, h: HaggleState, b: Batch): GameState {
  const price = h.fair * h.offer, cash = Math.round(price * h.kg), over = Math.round((h.offer - 1) * 1000) / 10, left = b.kg - h.kg;
  let next = earn({ ...s, stats: b.product === 'fresh' ? { ...s.stats, freshSoldKg: s.stats.freshSoldKg + h.kg } : s.stats, batches: left >= 1 ? s.batches.map(x => (x.id === b.id ? { ...x, kg: left } : x)) : s.batches.filter(x => x.id !== b.id) }, cash);
  const what = `${formatKg(h.kg)} ${productName(b.product)} to ${TRADERS[h.who].name}`;
  next = recordLedgerEntry(next, { id: `haggle-${s.day}`, day: s.day, category: 'domesticSales', amount: cash, referenceId: b.id, description: `Bargained ${what}` });
  next = log(next, { text: `You bargained ${what} for ${money(cash)}, ${over >= 0 ? `${over}% above` : `${-over}% below`} the usual price.`, severity: over >= 0 ? 'good' : 'warning' });
  next = patch({ ...next, reputation: next.reputation + (over > 0 ? 1 : 0) }, { bestHaggle: Math.max(s.village.hands.bestHaggle, over), haggle: { ...h, over: 'sold', line: TRADERS[h.who].done } });
  return noteScore(addXp(next, over > 10 ? 40 : 20), 'haggle', over);
}
export const endHaggle = (s: GameState): GameState => (s.village.hands.haggle ? patch(s, { haggle: null }) : s);

// ---- The road to Lagos ----

export const DRIVE_GOOD = 70;
export const drivePay = (s: GameState, score: number) => bigMoney(s, 45_000) * Math.round(clamp(score, 0, 100)) / 100;
/** `score` is 0-100: what is left of the load, and of the driver's nerves. */
export function finishDrive(s: GameState, score: number): GameState {
  if (!Number.isFinite(score)) return s;
  const points = Math.round(clamp(score, 0, 100)), first = s.village.hands.driveDay !== s.day, sh = s.shipments.find(x => x.stage === 'road' && x.daysLeft > 1);
  let next = noteScore(patch(s, { driveDay: s.day, bestDrive: Math.max(s.village.hands.bestDrive, points) }), 'drive', points);
  if (!first) return { ...next, toast: `${points} points. Today’s load is already paid for.` };
  const wage = Math.round(drivePay(s, points));
  next = addBond(addXp(gain(next, wage, 'Drove a load to Lagos'), 25), 'emeka', 4);
  if (points < DRIVE_GOOD || !sh) return { ...next, toast: `${points} points. The load pays ${money(wage)}.` };
  // Knowing the road pays twice: the truck already on it gets there sooner.
  return { ...next, shipments: next.shipments.map(x => (x.id === sh.id ? { ...x, daysLeft: x.daysLeft - 1 } : x)), toast: `${points} points. The load pays ${money(wage)}, and your container gets to Lagos a day sooner.` };
}

// ---- Lifting a bed by hand ----

/** Perfect: ripe, healthy and not yet waiting. */
export const isPerfect = (s: GameState, id: number) => { const p = s.plots.find(x => x.id === id); return !!p && p.crop !== 'soybean' && p.status === 'ready' && p.daysReady < 4 && p.health >= 60; };
export const PULLS = 5;
/** `score` is 0-100: how cleanly the clumps came out. A clean lift keeps more ginger, in better shape. */
export function harvestByHand(s: GameState, id: number, score: number): GameState {
  if (!Number.isFinite(score) || !isPerfect(s, id)) return fail(s, 'This bed is no longer at its best.');
  const before = s.stats.harvestedKg, next = harvestPlot(s, id), kg = next.stats.harvestedKg - before, clean = clamp(score, 0, 100) / 100;
  if (kg <= 0) return next;
  const extra = Math.round(kg * 0.1 * clean), fresh = next.batches.filter(b => b.product === 'fresh' && b.createdDay === s.day).sort((a, b) => b.id - a.id)[0];
  if (!fresh) return next;
  const lifted = { ...fresh, kg: fresh.kg + extra, quality: Math.min(100, fresh.quality + (8 * clean * Math.min(1, (kg + extra) / (fresh.kg + extra)))) };
  return { ...next, batches: next.batches.map(b => (b.id === fresh.id ? lifted : b)), stats: { ...next.stats, harvestedKg: next.stats.harvestedKg + extra }, toast: `Lifted by hand: ${formatKg(kg + extra)}, ${extra ? `${formatKg(extra)} more than usual` : 'no more than usual'}${clean > 0.5 ? ', and hardly a scratch' : ''}.` };
}
