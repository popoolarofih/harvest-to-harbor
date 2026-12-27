// Bulus Kantiok, across the north road. He grows as you grow, says so, and can be caught, joined or bought.
import { gain } from './adventure';
import { recordLedgerEntry } from './ledger';
import { farmValue } from './owner';
import type { Rng } from './rng';
import { addXp, blocked, fail, money, spend } from './state';
import type { GameState, LogLine, RivalState } from './types';
import { BULUS, roundish, tell } from './villageData';

const patch = (s: GameState, p: Partial<RivalState>): GameState => ({ ...s, village: { ...s.village, rival: { ...s.village.rival, ...p } } });

export const DEAL_LEVEL = 12;
/** What Kantiok Farms pays you each night, as a part of its worth. */
const DEAL_SHARE = { partner: 0.0008, bought: 0.003 } as const;
export const dealPay = (s: GameState, deal: 'partner' | 'bought') => roundish(s.village.rival.worth * DEAL_SHARE[deal]);
export const buyoutPrice = (s: GameState) => roundish(s.village.rival.worth * 1.1);

/** How far his farm has come, 0 to 4: what stands on it in the world. */
export const rivalStage = (worth: number) => (worth < 4e6 ? 0 : worth < 12e6 ? 1 : worth < 45e6 ? 2 : worth < 200e6 ? 3 : 4);

/** Why he won't talk about a deal yet, or null when he will. */
export function dealBlocked(s: GameState): string | null {
  const { rival } = s.village;
  if (rival.deal) return 'The two of you have already settled it.';
  if (s.level < DEAL_LEVEL) return `Bulus will talk business once you reach level ${DEAL_LEVEL}.`;
  if (farmValue(s) < rival.worth * 1.5) return 'Bulus will only listen to a farm worth half as much again as his.';
  return null;
}

const BOASTS = [
  'Have you looked over the fence this morning? That is what a farm looks like. Come and learn, any time.',
  'They asked me at the junction whose farm is the biggest. I did not even have to answer.',
  'I passed your field. Very neat. Very small.',
];
const GRUMBLES = [
  'Fine. Your farm is bigger than mine. This week. Enjoy it, because I have ordered seed.',
  'My own mother asked me why I don’t farm like you. My own mother!',
  'Somebody told me you have overtaken me. I said it was the wind bending the numbers.',
];

/** One night across the road. */
export function tickRival(s: GameState, dice: Rng, lines: LogLine[]): GameState {
  const { rival } = s.village, mine = farmValue(s);
  if (rival.deal) return gain(patch(s, { worth: Math.round(rival.worth * 1.001) }), dealPay(s, rival.deal), 'Kantiok Farms, your share');
  // He keeps up with a farm that runs ahead and coasts when he is far in front, so there is always someone to catch.
  const gap = mine / rival.worth, pace = gap > 1.6 ? dice.range(0.02, 0.05) : gap > 1 ? dice.range(0.006, 0.022) : gap > 0.6 ? dice.range(0.002, 0.012) : dice.range(0, 0.003);
  const worth = Math.round(rival.worth * (1 + pace)), ahead = worth > mine;
  if (rivalStage(worth) > rivalStage(rival.worth)) lines.push({ text: 'New buildings are going up at Kantiok Farms across the road.', severity: 'info' });
  let next = patch(s, { worth });
  // Changing places is news, but not more than once in a while.
  if (ahead === rival.ahead || s.day - rival.lastWord < 10) return next;
  next = patch(next, { ahead, lastWord: s.day });
  return tell(next, { from: BULUS, good: !ahead, title: ahead ? 'Bulus has pulled ahead' : 'You have overtaken Bulus', text: dice.pick(ahead ? BOASTS : GRUMBLES) });
}

/** End the rivalry: go in together for nothing, or buy him out. */
export function settleRival(s: GameState, deal: 'partner' | 'bought'): GameState {
  const why = dealBlocked(s);
  if (why) return fail(s, why);
  const price = deal === 'bought' ? buyoutPrice(s) : 0, short = blocked(s, { cash: price });
  if (short) return fail(s, short);
  const paid = price ? recordLedgerEntry(spend(s, price), { id: 'buy-kantiok', day: s.day, category: 'capitalExpenditure', amount: price, description: 'Bought Kantiok Farms' }) : s;
  const next = addXp({ ...patch(paid, { deal, ahead: false }), reputation: s.reputation + (deal === 'partner' ? 15 : 5) }, 800);
  return tell({ ...next, toast: deal === 'bought' ? `Kantiok Farms is yours for ${money(price)}.` : 'You and Bulus shook hands on it.' }, {
    from: BULUS, good: true, title: deal === 'bought' ? 'Kantiok Farms is yours' : 'Partners',
    text: deal === 'bought' ? 'Sold. My father would shout, and then he would count the money twice. I will stay on and run it for you, if you let me keep my hat.' : 'All these years looking over one fence. Take it down! We sell together, and nobody undercuts anybody.',
  });
}
