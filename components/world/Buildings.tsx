'use client';
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, CanvasTexture, Color, Object3D, RepeatWrapping, SRGBColorSpace, Shape, type Group, type InstancedMesh, type Mesh, type MeshBasicMaterial, type MeshStandardMaterial } from 'three';
import { RACK_UPGRADE_KG, SAFE_MOISTURE, equipmentLevel, rackCapacity, compoundSite, plotsAt, storedKg, warehouseCapacity, type CompoundSiteId } from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import { BOREHOLE_POS, BUILDINGS, PLOT_SPACING, SIGNBOARD_POS, TANK_POS, plotPosition, ROADSIDE_RACKS } from './layout';
import { officeSize, shedLevel, shedSize, sizeAt, tankSize, warehouseSize } from './growth';
import Text from './Label';
import { lampGlow, night, windowGlow } from './glow';
import { hatFor } from './Accessories';
import { Model } from './models';
import { Routine, type Step } from './People';
import { bumps, emojiTexture, glowTexture, grain } from './textures';

function useCanvasTexture(draw: (ctx: CanvasRenderingContext2D, size: number) => void, repeat: [number, number]) {
  return useMemo(() => {
    const size = 128, canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    draw(canvas.getContext('2d')!, size);
    const tex = new CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = RepeatWrapping; tex.repeat.set(...repeat); tex.colorSpace = SRGBColorSpace;
    return tex;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** Corrugated zinc roofing with a few rust streaks: the roof of most farm buildings in Nigeria. */
function useZincTexture() {
  return useCanvasTexture((ctx, s) => {
    for (let x = 0; x < s; x++) { const v = 150 + 55 * Math.sin((x / s) * Math.PI * 16); ctx.fillStyle = `rgb(${v},${v + 4},${v + 8})`; ctx.fillRect(x, 0, 1, s); }
    ctx.globalAlpha = 0.18; ctx.fillStyle = '#8a4b24';
    for (let i = 0; i < 6; i++) ctx.fillRect((i * 37) % s, 0, 5 + (i % 3) * 3, s * (0.4 + (i % 4) * 0.15));
  }, [3, 1]);
}

export function GableRoof({ w, d, y, pitch = 0.42, roof }: { w: number; d: number; y: number; pitch?: number; roof?: string }) {
  const own = useZincTexture(), zinc = roof ? undefined : own;
  const slope = d / 2 / Math.cos(pitch) + 0.35, rise = (d / 2) * Math.tan(pitch);
  const gable = useMemo(() => { const s = new Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, rise); s.closePath(); return s; }, [d, rise]);
  return (
    <group position={[0, y, 0]}>
      {[1, -1].map(side => (
        <mesh key={side} position={[0, rise / 2 + 0.05, side * d / 4]} rotation={[side * pitch, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[w + 0.6, 0.06, slope]} />
          <meshStandardMaterial map={zinc} color={roof ?? '#ffffff'} metalness={0.45} roughness={0.42} normalMap={bumps(2, 2, 1)} />
        </mesh>
      ))}
      {/* Ridge cap and timber fascia boards finish the roof line. */}
      <mesh position={[0, rise + 0.13, 0]} castShadow><boxGeometry args={[w + 0.66, 0.05, 0.36]} /><meshStandardMaterial color={roof ?? '#8d979c'} metalness={0.4} roughness={0.5} /></mesh>
      {[1, -1].map(side => <mesh key={side} position={[0, -0.09, side * (d / 2 + 0.3)]}><boxGeometry args={[w + 0.6, 0.13, 0.05]} /><meshStandardMaterial color="#6b4a30" /></mesh>)}
      {[1, -1].map(side => (
        <mesh key={side} position={[side * w / 2, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <shapeGeometry args={[gable]} /><meshStandardMaterial color="#e3d5b6" side={2} />
        </mesh>
      ))}
    </group>
  );
}

/** Height of one storey. */
export const FLOOR = 2.05;
/** Block house, plastered and painted with a darker dado band, burglar-proof windows that glow after dark, and a zinc roof. */
export function BlockBuilding({ w, d, h, wall, band, door = 'wood', roof, doors = [0], windows = [-w * 0.33, w * 0.33], flat }: { doors?: number[]; windows?: number[]; flat?: boolean; w: number; d: number; h: number; wall: string; band: string; door?: 'wood' | 'metal' | 'open'; roof?: string }) {
  // A taller wall gets another row of windows for every floor it has room for.
  const floors = Math.max(1, Math.floor((h + 0.6) / FLOOR));
  return (
    <group>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow><boxGeometry args={[w, h, d]} /><meshStandardMaterial color={wall} map={grain(2, 0.28)} normalMap={bumps(3, 2, 1.2)} roughness={0.95} /></mesh>
      <mesh position={[0, 0.45, 0]} receiveShadow><boxGeometry args={[w + 0.03, 0.9, d + 0.03]} /><meshStandardMaterial color={band} map={grain(2, 0.35)} roughness={0.95} /></mesh>
      {/* Corner pilasters and a concrete step. */}
      {[-1, 1].flatMap(a => [-1, 1].map(b => <mesh key={`${a}${b}`} position={[a * w / 2, h / 2, b * d / 2]} castShadow><boxGeometry args={[0.2, h, 0.2]} /><meshStandardMaterial color={wall} roughness={0.95} /></mesh>))}
      <mesh position={[0, 0.06, d / 2 + 0.6]} receiveShadow><boxGeometry args={[w + 0.4, 0.12, 1.2]} /><meshStandardMaterial color="#a39c8f" map={grain(2, 0.4)} normalMap={bumps(3, 1, 1.5)} /></mesh>
      {door === 'open'
        ? doors.map(x => <mesh key={x} position={[x, 1.1, d / 2 + 0.02]}><planeGeometry args={[2.2, 2.2]} /><meshStandardMaterial color="#231d17" /></mesh>)
        : <>
          <mesh position={[0, 1.03, d / 2 + 0.02]}><boxGeometry args={[1.1, 2.12, 0.05]} /><meshStandardMaterial color="#f3ead6" /></mesh>
          <mesh position={[0, 1, d / 2 + 0.05]}><boxGeometry args={[0.9, 2, 0.06]} /><meshStandardMaterial color={door === 'metal' ? '#3e5d73' : '#6b4226'} map={grain(1, 0.3)} /></mesh>
          <mesh position={[0.33, 1, d / 2 + 0.1]}><sphereGeometry args={[0.04, 8, 8]} /><meshStandardMaterial color="#d9b44a" metalness={0.8} roughness={0.3} /></mesh>
        </>}
      {Array.from({ length: floors }, (_, f) => windows.map(at => (
        <group key={`${f},${at}`} position={[at, 1.45 + f * FLOOR, d / 2 + 0.03]}>
          <mesh><boxGeometry args={[1.02, 0.92, 0.03]} /><meshStandardMaterial color="#f3ead6" /></mesh>
          <mesh material={windowGlow} position={[0, 0, 0.01]}><boxGeometry args={[0.88, 0.78, 0.04]} /></mesh>
          {[-0.3, -0.1, 0.1, 0.3].map(x => <mesh key={x} position={[x, 0, 0.05]}><boxGeometry args={[0.03, 0.8, 0.03]} /><meshStandardMaterial color="#555" metalness={0.6} /></mesh>)}
          <mesh position={[0, 0.58, 0.16]} rotation={[0.5, 0, 0]} castShadow><boxGeometry args={[1.15, 0.04, 0.4]} /><meshStandardMaterial color={band} /></mesh>
        </group>
      )))}
      {Array.from({ length: floors - 1 }, (_, f) => <mesh key={f} position={[0, 0.42 + (f + 1) * FLOOR, 0]}><boxGeometry args={[w + 0.12, 0.1, d + 0.12]} /><meshStandardMaterial color={band} /></mesh>)}
      {flat ? <mesh position={[0, h + 0.12, 0]} castShadow><boxGeometry args={[w + 0.4, 0.34, d + 0.4]} /><meshStandardMaterial color={roof ?? band} map={grain(2, 0.2)} /></mesh> : <GableRoof w={w} d={d} y={h} roof={roof} />}
    </group>
  );
}

/** A lamp post that comes on by itself at dusk. */
export function LampPost(props: { position: [number, number, number]; rotation?: [number, number, number] }) {
  return (
    <group {...props}>
      <mesh position={[0, 1.5, 0]} castShadow><cylinderGeometry args={[0.05, 0.07, 3, 8]} /><meshStandardMaterial color="#39443f" metalness={0.5} roughness={0.5} /></mesh>
      <mesh position={[0, 3.12, 0]} rotation={[-0.35, 0, 0]}><boxGeometry args={[0.7, 0.04, 0.45]} /><meshStandardMaterial color="#1c2f5a" metalness={0.7} roughness={0.25} /></mesh>
      <mesh position={[0, 2.85, 0.3]} material={lampGlow}><boxGeometry args={[0.26, 0.08, 0.4]} /></mesh>
      <Halo position={[0, 2.8, 0.3]} />
    </group>
  );
}

/** A soft pool of light on the ground plus a halo: cheap stand-ins for a real light, so any number can be on at once. */
export function Halo({ position, size = 5 }: { position: [number, number, number]; size?: number }) {
  const pool = useRef<MeshBasicMaterial>(null);
  useFrame(() => { if (pool.current) { pool.current.opacity = night.value * 0.5; pool.current.visible = night.value > 0.05; } });
  return <mesh position={[position[0], -0 + 0.07, position[2]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={12}><planeGeometry args={[size, size]} /><meshBasicMaterial ref={pool} map={glowTexture()} color="#ffcf8a" transparent opacity={0} depthWrite={false} blending={AdditiveBlending} /></mesh>;
}

export function Farmhouse() {
  const b = BUILDINGS.office, size = officeSize(useGameStore(s => equipmentLevel(s, 'exportOffice')));
  return (
    <group position={[b.pos[0], 0, b.pos[2]]}>
      <group position={[size.dx, 0, size.dz]}><BlockBuilding w={size.w} d={size.d} h={size.h} wall="#ead9b4" band="#a0563a" /></group>
      {/* Hung out past the eave, where the camera can see it over the roof edge. */}
      <group position={[0, 2.5, b.size[1] / 2 + 0.62]} rotation={[-0.3, 0, 0]}>
        <mesh castShadow><boxGeometry args={[2.3, 0.42, 0.06]} /><meshStandardMaterial color="#5a3a22" roughness={0.85} /></mesh>
        <Text position={[0, 0, 0.04]} fontSize={0.26} color="#fff1cf" anchorX="center">FARM OFFICE</Text>
      </group>
      <Model model="barrel" position={[2.1, 0, b.size[1] / 2 + 0.5]} scale={2.6} />
      <Model model="bucket" position={[1.6, 0, b.size[1] / 2 + 0.6]} scale={2.6} />
      <Okada position={[-2.3, 0, b.size[1] / 2 + 1.2]} rotation={[0, 0.4, 0]} />
      <ExportOfficeSign />
    </group>
  );
}

/** Once the export office opens, a painted board goes up over the farmhouse door. */
function ExportOfficeSign() {
  const level = useGameStore(s => equipmentLevel(s, 'exportOffice')), open = level > 0;
  const brand = useGameStore(s => s.profile.exportBrand);
  if (!open) return null;
  const d = BUILDINGS.office.size[1];
  return (
    <group position={[0, 3.1, d / 2 + 0.12]} scale={officeSize(level).h > 3.5 ? 0.7 : 1}>
      <mesh><boxGeometry args={[3.6, 0.55, 0.06]} /><meshStandardMaterial color="#123a5a" /></mesh>
      <Text position={[0, 0.07, 0.04]} fontSize={0.17} color="#ffd25a" anchorX="center">EXPORT OFFICE</Text>
      <Text position={[0, -0.14, 0.04]} fontSize={0.11} color="#e6eef5" anchorX="center">{brand}</Text>
    </group>
  );
}

/** Equipment the player has bought, parked where they can see it. */
export function Equipment() {
  const solar = useGameStore(s => equipmentLevel(s, 'solarPump')), digger = useGameStore(s => equipmentLevel(s, 'digger'));
  return (
    <group>
      {solar > 0 && <group position={[BOREHOLE_POS[0] + 0.4 - (sizeAt(solar, 1.5) - 1) * 1.6, 0, BOREHOLE_POS[2] + 2.2]} scale={[sizeAt(solar, 1.5), sizeAt(solar), sizeAt(solar, 1.5)]}>
        {[-0.9, 0.9].map(x => (
          <group key={x} position={[x, 0, 0]}>
            <mesh position={[0, 0.45, 0]}><cylinderGeometry args={[0.04, 0.04, 0.9, 6]} /><meshStandardMaterial color="#777" metalness={0.6} /></mesh>
            <mesh position={[0, 0.95, 0]} rotation={[-0.6, 0, 0]} castShadow><boxGeometry args={[1.6, 0.05, 1]} /><meshStandardMaterial color="#1c2f5a" metalness={0.7} roughness={0.25} /></mesh>
          </group>
        ))}
      </group>}
      {digger > 0 && <group position={[8.2, 0, -9.6]} rotation={[0, -0.6, 0]} scale={[sizeAt(digger, 1.4), sizeAt(digger), sizeAt(digger, 1.4)]}>
        <mesh position={[0, 0.35, 0]} castShadow><boxGeometry args={[1.6, 0.25, 0.9]} /><meshStandardMaterial color="#c9761e" /></mesh>
        {[-0.5, 0, 0.5].map(x => <mesh key={x} position={[x, 0.12, 0.5]} rotation={[0.6, 0, 0]}><boxGeometry args={[0.08, 0.4, 0.08]} /><meshStandardMaterial color="#555" metalness={0.6} /></mesh>)}
        <Text position={[0, 0.9, 0]} fontSize={0.16} color="#fff6dc" outlineWidth={0.015} outlineColor="#1a120b">GINGER DIGGER</Text>
      </group>}
    </group>
  );
}

/**
 * A bought compound: no office or shed, just a caretaker's hut, a water drum and the gate sign.
 * The harvest is trucked back to the main warehouse.
 */
const CARETAKER_HAT = hatFor({ hat: 'malafa' });
const CARETAKER: Step[] = [
  { to: [1.2, 2.6], face: 0.3, do: 'sweep', for: 8, tool: 'broom' }, { to: [3.4, 2.4], face: -1.2, do: 'pick-up', for: 4 },
  { to: [3.2, 5.6], face: 0.2, do: 'water', for: 6, tool: 'can' }, { to: [-1.4, 4.6], face: -0.4, do: 'hips', for: 4 }, { to: [-1.6, 2.4], face: -1.4, do: 'hammer', for: 6, tool: 'hammer' },
];
export function Outpost({ site }: { site: CompoundSiteId }) {
  const c = compoundSite(site);
  const b = BUILDINGS.office;
  const tractor = useGameStore(s => !!s.upgrades.tractor);
  return (
    <group>
      <group position={[b.pos[0], 0, b.pos[2]]}>
        <BlockBuilding w={4} d={3.4} h={2.5} wall="#e2cfa6" band="#6b7d3a" />
        <Text position={[0, 2.2, 1.75]} fontSize={0.22} color="#3a2416" anchorX="center">CARETAKER</Text>
        <Model model="barrel" position={[2.4, 0, 1.6]} scale={2.6} />
        <Model model="sack" position={[-2.4, 0, 1.4]} scale={1.6} />
        <Model model="sack" position={[-2.1, 0, 1.9]} scale={1.5} />
        <Routine variant="male-b" tone={4} head={CARETAKER_HAT} steps={CARETAKER} />
      </group>
      <group position={[SIGNBOARD_POS[0], 0, SIGNBOARD_POS[2]]} rotation={[0, Math.PI * 0.45, 0]}>
        <mesh position={[0, 0.9, 0]}><cylinderGeometry args={[0.07, 0.08, 1.8, 8]} /><meshStandardMaterial color="#5c432d" /></mesh>
        <mesh position={[0, 1.45, 0]}><boxGeometry args={[2.4, 0.85, 0.1]} /><meshStandardMaterial color="#2d1e13" /></mesh>
        <Text position={[0, 1.6, 0.06]} fontSize={0.18} color="#ffd25a" anchorX="center">{c.name}</Text>
        <Text position={[0, 1.34, 0.06]} fontSize={0.12} color="#e5dfcf" anchorX="center">{`${c.place} · Ginger compound`}</Text>
      </group>
      <group position={[TANK_POS[0], 0, TANK_POS[2]]}><Model model="tank" scale={1.6} /></group>
      {tractor && <Model model="tractor" position={[11.5, 0, -12]} rotation={[0, -Math.PI / 2, 0]} scale={1.5} />}
    </group>
  );
}

export function Warehouse() {
  const b = BUILDINGS.warehouse, level = useGameStore(s => s.upgrades.warehouseLevel), size = warehouseSize(level);
  // The first door stays where it always was; a longer store gets more of them along the front.
  const left = -size.w / 2, doors = [0, 1, 2].map(i => left + 3 + i * 4.2).filter(x => x < size.w / 2 - 1.4), windows = [left + 1, ...doors.map(x => x + 2.1)].filter(x => x < size.w / 2 - 0.6);
  const batches = useGameStore(s => s.batches);
  const stock = useGameStore(s => s.stock);
  const totalKg = useGameStore(s => storedKg(s));
  const capacity = useGameStore(s => warehouseCapacity(s));
  const over = totalKg > capacity;
  const nearFull = !over && totalKg >= capacity * 0.85;

  // Sacks pile up: brown jute for fresh, beige for dried, white for sealed export bags,
  // golden flat for powder, green-tan for soybean, drums for oils.
  const sacks = batches.flatMap(x => Array.from({ length: Math.ceil(x.kg / (x.product === 'fresh' ? 100 : 50)) }, () => x)).slice(0, 60)
    .map(x => ({
      flat: x.product === 'powder' || x.product === 'soyFlour',
      drum: x.product === 'gingerOil' ? '#c98a1b' : x.product === 'soyOil' ? '#2f6b3c' : null,
      tint: x.product === 'fresh'
        ? '#b58a5a'
        : x.product === 'powder'
        ? '#f0cd73'
        : x.product === 'soybean'
        ? '#7ba05b'
        : x.product === 'soyFlour'
        ? '#efe3c0'
        : x.product === 'soyCake'
        ? '#8a6a3c'
        : x.packaging === 'sealed'
        ? '#f6f6f2'
        : '#d9c39a',
    }));

  const fertSacks = Math.min(6, stock?.fertilizer ?? 0);
  const compostSacks = Math.min(6, stock?.compost ?? 0);

  return (
    <group position={[b.pos[0], 0, b.pos[2]]}>
      <group position={[size.dx, 0, size.dz]}><BlockBuilding w={size.w} d={size.d} h={size.h} wall="#d8d3c6" band="#3f6e8c" door="open" doors={doors} windows={windows} /></group>
      <Text position={[0, 2.75, b.size[1] / 2 + 0.05]} fontSize={0.3} color="#22313b">{level > 1 ? `STORE ${level}` : 'STORE'}</Text>
      {sacks.map((sack, i) => {
        const layer = Math.floor(i / 20); // piles grow taller as stock grows
        const idx = i % 20;
        const row = Math.floor(idx / 5);
        const col = idx % 5;
        const y = layer * 0.35;
        const at: [number, number, number] = [-2.4 + col * 0.58, y, b.size[1] / 2 + 0.5 + row * 0.55];
        if (sack.drum) return (
          <group key={`sack-${i}`} position={at}>
            <mesh position={[0, 0.26, 0]} castShadow><cylinderGeometry args={[0.2, 0.2, 0.52, 14]} /><meshStandardMaterial color={sack.drum} metalness={0.45} roughness={0.4} /></mesh>
            {[0.1, 0.42].map(h => <mesh key={h} position={[0, h, 0]}><cylinderGeometry args={[0.212, 0.212, 0.03, 14]} /><meshStandardMaterial color="#3a3a38" metalness={0.6} roughness={0.4} /></mesh>)}
          </group>
        );
        return (
          <Model
            key={`sack-${i}`}
            model={sack.flat ? 'box' : 'sack'}
            tint={sack.tint}
            scale={sack.flat ? 2.2 : 1.55}
            position={at}
            rotation={[0, (i * 1.7) % 0.6, 0]}
          />
        );
      })}
      {/* Input inventory stacks placed by the warehouse wall */}
      {Array.from({ length: fertSacks }, (_, i) => (
        <Model key={`fert-${i}`} model="sack" tint="#3a6ea5" scale={1.4} position={[2.4, i * 0.28, b.size[1] / 2 + 0.6]} rotation={[0, 0.4, 0]} />
      ))}
      {Array.from({ length: compostSacks }, (_, i) => (
        <Model key={`comp-${i}`} model="sack" tint="#4a3728" scale={1.4} position={[3.1, i * 0.28, b.size[1] / 2 + 0.6]} rotation={[0, -0.3, 0]} />
      ))}
      {over && <Text position={[0, size.h + 0.6, b.size[1] / 2]} fontSize={0.28} color="#e65100">OVER CAPACITY</Text>}
      {nearFull && <Text position={[0, size.h + 0.6, b.size[1] / 2]} fontSize={0.24} color="#f59e0b">STORE AT CAPACITY</Text>}
      <group position={[size.w - 6, 0, 0]}><Model model="boxLarge" position={[3.3, 0, 1]} scale={3} /><Model model="box" position={[3.4, 0.75, 1]} scale={3} /></group>
    </group>
  );
}

const SLICES = 30;
/**
 * Ginger slices on a rack. Fresh ones are plump pale-yellow discs; as moisture falls they shrink,
 * darken and curl, and under 10% they have shrivelled into the dark curled "fingers" of dried ginger.
 */
function RackSlices({ moisture, quality }: { moisture: number; quality: number }) {
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const shrivel = Math.max(0, Math.min(1, (72 - moisture) / 62)), o = new Object3D(), c = new Color();
    const dull = (100 - quality) * 0.0015;
    for (let i = 0; i < SLICES; i++) {
      const col = i % 5, row = Math.floor(i / 5), jitter = Math.sin(i * 12.9) * 0.5 + 0.5, jit2 = Math.cos(i * 7.7) * 0.5 + 0.5;
      const w = 0.2 - shrivel * 0.13, d = 0.16 + shrivel * 0.1, h = 0.025 + shrivel * 0.035 + jitter * shrivel * 0.02;
      o.position.set(-0.46 + col * 0.23 + (jit2 - 0.5) * 0.05, 0.86 + h / 2, -0.78 + row * 0.31 + (jitter - 0.5) * 0.06);
      o.rotation.set((jit2 - 0.5) * shrivel * 0.9, jitter * Math.PI, (jitter - 0.5) * shrivel * 1.2);
      o.scale.set(w, h, d);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      c.setHSL((48 - shrivel * 20) / 360, 0.72 - shrivel * 0.22 - dull, 0.8 - shrivel * 0.46 - jit2 * 0.04);
      m.setColorAt(i, c);
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [moisture, quality]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, SLICES]} castShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial roughness={moisture > 55 ? 0.35 : 0.95} />
    </instancedMesh>
  );
}

/** Bought racks stack up as extra shelves, as far as a person can reach. */
function DryingRack({ x, job, shelves }: { x: number; shelves: number; job?: { moisture: number; covered: boolean; quality: number } }) {
  const isExportReady = job && job.moisture <= SAFE_MOISTURE && job.quality >= 75;
  return (
    <group position={[x, 0, 0]}>
      {[[-0.6, -0.9], [0.6, -0.9], [-0.6, 0.9], [0.6, 0.9]].map(([lx, lz]) => <mesh key={`${lx}${lz}`} position={[lx, 0.4, lz]}><boxGeometry args={[0.06, 0.8, 0.06]} /><meshStandardMaterial color="#6b4c2e" /></mesh>)}
      <mesh position={[0, 0.82, 0]} receiveShadow><boxGeometry args={[1.35, 0.04, 2]} /><meshStandardMaterial color="#77736a" wireframe /></mesh>
      {Array.from({ length: shelves }, (_, i) => <group key={i} position={[0, 0.82 + (i + 1) * 0.42, 0]}>
        {[[-0.62, -0.95], [0.62, -0.95], [-0.62, 0.95], [0.62, 0.95]].map(([lx, lz]) => <mesh key={`${lx}${lz}`} position={[lx, -0.21, lz]}><boxGeometry args={[0.05, 0.42, 0.05]} /><meshStandardMaterial color="#6b4c2e" /></mesh>)}
        <mesh castShadow><boxGeometry args={[1.35, 0.04, 2]} /><meshStandardMaterial color={job ? '#d9b873' : '#a08b64'} roughness={0.95} /></mesh>
      </group>)}
      {job && <RackSlices moisture={job.moisture} quality={job.quality} />}
      {/* Export ready stamp indicator on rack when safe moisture <= 12% and quality >= 75 */}
      {isExportReady && !job?.covered && (
        <group position={[0, 0.88, 0.88]}>
          <mesh><boxGeometry args={[0.65, 0.02, 0.15]} /><meshStandardMaterial color="#2d6a4f" /></mesh>
          <Text position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.08} color="#e8f5e9">EXPORT SAFE</Text>
        </group>
      )}
      {/* Realistic blue tarpaulin cover with draped ridge */}
      {job?.covered && (
        <group position={[0, 1.05 + shelves * 0.42, 0]}>
          <mesh><boxGeometry args={[1.45, 0.4, 2.1]} /><meshStandardMaterial color="#1f538d" roughness={0.5} /></mesh>
          <mesh position={[0, 0.22, 0]}><boxGeometry args={[1.4, 0.05, 2.05]} /><meshStandardMaterial color="#163e6b" roughness={0.6} /></mesh>
        </group>
      )}
    </group>
  );
}

/** Extra racks in the open, where the whole yard can see them. They fill once the shed is full. */
function RoadsideRacks() {
  const racks = useGameStore(s => s.upgrades.rackLevel ?? 0), jobs = useGameStore(s => s.dryingJobs);
  const inShed = useGameStore(s => rackCapacity(s) - racks * RACK_UPGRADE_KG), load = jobs.reduce((t, j) => t + j.freshKg, 0);
  return <>{ROADSIDE_RACKS.slice(0, racks).map(([x, z], i) => <group key={z} position={[x, 0, z]}><DryingRack x={0} shelves={0} job={load > inShed + i * RACK_UPGRADE_KG ? jobs[i % jobs.length] : undefined} /></group>)}</>;
}

const plate = (name: string, level: number) => (level > 1 ? `${name} ${level}` : name);
export function ProcessingShed() {
  const b = BUILDINGS.shed;
  const jobs = useGameStore(s => s.dryingJobs);
  const mill = useGameStore(s => s.upgrades.mill), solar = useGameStore(s => s.upgrades.solarDryer);
  const racks = useGameStore(s => s.upgrades.rackLevel ?? 0), millLevel = useGameStore(s => equipmentLevel(s, 'mill')), pressLevel = useGameStore(s => equipmentLevel(s, 'oilPress')), stillLevel = useGameStore(s => equipmentLevel(s, 'still'));
  const press = useGameStore(s => s.upgrades.oilPress), still = useGameStore(s => s.upgrades.still);
  const fx = useGameStore(s => s.fx);
  const zinc = useZincTexture();
  const staffed = useGameStore(s => (s.automation.processingWorkers ?? 0) > 0 && s.workers > 0), fans = useRef<Group>(null);
  const screw = useRef<Group>(null), steam = useRef<Group>(null), pulley = useRef<Mesh>(null), dust = useRef<Mesh>(null);
  useFrame(({ clock }, dt) => {
    const grinding = fx?.kind === 'grind' && performance.now() - fx.at < 4000;
    const busy = (kind: string) => fx?.kind === kind && performance.now() - fx.at < 4000;
    // With hands on the factory floor the machines keep turning all day; a run you start yourself goes flat out.
    if (screw.current) screw.current.rotation.y += dt * (busy('press') ? 5 : staffed ? 1.4 : 0);
    fans.current?.children.forEach((f, i) => { f.rotation.y += dt * (staffed ? 7 : 1.6) * (i ? 0.8 : 1); });
    // The still breathes gently all day and puffs hard during a run.
    steam.current?.children.forEach((puff, i) => {
      const k = (clock.elapsedTime * (busy('distil') ? 1.1 : staffed ? 0.55 : 0.3) + i / 3) % 1;
      puff.position.y = k * 1.3; puff.scale.setScalar((busy('distil') ? 0.5 : 0.25) + k * 0.9);
      ((puff as Mesh).material as MeshStandardMaterial).opacity = (1 - k) * 0.45;
    });
    if (pulley.current) pulley.current.rotation.x += dt * (grinding ? 30 : staffed ? 9 : 0);
    if (dust.current) { dust.current.visible = grinding; dust.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 20) * 0.15); }
  });
  const { w, d, h } = shedSize(useGameStore(shedLevel)), side = b.size[0] / 2;
  // Machines get taller with every level, and as wide as the yard beside the shed allows.
  const grown = (level: number): [number, number, number] => [sizeAt(level, 1.3), sizeAt(level), sizeAt(level, 1.3)];
  return (
    <><RoadsideRacks />
    <group position={[b.pos[0], 0, b.pos[2]]}>
      <mesh position={[0, 0.05, 0]} receiveShadow><boxGeometry args={[w, 0.1, d]} /><meshStandardMaterial color="#a9a398" /></mesh>
      {[-1, 0, 1].flatMap(i => [-1, 1].map(j => <mesh key={`${i}${j}`} position={[i * (w / 2 - 0.15), h / 2, j * (d / 2 - 0.15)]} castShadow><boxGeometry args={[0.14, h, 0.14]} /><meshStandardMaterial color="#5a4330" /></mesh>))}
      {solar ? <>
        {/* Solar tunnel conversion: clear polythene roof and walls trap the sun's heat and keep rain off. */}
        <mesh position={[0, h + 0.15, 0]} rotation={[0.12, 0, 0]}><boxGeometry args={[w + 0.6, 0.04, d + 0.8]} /><meshStandardMaterial color="#e8f4ff" transparent opacity={0.35} roughness={0.1} /></mesh>
        {[-1, 1].map(j => <mesh key={j} position={[0, h / 2 + 0.05, j * (d / 2 - 0.1)]}><boxGeometry args={[w, h, 0.03]} /><meshStandardMaterial color="#e8f4ff" transparent opacity={0.22} roughness={0.1} /></mesh>)}
      </> : <mesh position={[0, h + 0.15, 0]} rotation={[0.12, 0, 0]} castShadow receiveShadow><boxGeometry args={[w + 0.6, 0.06, d + 0.8]} /><meshStandardMaterial map={zinc} metalness={0.55} roughness={0.45} /></mesh>}
      {/* Wind-driven roof ventilators. */}
      <group ref={fans}>{[-1.4, 1.4].map(x => <group key={x} position={[x, h + 0.42, -0.4]}><mesh castShadow><sphereGeometry args={[0.24, 12, 8]} /><meshStandardMaterial color="#c9d0d4" metalness={0.8} roughness={0.3} flatShading /></mesh>{[0, 1, 2, 3].map(i => <mesh key={i} rotation={[0, i * Math.PI / 4, 0]}><boxGeometry args={[0.52, 0.28, 0.015]} /><meshStandardMaterial color="#9aa3a8" metalness={0.8} roughness={0.35} /></mesh>)}</group>)}</group>
      {[-1.6, 0, 1.6].map((x, i) => <DryingRack key={x} x={x} job={jobs[i]} shelves={Math.max(0, Math.min(3, Math.floor((racks - ROADSIDE_RACKS.length + 2 - i) / 3)))} />)}
      <Text position={[0, h - 0.25, d / 2 + 0.35]} fontSize={0.26} color="#f3ead2">{solar ? 'SOLAR DRYER' : 'PROCESSING'}</Text>
      {/* Hammer mill beside the shed, once bought: the belt pulley spins and dust flies while grinding. */}
      {mill && <group position={[side + 0.9, 0, 0.6]} scale={grown(millLevel)}>
        <mesh ref={dust} position={[0, 1.5, 0]} visible={false}><sphereGeometry args={[0.35, 10, 10]} /><meshStandardMaterial color="#e8cf8a" transparent opacity={0.45} /></mesh>
        <mesh position={[0, 0.5, 0]} castShadow><boxGeometry args={[0.8, 1, 0.7]} /><meshStandardMaterial color="#b23b2b" metalness={0.3} /></mesh>
        <mesh position={[0, 1.15, 0]}><cylinderGeometry args={[0.18, 0.3, 0.35, 8]} /><meshStandardMaterial color="#8d8d8d" metalness={0.6} /></mesh>
        <mesh ref={pulley} position={[0.45, 0.6, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.28, 0.28, 0.08, 12]} /><meshStandardMaterial color="#333" metalness={0.7} /></mesh>
        <Text position={[0, 1.6, 0.4]} fontSize={0.16} color="#fff">{plate('MILL', millLevel)}</Text>
      </group>}
      {/* Screw press for soybeans: hopper, turning wheel and an oil drum under the spout. */}
      {press && <group position={[side + 0.9, 0, -0.9]} scale={grown(pressLevel)}>
        <mesh position={[0, 0.4, 0]} castShadow><boxGeometry args={[0.9, 0.8, 0.6]} /><meshStandardMaterial color="#2f6b3c" metalness={0.35} roughness={0.5} /></mesh>
        <mesh position={[0, 1.2, 0]} castShadow><cylinderGeometry args={[0.06, 0.06, 0.9, 8]} /><meshStandardMaterial color="#9a9a9a" metalness={0.8} roughness={0.3} /></mesh>
        <group ref={screw} position={[0, 1.6, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.32, 0.035, 8, 20]} /><meshStandardMaterial color="#b23b2b" metalness={0.4} /></mesh>
          {[0, Math.PI / 2].map(r => <mesh key={r} rotation={[0, r, 0]}><boxGeometry args={[0.62, 0.04, 0.05]} /><meshStandardMaterial color="#b23b2b" metalness={0.4} /></mesh>)}
        </group>
        <mesh position={[0.65, 0.2, 0]} castShadow><cylinderGeometry args={[0.17, 0.17, 0.4, 12]} /><meshStandardMaterial color="#d8b23a" metalness={0.5} roughness={0.4} /></mesh>
        <Text position={[0, 2, 0]} fontSize={0.16} color="#fff">{plate('OIL PRESS', pressLevel)}</Text>
      </group>}
      {/* Copper pot still for ginger oil: boiler, swan neck and condenser. */}
      {still && <group position={[-side - 1.9, 0, -0.4]} scale={grown(stillLevel)}>
        <mesh position={[0, 0.2, 0]} castShadow><cylinderGeometry args={[0.5, 0.56, 0.4, 14]} /><meshStandardMaterial color="#8b4a35" roughness={0.95} /></mesh>
        <mesh position={[0, 0.8, 0]} castShadow><sphereGeometry args={[0.52, 20, 16]} /><meshStandardMaterial color="#c9733a" metalness={0.8} roughness={0.28} /></mesh>
        <mesh position={[0, 1.45, 0]} castShadow><cylinderGeometry args={[0.09, 0.2, 0.55, 12]} /><meshStandardMaterial color="#c9733a" metalness={0.8} roughness={0.28} /></mesh>
        <mesh position={[0.4, 1.55, 0.35]} rotation={[0, -Math.PI / 4, -1.1]}><cylinderGeometry args={[0.05, 0.06, 1.05, 10]} /><meshStandardMaterial color="#c9733a" metalness={0.8} roughness={0.28} /></mesh>
        <mesh position={[0.75, 0.6, 0.7]} castShadow><cylinderGeometry args={[0.24, 0.24, 1.2, 14]} /><meshStandardMaterial color="#8d9aa0" metalness={0.7} roughness={0.35} /></mesh>
        <group ref={steam} position={[0, 1.75, 0]}>{[0, 1, 2].map(i => <mesh key={i}><sphereGeometry args={[0.2, 8, 8]} /><meshStandardMaterial color="#ffffff" transparent opacity={0} depthWrite={false} /></mesh>)}</group>
        <Text position={[0, 2.35, 0]} fontSize={0.16} color="#fff">{plate('GINGER OIL', stillLevel)}</Text>
      </group>}
      <Model model="grinder" position={[-side - 0.7, 0, 1]} scale={3} />
      <Model model="barrel" position={[-side - 0.6, 0, -0.6]} scale={3} />
      <Model model="bucket" position={[-side - 1.1, 0, 0.1]} scale={3} />
    </group></>
  );
}

/** The drip lines of every row past the stream in one draw call. */
function DripRows({ rows, west }: { rows: number[][]; west: number }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return;
    const o = new Object3D();
    rows.forEach(([z, cols], i) => { const len = cols * PLOT_SPACING + 0.4; o.position.set(west + len / 2, 0.12, plotPosition(0, z)[2] + 0.85); o.rotation.set(0, 0, Math.PI / 2); o.scale.set(1, len, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere();
  }, [rows, west]);
  return <instancedMesh ref={ref} args={[undefined, undefined, rows.length]}><cylinderGeometry args={[0.03, 0.03, 1, 6]} /><meshStandardMaterial color="#1c1c1c" /></instancedMesh>;
}

/** Overhead tank on a stand, a diesel-pumped borehole, and (once bought) drip lines to every bed. */
export function WaterSystem() {
  const irrigation = useGameStore(s => s.upgrades.irrigation);
  const water = useGameStore(s => s.water), tank = tankSize(useGameStore(s => s.upgrades.tankLevel));
  const fx = useGameStore(s => s.fx);
  const jet = useRef<Mesh>(null), genset = useRef<Group>(null);
  useFrame(({ clock }) => {
    const pumping = fx?.kind === 'pump' && performance.now() - fx.at < 3500;
    if (jet.current) { jet.current.visible = pumping; jet.current.scale.y = 0.9 + Math.sin(clock.elapsedTime * 30) * 0.1; }
    if (genset.current) genset.current.position.y = Math.sin(clock.elapsedTime * 60) * (pumping ? 0.015 : 0.004);
  });
  const cols = useGameStore(s => 1 + Math.max(...plotsAt(s.plots).filter(p => p.z < 4).map(p => p.x)));
  // Beyond the stream, one line per row, as long as the row: "row:columns" for each.
  const south = useGameStore(s => { const rows = new Map<number, number>(); for (const p of s.plots) if (!p.compound && p.z >= 4) rows.set(p.z, Math.max(rows.get(p.z) ?? 0, p.x + 1)); return [...rows].map(r => r.join(':')).join(); });
  const rowZ = [0, 1, 2, 3].map(z => plotPosition(0, z)[2]);
  const fieldWest = plotPosition(0, 0)[0] - PLOT_SPACING / 2 - 0.2, fieldEast = plotPosition(cols - 1, 0)[0] + PLOT_SPACING / 2 + 0.2;
  return (
    <group>
      <group position={[TANK_POS[0], 0, TANK_POS[2]]}>
        <Model model="waterTower" scale={2.1 * tank} />
        <Text position={[0, 5.4 * tank, 0.95 * tank]} fontSize={0.22} color="#123">{`${(water / 1000).toFixed(1)}k L`}</Text>
      </group>
      <group position={[BOREHOLE_POS[0], 0, BOREHOLE_POS[2]]}>
        <mesh position={[0, 0.08, 0]} receiveShadow><boxGeometry args={[1.4, 0.16, 1.4]} /><meshStandardMaterial color="#9e998e" /></mesh>
        <mesh position={[0, 0.6, 0]}><cylinderGeometry args={[0.08, 0.08, 1, 8]} /><meshStandardMaterial color="#4b6a7a" metalness={0.5} /></mesh>
        <mesh position={[-0.6, 1.05, -0.5]} rotation={[0, Math.PI / 4, Math.PI / 2]}><cylinderGeometry args={[0.06, 0.06, 1.6, 8]} /><meshStandardMaterial color="#4b6a7a" metalness={0.5} /></mesh>
        <group ref={genset} position={[0.35, 0, 0.35]}>
          <mesh position={[0, 0.42, 0]} castShadow><boxGeometry args={[0.6, 0.5, 0.45]} /><meshStandardMaterial color="#d8a21c" /></mesh>
          <mesh position={[0, 0.72, 0]}><boxGeometry args={[0.5, 0.1, 0.35]} /><meshStandardMaterial color="#222" /></mesh>
        </group>
        <mesh ref={jet} position={[-1.2, 2.4, -1]} visible={false}><cylinderGeometry args={[0.06, 0.12, 2.6, 8]} /><meshStandardMaterial color="#9fd3f0" transparent opacity={0.7} /></mesh>
      </group>
      {irrigation && <group>
        <mesh position={[(TANK_POS[0] + fieldEast) / 2, 0.08, TANK_POS[2]]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.06, 0.06, TANK_POS[0] - fieldEast, 6]} /><meshStandardMaterial color="#1c1c1c" /></mesh>
        <mesh position={[fieldEast, 0.08, (rowZ[0] + rowZ[3]) / 2]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.06, 0.06, rowZ[3] - rowZ[0] + 1, 6]} /><meshStandardMaterial color="#1c1c1c" /></mesh>
        {rowZ.map(z => <mesh key={z} position={[(fieldWest + fieldEast) / 2, 0.12, z + 0.85]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.03, 0.03, fieldEast - fieldWest, 6]} /><meshStandardMaterial color="#1c1c1c" /></mesh>)}
        {south && <DripRows key={south} rows={south.split(',').map(r => r.split(':').map(Number))} west={fieldWest} />}
      </group>}
    </group>
  );
}

/** A Nigerian okada (motorcycle taxi), built from primitives since no CC0 pack ships one. */
export function Okada({ color = '#b51f1f', speed, ...props }: { position?: [number, number, number]; rotation?: [number, number, number]; color?: string; speed?: () => number }) {
  const wheels = useRef<Group>(null);
  useFrame((_, dt) => { if (speed) wheels.current?.children.forEach(w => { w.children[0].rotation.z -= (speed() * Math.min(dt, 0.1)) / 0.31; }); });
  return (
    <group {...props}>
      <group ref={wheels}>{[-0.55, 0.55].map(z => <group key={z} position={[0, 0.3, z]} rotation={[0, Math.PI / 2, 0]}><group>
        <mesh castShadow><torusGeometry args={[0.25, 0.065, 10, 24]} /><meshStandardMaterial color="#161616" roughness={0.9} /></mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.07, 0.07, 0.12, 12]} /><meshStandardMaterial color="#b9bec2" metalness={0.8} roughness={0.3} /></mesh>
        {[0, 1, 2].map(i => <mesh key={i} rotation={[0, 0, i * Math.PI / 3]}><boxGeometry args={[0.46, 0.02, 0.02]} /><meshStandardMaterial color="#b9bec2" metalness={0.8} roughness={0.3} /></mesh>)}
      </group></group>)}</group>
      <mesh position={[0, 0.4, -0.02]} castShadow><boxGeometry args={[0.2, 0.24, 0.36]} /><meshStandardMaterial color="#5a5f63" metalness={0.7} roughness={0.4} /></mesh>
      <mesh position={[0, 0.68, 0.16]} scale={[0.75, 0.75, 1.35]} castShadow><sphereGeometry args={[0.2, 14, 10]} /><meshStandardMaterial color={color} metalness={0.45} roughness={0.25} /></mesh>
      <mesh position={[0, 0.7, -0.28]} castShadow><boxGeometry args={[0.24, 0.1, 0.62]} /><meshStandardMaterial color="#141414" roughness={0.6} /></mesh>
      <mesh position={[0, 0.58, -0.55]} rotation={[0.35, 0, 0]}><boxGeometry args={[0.2, 0.05, 0.4]} /><meshStandardMaterial color={color} metalness={0.45} roughness={0.25} /></mesh>
      <mesh position={[0.15, 0.3, -0.35]} rotation={[Math.PI / 2 - 0.1, 0, 0]}><cylinderGeometry args={[0.04, 0.05, 0.75, 10]} /><meshStandardMaterial color="#d0d4d6" metalness={0.9} roughness={0.2} /></mesh>
      <mesh position={[0, 0.95, 0.42]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.022, 0.022, 0.7, 6]} /><meshStandardMaterial color="#aaa" metalness={0.8} /></mesh>
      {[-0.07, 0.07].map(x => <mesh key={x} position={[x, 0.62, 0.5]} rotation={[-0.2, 0, 0]}><cylinderGeometry args={[0.022, 0.022, 0.68, 6]} /><meshStandardMaterial color="#c4c8ca" metalness={0.8} roughness={0.3} /></mesh>)}
      <mesh position={[0, 0.84, 0.53]} material={lampGlow}><sphereGeometry args={[0.09, 12, 10]} /></mesh>
    </group>
  );
}

/** Wooden signboard at the farm entrance displaying the customized farm name and emblem. */
export function FarmSignboard() {
  const profile = useGameStore(s => s.profile);
  const [x, y, z] = SIGNBOARD_POS;
  return (
    <group position={[x, y, z]} rotation={[0, Math.PI * 0.45, 0]}>
      <mesh position={[0, 0.9, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.08, 1.8, 8]} />
        <meshStandardMaterial color="#5c432d" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.2, 0.85, 0.1]} />
        <meshStandardMaterial color="#2d1e13" roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.45, 0.055]}>
        <boxGeometry args={[2.26, 0.91, 0.02]} />
        <meshStandardMaterial color="#8a5e3b" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.45, 0.06]}>
        <planeGeometry args={[2.1, 0.75]} />
        <meshStandardMaterial color="#1f160e" roughness={0.9} />
      </mesh>
      <mesh position={[-0.85, 1.6, 0.08]}><planeGeometry args={[0.3, 0.3]} /><meshBasicMaterial map={emojiTexture(profile.emblem)} transparent /></mesh>
      <Text position={[0.12, 1.6, 0.08]} maxWidth={1.6} fontSize={0.17} color="#ffd25a" outlineWidth={0.015} outlineColor="#140d06" anchorX="center" anchorY="middle">
        {profile.farmName}
      </Text>
      <Text position={[0, 1.34, 0.08]} fontSize={0.12} color="#e5dfcf" outlineWidth={0.01} outlineColor="#140d06" anchorX="center" anchorY="middle">
        Southern Kaduna · Ginger Farmland
      </Text>
    </group>
  );
}
