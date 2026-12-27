import { answerChoice as answer, tickChoices } from './choices';
import { tickFestivals } from './festivals';
import { tickRival } from './rival';
import { createRng } from './rng';
import type { GameState, LogLine } from './types';

/** The village rolls its own dice, so weather, prices and events in a season are what they were before it existed. */
const villageDice = (s: GameState, salt: number) => createRng(s.rng ^ salt ^ Math.imul(s.day, 0x9e3779b1));

export function tickVillage(s: GameState, lines: LogLine[]): GameState {
  const dice = villageDice(s, 0x71a6e);
  return tickChoices(tickFestivals(tickRival(s, dice, lines), dice, lines), dice, lines);
}
export const answerChoice = (s: GameState, option: number) => answer(s, option, villageDice(s, 0xa45e + option));
