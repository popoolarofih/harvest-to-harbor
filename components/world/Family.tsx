'use client';
import { useGameStore } from '../../stores/gameStore';
import { INVESTORS } from '../../game/simulation';
import { BlockBuilding } from './Buildings';
import { ESTATE_SPOTS } from './layout';
import { hatFor } from './Accessories';
import { Puffs, Routine, type Step } from './People';
import { Sitter } from './Staff';
import { NameTag } from './Team';

// The farmer's own people: the family at the family house across the east road, and whoever owns a part of the farm coming to look it over.
const YARD: [number, number, number] = [22.9, 0, -12.6], P = Math.PI;
const mama: Step[] = [{ to: [0, -0.75], face: 0, do: 'stir', for: 9, tool: 'ladle' }, { to: [-1.9, -0.5], face: -P / 2, do: 'pick-up', for: 3 }, { to: [-0.7, -0.7], face: 0.6, do: 'point', for: 3 }, { to: [-2.2, 0.8], face: 0.4, do: 'sweep', for: 7, tool: 'broom' }];
const sunday: Step[] = [{ to: [2.5, -0.7], face: P, do: 'hammer', for: 7, tool: 'hammer' }, { to: [1.5, -0.4], face: -1.2, do: 'emote-yes', for: 4 }, { to: [2.7, 1], face: 0.5, do: 'phone', for: 7, tool: 'phone' }];

export function Family() {
  const site = useGameStore(s => s.site), villa = useGameStore(s => s.estate.owned.includes('villa')), [hx, hz] = ESTATE_SPOTS.villa;
  if (site) return null;
  return (<>
    {/* A plain family bungalow, until there is a villa in its place. */}
    {!villa && <group position={[hx, 0, hz]}><BlockBuilding w={5.4} d={3.8} h={2.5} wall="#ecd9b4" band="#3f7d74" roof="#8d4a35" /></group>}
    <group position={YARD} rotation={[0, P / 2, 0]}>
      {/* Three stones, a pot and the evening meal. */}
      {[0, 2.1, 4.2].map(a => <mesh key={a} position={[Math.sin(a) * 0.24, 0.09, Math.cos(a) * 0.24]} castShadow><icosahedronGeometry args={[0.12, 1]} /><meshStandardMaterial color="#6d655b" roughness={1} /></mesh>)}
      <mesh position={[0, 0.06, 0]}><sphereGeometry args={[0.13, 10, 8]} /><meshStandardMaterial color="#ff8a2a" emissive="#ff5a10" emissiveIntensity={1.6} /></mesh>
      <mesh position={[0, 0.33, 0]} castShadow><sphereGeometry args={[0.27, 20, 12, 0, P * 2, P * 0.28, P * 0.6]} /><meshStandardMaterial color="#2b2c30" metalness={0.5} roughness={0.5} side={2} /></mesh>
      <mesh position={[0, 0.43, 0]} rotation={[-P / 2, 0, 0]}><circleGeometry args={[0.2, 20]} /><meshStandardMaterial color="#b8421f" roughness={0.5} /></mesh>
      <Puffs position={[0, 0.7, 0]} size={0.3} opacity={0.15} />
      {/* Washing on the line. */}
      {[-3, 3.2].map(x => <mesh key={x} position={[x, 0.95, -1.5]} castShadow><cylinderGeometry args={[0.045, 0.055, 1.9, 8]} /><meshStandardMaterial color="#6b4a2e" /></mesh>)}
      <mesh position={[0.1, 1.76, -1.5]} rotation={[0, 0, P / 2]}><cylinderGeometry args={[0.012, 0.012, 6.2, 5]} /><meshStandardMaterial color="#e9e4d8" /></mesh>
      {([[-2.1, '#c9347a', 0.8], [-1.05, '#f4f1e8', 0.55], [-0.1, '#2f7fa8', 0.9], [1, '#e3b04b', 0.6], [2, '#2f7d57', 0.75]] as const).map(([x, c, h]) => <mesh key={x} position={[x, 1.75 - h / 2, -1.5]} rotation={[0.03, 0, 0]} castShadow><boxGeometry args={[0.72, h, 0.02]} /><meshStandardMaterial color={c} roughness={0.95} /></mesh>)}
      <Routine variant="female-e" tone={1} head={MAMA} steps={mama} pace={0.9}><NameTag name="Mama" role="Family" /></Routine>
      <Routine variant="male-c" tone={0} steps={sunday} from={1}><NameTag name="Sunday" role="Family" /></Routine>
      <group><Sitter variant="female-a" tone={2} at={[1.1, 0.7]} face={-2.2} size={0.86} /><group position={[1.1, 0.1, 0.7]}><NameTag name="Ene" role="Family" y={1.6} /></group></group>
    </group>
  </>);
}
const MAMA = hatFor({ hat: 'scarf', hatColor: '#2f7fa8' });

const tour: Step[] = [{ to: [-5.8, -3.2], face: 1.2, do: 'write', for: 7, tool: 'clipboard' }, { to: [-5.6, 0.6], face: 1.5, do: 'point', for: 4 }, { to: [-5.4, 3.6], face: 1.7, do: 'hips', for: 5 }, { to: [-5.8, -6], face: 2.4, do: 'emote-yes', for: 5 }];
/** Investors take turns to visit: each comes by for two days out of every six. */
export function VisitingInvestor() {
  const site = useGameStore(s => s.site), held = useGameStore(s => s.owner.investors), day = useGameStore(s => s.day);
  const now = held.find(h => day - h.sinceDay < 2) ?? (day % 6 < 2 ? held[Math.floor(day / 6) % held.length] : undefined), who = INVESTORS.find(i => i.id === now?.id);
  if (site || !who) return null;
  return <Routine key={who.id} variant={who.look.variant} tone={who.look.tone} head={hatFor(who.look)} steps={tour} pace={1.1}><NameTag name={who.name} role="Investor" /></Routine>;
}
