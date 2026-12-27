import type { Caller, GameState, VillageNews } from './types';
import { farmValue } from './owner';

export const BULUS: Caller = { face: 'bulus', name: 'Bulus Kantiok', role: 'Kantiok Farms, across the road' };

/** Two significant figures, the way people quote money. */
export const roundish = (n: number) => { if (n <= 0) return 0; const step = Math.max(500, 10 ** (Math.floor(Math.log10(n)) - 1)); return Math.round(n / step) * step; };
/** Village money grows with the farm, so that a choice still matters to a rich farmer: four times the farm, twice the sum. */
export const bigMoney = (s: GameState, base: number) => roundish(base * Math.min(60, Math.max(1, Math.sqrt(farmValue(s) / 2_500_000))));

/** Queues a card for the player to read. */
export const tell = (s: GameState, n: Omit<VillageNews, 'day'>): GameState => ({ ...s, village: { ...s.village, news: [...s.village.news, { day: s.day, ...n }].slice(-4) } });
export const readNews = (s: GameState): GameState => ({ ...s, village: { ...s.village, news: s.village.news.slice(1) } });
