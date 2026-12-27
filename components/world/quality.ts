import { create } from 'zustand';
import { useSettings } from '../../stores/session';

/** `mid` is for phones and tablets: a sharp picture, thick grass and good shadows, but no effects laid over the finished frame. */
export type Quality = 'high' | 'mid' | 'low';
const detect = (): Quality => {
  if (typeof window === 'undefined') return 'high';
  const cores = navigator.hardwareConcurrency ?? 8, memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  // iPhones and iPads report fewer cores than they have, so go by what they are.
  if (window.matchMedia?.('(pointer: coarse)').matches) return /iPhone|iPad|Macintosh/.test(navigator.userAgent) || (cores >= 6 && memory >= 4) ? 'mid' : 'low';
  return cores <= 4 ? 'low' : 'high';
};
/** What "auto" currently means on this device. Stepped down by the performance monitor, never back up (that would flicker). */
export const useAutoQuality = create<{ level: Quality }>(() => ({ level: detect() }));
export const stepDown = () => useAutoQuality.setState(s => ({ level: s.level === 'high' ? 'mid' : 'low' }));
export function useQuality(): Quality {
  const pref = useSettings(s => s.graphics), auto = useAutoQuality(s => s.level);
  return pref === 'auto' ? auto : pref;
}
