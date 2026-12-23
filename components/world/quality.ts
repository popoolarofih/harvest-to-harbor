import { create } from 'zustand';
import { useSettings } from '../../stores/session';

export type Quality = 'high' | 'low';
const detect = (): Quality => {
  if (typeof window === 'undefined') return 'high';
  const touch = window.matchMedia?.('(pointer: coarse)').matches;
  return touch || (navigator.hardwareConcurrency ?? 8) <= 4 ? 'low' : 'high';
};
/** What "auto" currently means on this device. Stepped down by the performance monitor, never back up (that would flicker). */
export const useAutoQuality = create<{ level: Quality }>(() => ({ level: detect() }));
export function useQuality(): Quality {
  const pref = useSettings(s => s.graphics), auto = useAutoQuality(s => s.level);
  return pref === 'auto' ? auto : pref;
}
