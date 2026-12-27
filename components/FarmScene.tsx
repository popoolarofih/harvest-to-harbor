'use client';
import { PerformanceMonitor } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { ACESFilmicToneMapping } from 'three';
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
import { useAutoQuality, useQuality } from './world/quality';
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

/** Contact shadows, glow and a gentle grade. Skipped on low graphics, where the canvas tone-maps by itself. */
function Effects() {
  if (useQuality() === 'low') return null;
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

export default function FarmScene() {
  const low = useQuality() === 'low';
  const port = useGameStore(s => s.place === 'port');
  // The road, the bed and the table draw themselves; the farm behind can rest, which a phone needs.
  const paused = useGameStore(s => !!s.playing || !!s.village.hands.haggle);
  return (
    // offsetSize: measure the layout box, not the on-screen bounding box, so a CSS-rotated screen keeps the right aspect.
    <Canvas frameloop={paused ? 'never' : 'always'} shadows dpr={low ? [1, 1.25] : [1, 1.75]} resize={{ offsetSize: true }} camera={{ position: [0, 10.5, 3.5], fov: 45, near: 0.4, far: 320 }}
      gl={{ toneMapping: ACESFilmicToneMapping, powerPreference: 'high-performance' }}
      onCreated={({ gl, scene, camera }) => { if (process.env.NODE_ENV !== 'production') Object.assign(window, { __gl: gl, __scene: scene, __camera: camera }); }}>
      {/* If the frame rate sags, "auto" graphics drops to low and stays there. */}
      <PerformanceMonitor flipflops={0} bounds={() => [34, 70]} onDecline={() => useAutoQuality.setState({ level: 'low' })} />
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
