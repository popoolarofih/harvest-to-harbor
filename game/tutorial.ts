// The first-season tutorial. Steps advance on signals read from real store transitions (an fx cue
// from a successful action, a day tick, a panel opening), so the tutorial never re-implements gameplay.
import type { Batch, Plot } from './types';

export const TUTORIAL_STATUSES = ['active', 'done', 'skipped'] as const;
/** `set` says which list of lessons `step` counts in. Saves from before the shorter list have none. */
export interface TutorialProgress { status: (typeof TUTORIAL_STATUSES)[number]; step: number; set?: 2 }
export const TUTORIAL_START: TutorialProgress = { status: 'active', step: 0, set: 2 };

/** Where each of the nine old lessons continues in the current list; the last two (harvest, compare) have nothing left to teach. */
const FROM_NINE = [2, 2, 2, 3, 4, 4, 5];
/** Moves unfinished progress from the old list of lessons to the matching place in this one. */
export function currentLessons(t: TutorialProgress): TutorialProgress {
  if (t.set === 2) return t;
  const step = FROM_NINE[t.step];
  return t.status === 'active' && step === undefined ? { status: 'done', step: TUTORIAL.length, set: 2 } : { status: t.status, step: step ?? TUTORIAL.length, set: 2 };
}

/** HUD controls a step can highlight; components mark them with `data-tut`. */
export type TutorialControl = 'end-day' | 'storage-tab' | 'plot-panel';
export type WorldTarget = { kind: 'plot'; id: number } | { kind: 'station'; id: 'warehouse' };
/** What a lesson needs to know about the farm. */
export type LessonFarm = { plots: Plot[]; batches: Batch[] };

/** The parts of the store the tutorial watches. */
export interface TutorialSnapshot {
  day: number;
  stats: { freshSoldKg: number };
  fx: { kind: string; at: number } | null;
}

export type TutorialSignal = { kind: 'action'; action: string } | { kind: 'day' };

/** What changed between two store states, in tutorial terms. */
export function signalsBetween(prev: TutorialSnapshot, next: TutorialSnapshot): TutorialSignal[] {
  const out: TutorialSignal[] = [];
  // `fx` is only emitted when an action actually changed energy, cash or water: i.e. it succeeded.
  if (next.fx && next.fx !== prev.fx) out.push({ kind: 'action', action: next.fx.kind });
  if (next.stats.freshSoldKg > prev.stats.freshSoldKg) out.push({ kind: 'action', action: 'sell' });
  if (next.day > prev.day) out.push({ kind: 'day' });
  return out;
}

const cropped = (p: Plot) => p.status === 'growing' || p.status === 'ready';
/** Suggest a bed in row B: decent drainage and fertility, close to where the player starts, and rested, since ginger after ginger brings rot. */
const suggestEmpty = (plots: Plot[]) => {
  const empty = plots.filter(p => p.status === 'empty');
  return (empty.find(p => p.z === 1 && !p.cropHistory?.length) ?? empty.find(p => !p.cropHistory?.length) ?? empty[0])?.id;
};
const firstWhere = (plots: Plot[], f: (p: Plot) => boolean) => plots.find(f)?.id;

export interface TutorialStep {
  id: string;
  title: string;
  /** Instruction for keyboard and mouse players. */
  mouse: string;
  /** Instruction for touch players. */
  touch: string;
  control?: TutorialControl;
  world?: (plots: Plot[]) => WorldTarget | null;
  done: (sig: TutorialSignal) => boolean;
  /** Steps that can't be done on this farm (e.g. no empty plots during a replay) are passed over. */
  applies?: (farm: LessonFarm) => boolean;
}

const plotTarget = (id: number | undefined): WorldTarget | null => (id === undefined ? null : { kind: 'plot', id });
const isAction = (...actions: string[]) => (sig: TutorialSignal) => sig.kind === 'action' && actions.includes(sig.action);

const ripe = (p: Plot) => p.status === 'ready' && p.crop !== 'soybean';

/** Once round the farm: money first, then where the next money comes from. */
export const TUTORIAL: TutorialStep[] = [
  {
    id: 'dig', title: 'Dig up your ripe ginger',
    mouse: 'Your uncle left one bed ready. Click the marked bed, then Harvest.',
    touch: 'Your uncle left one bed ready. Tap the marked bed, then Harvest.',
    control: 'plot-panel', world: plots => plotTarget(firstWhere(plots, ripe)),
    done: isAction('harvest', 'crew'),
    applies: farm => farm.plots.some(ripe),
  },
  {
    id: 'sell', title: 'Sell your ginger',
    mouse: 'Open Storage and press Sell now. Later you can dry ginger first, and earn more for it.',
    touch: 'Open Storage and press Sell now. Later you can dry ginger first, and earn more for it.',
    control: 'storage-tab', world: () => ({ kind: 'station', id: 'warehouse' }),
    done: isAction('sell', 'process'),
    applies: farm => farm.batches.some(b => b.product === 'fresh'),
  },
  {
    id: 'prepare', title: 'Prepare a new bed',
    mouse: 'Click the marked bed and choose Raised ridges: they keep the roots out of the water.',
    touch: 'Tap the marked bed and choose Raised ridges: they keep the roots out of the water.',
    control: 'plot-panel', world: plots => plotTarget(suggestEmpty(plots)),
    done: isAction('prepare'),
    applies: farm => farm.plots.some(p => p.status === 'empty'),
  },
  {
    id: 'plant', title: 'Plant ginger',
    mouse: 'Choose your seed. Improved seed costs more, but more of it comes up.',
    touch: 'Choose your seed. Improved seed costs more, but more of it comes up.',
    control: 'plot-panel', world: plots => plotTarget(firstWhere(plots, p => p.status === 'prepared') ?? suggestEmpty(plots)),
    done: isAction('plant'),
    applies: farm => farm.plots.some(p => p.status === 'empty' || p.status === 'prepared'),
  },
  {
    id: 'care', title: 'Water it',
    mouse: 'Give the bed water from your tank. Rain does this for free.',
    touch: 'Give the bed water from your tank. Rain does this for free.',
    control: 'plot-panel', world: plots => plotTarget(firstWhere(plots, p => p.status === 'growing') ?? firstWhere(plots, cropped)),
    done: isAction('water', 'fertilize'),
    applies: farm => farm.plots.some(cropped),
  },
  {
    id: 'day', title: 'End the day',
    mouse: 'Crops grow overnight. Press End day: your energy comes back in the morning.',
    touch: 'Crops grow overnight. Press End day: your energy comes back in the morning.',
    control: 'end-day',
    done: sig => sig.kind === 'day',
  },
];

/** Moves past steps that don't apply to this farm. */
function settle(progress: TutorialProgress, farm: LessonFarm): TutorialProgress {
  let step = progress.step;
  while (step < TUTORIAL.length && TUTORIAL[step].applies && !TUTORIAL[step].applies!(farm)) step++;
  if (step >= TUTORIAL.length) return { ...progress, status: 'done', step: TUTORIAL.length };
  return step === progress.step ? progress : { ...progress, step };
}

/** Applies signals to the tutorial. Returns the same object when nothing changed. */
export function stepTutorial(progress: TutorialProgress, signals: TutorialSignal[], farm: LessonFarm): TutorialProgress {
  if (progress.status !== 'active') return progress;
  let p = settle(progress, farm);
  for (const sig of signals) {
    if (p.status !== 'active') break;
    // A player who has already prepared or planted a bed isn't sent back to dig and sell.
    const ahead = TUTORIAL.findIndex((t, i) => i > p.step && (t.id === 'prepare' || t.id === 'plant') && t.done(sig));
    if (TUTORIAL[p.step].done(sig)) p = settle({ ...p, step: p.step + 1 }, farm);
    else if (ahead > 0) p = settle({ ...p, step: ahead + 1 }, farm);
  }
  return p;
}

export const skipStep = (progress: TutorialProgress, farm: LessonFarm): TutorialProgress =>
  progress.status === 'active' ? settle({ ...progress, step: progress.step + 1 }, farm) : progress;

export const currentStep = (progress: TutorialProgress) => (progress.status === 'active' ? TUTORIAL[progress.step] ?? null : null);
