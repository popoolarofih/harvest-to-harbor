import type { VillageState } from './types';

export const RIVAL_START = 2_400_000;
/** The first question comes once a new player has found their feet. */
export const FIRST_CHOICE_DAY = 6;

export const initialVillage = (day = 1, worth = RIVAL_START): VillageState => ({
  rival: { worth, ahead: true, lastWord: 0, yours: 0, theirs: 0, deal: null },
  fair: { plans: {}, entry: null, trophies: 0, best: 0 },
  saga: { step: 0, started: false, met: false, base: 0, goal: 1, picks: {}, brand: null, shop: null },
  contest: { week: 0, base: 0, best: 0, got: 0, last: null, settled: 0, won: 0 },
  hands: { haggleDay: 0, bestHaggle: 0, haggle: null, driveDay: 0, bestDrive: 0, mealDay: 0, meals: 0 },
  choice: null, news: [], later: [], asked: {}, nextChoice: Math.max(FIRST_CHOICE_DAY, day + 2),
});
