import type { Stats } from './types';

/** Seconds round the farm for each medal. */
export const RACE_TIMES = { gold: 14.5, silver: 18, bronze: 26 };

export interface Contest {
  id: 'dry' | 'drive' | 'haggle' | 'harvest' | 'race' | 'crane'; title: string; icon: string; how: string; unit: string;
  /** Counted from a running total of the farm; the others take the best single result. */
  stat?: keyof Stats;
  /** The smallest figure wins. */
  low?: boolean;
  goals: [number, number, number];
}
/** One a week, in this order, for ever. */
export const CONTESTS: Contest[] = [
  { id: 'dry', title: 'Most ginger dried', icon: '☀️', how: 'Ginger you dry down to a safe moisture counts, by rack or by machine.', unit: 'kg', stat: 'safeDriedKg', goals: [300, 900, 2_000] },
  { id: 'drive', title: 'Best drive to Lagos', icon: '🚛', how: 'Take the truck to Lagos yourself. Your best drive of the week counts.', unit: 'points', goals: [50, 75, 92] },
  { id: 'haggle', title: 'Best bargain', icon: '🤝', how: 'Bargain at the market. What counts is how far above the usual price you got.', unit: '% above', goals: [5, 14, 22] },
  { id: 'harvest', title: 'Biggest harvest', icon: '🧺', how: 'Everything that comes out of your beds counts, whoever lifts it.', unit: 'kg', stat: 'harvestedKg', goals: [1_500, 4_000, 9_000] },
  { id: 'race', title: 'Fastest Lightning Lap', icon: '🏁', how: 'One lap round the farm on Tunde’s okada. Your fastest counts.', unit: 'seconds', low: true, goals: [RACE_TIMES.bronze, RACE_TIMES.silver, RACE_TIMES.gold] },
  { id: 'crane', title: 'Steadiest crane', icon: '🏗️', how: 'Work a shift on Emeka’s crane at Lagos port. Your best accuracy counts.', unit: '%', goals: [60, 80, 93] },
];
export const contestOn = (week: number): Contest => CONTESTS[((week % CONTESTS.length) + CONTESTS.length) % CONTESTS.length];
/** How many medals a score is worth. */
export const bandOf = (c: Contest, goals: number[], score: number) => (score > 0 ? goals.filter(g => (c.low ? score <= g : score >= g)).length : 0);
export const scoreText = (c: Contest, score: number) => (score <= 0 ? 'Nothing yet' : `${(c.id === 'race' ? score.toFixed(1) : Math.round(score).toLocaleString('en-NG'))}${c.unit.startsWith('%') ? '' : ' '}${c.unit}`);
