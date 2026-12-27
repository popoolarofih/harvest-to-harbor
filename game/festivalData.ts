import type { FestivalId, GameState, Product } from './types';

/** Festivals come round once a farm year. */
export const YEAR_DAYS = 60;

export interface FestivalPlan { label: string; note: string; cost: number }
export interface Festival {
  id: FestivalId; name: string; icon: string;
  /** Day of the farm year it opens, how many days it lasts, and how long before it people start getting ready. */
  opens: number; lasts: number; ahead: number;
  blurb: string; prepare: string;
  plans: FestivalPlan[];
}

export const FESTIVALS: Festival[] = [
  {
    id: 'yam', name: 'New Yam Festival', icon: '🍠', opens: 18, lasts: 2, ahead: 8,
    blurb: 'The first yams come out of the ground, the drums come out of the houses, and nobody works until the pots are empty.',
    prepare: 'What you bring decides how the village remembers you.',
    plans: [
      { label: 'Bring a basket of yams', note: 'A good guest. +2 reputation.', cost: 15_000 },
      { label: 'Feed the whole village', note: '+6 reputation, and your workers are proud of you.', cost: 80_000 },
      { label: 'Bring the masquerade', note: '+12 reputation, happier workers, and everyone you know warms to you.', cost: 240_000 },
    ],
  },
  {
    id: 'show', name: 'Kafanchan Ginger Show', icon: '🏆', opens: 38, lasts: 1, ahead: 12,
    blurb: 'Farmers from here to Jos put their best ginger on one long table. The judges sniff it, snap it and argue about it.',
    prepare: 'Put in your best batch. The judges look at quality and nothing else.',
    plans: [],
  },
  {
    id: 'christmas', name: 'Christmas market', icon: '🎄', opens: 54, lasts: 4, ahead: 8,
    blurb: 'Everyone is coming home, and every pot needs ginger. For four days the traders buy above the usual price.',
    prepare: 'Save some stock for it. A stall of your own on the main road earns more still.',
    plans: [{ label: 'Rent a stall', note: 'You sell 40% above the usual price instead of 20%.', cost: 60_000 }],
  },
];
export const festivalById = (id: FestivalId) => FESTIVALS.find(f => f.id === id)!;

export const farmYear = (day: number) => Math.floor((day - 1) / YEAR_DAYS) + 1;
export const dayOfYear = (day: number) => ((day - 1) % YEAR_DAYS) + 1;
const openingDay = (f: Festival, year: number) => (year - 1) * YEAR_DAYS + f.opens;

/** The festival going on today, if there is one. */
export const festivalOn = (day: number): Festival | null => FESTIVALS.find(f => { const d = dayOfYear(day) - f.opens; return d >= 0 && d < f.lasts; }) ?? null;

export interface Coming { festival: Festival; year: number; day: number; inDays: number; on: boolean; /** People are getting ready: plans can be made. */ open: boolean }
/** Every festival's next turn, soonest first. One that is on counts as the soonest. */
export function calendar(day: number): Coming[] {
  return FESTIVALS.map(festival => {
    let year = farmYear(day);
    if (day >= openingDay(festival, year) + festival.lasts) year++;
    const start = openingDay(festival, year), inDays = start - day;
    return { festival, year, day: start, inDays: Math.max(0, inDays), on: inDays <= 0, open: inDays > 0 && inDays <= festival.ahead };
  }).sort((a, b) => a.day - b.day);
}
/** What was arranged for a festival: 0 for nothing, then the number of the plan. */
export const planFor = (s: Pick<GameState, 'village'>, id: FestivalId, year: number) => s.village.fair.plans[`${id}:${year}`] ?? 0;

const CHRISTMAS_GOODS: Product[] = ['fresh', 'dried', 'powder', 'soyOil', 'soyFlour'];
/** Christmas traders pay more, and more again at a stall of your own. */
export function festivalPrice(s: Pick<GameState, 'day' | 'village'>, product: Product): number {
  if (festivalOn(s.day)?.id !== 'christmas' || !CHRISTMAS_GOODS.includes(product)) return 1;
  return planFor(s, 'christmas', farmYear(s.day)) ? 1.4 : 1.2;
}
