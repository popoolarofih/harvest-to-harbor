import { titleFor } from './levels';
import { money } from './state';
import type { GameState } from './types';

export interface FarmCard { farm: string; farmer: string; day: number; portrait: string; figures: { value: string; label: string }[] }

const kg = (n: number) => `${Math.round(n).toLocaleString('en-NG')} kg`;

/** What a player would boast about, biggest first. A new farm falls back to its land and its cash. */
export function farmCard(s: GameState): FarmCard {
  const planted = s.plots.filter(p => p.status === 'growing' || p.status === 'ready').length;
  const team = s.workers + (s.manager ? 1 : 0), relics = s.adventure.relics.length;
  const figures = [
    { n: s.stats.exportedKg, value: kg(s.stats.exportedKg), label: 'shipped abroad' },
    { n: s.stats.harvestedKg, value: kg(s.stats.harvestedKg), label: 'ginger dug' },
    { n: s.compounds.length, value: String(s.compounds.length + 1), label: 'farms' },
    { n: team, value: String(team), label: team === 1 ? 'worker' : 'workers' },
    { n: relics, value: String(relics), label: relics === 1 ? 'relic found' : 'relics found' },
    { n: planted, value: String(planted), label: planted === 1 ? 'bed growing' : 'beds growing' },
    { n: 1, value: money(s.cash), label: 'in the bank' },
    { n: 1, value: String(s.plots.length), label: 'beds of land' },
    { n: 1, value: String(s.level), label: 'farmer level' },
  ].filter(f => f.n > 0).slice(0, 3).map(({ value, label }) => ({ value, label }));
  return {
    farm: s.profile.farmName.trim() || 'My ginger farm', farmer: `${s.profile.farmerName.trim() || 'Farmer'}, ${titleFor(s.level)}`, day: s.day,
    portrait: `/people/look-${s.profile.avatar}-${s.profile.skinTone}.webp`, figures,
  };
}

/** The message that goes with the picture. */
export const farmMessage = (c: FarmCard) => `${c.farm} is on day ${c.day}: ${c.figures[0].value} ${c.figures[0].label}. Can you grow a bigger ginger farm?`;
