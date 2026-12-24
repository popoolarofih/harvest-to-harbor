import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TUTORIAL, currentLessons, signalsBetween, stepTutorial, type TutorialSnapshot } from './tutorial';
import { initialState, newSeason } from './state';

/** The tutorial is driven by the real store, so these tests play through it with real actions. */
async function store() {
  vi.resetModules();
  const { useGameStore } = await import('../stores/gameStore');
  return { g: () => useGameStore.getState(), useGameStore };
}
const stepId = (s: { tutorial: { status: string; step: number } }) => (s.tutorial.status === 'active' ? TUTORIAL[s.tutorial.step].id : s.tutorial.status);

const snap = (patch: Partial<TutorialSnapshot> = {}): TutorialSnapshot => ({ day: 1, stats: { freshSoldKg: 0 }, fx: null, ...patch });

describe('tutorial signals', () => {
  it('reads successful actions, fresh sales and day ticks', () => {
    expect(signalsBetween(snap(), snap({ fx: { kind: 'plant', at: 1 } }))).toEqual([{ kind: 'action', action: 'plant' }]);
    expect(signalsBetween(snap(), snap({ stats: { freshSoldKg: 111 } }))).toEqual([{ kind: 'action', action: 'sell' }]);
    expect(signalsBetween(snap(), snap({ day: 2 }))).toEqual([{ kind: 'day' }]);
  });
  it('an action already seen is not a new signal', () => {
    const done = snap({ fx: { kind: 'plant', at: 1 } });
    expect(signalsBetween(done, { ...done })).toEqual([]);
  });
});

describe('tutorial walkthrough', () => {
  let t: Awaited<ReturnType<typeof store>>;
  beforeEach(async () => { t = await store(); t.g().reset(); });

  it('advances one instruction at a time as the player really does each thing', () => {
    const { g } = t;
    expect(stepId(g())).toBe('dig');
    const cash = g().cash;
    g().select(4);
    g().harvest(4);
    expect(stepId(g())).toBe('sell');
    expect(g().selectedPlot).toBeNull(); // the bed's card would cover the next lesson on a phone
    g().openPanel('storage');
    expect(stepId(g())).toBe('sell'); // looking is not selling
    g().sell(g().batches[0].id, 'market');
    expect(g().cash).toBeGreaterThan(cash);
    expect(g().panel).toBe('farm'); // the next lesson is outside
    expect(stepId(g())).toBe('prepare');
    g().select(5);
    g().prepare(5, 'ridge');
    expect(stepId(g())).toBe('plant');
    g().plant(5, 'improved');
    expect(stepId(g())).toBe('care');
    expect(g().selectedPlot).toBe(5); // the same bed stays open for its next steps
    g().irrigate(5);
    expect(stepId(g())).toBe('day');
    g().advance();
    expect(g().tutorial.status).toBe('done');
  });

  it('the bed it suggests for planting is not the one just dug', () => {
    const { g } = t;
    g().harvest(4);
    expect(TUTORIAL.find(x => x.id === 'prepare')!.world!(g().plots)).toEqual({ kind: 'plot', id: 5 });
  });

  it('drying the ginger instead of selling it counts too', () => {
    const { g } = t;
    g().harvest(4);
    g().process(g().batches[0].id, { wash: 'rinse', sort: 'none', cut: 'sliced' });
    expect(stepId(g())).toBe('prepare');
  });

  it('a refused action does not count', () => {
    const { g } = t;
    t.useGameStore.setState({ tutorial: { status: 'active', step: 2, set: 2 }, cash: 0 });
    g().prepare(5, 'ridge');
    expect(g().plots[5].status).toBe('empty');
    expect(stepId(g())).toBe('prepare');
  });

  it('doing a different action than the one asked for does not count', () => {
    const { g } = t;
    t.useGameStore.setState({ tutorial: { status: 'active', step: 5, set: 2 } });
    g().pump();
    g().openPanel('market');
    expect(stepId(g())).toBe('day');
  });

  it('can be skipped entirely, or one step at a time', () => {
    const { g } = t;
    g().harvest(4);
    g().skipTutorialStep();
    expect(stepId(g())).toBe('prepare');
    g().skipTutorial();
    expect(g().tutorial.status).toBe('skipped');
    g().advance();
    expect(g().tutorial.status).toBe('skipped');
  });

  it('loading a later save does not count as the player ending a day', () => {
    const { g, useGameStore } = t;
    useGameStore.setState({ tutorial: { status: 'active', step: 5, set: 2 } });
    const later = { ...initialState(), day: 30 };
    g().loadGame({ version: 1, savedAt: 0, game: later, meta: { reportSeenDay: 30, tutorial: { status: 'active', step: 5, set: 2 } } });
    expect(g().day).toBe(30);
    expect(stepId(g())).toBe('day');
  });

  it('replaying on an established farm passes over steps that no longer apply', () => {
    const { g, useGameStore } = t;
    g().skipTutorial();
    useGameStore.setState(s => ({ plots: s.plots.map(p => ({ ...p, status: 'growing', growth: 40, germinated: true, stand: 0.9, seed: 'improved' })) }));
    g().replayTutorial();
    expect(stepId(g())).toBe('care'); // nothing ripe, nothing in store, no empty or prepared beds
  });

  it('an unfinished tutorial from the older, longer list continues at the matching lesson', () => {
    const { g } = t;
    const resume = (step: number) => { g().loadGame({ version: 6, savedAt: 0, game: initialState(), meta: { reportSeenDay: 1, tutorial: { status: 'active', step } } }); return stepId(g()); };
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(resume)).toEqual(['prepare', 'prepare', 'prepare', 'plant', 'care', 'care', 'day', 'done', 'done']);
    expect(currentLessons({ status: 'skipped', step: 1 }).status).toBe('skipped');
    const now = { status: 'active' as const, step: 1, set: 2 as const };
    expect(currentLessons(now)).toBe(now);
  });

  it('stepTutorial returns the same object when nothing happened (so the store is not touched)', () => {
    const p = { status: 'active' as const, step: 0 };
    expect(stepTutorial(p, [], newSeason())).toBe(p);
  });
});

it('a player who plants first is not sent back to dig and sell', () => {
  const s = initialState();
  const plots = s.plots.map((p, i) => (i ? p : { ...p, status: 'growing' as const }));
  const after = stepTutorial({ status: 'active', step: 0 }, [{ kind: 'action', action: 'plant' }], { ...s, plots });
  expect(TUTORIAL[after.step].id).toBe('care');
});

describe('a new season', () => {
  it('starts with one ripe bed and nothing to close', () => {
    const s = newSeason(7);
    expect(s.plots.filter(p => p.status === 'ready').map(p => p.id)).toEqual([4]);
    expect([s.story, s.toast, s.cash]).toEqual([null, '', 500_000]);
  });
});
