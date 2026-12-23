import { describe, expect, it } from 'vitest';
import { advanceDay } from './day';
import { MAX_REST_DAYS, restUntilNeeded, wakeReason } from './rest';
import { initialState } from './state';
import type { GameState } from './types';

const growing = (patch: object): GameState => { const s = initialState(3); return { ...s, plots: s.plots.map((p, i) => (i ? p : { ...p, status: 'growing' as const, growth: 40, stand: 1, seed: 'improved' as const, moisture: 60, health: 100, ...patch })) }; };

describe('rest until needed', () => {
  it('passes the same nights as pressing End day that many times', () => {
    const start = growing({}), rested = restUntilNeeded(start);
    let stepped = start;
    while (stepped.day < rested.day) stepped = advanceDay(stepped);
    expect(rested.day).toBeGreaterThan(start.day);
    expect(rested.day - start.day).toBeLessThanOrEqual(MAX_REST_DAYS);
    expect({ ...rested, toast: '', lastReport: null }).toEqual({ ...stepped, toast: '', lastReport: null });
  });
  it('adds up the wages of every night', () => {
    const start = { ...growing({}), workers: 2 }, rested = restUntilNeeded(start);
    let s: GameState = start, wages = 0;
    while (s.day < rested.day) { s = advanceDay(s); wages += s.lastReport!.wages; }
    expect(rested.lastReport!.wages).toBe(wages);
  });
  it('wakes for a ripe bed, a dry bed and a failing crop', () => {
    const before = growing({}), after = (patch: object): GameState => ({ ...before, lastReport: null, forecast: [], plots: before.plots.map((p, i) => (i ? p : { ...p, ...patch })) });
    expect(wakeReason(before, after({}))).toBeNull();
    expect(wakeReason(before, after({ status: 'ready' }))).toMatch(/Ready to harvest/);
    expect(wakeReason(before, after({ moisture: 20 }))).toMatch(/need water/);
    expect(wakeReason(before, after({ health: 60 }))).toMatch(/Inspect/);
  });
  it('does not give away a hidden pest that has done no visible harm', () => {
    const before = growing({});
    const after: GameState = { ...before, lastReport: null, forecast: [], plots: before.plots.map((p, i) => (i ? p : { ...p, issue: { kind: 'pest', severity: 10, detected: false } })) as GameState['plots'] };
    expect(wakeReason(before, after)).toBeNull();
  });
});
