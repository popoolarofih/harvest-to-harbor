'use client';
import { PerformanceMonitor } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { CustomToneMapping, ShaderChunk } from 'three';
import Actors from './world/Actors';
import { Equipment, Farmhouse, FarmSignboard, Outpost, ProcessingShed, Warehouse, WaterSystem } from './world/Buildings';
import Estate from './world/Estate';
import Field from './world/Field';
import { TutorialBeacon, WorldPrompt } from './world/Guides';
import MapProjector from './world/MapProjector';
import Nature from './world/Nature';
import { PhotoBooth } from './world/photo';
import Pieces from './world/Pieces';
import Port from './world/Port';
import Village from './world/Village';
import Weather from './world/Weather';
import { useSouth } from './world/ground';
import { WORLD_BOUNDS } from './world/layout';
import { walkTo } from './world/playerState';
import { stepDown, useQuality, type Quality } from './world/quality';
import { useGameStore } from '../stores/gameStore';

/** Invisible ground plane: click anywhere to walk there. */
function WalkPlane() {
  const more = useSouth() - WORLD_BOUNDS.maxZ;
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0.005, more / 2]}
      onClick={e => {
        e.stopPropagation();
        walkTo(e.point);
      }}
    >
      <planeGeometry args={[170, 170 + more]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}

/** The home farm's buildings and village, or a bought compound's caretaker hut. */
function Site() {
  const site = useGameStore(s => s.site);
  if (site) return <Pieces><Outpost site={site} /></Pieces>;
  return <Pieces><Farmhouse /><Warehouse /><ProcessingShed /><WaterSystem /><FarmSignboard /><Equipment /><Village /><Estate /></Pieces>;
}

/** Contact shadows, glow and a gentle grade. Only on high graphics; otherwise the canvas tone-maps by itself and the grade is part of that (GRADE). */
function Effects() {
  if (useQuality() !== 'high') return null;
  return (
    <EffectComposer multisampling={0}>
      <N8AO halfRes aoRadius={1.6} intensity={2.4} distanceFalloff={0.8} quality="medium" />
      <Bloom mipmapBlur intensity={0.55} luminanceThreshold={1} luminanceSmoothing={0.25} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <HueSaturation saturation={0.12} />
      <BrightnessContrast brightness={0.02} contrast={0.06} />
      <Vignette offset={0.32} darkness={0.42} />
      <SMAA />
    </EffectComposer>
  );
}

// Phones get the same warm, slightly richer picture as the full effects, worked out per pixel as it is drawn, so it costs next to nothing.
const GRADE = 'vec3 CustomToneMapping( vec3 color ) { vec3 c = ACESFilmicToneMapping( color * 1.06 ); c = mix( vec3( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ), c, 1.16 ); return clamp( mix( c, c * c * ( 3.0 - 2.0 * c ), 0.14 ), 0.0, 1.0 ); }';
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\(\s*vec3 color\s*\)\s*\{[^}]*\}/, GRADE);

const DPR: Record<Quality, [number, number]> = { high: [1, 1.75], mid: [1, 2], low: [1, 1.25] };

export default function FarmScene() {
  const quality = useQuality();
  const port = useGameStore(s => s.place === 'port');
  // The road, the bed and the table draw themselves; the farm behind can rest, which a phone needs.
  const paused = useGameStore(s => !!s.playing || !!s.village.hands.haggle);
  return (
    // offsetSize: measure the layout box, not the on-screen bounding box, so a CSS-rotated screen keeps the right aspect.
    <Canvas frameloop={paused ? 'never' : 'always'} shadows dpr={DPR[quality]} resize={{ offsetSize: true }} camera={{ position: [0, 10.5, 3.5], fov: 45, near: 0.4, far: 320 }}
      gl={{ toneMapping: CustomToneMapping, powerPreference: 'high-performance' }}
      onCreated={({ gl, scene, camera }) => { if (process.env.NODE_ENV !== 'production') Object.assign(window, { __gl: gl, __scene: scene, __camera: camera }); }}>
      {/* If the frame rate sags, "auto" graphics drops a level and stays there. */}
      <PerformanceMonitor bounds={() => [34, 500]} onDecline={stepDown} />
      <Weather />
      {/* Everything loads on its own, so the land shows as soon as it is ready. */}
      {port ? <Port /> : <><Nature /><Pieces><Field /></Pieces><Site /></>}
      <Actors />
      <TutorialBeacon />
      <WorldPrompt />
      <MapProjector />
      <WalkPlane />
      <PhotoBooth />
      <Effects />
    </Canvas>
  );
}
