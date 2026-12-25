import { describe, expect, it } from 'vitest';
import { advanceDay, initialState } from './simulation';
import { generateFinancialReport, getAvailablePeriods, recordLedgerEntry, tidyLedger } from './ledger';
import type { GameState } from './types';

const busy = (days: number): GameState => {
  let s: GameState = { ...initialState(3), cash: 5e8 };
  for (let d = 1; d <= days; d++) {
    s = { ...s, day: d };
    for (let i = 0; i < 8; i++) s = recordLedgerEntry(s, { category: i % 2 ? 'domesticSales' : 'inputCost', amount: 100 * d + i, description: 'x' });
    s = recordLedgerEntry(s, { category: 'wages', amount: 50, description: 'x' });
  }
  return s;
};

describe('tidyLedger', () => {
  it('shortens an old ledger without changing any period on the Money page', () => {
    const s = busy(333), t = tidyLedger(s);
    expect(t.ledger.length).toBeLessThan(s.ledger.length / 3);
    for (const p of getAvailablePeriods(s)) expect(generateFinancialReport(t, p.fromDay, p.toDay), p.label).toEqual(generateFinancialReport(s, p.fromDay, p.toDay));
    expect(t.ledger.filter(e => e.day >= 273)).toEqual(s.ledger.filter(e => e.day >= 273));
  });
  it('gives the same answer when done day by day, and leaves a tidy ledger alone', () => {
    let s = tidyLedger(busy(200));
    expect(tidyLedger(s)).toBe(s);
    s = { ...s, day: 215 };
    const p = generateFinancialReport({ ...busy(200), day: 215 }, 121, 180);
    expect(generateFinancialReport(tidyLedger(s), 121, 180)).toEqual(p);
    expect(new Set(tidyLedger(s).ledger.map(e => e.id)).size).toBe(tidyLedger(s).ledger.length);
  });
  it('drops no sale made on the morning after', () => {
    let s = advanceDay(busy(120)); const n = s.ledger.length;
    for (let i = 0; i < 30; i++) s = recordLedgerEntry(s, { category: 'domesticSales', amount: 10, description: 'x' });
    expect(s.ledger.length).toBe(n + 30);
  });
});
