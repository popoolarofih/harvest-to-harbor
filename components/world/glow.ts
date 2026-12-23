import { MeshStandardMaterial } from 'three';

/** How dark it is, 0 (day) to 1 (night). Written once a frame by Weather, read by anything that lights up. */
export const night = { value: 0 };

/** Shared materials: one update per frame lights every window and lamp in the world. */
export const windowGlow = new MeshStandardMaterial({ color: '#2b3a40', emissive: '#ffb866', emissiveIntensity: 0, roughness: 0.15, metalness: 0.3 });
export const lampGlow = new MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffd28a', emissiveIntensity: 0.1 });

export function setNight(value: number) {
  night.value = value;
  windowGlow.emissiveIntensity = value * 1.9;
  lampGlow.emissiveIntensity = 0.1 + value * 4;
}
