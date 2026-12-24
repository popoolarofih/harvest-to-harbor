import { describe, expect, it } from 'vitest';
import { farmCard, farmMessage } from './farmCard';
import { newSeason } from './state';

describe('the shared farm card', () => {
  it('a new farm shows its land and cash, never a row of zeros', () => {
    const c = farmCard(newSeason(1));
    expect(c.figures).toHaveLength(3);
    expect(c.figures.every(f => !/^(0|₦0)\b/.test(f.value))).toBe(true);
    expect(c.figures[0]).toEqual({ value: '1', label: 'bed growing' });
  });
  it('leads with exports, then the harvest', () => {
    const s = newSeason(1);
    const c = farmCard({ ...s, day: 40, workers: 1, stats: { ...s.stats, exportedKg: 1200, harvestedKg: 5400.4 } });
    expect(c.figures).toEqual([{ value: '1,200 kg', label: 'shipped abroad' }, { value: '5,400 kg', label: 'ginger dug' }, { value: '1', label: 'worker' }]);
    expect(farmMessage(c)).toBe('Kafanchan Green Acres is on day 40: 1,200 kg shipped abroad. Can you grow a bigger ginger farm?');
  });
  it('blank names still make a card', () => {
    const s = newSeason(1);
    const c = farmCard({ ...s, profile: { ...s.profile, farmName: '  ', farmerName: '' } });
    expect([c.farm, c.farmer]).toEqual(['My ginger farm', 'Farmer, Smallholder']);
  });
});
