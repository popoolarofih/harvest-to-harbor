type Box = readonly [number, number, number, number];
type Point = [number, number];
interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number }

const CELL = 0.5;
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

const inside = (x: number, z: number, boxes: readonly Box[], r: number) => boxes.some(([a, b, c, d]) => x > a - r && x < c + r && z > b - r && z < d + r);

/** True when a walker of radius `r` can go straight from a to b. */
export function clearLine([ax, az]: Point, [bx, bz]: Point, boxes: readonly Box[], r: number) {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2));
  for (let i = 1; i <= n; i++) if (inside(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, boxes, r)) return false;
  return true;
}

/**
 * Corner points of a walk from `from` to `to` around everything solid, ending at `to` or, when that is inside something
 * or walled off, at the nearest spot that can be reached. A* over half-metre squares, then pulled straight.
 */
export function findPath(from: Point, to: Point, boxes: readonly Box[], bounds: Bounds, r = 0.4): Point[] {
  if (clearLine(from, to, boxes, r)) return [to];
  const w = Math.floor((bounds.maxX - bounds.minX) / CELL) + 1, h = Math.floor((bounds.maxZ - bounds.minZ) / CELL) + 1;
  const cx = (x: number) => Math.max(0, Math.min(w - 1, Math.round((x - bounds.minX) / CELL))), cz = (z: number) => Math.max(0, Math.min(h - 1, Math.round((z - bounds.minZ) / CELL)));
  const at = (i: number): Point => [bounds.minX + (i % w) * CELL, bounds.minZ + Math.floor(i / w) * CELL];
  const solid = new Uint8Array(w * h);
  for (const [a, b, c, d] of boxes) {
    const x0 = Math.max(0, Math.ceil((a - r - bounds.minX) / CELL)), x1 = Math.min(w - 1, Math.floor((c + r - bounds.minX) / CELL));
    const z0 = Math.max(0, Math.ceil((b - r - bounds.minZ) / CELL)), z1 = Math.min(h - 1, Math.floor((d + r - bounds.minZ) / CELL));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) solid[z * w + x] = 1;
  }
  const start = cz(from[1]) * w + cx(from[0]), gx = cx(to[0]), gz = cz(to[1]), goal = gz * w + gx;
  const far = (i: number) => { const dx = Math.abs((i % w) - gx), dz = Math.abs(Math.floor(i / w) - gz); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  const cost = new Float32Array(w * h).fill(Infinity), prev = new Int32Array(w * h).fill(-1), done = new Uint8Array(w * h);
  // Buckets by whole cost: plenty for a grid this small, and no heap to maintain.
  const buckets: number[][] = [];
  const push = (i: number) => (buckets[Math.floor(cost[i] + far(i))] ??= []).push(i);
  cost[start] = 0; push(start);
  let best = start;
  for (let b = 0; b < buckets.length; b++) {
    const bucket = buckets[b];
    if (!bucket) continue;
    while (bucket.length) {
      const i = bucket.pop()!;
      if (done[i]) continue;
      done[i] = 1;
      if (far(i) < far(best)) best = i;
      if (i === goal) { b = buckets.length; break; }
      const x = i % w, z = Math.floor(i / w);
      for (const [dx, dz] of STEPS) {
        const nx = x + dx, nz = z + dz, n = nz * w + nx;
        if (nx < 0 || nz < 0 || nx >= w || nz >= h || solid[n] || done[n]) continue;
        // No squeezing diagonally past a corner.
        if (dx && dz && (solid[z * w + nx] || solid[nz * w + x])) continue;
        const c = cost[i] + (dx && dz ? 1.414 : 1);
        if (c < cost[n] - 1e-4) { cost[n] = c; prev[n] = i; push(n); }
      }
    }
  }
  const cells: Point[] = [];
  for (let i = best; i !== -1; i = prev[i]) cells.unshift(at(i));
  if (best === goal && !inside(to[0], to[1], boxes, r)) cells.push(to);
  const path: Point[] = [];
  let here = from;
  for (let i = 0; i < cells.length;) {
    let j = cells.length - 1;
    while (j > i && !clearLine(here, cells[j], boxes, r)) j--;
    path.push(here = cells[j]);
    i = j + 1;
  }
  return path;
}

export const pathLength = (from: Point, path: Point[]) => path.reduce((t, p, i) => t + Math.hypot(p[0] - (path[i - 1] ?? from)[0], p[1] - (path[i - 1] ?? from)[1]), 0);
