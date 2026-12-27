'use client';
import { useMemo } from 'react';
import { rivalStage } from '../../game/simulation';
import { createRng } from '../../game/rng';
import { useGameStore } from '../../stores/gameStore';
import { BlockBuilding, GableRoof } from './Buildings';
import Text from './Label';
import { RIVAL_HOUSE, RIVAL_SPOT } from './layout';
import { Model } from './models';
import { Scatter } from './Nature';
import { Routine } from './People';
import { hatFor } from './Accessories';
import { bumps, grain } from './textures';

type V3 = [number, number, number];
const Box = ({ at, size, color }: { at: V3; size: V3; color: string }) => <mesh position={at} castShadow receiveShadow><boxGeometry args={size} /><meshStandardMaterial color={color} map={grain(1, 0.3)} roughness={0.9} /></mesh>;
const Post = ({ at, h, color = '#7a5a3a', r = 0.05 }: { at: V3; h: number; color?: string; r?: number }) => <mesh position={[at[0], at[1] + h / 2, at[2]]} castShadow><cylinderGeometry args={[r, r, h, 8]} /><meshStandardMaterial color={color} roughness={0.85} /></mesh>;

/** Beds between his fence and his house: [first x, last x], back to front. */
const BED_X: [number, number] = [-8, 1.6], BED_Z = [-3, -2, -1, 0, 1];
const STRAW = hatFor({ hat: 'malafa' });

/** Kantiok Farms, across the north road. What stands on it follows what it is worth. */
export default function RivalFarm() {
  const stage = useGameStore(s => rivalStage(s.village.rival.worth)), ahead = useGameStore(s => s.village.rival.ahead), deal = useGameStore(s => s.village.rival.deal), mine = useGameStore(s => s.profile.farmName);
  const rows = Math.min(BED_Z.length, 2 + stage), far = Math.min(BED_X[1], BED_X[0] + 5.4 + stage * 1.6), length = far - BED_X[0];
  const crop = useMemo(() => {
    const rng = createRng(4711), items: { pos: V3; rot: number; scale: V3 }[] = [];
    for (let r = 0; r < rows; r++) for (let x = BED_X[0] + 0.3; x < far; x += 0.46) items.push({ pos: [x + rng.range(-0.06, 0.06), 0.22, BED_Z[BED_Z.length - 1 - r] + rng.range(-0.07, 0.07)], rot: rng.range(0, 6.3), scale: [rng.range(1.5, 1.9), rng.range(2.6, 3.4), rng.range(1.5, 1.9)] });
    return items;
  }, [rows, far]);
  const line = deal === 'bought' ? `Part of ${mine}` : deal === 'partner' ? `Partners with ${mine}` : ahead ? 'The biggest farm in Kafanchan' : 'Best farm in Kafanchan, ask anyone';
  const house: V3 = [RIVAL_HOUSE[0] - RIVAL_SPOT[0], 0, RIVAL_HOUSE[1] - RIVAL_SPOT[1]], wide = stage >= 3 ? 4.4 : stage >= 1 ? 4 : 3.4;
  return (
    <group position={[RIVAL_SPOT[0], 0, RIVAL_SPOT[1]]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.2, 0.03, -0.4]} receiveShadow><planeGeometry args={[17.4, 6.6]} /><meshStandardMaterial color="#94623a" map={grain(5, 0.45)} normalMap={bumps(6, 3, 1.5)} roughness={1} /></mesh>
      {Array.from({ length: rows }, (_, r) => <mesh key={r} position={[BED_X[0] + length / 2, 0.08, BED_Z[BED_Z.length - 1 - r]]} scale={[1, 0.36, 1]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow><capsuleGeometry args={[0.34, length, 4, 10]} /><meshStandardMaterial color="#6d4327" map={grain(3, 0.6)} normalMap={bumps(4, 1, 2)} roughness={1} /></mesh>)}
      <Scatter model="grass" items={crop} flex={2} tint="#b7d774" />

      <group position={house}><BlockBuilding w={wide} d={2.8} h={stage >= 4 ? 5.2 : stage >= 2 ? 4.4 : 2.4} wall={stage >= 2 ? '#e9dcc0' : '#c99a6b'} band="#8b2f2f" roof={stage >= 1 ? '#9a3535' : undefined} /></group>
      {/* A store, then a tractor, then a water tower: each bought to be seen from the road. */}
      {stage >= 1 && <group position={[2.6, 0, -2.6]}><Box at={[0, 0.8, 0]} size={[2, 1.6, 1.8]} color="#b8a07a" /><GableRoof w={2} d={1.8} y={1.6} roof="#9a3535" /><mesh position={[0, 0.7, 0.92]}><planeGeometry args={[1, 1.4]} /><meshStandardMaterial color="#5b3a22" /></mesh></group>}
      {stage >= 2 && <Model model="tractor" position={[2.9, 0, 0.6]} rotation={[0, 0.5, 0]} scale={1.15} tint="#e0b0a8" />}
      {stage >= 3 && <Model model="waterTower" position={[8, 0, 2]} scale={1.7} />}
      {[0, 1, 2].slice(0, stage + 1).map(i => <Model key={i} model="sack" position={[4 + i * 0.42, 0, 1.4 + (i % 2) * 0.3]} rotation={[0, i, 0]} scale={2.4} />)}

      {/* The very expensive fence. */}
      {Array.from({ length: 11 }, (_, i) => -8.6 + i * 1.72).filter(x => Math.abs(x + 5.4) > 1.2).map(x => <Post key={x} at={[x, 0, 3.1]} h={0.85} color="#f1ede2" />)}
      {[0.42, 0.72].flatMap(y => [[-7.7, 1.9], [2.2, 12.9]].map(([x, w]) => <Box key={`${x}${y}`} at={[x, y, 3.1]} size={[w, 0.07, 0.05]} color="#f7f3ea" />))}

      {/* His signboard, facing the road and everyone on it. */}
      <group position={[-1.8, 0, 2.7]}>
        {[-1.7, 1.7].map(x => <Post key={x} at={[x, 0, 0]} h={2.7} r={0.07} color="#3c3f45" />)}
        <mesh position={[0, 2.15, 0]} castShadow><boxGeometry args={[4, 1.15, 0.1]} /><meshStandardMaterial color="#8b2f2f" roughness={0.6} /></mesh>
        <mesh position={[0, 2.15, 0.055]}><planeGeometry args={[3.86, 1.01]} /><meshStandardMaterial color="#a63a36" roughness={0.6} /></mesh>
        <Text position={[0, 2.33, 0.07]} fontSize={0.4} color="#fff4d6">Kantiok Farms</Text>
        <Text position={[0, 1.92, 0.07]} fontSize={0.17} color="#ffd98a" maxWidth={3.6} textAlign="center">{line}</Text>
      </group>

      <Routine variant="male-b" tone={3} head={STRAW} pace={1} from={1} steps={[{ to: [-6, -1.5], face: 1.6, do: 'interact-right', for: 9, tool: 'hoe' }, { to: [-3.4, -1.5], face: 1.6, do: 'interact-right', for: 8, tool: 'hoe' }, { to: [-0.8, -0.5], face: 0.4, do: 'stretch', for: 4, tool: 'hoe' }]} />
      {stage >= 1 && <Routine variant="female-b" tone={1} pace={1.2} from={2} steps={[{ to: [-7, 0.5], face: 1.6, do: 'pick-up', for: 7 }, { to: [2.4, 1.6], do: 'walk', for: 0, load: 'ginger' }, { to: [4.2, 2.1], face: 3, do: 'pick-up', for: 5, load: 'ginger' }, { to: [-2.4, 1.7], face: 3.1, do: 'water', for: 6, tool: 'can' }]} />}
      {stage >= 2 && <Routine variant="male-d" tone={2} pace={1.2} steps={[{ to: [4.6, 1.8], face: 0.4, do: 'write', for: 8, tool: 'clipboard' }, { to: [1.6, 1.9], face: 3, do: 'point', for: 4, tool: 'clipboard' }]} />}
    </group>
  );
}
