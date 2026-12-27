import { pay } from './adventure';
import { blocked, fail, maxEnergy } from './state';
import type { GameState } from './types';

export type MealId = 'akara' | 'jollof' | 'yam';
interface Meal { id: MealId; label: string; icon: string; share: number; cost: number; line: string }
/** Food puts back a share of a full day's strength, so a meal is worth as much to a big farm as to a small one. */
export const MEALS: Meal[] = [
  { id: 'akara', label: 'Akara and pap', icon: '☕', share: 0.2, cost: 1_500, line: 'Hot from the roadside, and gone in four bites.' },
  { id: 'jollof', label: 'Jollof and chicken', icon: '🍲', share: 0.45, cost: 5_000, line: 'With the burnt bit from the bottom of the pot.' },
  { id: 'yam', label: 'Pounded yam and egusi', icon: '🍴', share: 0.8, cost: 12_000, line: 'You sit still for ten minutes, then get up like new.' },
];
export const MEALS_A_DAY = 3;
export const mealsLeft = (s: GameState) => (s.village.hands.mealDay === s.day ? Math.max(0, MEALS_A_DAY - s.village.hands.meals) : MEALS_A_DAY);
export const mealEnergy = (s: GameState, m: Meal) => Math.round((maxEnergy(s) * m.share) / 5) * 5;
/** A bigger farm feeds more mouths. */
export const mealCost = (s: GameState, m: Meal) => Math.round((m.cost * (1 + (s.level - 1) * 0.12)) / 100) * 100;

export function eat(s: GameState, id: MealId): GameState {
  const m = MEALS.find(x => x.id === id);
  if (!m) return s;
  if (!mealsLeft(s)) return fail(s, 'You could not eat another thing today.');
  const cost = mealCost(s, m), why = blocked(s, { cash: cost });
  if (why) return fail(s, why);
  const up = mealEnergy(s, m), { hands } = s.village, meals = MEALS_A_DAY - mealsLeft(s) + 1;
  return { ...pay(s, cost, 0, m.label), energy: s.energy + up, village: { ...s.village, hands: { ...hands, mealDay: s.day, meals } }, toast: `+${up} energy. ${m.line}` };
}
