// One challenge a week, the same for everybody: by yourself for medals, and against friends for the week's prize.
import { bandOf, contestOn, type Contest } from './contestData';
import { gain } from './adventure';
import { isBoosted } from './shop';
import { addXp, money } from './state';
import type { ContestState, GameState } from './types';
import { bigMoney, tell } from './villageData';

const patch = (s: GameState, p: Partial<ContestState>): GameState => ({ ...s, village: { ...s.village, contest: { ...s.village.contest, ...p } } });

/** This week's figure, or 0 when there is none yet. */
export function contestScore(s: GameState): number {
  const c = s.village.contest, stat = contestOn(c.week).stat;
  return stat ? Math.max(0, Math.round(s.stats[stat] - c.base)) : c.best;
}
/** Starts the new week's challenge, and keeps last week's figure so that friends can be compared. */
export function rollContest(s: GameState, week: number): GameState {
  const c = s.village.contest, stat = contestOn(week).stat;
  if (c.week === week) return s;
  // Farms that used paid help are left out against friends, as in the ranking.
  const last = c.week ? { week: c.week, score: isBoosted(s) ? 0 : contestScore(s) } : null;
  return patch(s, { week, base: stat ? s.stats[stat] : 0, best: 0, got: 0, last });
}
/** Medals, best last. Weights grow with the farm, so a big one has to work as hard as a small one. */
export const contestGoals = (s: GameState, c: Contest = contestOn(s.village.contest.week)) => (c.stat ? c.goals.map(g => Math.round((g * Math.max(1, s.plots.length / 20)) / 50) * 50) : [...c.goals]);
export const contestPrize = (s: GameState, medal: number) => bigMoney(s, [15_000, 40_000, 100_000][medal] ?? 0);
export const friendPrize = (s: GameState) => bigMoney(s, 150_000);
export const MEDALS = ['Bronze', 'Silver', 'Gold'] as const;

export const beats = (c: Contest, a: number, b: number) => a > 0 && (b <= 0 || (c.low ? a < b : a > b));
/** Something with a score was just finished: a lap, a lift, a drive or a bargain. */
export function noteScore(s: GameState, id: Contest['id'], score: number): GameState {
  const c = contestOn(s.village.contest.week);
  return s.village.contest.week && c.id === id && beats(c, score, s.village.contest.best) ? patch(s, { best: score }) : s;
}
/** Hands out medals as they are reached. */
export function checkContest(s: GameState): GameState {
  const state = s.village.contest;
  if (!state.week || state.got > 2) return s;
  const c = contestOn(state.week), got = bandOf(c, contestGoals(s, c), contestScore(s));
  if (got <= state.got) return s;
  let next = s, won = 0;
  for (let medal = state.got; medal < got; medal++) { const prize = contestPrize(s, medal); won += prize; next = gain(next, prize, `Weekly contest: ${MEDALS[medal].toLowerCase()}`); }
  return addXp({ ...patch(next, { got }), toast: `${MEDALS[got - 1]} in this week’s contest: ${money(won)}.` }, 20 * (got - state.got));
}

/** Last week against friends, once: `others` are the friends who took part in the same week. */
export function settleContest(s: GameState, others: { name: string; score: number }[]): GameState {
  const { last, settled, won } = s.village.contest;
  if (!last || settled === last.week || !others.some(o => o.score > 0)) return s;
  const c = contestOn(last.week), rows = [...others.map(o => ({ name: o.name, score: o.score })), { name: s.profile.farmerName, score: last.score, you: true }].filter(r => r.score > 0).sort((a, b) => (c.low ? a.score - b.score : b.score - a.score));
  const first = rows[0], mine = 'you' in first, prize = friendPrize(s), next = patch(s, { settled: last.week, won: won + (mine ? 1 : 0) });
  const board = rows.slice(0, 5);
  return mine
    ? tell(addXp(gain(next, prize, 'Won the week against friends'), 60), { from: null, title: 'You won the week', text: `${c.title}: nobody among your friends did better. ${money(prize)} and the bragging are yours.`, good: true, board })
    : tell(next, { from: null, title: `${first.name} won the week`, text: `${c.title}. A new challenge has started, and everyone is back to nothing.`, good: false, board });
}
