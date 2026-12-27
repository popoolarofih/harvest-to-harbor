// "Rest until needed": passes quiet days in one go, and stops as soon as something wants the player.
import { SAFE_MOISTURE } from './config';
import { advanceDay } from './day';
import { calendar } from './festivalData';
import { plotName } from './state';
import type { GameState, LogLine } from './types';

export const MAX_REST_DAYS = 7;

/** Why the player should look up after last night, or null after a quiet one. Only uses what the player can see. */
export function wakeReason(before: GameState, after: GameState): string | null {
  const was = new Map(before.plots.map(p => [p.id, p]));
  const cropped = after.plots.filter(p => p.status === 'growing' || p.status === 'ready');
  const names = (hit: typeof cropped) => hit.slice(0, 3).map(plotName).join(', ') + (hit.length > 3 ? ` and ${hit.length - 3} more` : '');
  const ready = cropped.filter(p => p.status === 'ready' && was.get(p.id)?.status !== 'ready');
  // A manager deals with the daily round, so only wake for beds nobody could get to.
  const managed = !!after.manager;
  const stuck = after.plots.filter(p => p.status === 'ready' && p.daysReady >= 3 && (was.get(p.id)?.daysReady ?? 0) < 3);
  if (managed && stuck.length) return `Still waiting to be harvested: ${names(stuck)}.`;
  if (!managed && ready.length) return `Ready to harvest: ${names(ready)}.`;
  const dry = cropped.filter(p => p.moisture < 30 && (was.get(p.id)?.moisture ?? 100) >= 30);
  if (!managed && dry.length) return `Dry beds need water: ${names(dry)}.`;
  const sick = cropped.filter(p => (p.health < 70 && (was.get(p.id)?.health ?? 100) >= 70) || (p.issue?.detected && !was.get(p.id)?.issue?.detected));
  if (sick.length) return `Something is wrong with ${names(sick)}. Inspect the crop.`;
  const patchy = cropped.filter(p => p.stand < 0.7 && (was.get(p.id)?.stand ?? 1) >= 0.7);
  if (patchy.length) return `Poor germination on ${names(patchy)}. Gap-fill early to recover the yield.`;
  if (!managed && after.dryingJobs.some(j => j.moisture <= SAFE_MOISTURE && !before.dryingJobs.some(b => b.id === j.id && b.moisture <= SAFE_MOISTURE))) return 'A drying rack is ready to bag.';
  const due = after.contracts.find(c => c.status === 'active' && [3, 1].includes(c.deadlineDay - after.day));
  if (due) return 'A contract deadline is close.';
  const moved = after.contracts.some(c => (c.status === 'paid' || c.status === 'failed') && before.contracts.find(b => b.id === c.id)?.status !== c.status);
  if (moved) return 'News on one of your contracts.';
  if (after.level > before.level) return `You reached level ${after.level}.`;
  if (after.story && after.story !== before.story) return after.story.title;
  if (after.village.choice && after.village.choice.day === after.day) return 'Someone is waiting for your answer.';
  if (after.village.news.length > before.village.news.length) return `${after.village.news[after.village.news.length - 1].title}.`;
  if (calendar(after.day)[0].inDays === 1) return `The ${calendar(after.day)[0].festival.name} is tomorrow.`;
  // Routine warnings (wet soil, fuel prices) can wait for the report; losses and crashes can't.
  const news = after.lastReport?.lines.find(l => l.severity === 'danger');
  if (news) return news.text;
  if (after.forecast[0]?.weather === 'storm') return 'A storm is forecast for tomorrow.';
  if (after.cash < 0) return 'You are out of cash.';
  return null;
}

/** Ends days until something happens, or a week has passed. */
export function restUntilNeeded(s: GameState): GameState {
  let now = s, reason: string | null = null, wages = 0, insurance = 0;
  const earlier: LogLine[] = [];
  for (let n = 0; n < MAX_REST_DAYS && !reason; n++) {
    // Notable news from the nights in between still reaches the report.
    if (n) earlier.push(...(now.lastReport?.lines ?? []).slice(1).filter(l => l.severity !== 'info').map(l => ({ ...l, text: `Day ${now.day}: ${l.text}` })));
    const next = advanceDay(now);
    reason = wakeReason(now, next); now = next;
    wages += next.lastReport?.wages ?? 0; insurance += next.lastReport?.insurance ?? 0;
  }
  const nights = now.day - s.day;
  return { ...now, lastReport: now.lastReport && { ...now.lastReport, lines: [...now.lastReport.lines, ...earlier], wages, insurance, nights }, toast: `${nights} day${nights > 1 ? 's' : ''} passed. ${reason ?? 'All quiet on the farm.'}` };
}
