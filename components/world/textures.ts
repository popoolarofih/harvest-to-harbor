import { CanvasTexture, RepeatWrapping, SRGBColorSpace, Color, type Texture } from 'three';
import { createRng } from '../../game/rng';

// Every surface texture is painted in code at load: nothing to download, and they all tile.
// Textures are shared between meshes, so they are cached for the life of the page.
const cache = new Map<string, Texture>();
const once = (key: string, make: () => Texture) => { let t = cache.get(key); if (!t) cache.set(key, t = make()); return t; };

/** Tiling fractal noise, 0-1, as a size x size height field. */
function heightField(size: number, cells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(size * size), rng = createRng(seed);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++, cells *= 2, amp *= 0.5) {
    const n = cells, grid = Float32Array.from({ length: n * n }, () => rng.next());
    total += amp;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const gx = (x / size) * n, gy = (y / size) * n, x0 = Math.floor(gx), y0 = Math.floor(gy);
      const fx = gx - x0, fy = gy - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const at = (i: number, j: number) => grid[((j + n) % n) * n + ((i + n) % n)];
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx, bot = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
      out[y * size + x] += (top + (bot - top) * sy) * amp;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function paint(w: number, h: number, pixel: (x: number, y: number, out: Uint8ClampedArray, i: number) => void, color = true): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!, img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) pixel(x, y, img.data, (y * w + x) * 4);
  ctx.putImageData(img, 0, 0);
  const t = new CanvasTexture(canvas);
  t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8;
  if (color) t.colorSpace = SRGBColorSpace;
  return t;
}

const S = 256;
/** The same picture tiled differently. Clones share one image, so it is painted and uploaded only once. */
const tiled = (base: Texture, x: number, y: number) => { const t = base.clone(); t.repeat.set(x, y); t.needsUpdate = true; return t; };
/** A light grey-scale mottling to multiply over a material's own colour. */
export const grain = (repeat: number, contrast = 0.35, cells = 8, repeatY = repeat) => once(`grain${repeat}:${repeatY}:${contrast}:${cells}`, () => tiled(grainBase(contrast, cells), repeat, repeatY));
const grainBase = (contrast: number, cells: number) => once(`grain:${contrast}:${cells}`, () => {
  const h = heightField(S, cells, 5, 11 + cells);
  const t = paint(S, S, (x, y, d, i) => { const v = 255 * Math.min(1, 1 - contrast * 0.5 + (h[y * S + x] - 0.5) * 2 * contrast); d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; });
  return t;
});

export const bumps = (repeatX: number, repeatY = repeatX, strength = 3, cells = 8) => once(`n${repeatX}:${repeatY}:${strength}:${cells}`, () => tiled(bumpsBase(strength, cells), repeatX, repeatY));
const bumpsBase = (strength: number, cells: number) => once(`n:${strength}:${cells}`, () => {
  const h = heightField(S, cells, 5, 23 + cells), at = (x: number, y: number) => h[((y + S) % S) * S + ((x + S) % S)];
  const t = paint(S, S, (x, y, d, i) => {
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength * 8, dy = (at(x, y - 1) - at(x, y + 1)) * strength * 8, l = Math.hypot(dx, dy, 1);
    d[i] = (dx / l * 0.5 + 0.5) * 255; d[i + 1] = (-dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }, false);
  return t;
});

/** Dirt or asphalt with worn wheel tracks and ragged, see-through edges so it melts into the grass. */
export const roadTexture = (kind: 'dirt' | 'track' | 'tar', length: number) => once(`road:${kind}:${length}`, () => {
  const h = heightField(S, 8, 5, 5), soft = heightField(S, 4, 3, 9);
  const base = new Color(kind === 'tar' ? '#4b4a4c' : kind === 'dirt' ? '#a65a35' : '#a8764a').convertLinearToSRGB(), dark = kind === 'tar' ? 0.82 : 0.78;
  const t = paint(S, S, (x, y, d, i) => {
    const u = x / S, n = h[y * S + x], edge = Math.min(u, 1 - u) * 2;
    const rut = kind === 'track' ? Math.exp(-(((u - 0.5) / 0.22) ** 2)) * 0.5 : Math.exp(-(((u - 0.3) / 0.07) ** 2)) + Math.exp(-(((u - 0.7) / 0.07) ** 2));
    let v = 0.72 + n * 0.5; v *= 1 - rut * (1 - dark) * (0.6 + n * 0.6);
    const line = kind === 'tar' && Math.abs(u - 0.5) < 0.014 && y % 128 < 74;
    const alpha = Math.max(0, Math.min(1, (edge - 0.1 - soft[y * S + x] * (kind === 'tar' ? 0.08 : 0.28)) * (kind === 'tar' ? 14 : 6)));
    d[i] = line ? 235 : base.r * 255 * v; d[i + 1] = line ? 225 : base.g * 255 * v; d[i + 2] = line ? 200 : base.b * 255 * v; d[i + 3] = alpha * 255;
  });
  t.repeat.set(1, Math.max(1, Math.round(length / 5)));
  return t;
});

/** A soft-edged blot, for yards and paths: alpha fades out raggedly towards the border. */
export const patchAlpha = () => once('patch', () => {
  const soft = heightField(S, 8, 4, 31);
  const t = paint(S, S, (x, y, d, i) => {
    const e = Math.min(x, S - 1 - x, y, S - 1 - y) / S, v = Math.max(0, Math.min(1, (e - soft[y * S + x] * 0.09) * 22)) * 255;
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }, false);
  return t;
});

/** Turf seen from above: thousands of short blades over mottled earth, tinted by the ground's own colour. */
export const turf = (repeat: number) => once(`turf${repeat}`, () => {
  const n = 512, canvas = document.createElement('canvas'), rng = createRng(63), h = heightField(n, 6, 4, 17); canvas.width = canvas.height = n;
  const g = canvas.getContext('2d')!, img = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = 0.6 + h[i] * 0.36; img.data[i * 4] = v * 236; img.data[i * 4 + 1] = v * 232; img.data[i * 4 + 2] = v * 205; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0); g.lineCap = 'round';
  for (let i = 0; i < 9_000; i++) {
    const x = rng.range(0, n), y = rng.range(0, n), a = rng.range(0, 6.283), l = rng.range(5, 13), v = rng.range(0.45, 1) * (0.75 + h[Math.floor(y) * n + Math.floor(x)] * 0.5);
    g.strokeStyle = `rgba(${Math.min(255, v * 250)},${Math.min(255, v * 255)},${Math.min(255, v * 190)},.55)`; g.lineWidth = rng.range(1, 2.2);
    for (const dx of x < 14 ? [0, n] : x > n - 14 ? [0, -n] : [0]) for (const dy of y < 14 ? [0, n] : y > n - 14 ? [0, -n] : [0]) { g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); g.stroke(); }
  }
  const t = new CanvasTexture(canvas); t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 8; t.colorSpace = SRGBColorSpace; t.repeat.set(repeat, repeat);
  return t;
});

export const cloudTextureUrl = (() => {
  let url: string | null = null;
  return () => {
    if (url) return url;
    const h = heightField(128, 4, 5, 77);
    const t = paint(128, 128, (x, y, d, i) => {
      const r = Math.hypot(x - 64, y - 64) / 64, a = Math.max(0, 1 - r) ** 1.4 * (0.35 + h[y * 128 + x] * 1.1);
      d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.min(1, a) * 255;
    });
    url = (t.image as HTMLCanvasElement).toDataURL();
    t.dispose();
    return url;
  };
})();

/** An emoji as a texture. 3D text would have to download an emoji font; the browser already has one. */
export const emojiTexture = (emoji: string) => once(`emoji:${emoji}`, () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '96px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 64, 70);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
});

/** A soft round falloff for light pools. */
export const glowTexture = () => once('glow', () => paint(64, 64, (x, y, d, i) => {
  const a = Math.max(0, 1 - Math.hypot(x - 32, y - 32) / 32) ** 2;
  d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = a * 255;
}));
