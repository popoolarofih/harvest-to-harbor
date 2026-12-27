import { answerChoice as answer, tickChoices } from './choices';
import { tickFestivals } from './festivals';
import { tickRival } from './rival';
import { haggle, startHaggle, type Move } from './hands';
import { createRng } from './rng';
import { tickSaga } from './saga';
import type { GameState, LogLine } from './types';

/** The village rolls its own dice, so weather, prices and events in a season are what they were before it existed. */
const villageDice = (s: GameState, salt: number) => createRng(s.rng ^ salt ^ Math.imul(s.day, 0x9e3779b1));

export function tickVillage(s: GameState, lines: LogLine[]): GameState {
  const dice = villageDice(s, 0x71a6e);
  return tickChoices(tickFestivals(tickRival(tickSaga(s), dice, lines), dice, lines), dice, lines);
}
export const answerChoice = (s: GameState, option: number) => answer(s, option, villageDice(s, 0xa45e + option));
export const sitDown = (s: GameState, batchId: number) => startHaggle(s, batchId, villageDice(s, 0xba6 + batchId));
/** Every word at the table gets its own dice, from what has been said so far. */
export const bargain = (s: GameState, move: Move) => haggle(s, move, villageDice(s, Math.round((s.village.hands.haggle?.offer ?? 0) * 1e6) ^ ((s.village.hands.haggle?.patience ?? 0) * 7919)));
