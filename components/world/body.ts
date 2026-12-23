// The people of the game: rounded, jointed bodies built in code. Each person is one skinned mesh, so a crowd
// costs one draw call apiece. World units; feet at y = 0, facing +z, so the left hand is at +x.
import { Bone, BufferAttribute, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, Matrix4, Euler, Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const SKIN_TONES = ['#9a6440', '#86553a', '#a8734c', '#74462b', '#b07d55'];

type Hair = 'short' | 'fade' | 'afro' | 'bun' | 'braids' | 'puffs' | 'none';
interface Look { female?: boolean; hair: Hair; beard?: boolean; glasses?: boolean; outfit: 'shirt' | 'kaftan' | 'overalls' | 'wrapper' | 'dress'; top: string; trim: string; bottom: string; shoe: string; build?: number }

/** Keys are saved in player profiles, so they must not change. */
export const LOOKS: Record<string, Look> = {
  'male-a': { hair: 'fade', outfit: 'shirt', top: '#2f7d57', trim: '#f2e6c4', bottom: '#4a4038', shoe: '#2c211b' },
  'male-b': { hair: 'short', beard: true, outfit: 'shirt', top: '#d98a2b', trim: '#fff1cf', bottom: '#33475c', shoe: '#2a2a2c', build: 1.08 },
  'male-c': { hair: 'short', outfit: 'overalls', top: '#e3d3a8', trim: '#c98d2f', bottom: '#2f5d86', shoe: '#3a2a1e' },
  'male-d': { hair: 'fade', glasses: true, outfit: 'shirt', top: '#b8412d', trim: '#f0c65a', bottom: '#2c3540', shoe: '#e9e4d8' },
  'male-e': { hair: 'short', outfit: 'overalls', top: '#f1ead8', trim: '#d9a83a', bottom: '#3d6b45', shoe: '#4a3220' },
  'male-f': { hair: 'none', beard: true, outfit: 'kaftan', top: '#e9e2cf', trim: '#a4752a', bottom: '#dcd2b8', shoe: '#5b3a22' },
  'female-a': { female: true, hair: 'puffs', outfit: 'dress', top: '#2f7fa8', trim: '#f4c84a', bottom: '#2f7fa8', shoe: '#7a4526' },
  'female-b': { female: true, hair: 'bun', outfit: 'shirt', top: '#f4f1e8', trim: '#1d3a5f', bottom: '#1d3a5f', shoe: '#22252b' },
  'female-c': { female: true, hair: 'afro', outfit: 'overalls', top: '#e58a4a', trim: '#f6dca0', bottom: '#5b6d3a', shoe: '#4a3220' },
  'female-d': { female: true, hair: 'braids', outfit: 'wrapper', top: '#1f6f8b', trim: '#f0d79a', bottom: '#c4553a', shoe: '#8a5a2a' },
  'female-e': { female: true, hair: 'bun', outfit: 'wrapper', top: '#c9347a', trim: '#ffd36a', bottom: '#5a2c82', shoe: '#8a5a2a' },
  'female-f': { female: true, hair: 'braids', outfit: 'shirt', top: '#6a4aa0', trim: '#f0c65a', bottom: '#6e5a3c', shoe: '#3a2a1e' },
};

export const BONES = ['hips', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'thighR', 'shinR'] as const;
export type BoneName = (typeof BONES)[number];
const B = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>;
export const HIP_Y = 0.8;
const KNEE = 0.43, CHEST = 0.93, SHOULDER = 1.2, ELBOW = 0.96, NECK = 1.27, WRIST = 0.73, SHOULDER_X = 0.185, HIP_X = 0.085;
/** Joint positions while standing, relative to the feet. */
const JOINT: Record<BoneName, [number, number, number]> = {
  hips: [0, HIP_Y, 0], chest: [0, CHEST, 0], head: [0, NECK, 0.005],
  armL: [SHOULDER_X, SHOULDER, 0], foreL: [SHOULDER_X, ELBOW, 0], armR: [-SHOULDER_X, SHOULDER, 0], foreR: [-SHOULDER_X, ELBOW, 0],
  thighL: [HIP_X, HIP_Y, 0], shinL: [HIP_X, KNEE, 0], thighR: [-HIP_X, HIP_Y, 0], shinR: [-HIP_X, KNEE, 0],
};
const PARENT: Partial<Record<BoneName, BoneName>> = { chest: 'hips', head: 'chest', armL: 'chest', armR: 'chest', foreL: 'armL', foreR: 'armR', thighL: 'hips', thighR: 'hips', shinL: 'thighL', shinR: 'thighR' };

export function makeBones(): Bone[] {
  const bones = BONES.map(name => { const b = new Bone(); b.name = name; return b; });
  // Arms twist about their own length last, so hands can reach the hips or the face.
  bones[B.armL].rotation.order = bones[B.armR].rotation.order = 'XZY';
  BONES.forEach((name, i) => {
    const at = JOINT[name], up = PARENT[name], from = up ? JOINT[up] : [0, 0, 0];
    bones[i].position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
    if (up) bones[B[up]].add(bones[i]);
  });
  return bones;
}

/** Two bones pull on each point, `k` being the share of the second. Skirts hang from a third as well, with its own share. */
type Pull = [a: number, b: number, k: number, c?: number, kc?: number];
const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const joint = (upper: BoneName, lower: BoneName, at: number, soft = 0.06) => (_x: number, y: number): Pull => [B[upper], B[lower], smooth((at + soft - y) / (2 * soft))];
const rigid = (bone: BoneName) => (): Pull => [B[bone], B[bone], 0];

function skin(g: BufferGeometry, pull: (x: number, y: number) => Pull, color: string | ((x: number, y: number, z: number) => string)): BufferGeometry {
  const p = g.attributes.position, n = p.count, index = new Uint16Array(n * 4), weight = new Float32Array(n * 4), rgb = new Float32Array(n * 3), c = new Color();
  if (typeof color === 'string') c.set(color);
  for (let i = 0; i < n; i++) {
    const [a, b, k, third = 0, k3 = 0] = pull(p.getX(i), p.getY(i));
    index[i * 4] = a; index[i * 4 + 1] = b; index[i * 4 + 2] = third; weight[i * 4] = 1 - k - k3; weight[i * 4 + 1] = k; weight[i * 4 + 2] = k3;
    if (typeof color !== 'string') c.set(color(p.getX(i), p.getY(i), p.getZ(i)));
    c.toArray(rgb, i * 3);
  }
  g.deleteAttribute('uv');
  g.setAttribute('skinIndex', new BufferAttribute(index, 4)); g.setAttribute('skinWeight', new BufferAttribute(weight, 4)); g.setAttribute('color', new BufferAttribute(rgb, 3));
  return g;
}

/** Stacks ellipses [y, half-width, half-depth, forward offset] into a smooth closed shape, like cloth over a body. */
type Ring = [y: number, rx: number, rz: number, z?: number];
function loft(rings: Ring[], x = 0, sides = 18, hollow = 0): BufferGeometry {
  // Extra rings between the given ones keep curves smooth and joints bending softly.
  const all: Ring[] = [];
  const at = (i: number) => rings[Math.max(0, Math.min(rings.length - 1, i))];
  const curve = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < 3; s++) {
    const t = s / 3, k = (j: 0 | 1 | 2 | 3) => curve(at(i - 1)[j] ?? 0, at(i)[j] ?? 0, at(i + 1)[j] ?? 0, at(i + 2)[j] ?? 0, t);
    all.push([rings[i][0] + (rings[i + 1][0] - rings[i][0]) * t, Math.max(0.002, k(1)), Math.max(0.002, k(2)), k(3)]);
  }
  all.push(rings[rings.length - 1]);
  const pos: number[] = [], idx: number[] = [];
  for (const [y, rx, rz, z = 0] of all) for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2; pos.push(x + Math.sin(a) * rx, y, z + Math.cos(a) * rz); }
  for (let r = 0; r < all.length - 1; r++) for (let i = 0; i < sides; i++) { const a = r * sides + i, b = r * sides + (i + 1) % sides, c = a + sides, d = b + sides; idx.push(a, b, c, b, d, c); }
  for (const [r, flip] of [[0, true], [all.length - 1, false]] as const) {
    const [y, , , z = 0] = all[r], m = pos.length / 3; pos.push(x, y + (flip ? hollow : 0), z);
    for (let i = 0; i < sides; i++) { const a = r * sides + i, b = r * sides + (i + 1) % sides; idx.push(...(flip ? [m, b, a] : [m, a, b])); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const place = (g: BufferGeometry, at: [number, number, number], scale: [number, number, number] = [1, 1, 1], rot: [number, number, number] = [0, 0, 0]) =>
  g.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...rot)), new Vector3(...scale)));
const ball = (at: [number, number, number], r: [number, number, number], w = 14, h = 10) => place(new SphereGeometry(1, w, h), at, r);
const shade = (c: string, k: number) => `#${new Color(c).multiplyScalar(k).getHexString()}`;

/** `hat`: something is worn on the head, so the hair is kept close. */
function build(look: Look, tone: string, hat: boolean): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const add = (g: BufferGeometry, pull: (x: number, y: number) => Pull, color: string | ((x: number, y: number, z: number) => string)) => { parts.push(skin(g, pull, color)); };
  const head = rigid('head'), f = !!look.female, w = (look.build ?? 1) * (f ? 0.92 : 1), dark = shade(tone, 0.62), hairColor = '#1d1512';
  const skirt = look.outfit === 'wrapper' || look.outfit === 'dress', robe = look.outfit === 'kaftan', sleeve = robe || look.outfit === 'wrapper' ? 0.8 : look.outfit === 'dress' ? 1.1 : 1.02;
  // Printed cloth: a scatter of lighter motifs, soft at the edges like wax print.
  const print = (base: string, motif: string) => (x: number, y: number, z: number) => (Math.sin(Math.atan2(x, z) * 6 + Math.round(y * 22) * 1.6) * Math.cos(y * 70) > 0.45 ? motif : base);
  const spine = (_x: number, y: number): Pull => [B.hips, B.chest, smooth((y - 0.84) / 0.18)];

  // Torso, then a shirt tail, robe or skirt.
  const bust = f ? 0.022 : 0, waist = f ? 0.108 : 0.132;
  add(loft([[0.74, 0.1, 0.085], [0.79, (f ? 0.152 : 0.14) * w, 0.108], [0.86, (f ? 0.142 : 0.137) * w, 0.103], [0.95, waist * w, 0.09], [1.06, 0.15 * w, 0.106 + bust, bust * 0.7], [1.14, 0.168 * w, 0.1 + bust * 0.4, bust * 0.3], [1.205, 0.168 * w, 0.082], [1.25, 0.1, 0.068], [1.275, 0.062, 0.056]], 0, 48), spine,
    look.outfit === 'overalls' ? (x, y, z) => (y < 0.96 || (z > 0 && y < 1.12 && Math.abs(x) < 0.1) ? look.bottom : look.top)
      : look.outfit === 'wrapper' || look.outfit === 'dress' ? (x, y, z) => (y > 1.235 ? look.trim : print(look.top, look.trim)(x, y, z))
        : (x, y, z) => (y > 1.235 || (z > 0.03 && Math.abs(x) < (robe ? 0.034 : 0.012) && y > (robe ? 1.02 : 0.88)) ? look.trim : y < 0.855 && !robe ? look.bottom : look.top));
  if (look.outfit === 'overalls') for (const x of [-0.085, 0.085]) add(new TubeGeometry(new CatmullRomCurve3([[0.9, 1.08, 0.105 + bust], [0.95, 1.15, 0.1 + bust * 0.6], [1, 1.215, 0.072], [1, 1.24, 0.01], [0.95, 1.215, -0.06], [0.8, 1.12, -0.1], [0.6, 0.97, -0.09]].map(([k, y, z]) => new Vector3(x * k, y, z))), 28, 0.015, 7), rigid('chest'), look.bottom);
  if (look.outfit === 'overalls') for (const x of [-0.08, 0.08]) add(ball([x, 1.1, 0.122 + bust], [0.014, 0.014, 0.008], 8, 6), rigid('chest'), '#e6c04a');
  if (look.outfit === 'shirt') add(loft([[0.838, 0.144 * w, 0.111], [0.85, 0.149 * w, 0.116], [0.872, 0.148 * w, 0.115], [0.884, 0.142 * w, 0.108]]), rigid('hips'), '#3a271a');
  if (skirt || robe) {
    const hem = robe ? 0.4 : look.outfit === 'dress' ? 0.45 : 0.3, wide = robe ? 0.2 : look.outfit === 'dress' ? 0.23 : 0.168;
    // Cloth follows whichever leg is nearer, and stays with the hips at the top.
    add(loft([[hem, wide, wide * 0.82], [hem + 0.02, wide, wide * 0.82], [0.6, wide * 0.93 + 0.01, 0.155], [0.74, 0.186, 0.143], [0.83, 0.168, 0.124], [0.89, 0.147 * w, 0.112], [0.93, 0.132 * w, 0.1]], 0, 24, 0.2), (x, y) => { const k = smooth((0.86 - y) / 0.2) * 0.96, left = smooth((x + 0.11) / 0.22); return [B.hips, B.thighL, k * left, B.thighR, k * (1 - left)]; },
      robe ? (_x, y) => (y < hem + 0.03 ? look.trim : look.top) : (x, y, z) => (y < hem + 0.03 || y > 0.9 ? look.trim : print(look.outfit === 'dress' ? look.top : look.bottom, look.trim)(x, y, z)));
  }

  for (const side of [1, -1] as const) {
    const L = side > 0, arm: BoneName = L ? 'armL' : 'armR', fore: BoneName = L ? 'foreL' : 'foreR', thigh: BoneName = L ? 'thighL' : 'thighR', shin: BoneName = L ? 'shinL' : 'shinR';
    const ax = side * (f ? 0.172 : SHOULDER_X), k = f ? 0.86 : 1, bend = joint(arm, fore, ELBOW), knee = joint(thigh, shin, KNEE);
    // Arm in skin, sleeve over it.
    add(loft([[WRIST - 0.01, 0.026 * k, 0.03 * k], [0.8, 0.034 * k, 0.037 * k], [0.89, 0.042 * k, 0.043 * k], [0.96, 0.039 * k, 0.041 * k], [1.06, 0.047 * k, 0.05 * k], [1.15, 0.047 * k, 0.052 * k], [1.2, 0.025, 0.03]], ax, 12), bend, tone);
    add(loft([[sleeve, (robe ? 0.072 : 0.058) * k, (robe ? 0.076 : 0.062) * k], [sleeve + 0.012, (robe ? 0.074 : 0.06) * k, (robe ? 0.078 : 0.064) * k], [1.1, 0.059 * k, 0.065 * k], [1.165, 0.055 * k, 0.062 * k], [1.205, 0.038 * k, 0.046 * k], [1.222, 0.012, 0.016]], ax, 14), bend, (_x, y) => (y < sleeve + 0.02 ? look.trim : look.top));
    // Palm, fingers and thumb.
    add(ball([ax, 0.695, 0.004], [0.022 * k, 0.045, 0.036 * k], 10, 8), rigid(fore), tone);
    add(ball([ax - side * 0.004, 0.65, 0.008], [0.017 * k, 0.036, 0.03 * k], 10, 8), rigid(fore), tone);
    add(place(new CapsuleGeometry(0.011, 0.034, 3, 8), [ax - side * 0.012, 0.69, 0.038], [1, 1, 1], [0.5, 0, 0]), rigid(fore), tone);
    // Bare shins under a skirt, trousers otherwise.
    const lx = side * HIP_X, legs = skirt ? tone : look.bottom, loose = skirt ? 0.84 : robe ? 1.06 : 1;
    add(loft([[0.075, 0.046 * loose, 0.05 * loose], [0.09, 0.05 * loose, 0.054 * loose], [0.24, 0.057 * loose, 0.064 * loose, -0.008], [0.43, 0.062 * loose, 0.066 * loose], [0.62, 0.08 * loose, 0.09 * loose], [0.77, 0.084 * loose, 0.1 * loose], [0.84, 0.06, 0.07]], lx, 14), knee, legs);
    add(loft([[0.05, 0.036, 0.04], [0.1, 0.034, 0.038]], lx, 10), rigid(shin), skirt || robe ? tone : shade(look.shoe, 1.3));
    add(ball([lx, 0.044, 0.045], [0.052, 0.042, 0.115], 14, 10), rigid(shin), skirt || robe ? tone : look.shoe);
    add(place(new CapsuleGeometry(0.052, 0.12, 4, 14), [lx, 0.012, 0.045], [1.08, 1.04, 0.24], [Math.PI / 2, 0, 0]), rigid(shin), shade(look.shoe, 0.6));
    if (skirt || robe) add(place(new TorusGeometry(0.05, 0.011, 6, 16, Math.PI), [lx, 0.03, 0.085], [1, 1.15, 1], [0.15, 0, 0]), rigid(shin), look.shoe);
  }

  // Head: skull, jaw and neck in one, then the face.
  add(loft([[1.22, 0.05, 0.05], [1.3, 0.049, 0.053, 0.002], [1.335, 0.062, 0.076, 0.012]], 0, 14), (_x, y) => [B.chest, B.head, smooth((y - 1.23) / 0.07)], tone);
  add(loft([[1.312, 0.03, 0.035, 0.05], [1.326, 0.07, 0.078, 0.032], [1.37, 0.106, 0.116, 0.018], [1.43, 0.131, 0.139, 0.01], [1.5, 0.139, 0.147, 0.004], [1.565, 0.129, 0.138], [1.615, 0.092, 0.102], [1.64, 0.03, 0.034]], 0, 22), head, tone);
  for (const side of [1, -1]) {
    add(ball([side * 0.138, 1.465, -0.002], [0.017, 0.034, 0.024], 8, 8), head, tone);
    if (f) add(ball([side * 0.146, 1.425, 0.006], [0.009, 0.012, 0.009], 8, 6), head, '#f0c040');
    add(ball([side * 0.052, 1.48, 0.131], [0.027, 0.023, 0.014], 12, 10), head, '#fbf7ee');
    add(ball([side * 0.05, 1.479, 0.141], [0.0145, 0.0165, 0.007], 10, 8), head, '#241510');
    add(ball([side * 0.046, 1.485, 0.1475], [0.004, 0.004, 0.002], 6, 5), head, '#ffffff');
    // Upper lids and brows give the face an expression from a distance.
    add(place(new TorusGeometry(0.027, f ? 0.005 : 0.0038, 6, 14, Math.PI), [side * 0.052, 1.481, 0.134], [1, 0.86, 1], [0, side * 0.3, 0]), head, f ? '#1a0f0b' : dark);
    add(place(new CapsuleGeometry(0.0058, 0.036, 3, 8), [side * 0.056, 1.526, 0.13], [1, 1, 1], [0, side * 0.36, Math.PI / 2 - side * 0.14]), head, hairColor);
    if (look.glasses) add(place(new TorusGeometry(0.034, 0.0045, 6, 20), [side * 0.052, 1.478, 0.15], [1, 0.9, 1], [0, side * 0.12, 0]), head, '#222222');
  }
  add(ball([0, 1.44, 0.15], [0.024, 0.017, 0.02], 10, 8), head, shade(tone, 0.96));
  add(ball([0, 1.462, 0.143], [0.013, 0.03, 0.015], 8, 8), head, tone);
  add(place(new TorusGeometry(0.032, 0.0075, 6, 16, Math.PI * 0.8), [0, 1.414, 0.1335], [1, 0.62, 0.8], [0.2, 0, Math.PI * 1.1]), head, f ? '#8c3a34' : shade(tone, 0.55));
  if (look.beard) add(loft([[1.303, 0.03, 0.03, 0.062], [1.32, 0.074, 0.08, 0.036], [1.362, 0.108, 0.12, 0.018], [1.385, 0.119, 0.121, 0.008]], 0, 18), head, look.hair === 'none' ? '#8f8a82' : hairColor);

  const hair = hat && look.hair !== 'none' ? 'short' : look.hair, thick = hair === 'fade' ? 0.01 : 0.013;
  if (hair !== 'none') add(place(new SphereGeometry(1, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), [0, 1.497, -0.008], [0.144 + thick, 0.15 + thick, 0.153 + thick], [-0.3, 0, 0]), head, hairColor);
  if (hair !== 'none' && hair !== 'fade') add(ball([0, 1.455, -0.06], [0.126, 0.09, 0.1], 14, 10), head, hairColor);
  if (hair === 'afro') add(ball([0, 1.575, -0.055], [0.205, 0.175, 0.18], 20, 14), head, hairColor);
  if (hair === 'bun') { add(ball([0, 1.655, -0.06], [0.076, 0.066, 0.076]), head, hairColor); add(place(new TorusGeometry(0.056, 0.012, 6, 18), [0, 1.61, -0.05], [1, 1, 1], [1.2, 0, 0]), head, look.trim); }
  if (hair === 'puffs') for (const side of [1, -1]) { add(ball([side * 0.128, 1.6, -0.05], [0.076, 0.074, 0.074]), head, hairColor); add(ball([side * 0.1, 1.57, -0.04], [0.036, 0.036, 0.036], 8, 6), head, look.trim); }
  if (hair === 'braids') for (let i = 0; i < 9; i++) {
    const a = Math.PI * (i / 8 - 0.5), bx = Math.sin(a) * 0.128, bz = -Math.cos(a) * 0.115 - 0.02;
    add(place(new CapsuleGeometry(0.0165, 0.22, 3, 8), [bx, 1.37, bz], [1, 1, 1], [0.08, 0, 0]), head, hairColor);
    add(ball([bx, 1.245, bz], [0.017, 0.013, 0.017], 8, 6), head, look.trim);
  }

  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error('character parts do not match');
  merged.computeBoundingSphere();
  return merged;
}

const cache = new Map<string, BufferGeometry>();
export function bodyGeometry(variant: string, tone: number, hat: boolean): BufferGeometry {
  const key = `${variant}:${tone % SKIN_TONES.length}:${hat}`;
  let g = cache.get(key);
  if (!g) cache.set(key, g = build(LOOKS[variant] ?? LOOKS['male-e'], SKIN_TONES[tone % SKIN_TONES.length], hat));
  return g;
}

export type CharacterAnim = 'idle' | 'walk' | 'sprint' | 'carry' | 'headload' | 'interact-right' | 'pick-up' | 'emote-yes' | 'sit' | 'chair'
  | 'sweep' | 'wave' | 'stir' | 'write' | 'water' | 'hammer' | 'stretch' | 'phone' | 'pump' | 'point' | 'hips' | 'cheer' | 'cane' | 'photo' | 'roll' | 'wave-left';

/** Joint angles in radians. For limbs, negative x swings forward; elbows bend forward and knees back. `in` twists an arm towards the body; `tilt` drops one hip. */
interface Pose { y: number; hipX: number; tilt: number; chestX: number; chestY: number; headX: number; headY: number; headZ: number; armL: number; armR: number; outL: number; outR: number; inL: number; inR: number; elbowL: number; elbowR: number; thighL: number; thighR: number; spread: number; kneeL: number; kneeR: number }
const STAND: Pose = { y: 0, hipX: 0, tilt: 0, chestX: 0, chestY: 0, headX: 0, headY: 0, headZ: 0, armL: 0, armR: 0, outL: 0.09, outR: 0.09, inL: 0, inR: 0, elbowL: 0.18, elbowR: 0.18, thighL: 0, thighR: 0, spread: 0.02, kneeL: 0.02, kneeR: 0.02 };

/** A steady pseudo-random number in 0..1 for the nth thing this person does. */
const pick = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
/** Seconds between one small habit and the next while standing about. */
const HABIT = 4.2;

/** Nobody stands like a post: weight moves from leg to leg, eyes wander, and hands find something to do. */
function idle(p: Pose, t: number, beat: number) {
  const slot = Math.floor((t + beat * 2.3) / HABIT), k = ((t + beat * 2.3) % HABIT) / HABIT, side = Math.sin((t + beat * 5) * 0.42) > 0 ? 1 : -1;
  p.tilt = side * 0.055; p.y = -0.008; p.chestX += 0.01; p.chestY = -side * 0.05;
  if (side > 0) { p.kneeR = 0.3; p.thighR = -0.17; } else { p.kneeL = 0.3; p.thighL = -0.17; }
  p.headY = (pick(slot + beat) - 0.5) * 1.1; p.headX = (pick(slot * 3 + beat) - 0.4) * 0.16; p.headZ = -side * 0.03;
  const habit = pick(slot * 7 + beat * 3), mid = k > 0.12 && k < 0.88;
  if (!mid) return;
  if (habit < 0.2) hips(p);
  else if (habit < 0.34) { p.armR = -1.9; p.elbowR = 2.05; p.inR = 0.55; p.outR = 0.35 + Math.sin(t * 5) * 0.05; p.headX = 0.1; } // wipes a brow
  else if (habit < 0.46) { p.armL = -0.55; p.armR = -0.55; p.elbowL = p.elbowR = 1.35; p.inL = p.inR = 0.75; p.headX = 0.28; p.headY = 0; } // looks at their hands
  else if (habit < 0.56) { p.armL = -0.6; p.elbowL = 1.75; p.inL = 0.9; p.headX = 0.3; p.headY = 0.35; } // checks the time
}
function hips(p: Pose) { p.outL = p.outR = 0.62; p.elbowL = p.elbowR = 1.75; p.inL = p.inR = 1.35; p.armL = p.armR = 0.12; }

/** Where the joints want to be at time `t`. `beat` offsets people so a crowd doesn't move in step. */
export function poseFor(anim: CharacterAnim, t: number, beat: number): Pose {
  const p = { ...STAND }, breath = Math.sin(t * 1.7 + beat);
  if (anim === 'walk' || anim === 'sprint' || anim === 'carry' || anim === 'headload') {
    const run = anim === 'sprint', c = t * (run ? 12.5 : 8.6) + beat, s = Math.sin(c), swing = run ? 0.95 : 0.55;
    p.thighL = -s * swing; p.thighR = s * swing;
    // The knee folds as the leg comes through, and straightens to land.
    p.kneeL = 0.1 + Math.max(0, Math.cos(c)) * (run ? 1.5 : 0.85); p.kneeR = 0.1 + Math.max(0, -Math.cos(c)) * (run ? 1.5 : 0.85);
    p.y = -0.012 - Math.abs(s) * (run ? 0.055 : 0.028); p.chestX = run ? 0.2 : 0.05; p.headX = run ? -0.12 : 0; p.chestY = s * (run ? 0.2 : 0.11); p.headY = -p.chestY; p.tilt = Math.cos(c) * 0.03;
    if (anim === 'carry') { p.armL = p.armR = -0.55; p.elbowL = p.elbowR = 1.25; p.outL = p.outR = 0.02; p.chestY = p.headY = 0; p.chestX = -0.05; }
    else {
      p.armL = s * swing * 0.9; p.armR = -s * swing * 0.9; p.elbowL = p.elbowR = run ? 1.45 : 0.35;
      // One hand steadies the load; the neck stays level.
      if (anim === 'headload') { p.armR = -2.75; p.elbowR = 0.75; p.outR = 0.38; p.chestX = p.chestY = p.headX = p.headY = 0; }
    }
    return p;
  }
  p.chestX = breath * 0.012; p.armL = breath * 0.03; p.armR = -breath * 0.03;
  switch (anim) {
    case 'interact-right': { // Working the soil: lift and drive down.
      const k = Math.sin(t * 5.2 + beat);
      p.hipX = 0.14; p.chestX = 0.34 + k * 0.12; p.headX = 0.12; p.armR = -1.15 - k * 0.5; p.armL = -0.95 - k * 0.42; p.elbowR = 0.75; p.elbowL = 0.85; p.outL = p.outR = -0.08; p.thighL = -0.32; p.thighR = 0.14; p.kneeL = 0.34; p.kneeR = 0.16; p.y = -0.03; break;
    }
    case 'pick-up': {
      const k = Math.sin(t * 3 + beat);
      p.y = -0.3; p.hipX = 0.45; p.chestX = 0.42 + k * 0.08; p.headX = -0.25; p.thighL = p.thighR = -1.65; p.kneeL = p.kneeR = 1.78; p.armR = -0.95 - k * 0.3; p.armL = -0.95 + k * 0.3; p.elbowL = p.elbowR = 0.4; p.spread = 0.14; break;
    }
    case 'emote-yes': // Talking: open hands and a nod.
      p.headX = Math.max(0, Math.sin(t * 4.4)) * 0.17; p.armR = -0.6 - Math.sin(t * 2.3) * 0.28; p.elbowR = 1.15 + Math.sin(t * 3.1) * 0.25; p.outR = 0.24; p.armL = -0.32 + Math.sin(t * 1.9) * 0.16; p.elbowL = 0.95; p.outL = 0.16; p.tilt = Math.sin(t * 0.7 + beat) * 0.04; break;
    case 'sit':
      p.y = -0.27; p.hipX = 0.12; p.chestX = 0.24; p.headX = -0.24; p.armL = p.armR = -1.12; p.elbowL = p.elbowR = 0.3; p.outL = p.outR = 0.12; p.thighL = p.thighR = -1.45; p.kneeL = p.kneeR = 1.5; p.spread = 0.16; break;
    case 'chair': { // Sitting and chatting, leaning in now and then.
      const n = Math.floor((t + beat * 3) / 3.4), lean = pick(n + beat);
      p.y = -0.36; p.chestX = 0.06 + lean * 0.22; p.headX = -lean * 0.12 + Math.max(0, Math.sin(t * 3.4 + beat)) * 0.08; p.headY = (pick(n * 5 + beat) - 0.5) * 0.9; p.thighL = p.thighR = -1.5; p.kneeL = p.kneeR = 1.5; p.spread = 0.13;
      p.armL = p.armR = -0.55; p.elbowL = p.elbowR = 1; p.inL = p.inR = 0.35;
      if (pick(n * 11 + beat) > 0.45) { p.armR = -0.95 + Math.sin(t * 4 + beat) * 0.2; p.elbowR = 1.35 + Math.sin(t * 5.3) * 0.2; p.outR = 0.25; p.inR = 0; } break;
    }
    case 'sweep': {
      const k = Math.sin(t * 3.4 + beat);
      p.hipX = 0.1; p.chestX = 0.24; p.chestY = k * 0.34; p.headX = 0.2; p.headY = -k * 0.15; p.armR = -0.72; p.armL = -1.05; p.elbowR = 0.55; p.elbowL = 0.8; p.inL = 0.55; p.inR = 0.35; p.thighL = -0.2; p.kneeL = 0.22; p.tilt = k * 0.04; break;
    }
    case 'wave':
      p.armR = -0.35; p.outR = 2.35 + Math.sin(t * 9) * 0.12; p.elbowR = 0.35 + Math.sin(t * 9) * 0.35; p.headX = -0.06; p.headZ = 0.08; p.tilt = 0.05; p.kneeR = 0.2; p.thighR = -0.1; break;
    case 'wave-left': { const w = poseFor('wave', t, beat); return { ...w, armL: w.armR, armR: -0.2, outL: w.outR, outR: 0.12, elbowL: w.elbowR, elbowR: 0.6, headZ: -w.headZ, tilt: -w.tilt, kneeL: w.kneeR, kneeR: 0.02, thighL: w.thighR, thighR: 0 }; }
    case 'roll': { // Pushing a wheelchair along.
      const k = Math.sin(t * 4.2 + beat);
      p.y = -0.36; p.chestX = 0.2 + k * 0.1; p.headX = -0.12; p.thighL = p.thighR = -1.5; p.kneeL = p.kneeR = 1.5; p.spread = 0.08; p.armL = p.armR = -0.25 - k * 0.5; p.elbowL = p.elbowR = 0.7 - k * 0.3; p.outL = p.outR = 0.28; break;
    }
    case 'stir': {
      const a = t * 3.1 + beat;
      p.chestX = 0.2; p.headX = 0.22; p.armR = -0.95 + Math.sin(a) * 0.16; p.outR = 0.1 + Math.cos(a) * 0.14; p.elbowR = 0.72 + Math.cos(a) * 0.12; p.inR = 0.4; p.armL = -0.6; p.elbowL = 0.9; p.outL = 0.16; p.tilt = Math.sin(a * 0.5) * 0.04; break;
    }
    case 'write': {
      const looking = (t + beat * 2) % 6 > 4;
      p.armL = -0.62; p.elbowL = 1.4; p.inL = 0.75; p.armR = -0.72; p.elbowR = 1.45 + (looking ? 0 : Math.sin(t * 11) * 0.05); p.inR = looking ? 0.3 : 0.85 + Math.sin(t * 7) * 0.08; p.headX = looking ? -0.05 : 0.36; p.headY = looking ? Math.sin(t * 0.9 + beat) * 0.6 : 0.08; p.tilt = Math.sin(t * 0.5 + beat) * 0.05; p.kneeL = 0.16; p.thighL = -0.08; break;
    }
    case 'water': {
      const k = Math.sin(t * 1.5 + beat);
      p.hipX = 0.08; p.chestX = 0.18; p.chestY = k * 0.35; p.headX = 0.24; p.armR = -0.95; p.elbowR = 0.35; p.outR = 0.12; p.armL = -0.35; p.elbowL = 0.6; p.outL = 0.3; p.thighL = -0.22; p.kneeL = 0.24; break;
    }
    case 'hammer': {
      const k = ((t * 1.7 + beat) % 1), up = k < 0.65 ? smooth(k / 0.65) : 1 - (k - 0.65) / 0.35;
      p.chestX = 0.22 - up * 0.08; p.headX = 0.2; p.armR = -0.75 - up * 0.85; p.elbowR = 0.6 + up * 0.9; p.armL = -0.95; p.elbowL = 0.65; p.inL = 0.5; p.kneeL = 0.2; p.thighL = -0.16; break;
    }
    case 'stretch': {
      const k = 0.5 + Math.sin(t * 1.1 + beat) * 0.5;
      p.chestX = -0.1 - k * 0.1; p.headX = -0.2; p.armL = p.armR = -2.7 - k * 0.25; p.elbowL = p.elbowR = 0.5 - k * 0.3; p.outL = p.outR = 0.22; p.inL = p.inR = 0.5; break;
    }
    case 'phone': {
      const step = Math.sin(t * 0.8 + beat);
      p.armR = -1.0; p.elbowR = 2.35; p.inR = 0.35; p.outR = 0.5; p.headZ = 0.16; p.headY = step * 0.45; p.chestY = step * 0.12; p.tilt = step * 0.05; p.armL = -0.5 - Math.sin(t * 2.2) * 0.18; p.elbowL = 1.1 + Math.sin(t * 1.7) * 0.25; p.outL = 0.22; break;
    }
    case 'pump': {
      const k = Math.sin(t * 3.6 + beat);
      p.hipX = 0.1 + k * 0.08; p.chestX = 0.2 + k * 0.16; p.headX = -0.05; p.armL = p.armR = -1.25 + k * 0.4; p.elbowL = p.elbowR = 0.4 - k * 0.18; p.inL = p.inR = 0.25; p.thighL = -0.28; p.kneeL = 0.3 + k * 0.1; p.y = -0.02 - k * 0.02; break;
    }
    case 'point': {
      const k = Math.sin(t * 1.3 + beat);
      p.armR = -1.5 + k * 0.05; p.outR = 0.3; p.elbowR = 0.06; p.headY = -0.25; p.armL = 0.1; p.outL = 0.6; p.elbowL = 1.75; p.inL = 1.35; p.chestY = -0.12; p.tilt = 0.05; p.kneeR = 0.22; p.thighR = -0.12; break;
    }
    case 'hips': idle(p, t, beat); hips(p); break;
    case 'cheer': {
      const k = Math.abs(Math.sin(t * 6 + beat));
      p.y = k * 0.16 - 0.03; p.armL = p.armR = -2.6 - Math.sin(t * 12 + beat) * 0.25; p.outL = p.outR = 0.4; p.elbowL = p.elbowR = 0.35; p.kneeL = p.kneeR = 0.35 * (1 - k); p.thighL = p.thighR = -0.18 * (1 - k); p.headX = -0.15; break;
    }
    case 'cane': idle(p, t, beat); p.armR = -0.62; p.elbowR = 0.75; p.outR = 0.12; p.inR = 0.1; p.chestX = 0.1; break;
    case 'photo': p.armL = p.armR = -1.05; p.elbowL = p.elbowR = 1.55; p.inL = p.inR = 0.5; p.chestX = 0.08; p.chestY = Math.sin(t * 0.6 + beat) * 0.25; p.headX = 0.06; p.thighL = -0.24; p.kneeL = 0.3; p.y = -0.03; break;
    default: idle(p, t, beat);
  }
  return p;
}

/** How quickly limbs follow. Unhurried people settle into things; walkers snap along. */
export const paceOf = (anim: CharacterAnim) => (anim === 'idle' || anim === 'hips' || anim === 'cane' || anim === 'chair' || anim === 'write' ? 4.5 : anim === 'wave' || anim === 'phone' || anim === 'point' ? 9 : 14);

export function applyPose(bones: Bone[], p: Pose, ease: number) {
  const turn = (name: BoneName, x: number, y = 0, z = 0) => { const r = bones[B[name]].rotation; r.x += (x - r.x) * ease; r.y += (y - r.y) * ease; r.z += (z - r.z) * ease; };
  const hips = bones[B.hips]; hips.position.y += (HIP_Y + p.y - hips.position.y) * ease;
  turn('hips', p.hipX, 0, p.tilt); turn('chest', p.chestX, p.chestY, -p.tilt * 1.4); turn('head', p.headX, p.headY, p.headZ);
  turn('armL', p.armL - p.hipX, -p.inL, p.outL); turn('armR', p.armR - p.hipX, p.inR, -p.outR); turn('foreL', -p.elbowL); turn('foreR', -p.elbowR);
  turn('thighL', p.thighL - p.hipX, 0, p.spread - p.tilt); turn('thighR', p.thighR - p.hipX, 0, -p.spread - p.tilt); turn('shinL', p.kneeL); turn('shinR', p.kneeR);
}
