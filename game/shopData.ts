// What can be worn, put up on the farm, earned in a season, or bought with real money.
// Pure data and calendar sums: the payment server reads the same price list, so a page can never name its own price.
import type { ShopState } from './types';

export const initialShop = (): ShopState => ({ looks: ['hat-straw', 'ride-green'], hat: null, ride: null, tag: null, decor: [], claimed: [], growthNights: 0, boostedWeek: 0 });

export type LookSlot = 'hat' | 'ride' | 'tag' | 'decor';
export type HatArt = { kind: 'brim' | 'fila' | 'gele' | 'cap' | 'scarf' | 'hardhat' | 'malafa' | 'crown'; c: string; c2?: string };
export interface Look {
  id: string; slot: LookSlot; label: string; note: string;
  /** Hats are built from this; rides and name tags use `color`. Decorations are modelled by id. */
  hat?: HatArt; color?: string;
  /** Real naira, for looks sold on their own. The rest are earned, or come with a pack or the season pass. */
  price?: number;
}
export const LOOKS: Look[] = [
  { id: 'hat-straw', slot: 'hat', label: 'Straw hat', note: 'Shade for a long day of ridging.', hat: { kind: 'brim', c: '#d8bd7c', c2: '#8a5a2a' } },
  { id: 'hat-malafa', slot: 'hat', label: 'Malafa', note: 'The wide cone hat of northern farmers and herders.', hat: { kind: 'malafa', c: '#cda964' }, price: 300 },
  { id: 'hat-fila-wine', slot: 'hat', label: 'Wine fila', note: 'An embroidered cap for market day.', hat: { kind: 'fila', c: '#7a2338', c2: '#e3b04b' }, price: 300 },
  { id: 'hat-gele-coral', slot: 'hat', label: 'Coral gele', note: 'Tall, folded and ready for a party.', hat: { kind: 'gele', c: '#e0563f', c2: '#f6c453' }, price: 400 },
  { id: 'hat-crown', slot: 'hat', label: 'Ginger crown', note: 'Gold, for whoever runs the biggest farm in the family.', hat: { kind: 'crown', c: '#e3b04b', c2: '#b4322f' }, price: 700 },
  { id: 'ride-green', slot: 'ride', label: 'Farm green okada', note: 'The colour every okada leaves the shop in.', color: '#0f7a45' },
  { id: 'ride-red', slot: 'ride', label: 'Red okada', note: 'Loud enough to be heard before it is seen.', color: '#b3261e', price: 400 },
  { id: 'ride-gold', slot: 'ride', label: 'Gold okada', note: 'Polished every morning.', color: '#d9a025', price: 600 },
  { id: 'decor-flowers', slot: 'decor', label: 'Hibiscus beds', note: 'Red and yellow flowers along the front of the farmhouse.', price: 400 },
  { id: 'decor-bunting', slot: 'decor', label: 'Bunting', note: 'Coloured flags strung across the yard.', price: 400 },
  { id: 'decor-arch', slot: 'decor', label: 'Welcome arch', note: 'A painted arch over the farm gate, with your farm’s name on it.', price: 800 },
  // Supporter pack
  { id: 'tag-gold', slot: 'tag', label: 'Gold name', note: 'Your name in gold over your head, with a star.', color: '#ffd25a' },
  { id: 'decor-statue', slot: 'decor', label: 'Golden ginger', note: 'A golden ginger root on a stone block in the yard.' },
  { id: 'hat-supporter', slot: 'hat', label: 'Supporter cap', note: 'Navy and gold, for people who keep the game going.', hat: { kind: 'cap', c: '#17264a', c2: '#e3b04b' } },
  // Northern roads season
  { id: 'hat-scarf-sand', slot: 'hat', label: 'Traveller’s scarf', note: 'Keeps the dust out.', hat: { kind: 'scarf', c: '#c9a26b' } },
  { id: 'hat-fila-indigo', slot: 'hat', label: 'Indigo fila', note: 'Dyed in the old pits at Kano.', hat: { kind: 'fila', c: '#26376f', c2: '#dfe6f5' } },
  { id: 'ride-dust', slot: 'ride', label: 'Desert okada', note: 'Sand paint that never shows the dust.', color: '#c08a4c' },
  { id: 'decor-lanterns', slot: 'decor', label: 'Lantern strings', note: 'Warm lights over the yard, bright after dark.' },
  { id: 'hat-gele-indigo', slot: 'hat', label: 'Indigo gele', note: 'Deep blue with a silver edge.', hat: { kind: 'gele', c: '#2c3f8f', c2: '#c9d3ea' } },
  // Green fields season
  { id: 'hat-cap-leaf', slot: 'hat', label: 'Planting cap', note: 'Leaf green, for first rains.', hat: { kind: 'cap', c: '#2f7d4a' } },
  { id: 'hat-brim-white', slot: 'hat', label: 'White planter’s hat', note: 'Wide brim, green band.', hat: { kind: 'brim', c: '#f1ede1', c2: '#2a6f46' } },
  { id: 'ride-sky', slot: 'ride', label: 'Sky blue okada', note: 'The colour of the day after the storm.', color: '#3a86c8' },
  { id: 'decor-pots', slot: 'decor', label: 'Painted clay pots', note: 'Big patterned pots by the farmhouse door.' },
  { id: 'hat-gele-leaf', slot: 'hat', label: 'Leaf gele', note: 'Two greens, folded high.', hat: { kind: 'gele', c: '#2a7a4b', c2: '#bcd977' } },
  // Harvest festival season
  { id: 'hat-hard-orange', slot: 'hat', label: 'Orange hard hat', note: 'For building the festival stage.', hat: { kind: 'hardhat', c: '#e0752a' } },
  { id: 'hat-fila-festival', slot: 'hat', label: 'Festival fila', note: 'Red and gold, only for dancing.', hat: { kind: 'fila', c: '#c0392b', c2: '#ffd25a' } },
  { id: 'ride-purple', slot: 'ride', label: 'Purple okada', note: 'First in the parade.', color: '#6d3f9c' },
  { id: 'decor-drums', slot: 'decor', label: 'Talking drums', note: 'Three tall drums, laced and ready.' },
  { id: 'hat-gele-purple', slot: 'hat', label: 'Festival gele', note: 'Purple and gold.', hat: { kind: 'gele', c: '#7b3fa0', c2: '#f0b93a' } },
];
export const lookById = (id: string | null | undefined) => LOOKS.find(l => l.id === id);

// ---- Real-money products ----
export type SupplyPack = { cash?: number; certified?: number; fertilizer?: number; compost?: number; growthNights?: number };
export interface ShopItem {
  id: string; label: string; note: string;
  /** Whole naira. If a price goes up, keep the old one in `floor` so earlier payments still count. */
  price: number; floor?: number;
  kind: 'look' | 'pack' | 'boost' | 'pass';
  looks?: string[]; gives?: SupplyPack;
}
export const SHOP_ITEMS: ShopItem[] = [
  { id: 'pass', label: 'Season pass', note: 'Opens the second row of rewards for one month. It does not renew by itself.', price: 1_500, kind: 'pass' },
  { id: 'supporter', label: 'Supporter pack', note: 'Gold name, golden ginger statue and the supporter cap. Yours to keep.', price: 2_500, kind: 'pack', looks: ['tag-gold', 'decor-statue', 'hat-supporter'] },
  { id: 'boost-supplies', label: 'Supply drop', note: 'Certified seed for 4 beds, 6 bags of fertiliser and 4 loads of compost.', price: 500, kind: 'boost', gives: { certified: 4, fertilizer: 6, compost: 4 } },
  { id: 'boost-cash', label: 'Working capital', note: '₦150,000 of game money for the farm.', price: 700, kind: 'boost', gives: { cash: 150_000 } },
  { id: 'boost-growth', label: 'Good growing week', note: 'Crops grow a quarter faster for 7 nights.', price: 700, kind: 'boost', gives: { growthNights: 7 } },
  ...LOOKS.filter(l => l.price).map(l => ({ id: l.id, label: l.label, note: l.note, price: l.price!, kind: 'look' as const, looks: [l.id] })),
];
export const shopItem = (id: unknown) => SHOP_ITEMS.find(p => p.id === id);
/** The most one account can spend in a real month, whatever it buys. */
export const MONTHLY_LIMIT = 10_000;
export const GROWTH_BOOST = 1.25;

// ---- The real calendar, on Nigerian time (one hour ahead of UTC all year) ----
const LAGOS = 3_600_000, DAY = 86_400_000;
export const seasonIdAt = (now: number) => new Date(now + LAGOS).toISOString().slice(0, 7);
/** Weeks start on Monday. firestore.rules works out the same number. */
export const weekIdAt = (now: number) => Math.floor((now + LAGOS - 4 * DAY) / (7 * DAY));
export const dayIdAt = (now: number) => Math.floor((now + LAGOS) / DAY);
const daysLeft = (ms: number) => Math.max(1, Math.ceil(ms / DAY));
export const weekDaysLeft = (now: number) => daysLeft((weekIdAt(now) + 1) * 7 * DAY + 4 * DAY - LAGOS - now);
export function seasonDaysLeft(now: number): number {
  const d = new Date(now + LAGOS);
  return daysLeft(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - LAGOS - now);
}

// ---- Seasons ----
export type Reward = { look: string } | { gives: SupplyPack };
export interface SeasonPlan { name: string; blurb: string; free: Partial<Record<number, Reward>>; pass: Partial<Record<number, Reward>> }
/** Points needed for each of the ten steps. */
export const SEASON_STEPS = [100, 300, 550, 850, 1_200, 1_600, 2_100, 2_700, 3_400, 4_200];
/** The most points one game day can bring, so a single big delivery does not finish the season. */
export const SEASON_DAY_CAP = 200;
const plan = (name: string, blurb: string, free: string, looks: [string, string, string, string]): SeasonPlan => ({
  name, blurb,
  free: { 1: { gives: { cash: 20_000 } }, 3: { gives: { fertilizer: 3, compost: 2 } }, 5: { look: free }, 7: { gives: { cash: 50_000 } }, 9: { gives: { certified: 3 } } },
  // The pass is looks only, so it never changes who wins.
  pass: { 2: { look: looks[0] }, 4: { look: looks[1] }, 7: { look: looks[2] }, 10: { look: looks[3] } },
});
const SEASONS: SeasonPlan[] = [
  plan('Northern roads', 'Sand, indigo cloth and the long road to Kano.', 'hat-scarf-sand', ['hat-fila-indigo', 'ride-dust', 'decor-lanterns', 'hat-gele-indigo']),
  plan('Green fields', 'Everything on the farm is coming up green.', 'hat-cap-leaf', ['hat-brim-white', 'ride-sky', 'decor-pots', 'hat-gele-leaf']),
  plan('Harvest festival', 'Drums at night and new clothes for everyone.', 'hat-hard-orange', ['hat-fila-festival', 'ride-purple', 'decor-drums', 'hat-gele-purple']),
];
/** One plan a month, in turn, so each comes round again after three. */
export const seasonPlan = (id: string) => SEASONS[(Number(id.slice(5)) || 12) % SEASONS.length];
