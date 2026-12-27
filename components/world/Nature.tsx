'use client';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix4, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, type InstancedMesh, type MeshStandardMaterial as StdMaterial } from 'three';
import { createRng } from '../../game/rng';
import { compoundSite, estateLevel, leasedPlots, plotsAt, type CompoundSiteId } from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import Text from './Label';
import {
  BACK_GATE, BAOBAB, BRIDGE_GATE, EAST_ROAD_X, ESTATE_SPOTS, FARM_BOUNDS, GATE, HOUSES, NORTH_ROAD_Z, PLOT_SPACING, POOL, ROAD_X, SOUTH_FIELD, STREAM_Z,
  FAR_BLOCK, FAR_ROW, RIVAL_GROUND, RIVAL_SPOT, VENTURE_GROUND, WORLD_BOUNDS, isVenture, plotPosition, roadsTo, type VentureId,
} from './layout';
import { useSouth } from './ground';
import { sizeAt } from './growth';
import Pieces from './Pieces';
import { MODELS, Model, type ModelId, naturalise } from './models';
import { useQuality } from './quality';
import { bumps, grain, patchAlpha, roadTexture } from './textures';
import { sway } from './wind';

type V3 = [number, number, number];

const FAR_EAST = 32;

// ---------------------------------------------------------------- Ground

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wave = (x: number, z: number) => Math.sin(x * 0.07 + 1.3) * Math.cos(z * 0.06) + 0.5 * Math.sin(x * 0.17 + z * 0.13) + 0.25 * Math.sin(x * 0.31 - z * 0.27 + 2);
/** Flat wherever anyone can walk; hills roll up beyond it, and the Kagoro ridge rises to the north. Roads and the stream keep their valleys. */
function terrainHeight(x: number, z: number, south: number) {
  const out = Math.max(Math.abs(x) - 38, z - south - 4, -49 - z, 0);
  if (out === 0) return 0;
  const north = smooth(-46, -60, z), rise = smooth(0, 34, out);
  const valley = Math.min(smooth(3, 13, Math.abs(x - ROAD_X)), smooth(3, 13, Math.abs(z - NORTH_ROAD_Z)), smooth(2.5, 12, Math.abs(z - STREAM_Z)));
  return rise * (5 + wave(x, z) * 3.6 + north * (9 + Math.abs(wave(x * 1.7, z)) * 7)) * valley;
}

function Ground() {
  const site = useGameStore(s => s.site);
  const color = site ? compoundSite(site).ground : '#6f8a3d';
  const south = useSouth();
  const geometry = useMemo(() => {
    const more = south - WORLD_BOUNDS.maxZ, g = new PlaneGeometry(260, 260 + more, 130, Math.min(420, 130 + Math.round(more / 2))).rotateX(-Math.PI / 2).translate(0, 0, more / 2);
    const p = g.attributes.position as BufferAttribute, colors = new Float32Array(p.count * 3), c = new Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), h = terrainHeight(x, z, south);
      p.setY(i, h);
      // Broad sun-bleached and lush patches; bare granite where the ridge gets steep.
      const w = wave(x * 2.1, z * 1.9) * 0.5 + 0.5;
      c.setRGB(0.86 + w * 0.3, 0.92 + w * 0.12, 0.8 - w * 0.12);
      if (h > 7) c.lerp(new Color(1.25, 1.02, 1.5), smooth(7, 15, h));
      c.toArray(colors, i * 3);
    }
    g.setAttribute('color', new BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [south]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} receiveShadow position={[0, -0.01, 0]}>
      <meshStandardMaterial color={color} vertexColors map={grain(46, 0.3)} normalMap={bumps(46, 46, 1.6)} roughness={1} />
    </mesh>
  );
}

/** Bare earth laid over the grass with ragged edges. `y` orders overlapping patches. */
function Earth({ at, size, color, y = 0.01, strength = 1.4 }: { at: [number, number]; size: [number, number]; color: string; y?: number; strength?: number }) {
  const [w, d] = size;
  // Tiles stay about 2.6 units square whatever the shape of the patch, so the grain never smears.
  const u = Math.max(1, w / 2.6), v = Math.max(1, d / 2.6);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[at[0], y, at[1]]} receiveShadow renderOrder={y * 100}>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial color={color} map={grain(u, 0.26, 8, v)} normalMap={bumps(u, v, strength)} alphaMap={patchAlpha()} transparent depthWrite={false} roughness={1} />
    </mesh>
  );
}

function Roads() {
  // First the highway, then every farm road, then the footpaths; and all of them a little wider each time.
  const level = useGameStore(s => estateLevel(s.estate, 'pavedRoad')), south = useSouth(), wide = sizeAt(level, 1.3);
  return <>{roadsTo(south).map((r, i) => {
    const alongX = r.from[1] === r.to[1], len = Math.abs(alongX ? r.to[0] - r.from[0] : r.to[1] - r.from[1]) + (r.width < 2.5 ? 0 : 1.6);
    const kind = (level > 0 && r.main) || (level > 1 && r.width >= 2.5) || level > 2 ? 'tar' : r.width < 2.5 ? 'track' : 'dirt';
    return (
      <mesh key={i} rotation={[-Math.PI / 2, 0, alongX ? Math.PI / 2 : 0]} position={[(r.from[0] + r.to[0]) / 2, 0.02 + i * 0.002, (r.from[1] + r.to[1]) / 2]} receiveShadow renderOrder={3 + i}>
        <planeGeometry args={[r.width * 1.25 * wide, len]} />
        <meshStandardMaterial key={kind} map={roadTexture(kind, len)} normalMap={bumps(2, len / 4, kind === 'tar' ? 0.6 : 2.4)} transparent depthWrite={false} roughness={kind === 'tar' ? 0.75 : 1} />
      </mesh>
    );
  })}</>;
}

function Fields() {
  const site = useGameStore(s => s.site);
  const beds = useGameStore(s => { const p = plotsAt(s.plots, s.site), north = p.filter(b => b.z < 4), south = p.filter(b => b.z >= 4 && b.z < FAR_ROW); return `${Math.max(...north.map(b => b.x)) + 1},${south.length ? Math.max(...south.map(b => b.x)) + 1 : 0},${south.length ? Math.max(...south.map(b => b.z)) - 3 : 0}`; });
  // Past the south road: how many columns and rows each block of land has, block after block.
  const farKey = useGameStore(s => { const size = new Map<number, [number, number]>(); for (const p of plotsAt(s.plots, s.site)) if (p.z >= FAR_ROW) { const n = Math.floor((p.z - FAR_ROW) / FAR_BLOCK), [c, r] = size.get(n) ?? [0, 0]; size.set(n, [Math.max(c, p.x + 1), Math.max(r, p.z - FAR_ROW - n * FAR_BLOCK + 1)]); } return [...size.values()].join(';'); });
  const far = farKey ? farKey.split(';').map(k => k.split(',').map(Number)) : [];
  const next = useGameStore(s => (s.site ? s.compounds.find(c => c.site === s.site)?.leases ?? 0 : s.upgrades.landLeased)), roadside = useVentureGround();
  const [cols, southCols, southRows] = beds.split(',').map(Number);
  const west = -1.5 * PLOT_SPACING - 1.9, w = cols * PLOT_SPACING + 1.8, sw = southCols * PLOT_SPACING + 1.8, sd = southRows * PLOT_SPACING + 1.8;
  return (
    <>
      {/* Compound yard: bare laterite earth, swept clean. */}
      <Earth at={[3, -9.6]} size={[25, 16.4]} color="#b47a4c" />
      <Earth at={[west + w / 2, 0]} size={[w, 10.8]} color="#6d4f34" y={0.014} strength={2.6} />
      <Earth at={[(ROAD_X + FARM_BOUNDS.minX) / 2 + 1, (GATE.z0 + GATE.z1) / 2]} size={[7.4, 3.4]} color="#a9603b" y={0.017} />
      <Earth at={[0, -5.6]} size={[1.9, 3.8]} color="#9b6b43" y={0.017} />
      <Earth at={[8.5, 1.6]} size={[7.6, 1.8]} color="#9b6b43" y={0.017} />
      <Earth at={[0.3, -18.6]} size={[2.2, 6.4]} color="#9b6b43" y={0.017} />
      <Earth at={[0, 7.6]} size={[2.2, 5.6]} color="#9b6b43" y={0.012} />
      {southCols > 0 && <Earth at={[west + sw / 2, SOUTH_FIELD.minZ + sd / 2]} size={[sw, sd + 0.8]} color="#654a31" y={0.014} strength={2.6} />}
      {far.map(([c, r], n) => { const [x0, , z0] = plotPosition(0, FAR_ROW + n * FAR_BLOCK), fw = c * PLOT_SPACING + 1.8, fd = r * PLOT_SPACING + 1.8; return <Earth key={n} at={[x0 - PLOT_SPACING / 2 - 0.9 + fw / 2, z0 - PLOT_SPACING / 2 - 0.9 + fd / 2]} size={[fw, fd]} color={n % 2 ? '#6d4f34' : '#654a31'} y={0.014} strength={2.6} />; })}
      {next >= (site ? 5 : 4) && <LeaseSign at={nextLand(next, site)} text="MORE LAND FOR LEASE" />}
      {roadside.map(([x, z, w, d]) => <Earth key={`${x},${z}`} at={[(x + ROAD_X) / 2 - w / 2, z]} size={[ROAD_X - x + w + 1, d * 2.3]} color="#a9764f" y={0.011} />)}
      {!site && <>
        <Earth at={[-21.5, -7]} size={[18, 13]} color="#b07a4d" />
        <Earth at={[-21, -17]} size={[17, 7]} color="#b07a4d" y={0.012} />
        <Earth at={[27, -10]} size={[12, 16]} color="#a5774b" />
        <Earth at={[-4.5, -32.5]} size={[9, 7]} color="#a8784d" />
        <Earth at={[9.4, -31.4]} size={[7, 5]} color="#8f7046" />
        {cols <= 4 && <LeaseSign at={[7, -4.7]} text="LAND FOR LEASE · LV 5" />}
        {cols > 4 && southCols === 0 && <LeaseSign at={[2.6, 11]} text="SOUTH FIELD FOR LEASE" />}
      </>}
    </>
  );
}

/** The middle of the next hectare on offer, near its front edge so the sign can be read from the road. */
function nextLand(leased: number, site?: CompoundSiteId): [number, number] {
  const beds = leasedPlots(0, leased, site), a = plotPosition(beds[0].x, beds[0].z), b = plotPosition(beds[beds.length - 1].x, beds[0].z);
  return [(a[0] + b[0]) / 2, a[2] - 0.6];
}

/** Ground cleared for each big venture that has been built: [x, z, half width, half depth]. */
function useVentureGround() {
  const key = useGameStore(s => (s.site ? '' : s.estate.owned.filter(isVenture).join()));
  return useMemo(() => key.split(',').filter(isVenture).map(id => [...ESTATE_SPOTS[id], ...VENTURE_GROUND[id]] as const), [key]);
}

function LeaseSign({ at, text }: { at: [number, number]; text: string }) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh position={[0, 0.7, 0]} castShadow><boxGeometry args={[0.08, 1.4, 0.08]} /><meshStandardMaterial color="#5a4330" /></mesh>
      <mesh position={[0, 1.35, 0]} castShadow><boxGeometry args={[1.8, 0.45, 0.05]} /><meshStandardMaterial color="#efe3c4" /></mesh>
      <Text position={[0, 1.35, 0.03]} fontSize={0.13} color="#5a2d10">{text}</Text>
    </group>
  );
}

// ---------------------------------------------------------------- Water

/** Rippling, reflective water: two copies of one normal map sliding over each other through the material's own maps. */
export function Water({ size, position, color = '#2c6f73', speed = 0.05, scale = 0.35, opacity = 0.9 }: { size: [number, number]; position: V3; color?: string; speed?: number; scale?: number; opacity?: number }) {
  const material = useRef<StdMaterial>(null);
  const normal = useMemo(() => { const t = bumps(1, 1, 1.6, 6).clone(); t.repeat.set(size[0] * scale, size[1] * scale); t.needsUpdate = true; return t; }, [size, scale]);
  useEffect(() => () => normal.dispose(), [normal]);
  useFrame(({ clock }) => {
    const m = material.current; if (!m) return;
    const t = clock.elapsedTime;
    normal.offset.set(t * speed, Math.sin(t * 0.3) * 0.06);
    m.normalScale.setScalar(0.5 + Math.sin(t * 0.8) * 0.12);
  });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={position} receiveShadow renderOrder={2}>
      <planeGeometry args={size} />
      <meshStandardMaterial ref={material} color={color} normalMap={normal} roughness={0.08} metalness={0.15} envMapIntensity={1.5} transparent opacity={opacity} />
    </mesh>
  );
}

const STREAM_SIZE: [number, number] = [200, 2.3], POOL_WATER: [number, number] = [POOL.r * 2, POOL.r * 2];
function Plank({ at, length, width, alongZ = true }: { at: [number, number]; length: number; width: number; alongZ?: boolean }) {
  const boards = Math.round(length / 0.32);
  return (
    <group position={[at[0], 0.06, at[1]]} rotation={[0, alongZ ? 0 : Math.PI / 2, 0]}>
      {Array.from({ length: boards }, (_, i) => <mesh key={i} position={[0, 0.06, -length / 2 + (i + 0.5) * (length / boards)]} castShadow receiveShadow><boxGeometry args={[width, 0.08, length / boards - 0.04]} /><meshStandardMaterial color={i % 3 ? '#8b6340' : '#7a5535'} map={grain(1)} roughness={0.9} /></mesh>)}
      {[-1, 1].map(s => <group key={s}>
        <mesh position={[s * width / 2, 0.75, 0]} castShadow><boxGeometry args={[0.07, 0.07, length]} /><meshStandardMaterial color="#6a4a2e" /></mesh>
        {[-0.5, 0, 0.5].map(k => <mesh key={k} position={[s * width / 2, 0.4, k * (length - 0.2)]} castShadow><boxGeometry args={[0.1, 0.8, 0.1]} /><meshStandardMaterial color="#6a4a2e" /></mesh>)}
      </group>)}
    </group>
  );
}

function Stream() {
  return (
    <group>
      {/* Damp mud under and beside the water. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, STREAM_Z]} renderOrder={1} receiveShadow><planeGeometry args={[200, 3.6]} /><meshStandardMaterial color="#5d4a33" map={grain(1, 0.6)} transparent opacity={0.85} depthWrite={false} roughness={0.6} /></mesh>
      <Water size={STREAM_SIZE} position={[0, 0.03, STREAM_Z]} speed={0.12} scale={0.3} />
      <Plank at={[0, STREAM_Z]} length={3.2} width={2} />
      <Plank at={[ROAD_X, STREAM_Z]} length={3.4} width={3.6} />
      <Plank at={[EAST_ROAD_X, STREAM_Z]} length={3.4} width={3.2} />
    </group>
  );
}

const fallShader = {
  uniforms: { uTime: { value: 0 }, uLight: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform float uTime; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    void main(){
      float s = n(vec2(vUv.x * 26.0, vUv.y * 4.0 + uTime * 3.2)) * 0.6 + n(vec2(vUv.x * 60.0, vUv.y * 9.0 + uTime * 5.0)) * 0.4;
      float edge = smoothstep(0.0, 0.14, vUv.x + s * 0.06) * smoothstep(1.0, 0.86, vUv.x - s * 0.06);
      vec3 col = mix(vec3(0.32, 0.55, 0.6), vec3(0.93, 0.98, 1.0), smoothstep(0.25, 0.75, s + (1.0 - vUv.y) * 0.18));
      gl_FragColor = vec4(col, edge * (0.62 + s * 0.38));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/** Matsirga Falls: a stepped cliff, two sheets of falling water, a pool and drifting spray. */
function Waterfall() {
  const spray = useRef<InstancedMesh>(null), dummy = useMemo(() => new Object3D(), []);
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const rocks = useMemo(() => {
    const rng = createRng(5);
    return Array.from({ length: 34 }, (_, i) => {
      const side = i % 2 ? 1 : -1, layer = Math.floor(i / 12);
      return { pos: [side * rng.range(2.4, 9), layer * 3 + rng.range(0, 1.4), -rng.range(0.2, 2.6) - layer * 0.8] as V3, s: [rng.range(2, 4), rng.range(2.4, 4.2), rng.range(2, 3.4)] as V3, r: rng.range(0, 3), c: rng.pick(['#7d7468', '#8b8071', '#6c665d']) };
    });
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, m = spray.current;
    uniforms.uTime.value = t;
    if (!m) return;
    for (let i = 0; i < 40; i++) {
      const p = (t * 0.35 + i * 0.137) % 1, a = i * 2.4;
      dummy.position.set(Math.cos(a) * (0.6 + p * 2.6), 0.2 + p * 2.6, 1.2 + Math.sin(a) * 1.2 + p * 1.6);
      dummy.scale.setScalar(0.25 + p * 0.9); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={[POOL.x, 0, POOL.z - 4.4]}>
      <mesh position={[0, 4.2, -2.6]} castShadow receiveShadow><boxGeometry args={[20, 9.4, 4]} /><meshStandardMaterial color="#756c60" map={grain(3, 0.7)} normalMap={bumps(3, 3, 5)} roughness={1} /></mesh>
      {rocks.map((r, i) => <mesh key={i} position={r.pos} scale={r.s} rotation={[r.r * 0.3, r.r, r.r * 0.2]} castShadow receiveShadow><dodecahedronGeometry args={[0.6, 0]} /><meshStandardMaterial color={r.c} flatShading roughness={1} normalMap={bumps(2, 2, 3)} /></mesh>)}
      {[[0, 4.6, -0.5, 3.6, 9], [0.5, 4.4, -0.2, 2, 8.8]].map(([x, y, z, w, h], i) => <mesh key={i} position={[x, y, z]}><planeGeometry args={[w, h]} /><shaderMaterial uniforms={uniforms} vertexShader={fallShader.vertexShader} fragmentShader={fallShader.fragmentShader} transparent depthWrite={false} side={DoubleSide} /></mesh>)}
      <instancedMesh ref={spray} args={[undefined, undefined, 40]} frustumCulled={false}><sphereGeometry args={[0.5, 8, 6]} /><meshBasicMaterial color="#eef8fb" transparent opacity={0.07} depthWrite={false} /></instancedMesh>
      <group position={[0, 0, 4.4]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow><circleGeometry args={[POOL.r + 0.7, 40]} /><meshStandardMaterial color="#6a5c48" map={grain(4, 0.6)} roughness={0.8} /></mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.045, 0]}><ringGeometry args={[POOL.r - 0.35, POOL.r + 0.05, 48]} /><meshStandardMaterial color="#dff3f0" transparent opacity={0.4} /></mesh>
        <PoolWater />
      </group>
    </group>
  );
}

function PoolWater() {
  const normal = useMemo(() => { const t = bumps(1, 1, 1.6, 6).clone(); t.repeat.set(2.4, 2.4); t.needsUpdate = true; return t; }, []);
  useFrame(({ clock }) => { normal.offset.y = clock.elapsedTime * 0.1; });
  return <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} receiveShadow><circleGeometry args={[POOL_WATER[0] / 2, 48]} /><meshStandardMaterial color="#2d8587" normalMap={normal} roughness={0.08} metalness={0.15} envMapIntensity={1.5} /></mesh>;
}

// ---------------------------------------------------------------- Plants

interface Item { pos: V3; rot: number; scale: number | V3 }

/** Many copies of one model in a handful of draw calls. Plants (flex > 0) sway in the wind. */
export function Scatter({ model, items, flex = 0, tint }: { model: ModelId; items: Item[]; flex?: number; tint?: string }) {
  const { scene } = useGLTF(MODELS[model]);
  const parts = useMemo(() => {
    scene.updateMatrixWorld(true);
    const inverse = scene.matrixWorld.clone().invert(), out: { geometry: BufferGeometry; material: StdMaterial }[] = [];
    scene.traverse(o => {
      if (!(o instanceof Mesh)) return;
      const material = naturalise(o.material as StdMaterial).clone();
      material.roughness = 0.9; material.metalness = 0;
      if (tint) material.color.multiply(new Color(tint));
      if (flex) sway(material, flex);
      out.push({ geometry: o.geometry.clone().applyMatrix4(new Matrix4().multiplyMatrices(inverse, o.matrixWorld)), material });
    });
    return out;
  }, [scene, flex, tint]);
  useEffect(() => () => parts.forEach(p => { p.geometry.dispose(); p.material.dispose(); }), [parts]);
  return <>{parts.map((p, i) => <Instances key={i} {...p} items={items} vary={flex > 0} />)}</>;
}

function Instances({ geometry, material, items, vary }: { geometry: BufferGeometry; material: StdMaterial; items: Item[]; vary: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return;
    const o = new Object3D(), c = new Color();
    items.forEach((it, i) => {
      o.position.set(...it.pos); o.rotation.set(0, it.rot, 0);
      if (typeof it.scale === 'number') o.scale.setScalar(it.scale); else o.scale.set(...it.scale);
      o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      if (vary) { const v = Math.sin(i * 12.9) * 0.5 + 0.5; m.setColorAt(i, c.setRGB(0.82 + v * 0.3, 0.88 + v * 0.14, 0.72 + v * 0.2)); }
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items, vary]);
  return <instancedMesh key={items.length} ref={ref} args={[geometry, material, items.length]} castShadow receiveShadow />;
}

function Fences() {
  const items = useMemo(() => {
    const { minX, maxX, minZ, maxZ } = FARM_BOUNDS, out: Item[] = [];
    const run = (from: number, to: number, at: (v: number) => { pos: V3; rot: number }) => {
      const n = Math.max(1, Math.round((to - from) / 2)), len = (to - from) / n;
      for (let i = 0; i < n; i++) out.push({ ...at(from + (i + 0.5) * len), scale: [len, 2.2, 2] });
    };
    const alongX = (z: number) => (x: number) => ({ pos: [x, 0, z] as V3, rot: 0 }), alongZ = (x: number) => (z: number) => ({ pos: [x, 0, z] as V3, rot: Math.PI / 2 });
    run(minX, BACK_GATE.x0, alongX(minZ)); run(BACK_GATE.x1, maxX, alongX(minZ));
    run(minX, BRIDGE_GATE.x0, alongX(maxZ)); run(BRIDGE_GATE.x1, maxX, alongX(maxZ));
    run(minZ, maxZ, alongZ(maxX)); run(minZ, GATE.z0, alongZ(minX)); run(GATE.z1, maxZ, alongZ(minX));
    return out;
  }, []);
  return <Scatter model="fence" items={items} />;
}

const within = (x: number, z: number, x0: number, z0: number, x1: number, z1: number) => x > x0 && x < x1 && z > z0 && z < z1;
/** Open ground: not on a road, in a field, a yard, the water, or where something is (or could be) built. */
function isOpen(x: number, z: number, margin: number, south: number) {
  const F = FARM_BOUNDS, m = margin;
  if (within(x, z, F.minX - m, F.minZ - m, F.maxX + m, F.maxZ + m) || within(x, z, SOUTH_FIELD.minX - m, SOUTH_FIELD.minZ - m, SOUTH_FIELD.maxX + m, SOUTH_FIELD.maxZ + m)) return false;
  if (Math.abs(z - STREAM_Z) < 1.4 + m || Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 1 + m || within(x, z, POOL.x - 10, -52, POOL.x + 10, POOL.z - 2)) return false;
  if (south > WORLD_BOUNDS.maxZ && (within(x, z, -8.4 - m, 26.4 - m, FAR_EAST + m, south + 1 + m) || Object.entries(VENTURE_GROUND).some(([id, [w, d]]) => { const [a, b] = ESTATE_SPOTS[id as VentureId]; return b < south && within(x, z, a - w - m, b - d - m, a + w + m, b + d + m); }))) return false;
  if (roadsTo(south).some(r => x > Math.min(r.from[0], r.to[0]) - r.width / 2 - m && x < Math.max(r.from[0], r.to[0]) + r.width / 2 + m && z > Math.min(r.from[1], r.to[1]) - r.width / 2 - m && z < Math.max(r.from[1], r.to[1]) + r.width / 2 + m)) return false;
  if (within(x, z, -30, -13, -13.5, -1) || within(x, z, -29, -20, -13, -14) || within(x, z, 21.5, -17.5, 32.5, -2.5) || within(x, z, -8.6, -35.6, -0.4, -29.4) || within(x, z, 6.4, -33.4, 12.4, -29) || within(x, z, 11.6 - m, 10.6 - m, 17.2 + m, 20.4 + m)) return false;
  if (Math.abs(x - RIVAL_SPOT[0]) < RIVAL_GROUND[0] + m && Math.abs(z - RIVAL_SPOT[1]) < RIVAL_GROUND[1] + m) return false;
  return !Object.values(ESTATE_SPOTS).some(([a, b]) => b < 28 && Math.hypot(x - a, z - b) < 3.6 + m) && !HOUSES.some(h => Math.hypot(x - h.pos[0], z - h.pos[1]) < 2.8 + m) && Math.hypot(x - BAOBAB[0], z - BAOBAB[1]) > 1.6 + m;
}

const TREES = ['tree', 'oak', 'treeFat'] as const, PALMS = ['palm', 'palmTall', 'palmBend'] as const, LOW = ['bush', 'bushLarge', 'grass', 'rock'] as const;
const FLEX: Partial<Record<ModelId, number>> = { rock: 0, bush: 1.4, bushLarge: 1.2, grass: 2.5, tree: 0.35, oak: 0.35, treeFat: 0.35, palm: 0.5, palmTall: 0.4, palmBend: 0.45 };

function Vegetation() {
  const low = useQuality() === 'low', south = useSouth();
  const groups = useMemo(() => {
    const rng = createRng(77), out = new Map<ModelId, Item[]>(), more = south - WORLD_BOUNDS.maxZ, wanted = Math.round((low ? 190 : 420) * Math.min(2.2, 1 + more / 145));
    const add = (id: ModelId, x: number, z: number, scale: number) => { const l = out.get(id) ?? []; l.push({ pos: [x, terrainHeight(x, z, south) - 0.03, z], rot: rng.range(0, Math.PI * 2), scale }); out.set(id, l); };
    for (let n = 0, tries = 0; n < wanted && tries < 16_000; tries++) {
      const x = rng.range(-85, 85), z = rng.range(-85, 60 + more), roll = rng.next();
      if (!isOpen(x, z, 0.6, south)) continue;
      const walkable = Math.abs(x) < 35 && z > -47 && z < south + 1, foothills = z < -26;
      // The follow camera looks north from the south: keep big crowns out of the places people walk, or they hide the player.
      if (walkable && !foothills) { add(rng.pick(LOW), x, z, rng.range(2, 3.4)); n++; continue; }
      if (walkable && roll < 0.72) { add(rng.pick(LOW), x, z, rng.range(2.2, 4)); n++; continue; }
      if (!walkable && z > south + 1 && z < south + 13 && Math.abs(x) < 36) { add(rng.pick(LOW), x, z, rng.range(2.5, 4)); n++; continue; }
      const nearWater = Math.abs(z - STREAM_Z) < 8;
      const id: ModelId = nearWater || roll > 0.82 ? rng.pick(PALMS) : roll < 0.6 || !walkable ? rng.pick(TREES) : rng.pick(LOW);
      add(id, x, z, (LOW as readonly ModelId[]).includes(id) ? rng.range(2.5, 4) : rng.range(3.6, 5.6)); n++;
    }
    // Granite boulders pile up at the foot of the ridge.
    for (let i = 0; i < 46; i++) { const x = rng.range(-40, 40), z = rng.range(-50, -33); if (isOpen(x, z, 1, south)) add('rock', x, z, rng.range(3, 9)); }
    return [...out];
  }, [low, south]);
  return <>{groups.map(([id, items]) => <Scatter key={id} model={id} items={items} flex={FLEX[id] ?? 0} />)}</>;
}

/** One tuft: a fan of tapering blades, dark at the root and pale at the tip. */
function tuftGeometry() {
  const pos: number[] = [], col: number[] = [], nor: number[] = [], root = new Color('#4c6a28'), tip = new Color('#b3c25e'), mid = new Color('#83a23f');
  for (let b = 0; b < 7; b++) {
    const a = (b / 7) * Math.PI * 2 + b, r = 0.05 + (b % 3) * 0.05, h = 0.24 + ((b * 7) % 5) * 0.045, w = 0.022, lean = 0.1 + (b % 2) * 0.08;
    const cx = Math.cos(a), sz = Math.sin(a), at = (y: number, side: number, k: number): V3 => [cx * (r + lean * k * k) - sz * side, y, sz * (r + lean * k * k) + cx * side];
    const p = [at(0, -w, 0), at(0, w, 0), at(h * 0.55, -w * 0.8, 0.55), at(h * 0.55, w * 0.8, 0.55), at(h, 0, 1)], c = [root, root, mid, mid, tip];
    for (const i of [0, 1, 2, 2, 1, 3, 2, 3, 4]) { pos.push(...p[i]); col.push(c[i].r, c[i].g, c[i].b); nor.push(0, 1, 0); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  return g;
}

function Grass() {
  const low = useQuality() === 'low', south = useSouth(), more = south - WORLD_BOUNDS.maxZ, count = Math.round((low ? 2_600 : 13_000) * Math.min(1.5, 1 + more / 120));
  const ref = useRef<InstancedMesh>(null);
  const geometry = useMemo(tuftGeometry, []);
  const material = useMemo(() => sway(new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.85 }), 26), []);
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return;
    const rng = createRng(909), o = new Object3D(), c = new Color();
    let n = 0;
    for (let tries = 0; n < count && tries < count * 4; tries++) {
      const x = rng.range(-42, 42), z = rng.range(-50, south + 7);
      // Thick and thin patches look more like savannah than an even lawn.
      if (!isOpen(x, z, 0.1, south) || wave(x * 3, z * 3) + rng.range(-0.6, 0.9) < -0.2) continue;
      o.position.set(x, terrainHeight(x, z, south) - 0.01, z); o.rotation.y = rng.range(0, 6.3); o.scale.setScalar(rng.range(0.75, 1.7)); o.scale.y *= rng.range(0.8, 1.35); o.updateMatrix();
      m.setMatrixAt(n, o.matrix); const v = rng.next(); m.setColorAt(n++, c.setRGB(0.85 + v * 0.4, 0.9 + v * 0.15, 0.75 + v * 0.1));
    }
    m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [count, south]);
  return <instancedMesh key={count} ref={ref} args={[geometry, material, count]} receiveShadow frustumCulled={false} />;
}

/** Things that make it look worked-in: tools, crates, firewood, a shade tree, the farm sign. */
function FarmClutter() {
  const site = useGameStore(s => s.site);
  const place = site ? compoundSite(site) : null;
  return (
    <group>
      <Model model="oak" position={[-8, 0, -12.4]} scale={3.2} />
      <Model model="palmTall" position={[14.5, 0, -17]} scale={4.2} />
      <Model model="palm" position={[-8.4, 0, -16]} scale={4} />
      <Model model="palmBend" position={[14, 0, -9.5]} scale={3.8} />
      <Model model="logs" position={[-7.4, 0, -14.6]} scale={3} rotation={[0, Math.PI / 2, 0]} />
      <Model model="hoe" position={[-5, 0, -5.8]} rotation={[0.25, 0, 0.1]} scale={3.4} />
      <Model model="shovel" position={[-4.6, 0, -5.9]} rotation={[0.2, 0.4, -0.1]} scale={3.4} />
      <Model model="boxLarge" position={[8.4, 0, -15.6]} scale={3} />
      <group position={[FARM_BOUNDS.minX - 1.4, 0, GATE.z0 - 0.6]} rotation={[0, Math.PI / 2, 0]}>
        {[-1.3, 1.3].map(x => <mesh key={x} position={[x, 1.1, 0]}><boxGeometry args={[0.12, 2.2, 0.12]} /><meshStandardMaterial color="#5a4330" /></mesh>)}
        <mesh position={[0, 1.85, 0]}><boxGeometry args={[3, 0.8, 0.08]} /><meshStandardMaterial color="#f2ead2" /></mesh>
        {[1, -1].map(side => (
          <group key={side} position={[0, 1.85, side * 0.05]} rotation={[0, side < 0 ? Math.PI : 0, 0]}>
            <Text position={[0, 0.14, 0]} fontSize={0.2} color="#2a5a2a">{place ? place.name.toUpperCase() : 'HARVEST TO HARBOR FARMS'}</Text>
            <Text position={[0, -0.16, 0]} fontSize={0.14} color="#7a3b1e">{`GINGER · ${(place?.place ?? 'Kafanchan').toUpperCase()}, ${place?.id === 'jos' ? 'PLATEAU' : 'KADUNA'}`}</Text>
          </group>
        ))}
      </group>
    </group>
  );
}

/** Home has the village, the falls and the foothills around it; a bought compound is just its own land. */
export default function Nature() {
  const home = useGameStore(s => !s.site);
  return <Pieces><Ground /><Fields /><Roads /><Stream /><Fences /><Vegetation /><Grass /><FarmClutter />{home && <Waterfall />}</Pieces>;
}
