// Everything that passes between two players' farms. What arrives from another player is never trusted:
// it is measured, trimmed and rebuilt here before it touches the farm.
import { BASE_PRICES, DEFAULT_PROFILE, EMBLEMS, THEMES } from './config';
import { ESTATE_ITEMS } from './estateData';
import { contestScore } from './contest';
import { isBoosted } from './shop';
import { gradeForBatch, gradeLabel } from './quality';
import { recordLedgerEntry } from './ledger';
import { isReservedNow, productName } from './economy';
import { lookById } from './shopData';
import { FAR_COLS, addXp, clamp, earn, formatKg, initialState, log, makePlot, money, tankCapacity } from './state';
import type { Batch, GameState, PlayerProfile, PlotStatus, Product } from './types';

const num = (v: unknown, min: number, max: number, or = min) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : or);
const text = (v: unknown, max: number, or: string) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : or);

// ---- Friend codes ----
/** No letters or numbers that look alike when read out over the phone. */
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const makeCode = (random: (n: number) => number = n => Math.floor(Math.random() * n)) => Array.from({ length: 6 }, () => CODE_LETTERS[random(CODE_LETTERS.length)]).join('');
export const tidyCode = (typed: string) => typed.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
export const isCode = (code: string) => code.length === 6 && [...code].every(c => CODE_LETTERS.includes(c));

const FIRST = ['Golden', 'Green', 'Quiet', 'Bright', 'Red Earth', 'Riverside', 'Hilltop', 'Morning', 'Savannah', 'Old', 'Lucky', 'Sunny', 'Windy', 'Rainy', 'Silver', 'Long Road'];
const SECOND = ['Baobab', 'Ginger', 'Weaver', 'Egret', 'Neem', 'Mango', 'Plateau', 'Cowrie', 'Drum', 'Locust Bean', 'Kingfisher', 'Shea', 'Palm', 'Clay Pot', 'Lantern', 'Harvest'];
/** The name strangers see in the ranking. It is made from the account, never typed, so nothing rude or personal can appear there. */
export function publicName(uid: string): string {
  let h = 7;
  for (const c of uid) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `${FIRST[h % 16]} ${SECOND[(h >>> 4) % 16]} Farm ${100 + ((h >>> 8) % 900)}`;
}

// ---- Visiting ----
const STATUSES: PlotStatus[] = ['empty', 'prepared', 'growing', 'ready'];
/** Beds shown to visitors. A card has to stay under the database's size limit however big the farm is. */
const CARD_BEDS = 400;
/** What a friend's game needs to draw this farm: no money, contracts or staff names. */
export function farmSnapshot(s: GameState): string {
  const n = Math.round, c = s.village.contest;
  return JSON.stringify({
    v: 1, contest: [c.week, isBoosted(s) ? 0 : contestScore(s), c.last?.week ?? 0, c.last?.score ?? 0], plots: s.plots.filter(p => !p.compound).slice(0, CARD_BEDS).map(p => [p.x, p.z, p.status, n(p.growth), n(p.health), n(p.moisture), p.ridged ? 1 : 0, p.crop === 'soybean' ? 1 : 0, n(p.stand * 100)]),
    upgrades: s.upgrades, estate: s.estate.owned, estateLevels: s.estate.levels, decor: s.shop.decor, weather: s.weather, workers: s.workers, racks: s.dryingJobs.length,
  });
}
/** A friend's figure for a given week, from the card they last left. Null when they have not looked in since. */
export function friendScore(c: Pick<FriendCard, 'snapshot'>, week: number): number | null {
  try {
    const d = (JSON.parse(c.snapshot) as { contest?: unknown }).contest;
    if (!Array.isArray(d)) return null;
    const at = d[0] === week ? 1 : d[2] === week ? 3 : -1;
    return at < 0 ? null : num(d[at], 0, 1e9);
  } catch { return null; }
}
export interface FriendCard { uid: string; name: string; farm: string; emblem: string; avatar: string; skin: number; hat: string | null; level: number; day: number; value: number; code: string; snapshot: string; seenAt: number }

const profileOf = (c: FriendCard): PlayerProfile => ({ ...DEFAULT_PROFILE, farmerName: c.name, farmName: c.farm, avatar: c.avatar, skinTone: c.skin, emblem: c.emblem });
/** Reads another player's card, putting something sensible wherever it is missing or odd. */
export function cleanCard(uid: string, d: Record<string, unknown>): FriendCard {
  return {
    uid, name: text(d.name, 24, 'Farmer'), farm: text(d.farm, 40, 'A ginger farm'), emblem: EMBLEMS.find(e => e === d.emblem) ?? DEFAULT_PROFILE.emblem,
    avatar: typeof d.avatar === 'string' && /^(fe)?male-[a-f]$/.test(d.avatar) ? d.avatar : DEFAULT_PROFILE.avatar, skin: Math.round(num(d.skin, 0, 4)),
    hat: typeof d.hat === 'string' && lookById(d.hat)?.slot === 'hat' ? d.hat : null, level: Math.round(num(d.level, 1, 99)), day: Math.round(num(d.day, 1, 99_999)), value: num(d.value, 0, 1e12),
    code: text(d.code, 6, ''), snapshot: typeof d.snapshot === 'string' ? d.snapshot : '', seenAt: num(d.seenAt, 0, 9e15),
  };
}
/** A friend's farm as something the 3D scene can show. Null if their copy can't be read. */
export function visitFarm(c: FriendCard): GameState | null {
  let d: Record<string, unknown>;
  try { d = JSON.parse(c.snapshot); } catch { return null; }
  if (!d || typeof d !== 'object' || !Array.isArray(d.plots)) return null;
  const fresh = initialState(1), spots = new Set<string>(), plots: GameState['plots'] = [];
  for (const row of (d.plots as unknown[]).slice(0, CARD_BEDS)) {
    if (!Array.isArray(row)) continue;
    const x = Math.round(num(row[0], 0, FAR_COLS - 1)), z = Math.round(num(row[1], 0, 999)), at = `${x},${z}`;
    if (spots.has(at)) continue;
    spots.add(at);
    const status = STATUSES.includes(row[2]) ? row[2] as PlotStatus : 'empty', crop = status === 'growing' || status === 'ready';
    plots.push({
      ...makePlot(plots.length, x, z), status, growth: num(row[3], 0, 100), health: num(row[4], 0, 100, 100), moisture: num(row[5], 0, 100, 50), ridged: !!row[6],
      ...(crop ? { crop: row[7] ? 'soybean' as const : 'ginger' as const, seed: row[7] ? null : 'improved' as const, germinated: true, stand: num(row[8], 0, 100, 85) / 100 } : {}),
    });
  }
  const up = (d.upgrades && typeof d.upgrades === 'object' ? d.upgrades : {}) as Record<string, unknown>, upgrades = { ...fresh.upgrades } as Record<string, unknown>;
  for (const [k, v] of Object.entries(fresh.upgrades)) upgrades[k] = typeof v === 'boolean' ? up[k] === true : Math.round(num(up[k], 0, 9_999));
  const levels = (v: unknown, known: (id: string) => boolean) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([id]) => known(id)).map(([id, n]) => [id, Math.round(num(n, 0, 9_999))]).filter(([, n]) => n));
  upgrades.marks = levels(up.marks, id => typeof (fresh.upgrades as unknown as Record<string, unknown>)[id] === 'boolean');
  const names = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : []);
  return {
    ...fresh, plots: plots.length ? plots : fresh.plots, upgrades: upgrades as unknown as GameState['upgrades'], day: c.day, level: c.level, workers: Math.round(num(d.workers, 0, 12)),
    estate: { owned: names(d.estate).filter(id => ESTATE_ITEMS.some(i => i.id === id)) as GameState['estate']['owned'], levels: levels(d.estateLevels, id => ESTATE_ITEMS.some(i => i.id === id)) },
    shop: { ...fresh.shop, decor: names(d.decor).filter(id => lookById(id)?.slot === 'decor') },
    weather: (['sunny', 'cloudy', 'rain'] as const).find(w => w === d.weather) ?? 'sunny', profile: { ...profileOf(c), theme: Object.keys(THEMES)[0] as PlayerProfile['theme'] }, story: null, toast: '',
  };
}

// ---- Gifts and help ----
export const GIFTS = [
  { id: 'seed', label: 'Improved seed', note: 'enough for 2 beds', icon: '🌱' },
  { id: 'fertilizer', label: 'Fertiliser', note: '2 bags', icon: '🧺' },
  { id: 'compost', label: 'Compost', note: '3 loads', icon: '🍂' },
  { id: 'meal', label: 'Pot of jollof', note: '20 energy today', icon: '🍲' },
] as const;
export type GiftId = (typeof GIFTS)[number]['id'];
export const HELP_LITRES = 800;
export const giftById = (id: unknown) => GIFTS.find(g => g.id === id);
/** Opens a present, or takes in the water a visiting friend carried. */
export function openGift(s: GameState, item: string, from: string): GameState {
  if (item === 'help') {
    const water = Math.min(tankCapacity(s), s.water + HELP_LITRES);
    return { ...log({ ...s, water }, { text: `${from} came by and carried ${HELP_LITRES} L of water to your tank.`, severity: 'good' }), toast: `${from} filled your tank with ${HELP_LITRES} L.` };
  }
  const g = giftById(item);
  if (!g) return s;
  const stock = { ...s.stock };
  if (g.id === 'seed') stock.improved += 2;
  if (g.id === 'fertilizer') stock.fertilizer += 2;
  if (g.id === 'compost') stock.compost += 3;
  return { ...log({ ...s, stock, energy: s.energy + (g.id === 'meal' ? 20 : 0) }, { text: `${from} sent you a present: ${g.label.toLowerCase()}, ${g.note}.`, severity: 'good' }), toast: `${g.label} from ${from}: ${g.note}.` };
}
/** Being a good neighbour teaches you something too. */
export const thanksForHelping = (s: GameState, friend: string): GameState => ({ ...addXp(s, 15), toast: `${friend} will find the water in the tank.` });

// ---- Buying and selling between friends ----
export interface Offer { id: string; seller: string; product: Product; kg: number; quality: number; moisture: number; packaging?: Batch['packaging']; price: number }
export const OFFER_LIMIT = 5;
/** A fair range around today's market, so trading can't be used to pour money from one farm into another. */
export const offerRange = (s: GameState, b: { product: Product; kg: number }) => { const m = (s.market[b.product] ?? BASE_PRICES[b.product]) * b.kg; return { low: Math.max(1, Math.round(m * 0.6)), fair: Math.round(m), high: Math.round(m * 1.4) }; };
/** Takes a batch out of the warehouse to be put up for friends. */
export function putUpBatch(s: GameState, batchId: number, wanted: number): { state: GameState; offer: Omit<Offer, 'id' | 'seller'> } | null {
  const b = s.batches.find(x => x.id === batchId);
  if (!b || isReservedNow(s, b) || b.soiled) return null;
  const r = offerRange(s, b), price = Math.round(clamp(wanted, r.low, r.high));
  return {
    state: { ...s, batches: s.batches.filter(x => x.id !== batchId), toast: `${formatKg(b.kg)} of ${productName(b.product)} is up for your friends at ${money(price)}.` },
    offer: { product: b.product, kg: Math.round(b.kg * 10) / 10, quality: Math.round(b.quality), moisture: Math.round(b.moisture * 10) / 10, ...(b.packaging ? { packaging: b.packaging } : {}), price },
  };
}
export function cleanOffer(id: string, seller: string, d: Record<string, unknown>): Offer | null {
  if (typeof d.product !== 'string' || !(d.product in BASE_PRICES)) return null;
  const kg = num(d.kg, 0, 20_000), price = num(d.price, 0, 1e10);
  if (kg <= 0 || price <= 0) return null;
  const packaging = (['bulk', 'sealed'] as const).find(p => p === d.packaging);
  return { id, seller, product: d.product as Product, kg, quality: num(d.quality, 0, 100), moisture: num(d.moisture, 0, 100), ...(packaging ? { packaging } : {}), price };
}
const addBatch = (s: GameState, o: Omit<Offer, 'id' | 'seller'>): GameState => ({
  ...s, nextId: s.nextId + 1,
  batches: [...s.batches, { id: s.nextId, product: o.product, kg: o.kg, quality: o.quality, moisture: o.moisture, createdDay: s.day, ...(o.packaging ? { packaging: o.packaging } : {}) }],
});
export const offerBlocked = (s: GameState, o: Offer): string | null => {
  const r = offerRange(s, o);
  return o.price > r.high * 1.5 || o.price < r.low / 1.5 ? 'The price is far from today’s market' : s.cash < o.price ? `Need ${money(o.price - s.cash)} more` : null;
};
export const takeBackOffer = (s: GameState, o: Offer): GameState => ({ ...addBatch(s, o), toast: `${formatKg(o.kg)} of ${productName(o.product)} is back in your warehouse.` });
export function buyFromFriend(s: GameState, o: Offer, friend: string): GameState {
  const next = recordLedgerEntry(addBatch({ ...s, cash: s.cash - o.price, finance: { ...s.finance, expenses: s.finance.expenses + o.price } }, o), { id: `friend-buy-${o.id}`, day: s.day, category: 'inputCost', amount: o.price, description: `Bought ${formatKg(o.kg)} ${productName(o.product)} from ${friend}` });
  return { ...log(next, { text: `Bought ${formatKg(o.kg)} of ${productName(o.product)} from ${friend} for ${money(o.price)}.`, severity: 'good' }), toast: `${formatKg(o.kg)} of ${productName(o.product)} is in your warehouse.` };
}
/** Money for something a friend bought. Real income, but left out of the week's ranking so friends can't push each other up. */
export function paidByFriend(s: GameState, o: Offer): GameState {
  const next = recordLedgerEntry({ ...earn(s, o.price), week: { ...s.week, base: s.week.base + o.price } }, { id: `friend-sale-${o.id}`, day: s.day, category: 'domesticSales', amount: o.price, description: `Sold ${formatKg(o.kg)} ${productName(o.product)} to a friend` });
  return { ...addXp(log(next, { text: `A friend paid ${money(o.price)} for ${formatKg(o.kg)} of ${productName(o.product)}.`, severity: 'good' }), 30), toast: `${money(o.price)} came in from a friend.` };
}
/** A batch in a few words: its grade, and how it is packed. */
export const displayBatch = (b: Pick<Batch, 'product' | 'quality' | 'moisture' | 'packaging'>) => `${gradeLabel(gradeForBatch(b))}${b.packaging ? (b.packaging === 'sealed' ? ', sealed bags' : ', bulk sacks') : ''}`;
