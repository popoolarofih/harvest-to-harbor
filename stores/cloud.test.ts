import { describe, expect, it } from 'vitest';
import { initialState } from '../game/simulation';
import { serializeSave } from '../game/save';
import { syncStep } from './cloud';
import { readRawSave, setStorage, writeRawSave } from './persistence';

describe('syncStep', () => {
  it('does nothing when there is nothing to do', () => {
    expect(syncStep(null, null, null)).toBe('nothing');
    expect(syncStep(5, 5, null)).toBe('nothing');
  });
  it('copies the only save there is', () => {
    expect(syncStep(5, null, null)).toBe('push');
    expect(syncStep(null, 5, null)).toBe('pull');
  });
  it('follows whichever side moved on since they last matched', () => {
    expect(syncStep(9, 5, 5)).toBe('push');
    expect(syncStep(5, 9, 5)).toBe('pull');
  });
  it('asks when both moved on, or when the two were never the same farm, whichever is newer', () => {
    expect(syncStep(9, 8, 5)).toBe('ask');
    expect(syncStep(8, 9, 5)).toBe('ask');
    expect(syncStep(9, 5, null)).toBe('ask');
  });
});

describe('raw saves', () => {
  it('accepts a save this version can open and refuses anything else, leaving the slot alone', () => {
    const m = new Map<string, string>();
    setStorage({ getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); } });
    const raw = serializeSave(initialState(7), { reportSeenDay: 1, tutorial: { status: 'skipped', step: 0 } }, 123);
    expect(writeRawSave(raw)).toBe(true);
    expect(readRawSave()).toBe(raw);
    expect(writeRawSave('{"version":999}')).toBe(false);
    expect(writeRawSave('nonsense')).toBe(false);
    expect(readRawSave()).toBe(raw);
    setStorage(undefined);
  });
});
