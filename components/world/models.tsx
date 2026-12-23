'use client';
import { useGLTF } from '@react-three/drei';
import { createPortal, useFrame, type ThreeElements } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Color, Mesh, MeshStandardMaterial, Skeleton, SkinnedMesh, type Group, type Object3D } from 'three';
import { LOOKS, SKIN_TONES, applyPose, bodyGeometry, makeBones, paceOf, poseFor, type CharacterAnim } from './body';

// Kenney CC0 packs, see public/models/LICENSE.txt
export const MODELS = {
  truck: '/models/vehicles/truck.glb', pickup: '/models/vehicles/delivery-flat.glb', van: '/models/vehicles/van.glb', tractor: '/models/vehicles/tractor.glb',
  barrel: '/models/props/barrel.glb', box: '/models/props/box.glb', boxLarge: '/models/props/box-large.glb', bucket: '/models/props/bucket.glb',
  hoe: '/models/props/tool-hoe.glb', shovel: '/models/props/tool-shovel.glb', grinder: '/models/props/workbench-grind.glb',
  signpost: '/models/props/signpost.glb', planks: '/models/props/resource-planks.glb',
  waterTower: '/models/industrial/water-tower.glb', tank: '/models/industrial/detail-tank-large.glb',
  sack: '/models/food/bag.glb', sackFlat: '/models/food/bag-flat.glb',
  palm: '/models/nature/tree_palm.glb', palmTall: '/models/nature/tree_palmTall.glb', palmBend: '/models/nature/tree_palmBend.glb',
  tree: '/models/nature/tree_default.glb', oak: '/models/nature/tree_oak.glb', treeFat: '/models/nature/tree_fat.glb',
  bush: '/models/nature/plant_bush.glb', bushLarge: '/models/nature/plant_bushLarge.glb', grass: '/models/nature/grass_large.glb',
  fence: '/models/nature/fence_simple.glb', gate: '/models/nature/fence_gate.glb', rock: '/models/nature/rock_smallA.glb',
  logs: '/models/nature/log_stack.glb', bridge: '/models/nature/bridge_wood.glb',
  gingerYoung: '/models/nature/crops_bambooStageA.glb', gingerTall: '/models/nature/crops_bambooStageB.glb',
} as const;
export type ModelId = keyof typeof MODELS;

export { SKIN_TONES };
export type { CharacterAnim };
export const CHARACTER_VARIANTS = Object.keys(LOOKS);

type GroupProps = ThreeElements['group'];

/** The nature kit ships with minty leaves and pink rock. These are savannah colours, by material name. */
const NATURAL: Record<string, string> = { leafsGreen: '#5c8a32', grass: '#7d9c3f', dirt: '#94836f', woodBark: '#7d5a3c', wood: '#a9794c', woodDark: '#80583a', stone: '#a39d90' };
/** Safe to repeat: it sets the shared material to a fixed colour. */
export function naturalise<T extends MeshStandardMaterial>(m: T): T { if (NATURAL[m.name]) m.color.set(NATURAL[m.name]); return m; }

/** A static Kenney model. Each use gets its own clone so it can be placed independently. */
export function Model({ model, tint, ...props }: GroupProps & { model: ModelId; tint?: string }) {
  const { scene } = useGLTF(MODELS[model]);
  const object = useMemo(() => {
    const c = scene.clone(true);
    c.traverse(o => {
      if (!(o instanceof Mesh)) return;
      o.castShadow = true; o.receiveShadow = true;
      naturalise(o.material as MeshStandardMaterial);
      if (tint) { o.material = (o.material as MeshStandardMaterial).clone(); (o.material as MeshStandardMaterial).color.multiply(new Color(tint)); }
    });
    return c;
  }, [scene, tint]);
  return <group {...props}><primitive object={object} /></group>;
}

const bodyMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
/** Hats are drawn in a space where the head is 0.22 wide each side and the crown is at 0.38. */
const HAT_SCALE = 0.75, HAT_Y = 0.095;
let nextBeat = 0;

/** Where a closed fist sits below the elbow. */
const FIST: [number, number, number] = [0, -0.28, 0.01];
/**
 * A person. `head` is worn, `load` rides on top of the head, and `hold` / `holdL` sit in the right and left fist,
 * so all of them move with the animation.
 */
export function Character({ variant, tone = 0, anim = 'idle', head, load, hold, holdL, ...props }: GroupProps & { variant: string; tone?: number; anim?: CharacterAnim; head?: ReactNode; load?: ReactNode; hold?: ReactNode; holdL?: ReactNode }) {
  const geometry = useMemo(() => bodyGeometry(variant, tone, !!head), [variant, tone, head]);
  const { mesh, bones } = useMemo(() => {
    const rig = makeBones(), m = new SkinnedMesh(geometry, bodyMaterial);
    m.add(rig[0]); m.updateMatrixWorld(true); m.bind(new Skeleton(rig));
    m.castShadow = true; m.receiveShadow = true;
    return { mesh: m, bones: rig };
  }, [geometry]);
  useEffect(() => () => mesh.skeleton.dispose(), [mesh]);
  const beat = useMemo(() => (nextBeat += 1.7), []);
  useFrame(({ clock }, dt) => applyPose(bones, poseFor(anim, clock.elapsedTime, beat), 1 - Math.exp(-Math.min(dt, 0.1) * paceOf(anim))));
  return <group {...props}>
    <primitive object={mesh} />
    {head && createPortal(<group position={[0, HAT_Y, 0]} scale={HAT_SCALE}>{head}</group>, bones[2])}
    {load && createPortal(<group position={[0, 0.42, 0]}>{load}</group>, bones[2])}
    {hold && createPortal(<group position={FIST}>{hold}</group>, bones[6])}
    {holdL && createPortal(<group position={FIST}>{holdL}</group>, bones[4])}
  </group>;
}

/** A vehicle whose wheels turn and whose body rides on its springs. `speed` is read every frame, in units a second. */
export function RollingModel({ model, tint, scale = 1.4, speed, ...props }: Omit<GroupProps, 'scale'> & { model: ModelId; tint?: string; scale?: number; speed: () => number }) {
  const ref = useRef<Group>(null);
  const parts = useRef<{ wheels: Object3D[]; body: Object3D | null; y: number }>({ wheels: [], body: null, y: 0 });
  useEffect(() => {
    const p = { wheels: [] as Object3D[], body: null as Object3D | null, y: 0 };
    ref.current?.traverse(o => { if (o.name.startsWith('wheel')) p.wheels.push(o); else if (o.name === 'body') { p.body = o; p.y = o.position.y; } });
    parts.current = p;
  }, [model, tint]);
  const shake = useMemo(() => (nextBeat += 1.7), []);
  useFrame(({ clock }, dt) => {
    const v = speed(), p = parts.current, t = clock.elapsedTime + shake, going = Math.min(1, Math.abs(v) / 3);
    for (const w of p.wheels) w.rotation.x += (v * Math.min(dt, 0.1)) / (0.3 * scale);
    if (!p.body) return;
    // Rutted roads rock it along; at rest the engine idles.
    p.body.position.y = p.y + Math.abs(Math.sin(t * 7.3)) * 0.018 * going + Math.sin(t * 46) * 0.0022;
    p.body.rotation.set(Math.sin(t * 5.1) * 0.012 * going, 0, Math.sin(t * 3.7) * 0.016 * going);
  });
  return <group {...props} ref={ref}><Model model={model} tint={tint} scale={scale} /></group>;
}

for (const url of Object.values(MODELS)) useGLTF.preload(url);
