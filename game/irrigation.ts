import { WATER_MOISTURE_GAIN } from './config';
import { dripLitres } from './machines';
import type { GameState } from './types';

export interface IrrigationResult { state: GameState; irrigated: number }

/** Uses available tank water to bring every planted dry bed up by one drip cycle. */
export function autoIrrigate(s: GameState, maxPlots = s.automation.irrigationDailyLimit): IrrigationResult {
  if (!s.upgrades.irrigation || s.irrigationCondition <= 20) return { state: s, irrigated: 0 };
  const litres = dripLitres(s);
  let water = s.water, irrigated = 0;
  const plots = s.plots.map(p => {
    if (irrigated >= maxPlots || (p.status !== 'growing' && p.status !== 'ready') || !p.seed || p.moisture >= s.automation.irrigationThreshold || water < litres) return p;
    water -= litres;
    irrigated++;
    return { ...p, moisture: Math.min(100, p.moisture + WATER_MOISTURE_GAIN) };
  });
  return { state: irrigated ? { ...s, plots, water } : s, irrigated };
}
