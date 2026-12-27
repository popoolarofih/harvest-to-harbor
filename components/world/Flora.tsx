'use client';
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, Object3D,
  Quaternion, SRGBColorSpace, TubeGeometry, Vector3, type InstancedMesh,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng, type Rng } from '../../game/rng';
import { player, view } from './playerState';
import { useQuality } from './quality';
import { wind } from './wind';

// Trees, palms, bushes and grass, grown in code: nothing to download, and every copy of a kind is one draw call.

const SHEET = 512;
let sheet: DataTexture | null = null;
/** One picture for all foliage: two sprays of leaves on top, a palm frond under them, and a strip of bark. */
function leafSheet() {
  if (sheet) return sheet;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = SHEET;
  const g = canvas.getContext('2d', { willReadFrequently: true })!, rng = createRng(41);
  const leaf = (x: number, y: number, a: number, len: number, wide: number, light: number) => {
    g.save(); g.translate(x, y); g.rotate(a);
    const c = (k: number) => `rgb(${Math.round((190 + 40 * light) * k)},${Math.round((205 + 45 * light) * k)},${Math.round((150 + 40 * light) * k)})`;
    g.fillStyle = c(0.86); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.4, -wide, len, 0); g.lineTo(0, 0); g.fill();
    g.fillStyle = c(1); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.4, wide, len, 0); g.lineTo(0, 0); g.fill();
    g.strokeStyle = c(0.72); g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.9, 0); g.stroke();
    g.restore();
  };
  for (const [cx, n, len, wide] of [[128, 58, 58, 17], [384, 80, 44, 19]]) for (let i = 0; i < n; i++) {
    // Outer leaves first, so the middle of the spray lies on top.
    const k = 1 - i / n, a = rng.range(0, Math.PI * 2), r = k * 76;
    leaf(cx + Math.cos(a) * r, 128 + Math.sin(a) * r, a + rng.range(-0.7, 0.7), len * rng.range(0.75, 1.05) * (1.12 - k * 0.3), wide * rng.range(0.8, 1.15), rng.range(-0.5, 1) * (1 - k * 0.5));
  }
  for (let i = 0; i < 62; i++) {
    const k = i / 62, x = 8 + k * 470, reach = 104 * Math.sin(Math.PI * Math.min(1, 0.16 + k * 0.86)) ** 0.7;
    for (const s of [-1, 1]) leaf(x, 368, s * (1.15 - k * 0.5) + rng.range(-0.06, 0.06), reach * rng.range(0.9, 1.08), 5.5, rng.range(-0.4, 0.8));
  }
  g.fillStyle = 'rgb(225,220,190)'; g.fillRect(4, 365, 490, 6);
  g.fillStyle = 'rgb(215,205,195)'; g.fillRect(0, 484, SHEET, 28);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rng.next() > 0.5 ? '255,250,240' : '90,75,62'},.35)`; g.fillRect(rng.range(0, SHEET), rng.range(484, 510), rng.range(3, 16), 1.5); }
  const px = g.getImageData(0, 0, SHEET, SHEET).data, data = new Uint8Array(px);
  // Clear pixels get leaf colour too, or far-off leaves would pick up a dark edge.
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 40) { data[i] = 175; data[i + 1] = 195; data[i + 2] = 135; }
  sheet = new DataTexture(data, SHEET, SHEET);
  sheet.colorSpace = SRGBColorSpace; sheet.generateMipmaps = true; sheet.minFilter = LinearMipmapLinearFilter; sheet.magFilter = LinearFilter; sheet.anisotropy = 4; sheet.needsUpdate = true;
  return sheet;
}

/** Both faces of a leaf are lit by the shape of the whole crown, never as if its back were in the dark. */
const ONE_SIDED = `float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;`;
const THROUGH = `#include <opaque_fragment>`;

const leafMaterials = new Map<number, MeshStandardMaterial>();
function leafMaterial(flex: number) {
  let m = leafMaterials.get(flex);
  if (m) return m;
  m = new MeshStandardMaterial({ map: leafSheet(), vertexColors: true, alphaTest: 0.38, side: DoubleSide, roughness: 0.82, envMapIntensity: 0.6 });
  m.onBeforeCompile = shader => {
    shader.uniforms.uTime = wind.uTime; shader.uniforms.uWind = wind.uWind;
    shader.vertexShader = `uniform float uTime; uniform float uWind;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      #else
        vec3 root = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      #endif
      float bend = max(position.y, 0.0); bend *= bend * uWind * ${flex.toFixed(3)};
      float gust = 0.6 + 0.4 * sin(uTime * 0.6 + root.x * 0.11);
      transformed.x += bend * gust * (0.5 + sin(uTime * 1.8 + root.x * 0.7 + root.z * 0.9));
      transformed.z += bend * gust * 0.6 * cos(uTime * 1.4 + root.z * 0.8);
      // Leaves shiver on their own; bark (the last strip of the sheet) does not.
      if (uv.y < 0.94) transformed.y += sin(uTime * 3.1 + position.x * 23.0 + position.z * 19.0 + root.x) * uWind * 0.09;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', ONE_SIDED).replace(THROUGH, `
      outgoingLight += diffuseColor.rgb * vec3(0.9, 1.0, 0.35) * 0.09;
      ${THROUGH}`);
  };
  m.customProgramCacheKey = () => `leaf${flex}`;
  leafMaterials.set(flex, m);
  return m;
}

type V3 = [number, number, number];
class Shape {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = [];
  quad(p: Vector3[], n: Vector3[], t: [number, number][], c: Color[]) {
    for (const i of [0, 1, 2, 2, 1, 3]) { this.pos.push(...p[i].toArray()); this.nor.push(...n[i].toArray()); this.uv.push(...t[i]); this.col.push(c[i].r, c[i].g, c[i].b); }
  }
  build() {
    const g = new BufferGeometry();
    for (const [k, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['color', this.col, 3]] as const) g.setAttribute(k, new BufferAttribute(new Float32Array(a), n));
    return g;
  }
}

function limb(points: V3[], thick: number, thin: number, color: string, sides = 6): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map(p => new Vector3(...p))), rings = Math.max(3, points.length * 2), g = new TubeGeometry(curve, rings, 1, sides).toNonIndexed();
  const p = g.attributes.position as BufferAttribute, uv = g.attributes.uv as BufferAttribute, col = new Float32Array(p.count * 3), c = new Color(color), v = new Vector3(), mid = new Vector3();
  for (let i = 0; i < p.count; i++) {
    const k = uv.getX(i); curve.getPointAt(k, mid); v.fromBufferAttribute(p, i).sub(mid).multiplyScalar(thick + (thin - thick) * k).add(mid); p.setXYZ(i, v.x, v.y, v.z);
    uv.setXY(i, uv.getY(i), 0.965); c.toArray(col, i * 3);
  }
  g.setAttribute('color', new BufferAttribute(col, 3));
  return g;
}

/** A crown: sprays of leaves over a few rounded lobes, dark inside and underneath, sunlit on top. */
function crown(rng: Rng, lobes: { at: V3; r: V3; n: number }[], size: number, dark: string, light: string, tile: 0 | 1, base: number, top: number) {
  const s = new Shape(), a = new Color(dark), b = new Color(light), centre = new Vector3();
  lobes.forEach(l => centre.add(new Vector3(...l.at))); centre.divideScalar(lobes.length);
  for (const l of lobes) for (let i = 0; i < l.n; i++) {
    // Points spread evenly over the lobe.
    const y = 1 - ((i + 0.5) / l.n) * 1.75, r = Math.sqrt(Math.max(0, 1 - y * y)), t = i * 2.39996 + rng.range(-0.3, 0.3), dir = new Vector3(Math.cos(t) * r, y, Math.sin(t) * r);
    const at = new Vector3(l.at[0] + dir.x * l.r[0], l.at[1] + dir.y * l.r[1], l.at[2] + dir.z * l.r[2]);
    const face = dir.clone().add(new Vector3(rng.range(-0.55, 0.55), rng.range(-0.2, 0.6), rng.range(-0.55, 0.55))).normalize();
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), face).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), rng.range(0, 6.28))), h = size * rng.range(0.42, 0.62);
    const p = [[-h, -h], [h, -h], [-h, h], [h, h]].map(([x, z]) => new Vector3(x, z, 0).applyQuaternion(q).add(at));
    const u = tile * 0.5, light2 = (v: Vector3) => { const k = Math.max(0, Math.min(1, (v.y - base) / (top - base))); return a.clone().lerp(b, k * k * (3 - 2 * k) * 0.8 + rng.next() * 0.2); };
    s.quad(p, p.map(v => v.clone().sub(centre).normalize().multiplyScalar(0.8).add(dir).add(new Vector3(0, 0.35, 0)).normalize()), [[u, 0], [u + 0.5, 0], [u, 0.5], [u + 0.5, 0.5]], p.map(light2));
  }
  return s.build();
}

function palm(rng: Rng, height: number, lean: number, fronds: number) {
  const top: V3 = [lean, height, 0], s = new Shape(), young = new Color('#8fae4a'), old = new Color('#56792f'), pale = new Color('#b7c260');
  for (let f = 0; f < fronds; f++) {
    const a = f * 2.39996, up = 1 - f / fronds, reach = rng.range(0.52, 0.62), lift = 0.1 + up * 0.62, across = new Vector3(-Math.sin(a), 0, Math.cos(a)), n = 6, base = old.clone().lerp(young, up);
    const at = (k: number) => new Vector3(top[0] + Math.cos(a) * reach * k, top[1] + 0.02 + lift * k * reach - (0.55 + lift * 0.5) * k * k * reach, top[2] + Math.sin(a) * reach * k);
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
      const row = [i / n, (i + 1) / n], p: Vector3[] = [], c: Color[] = [], t: [number, number][] = [];
      for (const k of row) { const m = at(k), w = 0.15 * (0.75 + 0.25 * Math.sin(k * 3)); p.push(m, m.clone().addScaledVector(across, side * w).add(new Vector3(0, -w * 0.42, 0))); const l = base.clone().lerp(pale, k * 0.35); c.push(l, l); t.push([0.015 + k * 0.92, 0.7188], [0.015 + k * 0.92, side < 0 ? 0.52 : 0.918]); }
      const nor = new Vector3(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4).addScaledVector(across, side * 0.4).normalize();
      s.quad(p, [nor, nor, nor, nor], t, c);
    }
  }
  const nuts = Array.from({ length: 5 }, (_, i) => { const a = i * 1.26, x = top[0] + Math.cos(a) * 0.035, z = Math.sin(a) * 0.035; return limb([[x, height - 0.055, z], [x, height - 0.03, z], [x, height - 0.005, z]], 0.02, 0.022, '#a5752f', 5); });
  return mergeGeometries([limb([[0, -0.05, 0], [lean * 0.1, height * 0.33, 0], [lean * 0.45, height * 0.68, 0], top], 0.042, 0.024, '#8d7657', 7), ...nuts, s.build()])!;
}

const BARK = '#7a5f47';
const KINDS = {
  /** A round, heavy mango. */
  mango: (r: Rng) => mergeGeometries([limb([[0, -0.05, 0], [0.01, 0.2, 0], [0, 0.55, 0.01]], 0.055, 0.03, BARK), limb([[0, 0.3, 0], [0.12, 0.46, 0.04], [0.22, 0.6, 0.06]], 0.024, 0.012, BARK, 5), limb([[0, 0.28, 0], [-0.13, 0.44, -0.04], [-0.22, 0.58, -0.08]], 0.024, 0.012, BARK, 5),
    crown(r, [{ at: [0, 0.78, 0], r: [0.3, 0.25, 0.3], n: 26 }, { at: [0.21, 0.64, 0.08], r: [0.2, 0.17, 0.2], n: 15 }, { at: [-0.2, 0.62, 0.1], r: [0.2, 0.17, 0.2], n: 15 }, { at: [0, 0.63, -0.2], r: [0.22, 0.18, 0.19], n: 13 }], 0.31, '#41652a', '#9dbd4e', 0, 0.45, 1.05)])!,
  /** A wide, airy tree of the savannah in two flat layers. */
  locust: (r: Rng) => mergeGeometries([limb([[0, -0.05, 0], [0.03, 0.3, 0.01], [-0.02, 0.62, 0]], 0.048, 0.026, '#6f5a49'), limb([[0.02, 0.42, 0], [0.18, 0.62, 0.05], [0.32, 0.72, 0.07]], 0.024, 0.011, '#6f5a49', 5), limb([[0.01, 0.46, 0], [-0.16, 0.66, -0.06], [-0.3, 0.76, -0.09]], 0.024, 0.011, '#6f5a49', 5),
    crown(r, [{ at: [0.28, 0.77, 0.08], r: [0.27, 0.1, 0.24], n: 18 }, { at: [-0.26, 0.82, -0.08], r: [0.28, 0.1, 0.25], n: 18 }, { at: [0, 0.94, 0.02], r: [0.3, 0.11, 0.28], n: 20 }], 0.3, '#4c692c', '#b0c45e', 1, 0.66, 1.06)])!,
  /** A tall neem. */
  neem: (r: Rng) => mergeGeometries([limb([[0, -0.05, 0], [-0.01, 0.4, 0], [0.01, 0.9, 0]], 0.046, 0.018, '#75614f'), limb([[0, 0.45, 0], [0.12, 0.62, 0.05], [0.2, 0.78, 0.05]], 0.02, 0.009, '#75614f', 5),
    crown(r, [{ at: [0, 1.16, 0], r: [0.21, 0.24, 0.21], n: 20 }, { at: [0.13, 0.9, 0.06], r: [0.2, 0.2, 0.19], n: 16 }, { at: [-0.13, 0.84, -0.04], r: [0.21, 0.2, 0.2], n: 16 }, { at: [0, 0.68, 0.04], r: [0.21, 0.13, 0.2], n: 11 }], 0.29, '#42682c', '#a5c454', 1, 0.55, 1.4)])!,
  coconut: (r: Rng) => palm(r, 1.12, 0.1, 15),
  oilPalm: (r: Rng) => palm(r, 0.86, 0.02, 20),
  bentPalm: (r: Rng) => palm(r, 1.02, 0.34, 14),
  /** One leafy handful at the end of a bare baobab limb. */
  tuft: (r: Rng) => crown(r, [{ at: [0, 0.3, 0], r: [0.62, 0.3, 0.62], n: 24 }, { at: [0.3, 0.12, 0.2], r: [0.36, 0.22, 0.36], n: 10 }], 0.62, '#4b6a2c', '#a4c055', 0, -0.2, 0.75),
  shrub: (r: Rng) => crown(r, [{ at: [0, 0.09, 0], r: [0.13, 0.09, 0.13], n: 15 }, { at: [0.09, 0.07, 0.05], r: [0.08, 0.06, 0.08], n: 7 }], 0.15, '#35511f', '#9db552', 0, 0, 0.24),
  thicket: (r: Rng) => crown(r, [{ at: [0, 0.12, 0], r: [0.11, 0.11, 0.11], n: 13 }, { at: [-0.1, 0.07, 0.04], r: [0.09, 0.07, 0.09], n: 8 }, { at: [0.1, 0.08, -0.03], r: [0.09, 0.07, 0.09], n: 8 }], 0.15, '#3a531f', '#b3b955', 1, 0, 0.27),
} as const;
export type FloraKind = keyof typeof KINDS;
const FLEX: Record<FloraKind, number> = { mango: 0.35, locust: 0.35, neem: 0.3, coconut: 0.45, oilPalm: 0.4, bentPalm: 0.45, tuft: 0.2, shrub: 1.4, thicket: 1.4 };
const grown = new Map<FloraKind, BufferGeometry>();
function geometryOf(kind: FloraKind) { let g = grown.get(kind); if (!g) grown.set(kind, g = KINDS[kind](createRng(kind.length * 31 + kind.charCodeAt(0)))); return g; }

export interface Planted { pos: V3; rot: number; scale: number }
/** Any number of one kind, in one draw call. */
export function Grove({ kind, items }: { kind: FloraKind; items: Planted[] }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return;
    const o = new Object3D(), c = new Color();
    items.forEach((it, i) => {
      const v = Math.sin(i * 12.9 + it.pos[0]) * 0.5 + 0.5;
      o.position.set(...it.pos); o.rotation.set(0, it.rot, 0); o.scale.set(it.scale, it.scale * (0.9 + v * 0.22), it.scale); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.setRGB(0.84 + v * 0.34, 0.9 + v * 0.14, 0.78 + v * 0.2));
    });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere();
  }, [items]);
  return <instancedMesh key={items.length} ref={ref} args={[geometryOf(kind), leafMaterial(FLEX[kind]), items.length]} castShadow receiveShadow />;
}
/** A single plant, placed by hand. */
export function Plant({ kind, position, scale = 1, rotation = 0 }: { kind: FloraKind; position: V3; scale?: number; rotation?: number }) {
  return <mesh geometry={geometryOf(kind)} material={leafMaterial(FLEX[kind])} position={position} scale={scale} rotation={[0, rotation, 0]} castShadow receiveShadow />;
}

// ---------------------------------------------------------------- Grass

/** A tuft of tapering blades: position is its shape, `aTip` how far up the blade. */
function tuft(blades: number, flower: boolean) {
  const pos: number[] = [], tip: number[] = [], col: number[] = [], root = new Color('#4d6b27'), mid = new Color('#7f9f3c'), end = new Color('#b9c763');
  const put = (p: number[][], c: Color[], k: number[]) => p.forEach((v, i) => { pos.push(...v); tip.push(k[i]); col.push(c[i].r, c[i].g, c[i].b); });
  for (let b = 0; b < blades; b++) {
    const a = b * 2.39996, r = 0.03 + (b % 4) * 0.045, h = flower ? 0.3 : 0.2 + ((b * 7) % 5) * 0.045, w = flower ? 0.008 : 0.02, lean = 0.07 + (b % 3) * 0.05, cx = Math.cos(a), sz = Math.sin(a);
    const at = (y: number, side: number, k: number) => [cx * (r + lean * k * k) - sz * side, y, sz * (r + lean * k * k) + cx * side];
    const p = [at(0, -w, 0), at(0, w, 0), at(h * 0.55, -w * 0.8, 0.55), at(h * 0.55, w * 0.8, 0.55), at(h, 0, 1)], c = [root, root, mid, mid, end], k = [0, 0, 0.55, 0.55, 1];
    const o = [0, 1, 2, 2, 1, 3, 2, 3, 4]; put(o.map(i => p[i]), o.map(i => c[i]), o.map(i => k[i]));
    if (flower) {
      const white = new Color('#ffffff'), [x, y, z] = p[4];
      for (let q = 0; q < 5; q++) { const t = (q / 5) * 6.283, u = t + 0.62, v = t - 0.62; put([[x, y, z], [x + Math.cos(v) * 0.05, y + 0.018, z + Math.sin(v) * 0.05], [x + Math.cos(u) * 0.05, y + 0.018, z + Math.sin(u) * 0.05]], [new Color('#e8a92c'), white, white], [2, 2, 2]); }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3)); g.setAttribute('aTip', new BufferAttribute(new Float32Array(tip), 1));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

const field = { uFocus: { value: new Vector3() } };
/** How much grass each level of detail draws: tufts, and how far they reach around the farmer. */
const SWARD = { high: [15_000, 21], mid: [6_500, 17], low: [2_400, 14] } as const;

/** Grass that is always thick where the farmer is: one square of it that wraps around them as they walk, let through only where `mask` says grass grows. */
export function Meadow({ mask }: { mask: { tex: DataTexture; at: [number, number, number, number] } }) {
  const [count, reach] = SWARD[useQuality()];
  return <><Sward mask={mask} count={count} reach={reach} blades={8} /><Sward mask={mask} count={Math.round(count / 26)} reach={reach} blades={3} flower /></>;
}

function Sward({ mask, count, reach, blades, flower = false }: { mask: { tex: DataTexture; at: [number, number, number, number] }; count: number; reach: number; blades: number; flower?: boolean }) {
  const ref = useRef<InstancedMesh>(null), geometry = useMemo(() => tuft(blades, flower), [blades, flower]);
  const material = useMemo(() => {
    const m = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.9, envMapIntensity: 0.5 });
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, wind, field, { uMask: { value: mask.tex }, uAt: { value: mask.at } });
      shader.vertexShader = `uniform float uTime; uniform float uWind; uniform vec3 uFocus; uniform sampler2D uMask; uniform vec4 uAt; attribute float aTip;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `
        vec3 transformed = position;
        // This tuft's own spot, moved by whole squares to the one nearest the farmer.
        vec2 seat = instanceMatrix[3].xz; seat += floor((uFocus.xz - seat) / ${(reach * 2).toFixed(1)} + 0.5) * ${(reach * 2).toFixed(1)};
        float grows = texture2D(uMask, (seat - uAt.xy) / uAt.zw).r;
        if (seat.x < uAt.x || seat.y < uAt.y || seat.x > uAt.x + uAt.z || seat.y > uAt.y + uAt.w) grows = 0.0;
        float patchy = 0.72 + 0.4 * sin(seat.x * 0.61 + 1.3) * cos(seat.y * 0.53) + 0.2 * sin(seat.x * 1.7 - seat.y * 1.3);
        float tall = smoothstep(0.12, 0.3, grows) * (0.3 + grows * 0.85) * clamp(patchy, 0.35, 1.3) * smoothstep(${reach.toFixed(1)}, ${(reach * 0.78).toFixed(1)}, length(seat - uFocus.xz));
        transformed.y *= tall; transformed.xz *= min(1.0, tall * 1.5);
        vec2 shift = seat - instanceMatrix[3].xz;
        float blow = aTip * aTip * uWind * tall * 1.5, gust = 0.55 + 0.45 * sin(uTime * 0.9 + seat.x * 0.22 + seat.y * 0.1);
        vec2 lean = vec2(gust * (0.6 + sin(uTime * 2.0 + seat.x * 0.8 + seat.y * 0.6)), 0.5 * cos(uTime * 1.5 + seat.y * 0.7)) * blow;
        // Blades part round the farmer's feet.
        vec2 away = seat - uFocus.xz; float near = 1.0 - smoothstep(0.15, 0.75, length(away)); lean += normalize(away + 0.001) * near * aTip * 0.22; transformed.y *= 1.0 - near * 0.45;
      `).replace('#include <project_vertex>', `
        vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0); mvPosition.xz += shift + lean; if (tall < 0.05) mvPosition.y = -50.0;
        vec4 inWorld = mvPosition; mvPosition = viewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;
      `).replace('#include <worldpos_vertex>', `vec4 worldPosition = inWorld;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', ONE_SIDED);
    };
    m.customProgramCacheKey = () => `sward${reach}`;
    return m;
  }, [mask, reach]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return;
    const rng = createRng(flower ? 77 : 909), o = new Object3D(), c = new Color(), petals = ['#fff6e0', '#ffd34d', '#f29ac0', '#fff6e0', '#c9a6f0'].map(x => new Color(x));
    for (let i = 0; i < count; i++) {
      o.position.set(rng.range(-reach, reach), 0, rng.range(-reach, reach)); o.rotation.y = rng.range(0, 6.3); o.scale.setScalar(rng.range(0.75, 1.45)); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      const v = rng.next(); m.setColorAt(i, flower ? petals[Math.floor(v * petals.length)] : c.setRGB(0.82 + v * 0.42, 0.88 + v * 0.18, 0.72 + v * 0.2));
    }
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [count, reach, flower]);
  useFrame(() => {
    const at = view.mode === 'inspect' ? view.inspectFocus : player.pos;
    field.uFocus.value.set(at.x, 0, at.z);
    if (ref.current) ref.current.visible = view.mode !== 'map';
  });
  // The material is a prop, not an argument: buying land changes it, and a new argument would build the mesh again with every tuft at zero.
  return <instancedMesh key={count} ref={ref} args={[undefined, undefined, count]} geometry={geometry} material={material} receiveShadow frustumCulled={false} />;
}

