import { describe, expect, it } from 'vitest';
import { MEALS, MEALS_A_DAY, advanceDay, eat, initialState, maxEnergy, mealCost, mealEnergy, mealsLeft } from './simulation';

const hungry = () => ({ ...initialState(), energy: 0 });
describe('eating to keep going', () => {
  it('gives back energy for money, in the books', () => {
    const s = hungry(), after = eat(s, 'jollof'), m = MEALS[1];
    expect(after.energy).toBe(mealEnergy(s, m));
    expect(after.cash).toBe(s.cash - mealCost(s, m));
    expect(after.ledger).toHaveLength(s.ledger.length + 1);
  });
  it('is worth the same share of the day to a farm with many workers', () => {
    const s = { ...hungry(), workers: 5 };
    expect(eat(s, 'yam').energy / maxEnergy(s)).toBeCloseTo(0.8, 1);
  });
  it('allows three meals a day, and three more tomorrow', () => {
    let s = hungry();
    for (let i = 0; i < MEALS_A_DAY; i++) s = eat(s, 'akara');
    expect(mealsLeft(s)).toBe(0);
    const full = eat(s, 'akara');
    expect([full.energy, full.cash]).toEqual([s.energy, s.cash]);
    expect(mealsLeft(advanceDay(s))).toBe(MEALS_A_DAY);
  });
  it('needs the money', () => {
    const s = { ...hungry(), cash: 100 };
    expect(eat(s, 'akara').energy).toBe(0);
    expect(eat(s, 'akara').cash).toBe(100);
  });
});
