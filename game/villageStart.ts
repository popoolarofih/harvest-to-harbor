import type { VillageState } from './types';

export const RIVAL_START = 2_400_000;
/** The first question comes once a new player has found their feet. */
export const FIRST_CHOICE_DAY = 6;

export const initialVillage = (day = 1, worth = RIVAL_START): VillageState => ({
  rival: { worth, ahead: true, lastWord: 0, yours: 0, theirs: 0, deal: null },
  fair: { plans: {}, entry: null, trophies: 0, best: 0 },
  choice: null, news: [], later: [], asked: {}, nextChoice: Math.max(FIRST_CHOICE_DAY, day + 2),
});
