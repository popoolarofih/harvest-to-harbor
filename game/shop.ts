// Wearing looks, collecting season rewards, and handing over what was paid for.
import { rollContest } from './contest';
import { SEASON_DAY_CAP, SEASON_STEPS, lookById, shopItem, seasonIdAt, seasonPlan, weekIdAt, type Reward, type SupplyPack } from './shopData';
import { log, money, plural } from './state';
import type { GameState, ShopState } from './types';

const patch = (s: GameState, p: Partial<ShopState>): GameState => ({ ...s, shop: { ...s.shop, ...p } });

/** Turns the season and the ranking week over when the real calendar has moved on. The only place real time enters the simulation. */
export function tickCalendar(s: GameState, now: number): GameState {
  const season = seasonIdAt(now), week = weekIdAt(now);
  if (s.season.id === season && s.week.id === week) return rollContest(s, week);
  return {
    ...rollContest(s, week),
    season: s.season.id === season ? s.season : { id: season, points: 0, xp: s.xp, got: [], pass: false },
    week: s.week.id === week ? s.week : { id: week, base: s.finance.revenue, best: 0 },
  };
}

/** Each night, the day's experience becomes season points, and paid growth runs down. */
export function tickSeason(s: GameState): GameState {
  const gained = Math.min(SEASON_DAY_CAP, Math.max(0, s.xp - s.season.xp));
  return { ...s, season: { ...s.season, points: s.season.points + gained, xp: s.xp }, shop: s.shop.growthNights > 0 ? { ...s.shop, growthNights: s.shop.growthNights - 1 } : s.shop };
}

/** What the farm has sold in the current week. A fresh farm keeps the best figure the week already had. */
export const weekSales = (s: GameState) => Math.max(s.week.best, Math.round(s.finance.revenue - s.week.base));
/** Farms that used paid help this week are not ranked. */
export const isBoosted = (s: GameState) => s.shop.growthNights > 0 || s.shop.boostedWeek === s.week.id;

/** What belongs to the player rather than the farm moves with them to a new one. */
export function carryOver(from: GameState, to: GameState): GameState {
  return { ...to, shop: { ...from.shop, growthNights: 0 }, season: { ...from.season, xp: to.xp }, week: { id: from.week.id, base: to.finance.revenue, best: weekSales(from) } };
}

export const wearing = (s: Pick<GameState, 'shop'>, id: string) => { const l = lookById(id); return !!l && (l.slot === 'decor' ? s.shop.decor.includes(id) : s.shop[l.slot] === id); };
/** Puts a look on, or takes it off again. */
export function wear(s: GameState, id: string): GameState {
  const l = lookById(id);
  if (!l || !s.shop.looks.includes(id)) return s;
  const on = wearing(s, id);
  return l.slot === 'decor' ? patch(s, { decor: on ? s.shop.decor.filter(d => d !== id) : [...s.shop.decor, id] }) : patch(s, { [l.slot]: on ? null : id });
}

function addSupplies(s: GameState, g: SupplyPack): GameState {
  const stock = { ...s.stock, certified: s.stock.certified + (g.certified ?? 0), fertilizer: s.stock.fertilizer + (g.fertilizer ?? 0), compost: s.stock.compost + (g.compost ?? 0) };
  // Not a sale: it never counts toward the ranking or the farm's profit.
  return patch({ ...s, stock, cash: s.cash + (g.cash ?? 0), owner: { ...s.owner, capital: s.owner.capital + (g.cash ?? 0) } }, { growthNights: s.shop.growthNights + (g.growthNights ?? 0) });
}
export const supplyText = (g: SupplyPack) => [
  g.cash && `${money(g.cash)} of game money`, g.certified && `certified seed for ${plural(g.certified, 'bed')}`, g.fertilizer && `${plural(g.fertilizer, 'bag')} of fertiliser`,
  g.compost && `${plural(g.compost, 'load')} of compost`, g.growthNights && `${plural(g.growthNights, 'night')} of faster growth`,
].filter(Boolean).join(', ');
export const rewardText = (r: Reward) => ('look' in r ? lookById(r.look)!.label : supplyText(r.gives));

export type Track = 'free' | 'pass';
const key = (step: number, track: Track) => `${track === 'free' ? 'f' : 'p'}${step}`;
export function rewardState(s: GameState, step: number, track: Track): 'none' | 'got' | 'ready' | 'locked' | 'pass' {
  if (!seasonPlan(s.season.id)[track][step]) return 'none';
  if (s.season.got.includes(key(step, track))) return 'got';
  if (s.season.points < SEASON_STEPS[step - 1]) return 'locked';
  return track === 'pass' && !s.season.pass ? 'pass' : 'ready';
}
export function collectReward(s: GameState, step: number, track: Track): GameState {
  if (rewardState(s, step, track) !== 'ready') return s;
  const r = seasonPlan(s.season.id)[track][step]!, next = { ...s, season: { ...s.season, got: [...s.season.got, key(step, track)] }, toast: `${rewardText(r)}: yours.` };
  return 'look' in r ? patch(next, { looks: [...new Set([...s.shop.looks, r.look])] }) : addSupplies(next, r.gives);
}
export const rewardsWaiting = (s: GameState) => SEASON_STEPS.reduce((n, _, i) => n + (['free', 'pass'] as const).filter(t => rewardState(s, i + 1, t) === 'ready').length, 0);

/** A payment the server has checked with the payment company. */
export interface Purchase { ref: string; product: string; season: string }
/** Brings the farm level with everything that has been paid for. Safe to run any number of times. */
export function applyPurchases(s: GameState, bought: Purchase[]): GameState {
  let next = s; const fresh: string[] = [];
  for (const b of bought) {
    const p = shopItem(b.product);
    if (!p) continue;
    const missing = (p.looks ?? []).filter(id => !next.shop.looks.includes(id));
    if (missing.length) next = patch(next, { looks: [...next.shop.looks, ...missing] });
    if (p.kind === 'pass' && b.season === next.season.id && !next.season.pass) { next = { ...next, season: { ...next.season, pass: true } }; fresh.push(p.label); }
    if (missing.length) fresh.push(p.label);
    if (p.gives && !next.shop.claimed.includes(b.ref)) {
      next = patch(addSupplies(next, p.gives), { claimed: [...next.shop.claimed, b.ref], boostedWeek: next.week.id });
      fresh.push(p.label);
    }
  }
  if (!fresh.length) return s;
  return { ...log(next, { text: `Thank you for supporting the game. ${fresh.join(', ')} added.`, severity: 'good' }), toast: `Thank you. ${fresh.join(', ')}: yours.` };
}
