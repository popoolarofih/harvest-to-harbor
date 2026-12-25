import { describe, expect, it } from 'vitest';
import { initialState } from '../game/simulation';
import { parseSave, serializeSave } from '../game/save';
import { recordLedgerEntry } from '../game/ledger';
import { pack, unpack } from './pack';

describe('packing a save for the cloud', () => {
  it('brings back exactly the same text, names in any script included', () => {
    const raw = serializeSave({ ...initialState(3), profile: { ...initialState(3).profile, farmName: 'Ọ̀ṣun ₦ 農場 🌱' } }, { reportSeenDay: 0, tutorial: { status: 'skipped', step: 0 } }, 5);
    expect(unpack(pack(raw))).toBe(raw);
  });
  it('fits a farm whose text is over the 900,000 the database rules allow', () => {
    let s = { ...initialState(3), day: 400 };
    const ledger = Array.from({ length: 5400 }, (_, i) => recordLedgerEntry({ ...s, ledger: [], nextId: i }, { category: 'inputCost', amount: 100 + (i * 7919) % 9001, description: `Seed ginger and compost for plot ${i % 80}` }).ledger[0]);
    s = { ...s, ledger };
    const raw = serializeSave(s, { reportSeenDay: 0, tutorial: { status: 'skipped', step: 0 } }, 5);
    expect(raw.length).toBeGreaterThan(900_000);
    expect(pack(raw).length).toBeLessThan(200_000);
    expect(parseSave(unpack(pack(raw))).kind).toBe('ok');
  });
  it('still reads copies made before packing, and never throws on a damaged one', () => {
    expect(unpack('{"version":6}')).toBe('{"version":6}');
    expect(unpack('gz:not a save')).toBe('');
  });
});
