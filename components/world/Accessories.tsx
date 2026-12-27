'use client';
import type { ReactNode } from 'react';
import type { PersonId } from '../../game/simulation';
import type { Hat } from '../../game/roster';
import { lookById } from '../../game/shopData';

// Hats and gear that make each person recognisable from across the yard. Drawn in the head bone's own space
// (neck at 0, crown at about 0.38, head half-width 0.22), so they follow the animation.
const Mat = ({ c, m = 0, r = 0.8 }: { c: string; m?: number; r?: number }) => <meshStandardMaterial color={c} metalness={m} roughness={r} />;

const Brim = ({ c, band, wide = 0.36 }: { c: string; band: string; wide?: number }) => (
  <group position={[0, 0.3, 0]} rotation={[-0.08, 0, 0]}>
    <mesh castShadow><cylinderGeometry args={[wide, wide + 0.02, 0.02, 24]} /><Mat c={c} /></mesh>
    <mesh position={[0, 0.09, 0]} castShadow><cylinderGeometry args={[0.18, 0.235, 0.18, 20]} /><Mat c={c} /></mesh>
    <mesh position={[0, 0.03, 0]}><cylinderGeometry args={[0.237, 0.24, 0.045, 20]} /><Mat c={band} /></mesh>
  </group>
);
const HardHat = ({ c }: { c: string }) => (
  <group position={[0, 0.24, 0]}>
    <mesh castShadow><sphereGeometry args={[0.265, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /><Mat c={c} r={0.35} /></mesh>
    <mesh position={[0, 0.01, 0.06]}><cylinderGeometry args={[0.3, 0.3, 0.02, 24]} /><Mat c={c} r={0.35} /></mesh>
    <mesh position={[0, 0.16, 0]}><boxGeometry args={[0.05, 0.22, 0.46]} /><Mat c={c} r={0.35} /></mesh>
  </group>
);
/** Gele: a tall folded headtie. */
const Gele = ({ c, c2 }: { c: string; c2: string }) => (
  <group position={[0, 0.3, -0.03]}>
    {[0, 1, 2, 3, 4].map(i => <mesh key={i} position={[(i - 2) * 0.075, 0.08 + (2 - Math.abs(i - 2)) * 0.035, -0.02 * i]} rotation={[-0.35, 0, (2 - i) * 0.32]} scale={[0.6, 1.25, 0.32]} castShadow><sphereGeometry args={[0.2, 14, 10]} /><Mat c={i % 2 ? c2 : c} r={0.45} /></mesh>)}
    <mesh position={[0, -0.02, 0.03]}><cylinderGeometry args={[0.24, 0.245, 0.1, 20]} /><Mat c={c} r={0.45} /></mesh>
  </group>
);
/** Kufi / fila: the embroidered cap. */
const Fila = ({ c, c2 }: { c: string; c2: string }) => (
  <group position={[0, 0.33, -0.01]}>
    <mesh castShadow><cylinderGeometry args={[0.2, 0.225, 0.16, 20]} /><Mat c={c} /></mesh>
    <mesh position={[0, -0.05, 0]}><cylinderGeometry args={[0.227, 0.23, 0.035, 20]} /><Mat c={c2} /></mesh>
  </group>
);

export const HEADGEAR: Partial<Record<PersonId, ReactNode>> = {
  baba: <Fila c="#7a2f2a" c2="#e0b04a" />,
  chinedu: <group position={[0, 0.27, 0]}><mesh castShadow><sphereGeometry args={[0.24, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /><Mat c="#1f6b3f" /></mesh><mesh position={[0, 0.02, 0.27]}><boxGeometry args={[0.28, 0.02, 0.2]} /><Mat c="#1f6b3f" /></mesh></group>,
  zara: <Brim c="#a4794a" band="#3a2416" />,
  danladi: <Brim c="#5f6b3c" band="#c9a35a" wide={0.42} />,
  ngozi: <group><mesh position={[0, 0.34, 0]} castShadow><sphereGeometry args={[0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /><Mat c="#e0653a" /></mesh>
    {/* camera on a strap */}
    <group position={[0, -0.36, 0.24]}><mesh castShadow><boxGeometry args={[0.16, 0.1, 0.07]} /><Mat c="#1b1b1d" r={0.4} /></mesh><mesh position={[0, 0, 0.07]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.042, 0.048, 0.09, 14]} /><Mat c="#2d3a52" m={0.6} r={0.2} /></mesh></group></group>,
  tunde: <group position={[0, 0.19, 0]}><mesh castShadow><sphereGeometry args={[0.285, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.58]} /><Mat c="#0f9a55" r={0.25} m={0.2} /></mesh><mesh position={[0, 0.1, 0]}><boxGeometry args={[0.07, 0.4, 0.55]} /><Mat c="#f5f5f0" r={0.3} /></mesh><mesh position={[0, 0.1, 0.24]} rotation={[-0.4, 0, 0]}><boxGeometry args={[0.36, 0.1, 0.04]} /><Mat c="#152029" m={0.7} r={0.1} /></mesh></group>,
  bulus: <Brim c="#f3ead2" band="#a63a36" wide={0.4} />,
  titi: <Gele c="#d9367c" c2="#f0b93a" />,
  amaka: <Gele c="#256a9c" c2="#e8d9a8" />,
  folake: <group position={[0, 0.32, 0]}><mesh castShadow><cylinderGeometry args={[0.29, 0.235, 0.1, 20]} /><Mat c="#f7f7f3" /></mesh><mesh position={[0, -0.05, 0]}><cylinderGeometry args={[0.236, 0.236, 0.06, 20]} /><Mat c="#14233d" /></mesh><mesh position={[0, -0.05, 0.24]} rotation={[0.3, 0, 0]}><boxGeometry args={[0.28, 0.02, 0.14]} /><Mat c="#14233d" r={0.3} /></mesh><mesh position={[0, 0, 0.25]}><sphereGeometry args={[0.035, 8, 8]} /><Mat c="#e8b93a" m={0.8} r={0.3} /></mesh></group>,
  emeka: <HardHat c="#f2b01e" />,
  ibrahim: <Fila c="#f2efe4" c2="#2f6b4a" />,
};
const Cap = ({ c }: { c: string }) => (
  <group position={[0, 0.27, 0]}><mesh castShadow><sphereGeometry args={[0.24, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /><Mat c={c} /></mesh><mesh position={[0, 0.02, 0.27]}><boxGeometry args={[0.28, 0.02, 0.2]} /><Mat c={c} /></mesh></group>
);
/** Hijab: framed round the face and falling to the shoulders. */
const Hijab = ({ c }: { c: string }) => (
  <group>
    <mesh position={[0, 0.2, -0.045]} scale={[1.02, 1.1, 1]} castShadow><sphereGeometry args={[0.236, 22, 16, Math.PI * 0.86, Math.PI * 1.28]} /><meshStandardMaterial color={c} roughness={0.85} side={2} /></mesh>
    <mesh position={[0, 0.2, -0.035]} rotation={[-0.1, 0, 0]} scale={[1.04, 1.13, 1.06]} castShadow><sphereGeometry args={[0.24, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.4]} /><meshStandardMaterial color={c} roughness={0.85} side={2} /></mesh>
    <mesh position={[0, -0.13, -0.02]} castShadow><cylinderGeometry args={[0.17, 0.31, 0.26, 22, 1, true]} /><meshStandardMaterial color={c} roughness={0.85} side={2} /></mesh>
  </group>
);
/** A cotton scarf tied at the back. */
const Scarf = ({ c }: { c: string }) => (
  <group position={[0, 0.25, -0.015]}>
    <mesh castShadow rotation={[-0.16, 0, 0]}><sphereGeometry args={[0.244, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /><Mat c={c} /></mesh>
    <mesh rotation={[Math.PI / 2 - 0.16, 0, 0]}><torusGeometry args={[0.236, 0.026, 8, 28]} /><Mat c={c} /></mesh>
    <mesh position={[0, -0.02, -0.26]} scale={[1.1, 0.8, 0.7]} castShadow><sphereGeometry args={[0.07, 10, 8]} /><Mat c={c} /></mesh>
    {[-1, 1].map(s => <mesh key={s} position={[s * 0.05, -0.13, -0.28]} rotation={[0.2, 0, s * 0.35]}><boxGeometry args={[0.06, 0.18, 0.015]} /><Mat c={c} /></mesh>)}
  </group>
);
/** Malafa: the wide cone hat of northern herders and farmers, leather at the tip. */
const Malafa = () => (
  <group position={[0, 0.36, 0]}>
    <mesh castShadow><coneGeometry args={[0.46, 0.26, 26, 1, true]} /><meshStandardMaterial color="#cda964" roughness={0.9} side={2} /></mesh>
    <mesh position={[0, 0.115, 0]}><coneGeometry args={[0.09, 0.09, 16]} /><Mat c="#6b3a22" /></mesh>
    <mesh position={[0, -0.115, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.45, 0.014, 6, 32]} /><Mat c="#6b3a22" /></mesh>
  </group>
);

const hats = new Map<string, ReactNode>();
/** What someone on the payroll wears on their head. Built once per kind and colour, so the body mesh is reused. */
export function hatFor(look: { hat?: Hat; hatColor?: string }): ReactNode {
  if (!look.hat) return undefined;
  const key = `${look.hat}:${look.hatColor ?? ''}`, c = look.hatColor ?? '#d9762b';
  if (!hats.has(key)) hats.set(key, {
    brimTan: <Brim c="#d8bd7c" band="#8a5a2a" wide={0.4} />, brimGreen: <Brim c="#caa964" band="#3f6b3a" wide={0.38} />,
    cap: <Cap c={c} />, fila: <Fila c={c} c2="#2f6b4a" />, hijab: <Hijab c={c} />, scarf: <Scarf c={c} />, hardhat: <HardHat c={c} />, malafa: <Malafa />,
  }[look.hat]);
  return hats.get(key);
}
/** White hard hats for port hands. */
export const portHat = <HardHat c="#e8e4d8" />;

/** A gold circlet with red stones. */
const Crown = ({ c, c2 }: { c: string; c2: string }) => (
  <group position={[0, 0.34, 0]}>
    <mesh castShadow><cylinderGeometry args={[0.235, 0.22, 0.1, 28, 1, true]} /><meshStandardMaterial color={c} metalness={0.85} roughness={0.28} side={2} /></mesh>
    {Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return (
      <group key={i} rotation={[0, a, 0]}><mesh position={[0, 0.1, 0.23]} castShadow><coneGeometry args={[0.055, 0.13, 4]} /><Mat c={c} m={0.85} r={0.28} /></mesh><mesh position={[0, 0, 0.232]}><sphereGeometry args={[0.022, 8, 6]} /><Mat c={c2} r={0.2} /></mesh></group>); })}
  </group>
);
const looks = new Map<string, ReactNode>();
/** A hat from the shop or a season. Built once each, like the staff's. */
export function lookHat(id: string | null | undefined): ReactNode {
  const h = lookById(id)?.hat;
  if (!h) return undefined;
  if (!looks.has(id!)) { const c = h.c, c2 = h.c2 ?? '#e3b04b'; looks.set(id!, {
    brim: <Brim c={c} band={c2} wide={0.4} />, fila: <Fila c={c} c2={c2} />, gele: <Gele c={c} c2={c2} />, scarf: <Scarf c={c} />, hardhat: <HardHat c={c} />, malafa: <Malafa />, crown: <Crown c={c} c2={c2} />,
    cap: <group><Cap c={c} />{h.c2 && <mesh position={[0, 0.34, 0.262]} rotation={[-0.3, 0, 0]}><circleGeometry args={[0.055, 20]} /><Mat c={h.c2} m={0.6} r={0.3} /></mesh>}</group>,
  }[h.kind]); }
  return looks.get(id!);
}
