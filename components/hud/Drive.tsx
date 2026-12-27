'use client';
import { X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DRIVE_GOOD, drivePay, money } from '../../game/simulation';
import { playLorry, playReward } from '../../lib/audio';
import { useGameStore } from '../../stores/gameStore';
import { reducedMotion } from '../../stores/session';

/** Seconds from Kafanchan to Lagos, and how fast the road comes up, in road units a second. */
const TRIP = 45, SPEED = 26, SEG = 3, FAR = 60, TRUCK = 0.42;
type Kind = 'hole' | 'goat' | 'danfo' | 'tanker' | 'okada' | 'broken';
/** `t` is the moment the truck draws level with it, `x` where it is across the road, from -1 to 1. */
interface Thing { t: number; x: number; kind: Kind; hit?: boolean }
const THINGS: Record<Kind, { w: number; v: number; hurt: number; says: string }> = {
  hole: { w: 0.3, v: 0, hurt: 6, says: 'Pothole! −6' }, goat: { w: 0.16, v: 0, hurt: 10, says: 'Goat! −10' }, danfo: { w: 0.42, v: 14, hurt: 14, says: 'You hit a danfo −14' },
  tanker: { w: 0.48, v: 9, hurt: 14, says: 'You hit a tanker −14' }, okada: { w: 0.16, v: 16, hurt: 12, says: 'Mind the okada! −12' }, broken: { w: 0.42, v: 0, hurt: 14, says: 'A broken-down car −14' },
};
const TOWNS: [number, string][] = [[0.17, 'Akwanga'], [0.33, 'Abuja'], [0.5, 'Lokoja'], [0.66, 'Akure'], [0.82, 'Ibadan'], [0.95, 'Lagos']];
const LANES = [-0.62, 0, 0.62];

function course(): Thing[] {
  const out: Thing[] = []; let t = 2.6, last = 1;
  while (t < TRIP - 1.6) {
    const k = t / TRIP, roll = Math.random(), kind: Kind = roll < 0.36 ? 'hole' : roll < 0.48 ? 'goat' : roll < 0.68 ? 'danfo' : roll < 0.8 ? 'tanker' : roll < 0.9 ? 'okada' : 'broken';
    const lane = Math.random() < 0.55 ? last : Math.floor(Math.random() * 3);
    out.push({ t, x: LANES[lane], kind });
    // Now and then two lanes are taken: there is always a third.
    if (Math.random() < 0.18 + k * 0.32) out.push({ t: t + 0.02, x: LANES[(lane + (Math.random() < 0.5 ? 1 : 2)) % 3], kind: Math.random() < 0.6 ? 'hole' : 'danfo' });
    last = Math.floor(Math.random() * 3); t += 1.15 - k * 0.42 + Math.random() * 0.3;
  }
  return out;
}

const mix = (a: number[], b: number[], k: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;
const curve = (z: number) => Math.sin(z * 0.0085) * 0.9 + Math.sin(z * 0.021 + 1) * 0.5;
const hill = (z: number) => Math.sin(z * 0.013) * 1.6 + Math.sin(z * 0.031 + 2) * 0.6;
const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

type Pen = CanvasRenderingContext2D;
const box = (g: Pen, x: number, y: number, w: number, h: number, c: string, r = 0) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };

/** Everything stands on (x, y), `u` pixels to one road unit. */
function drawThing(g: Pen, kind: Kind, x: number, y: number, u: number, now: number) {
  const w = THINGS[kind].w * u;
  if (kind === 'hole') {
    g.fillStyle = '#2b2724'; g.beginPath(); g.ellipse(x, y, w / 2, w * 0.13, 0, 0, 7); g.fill();
    g.fillStyle = '#5d4b38'; g.beginPath(); g.ellipse(x, y + w * 0.02, w * 0.36, w * 0.07, 0, 0, 7); g.fill();
    return;
  }
  g.fillStyle = 'rgba(20,16,12,.32)'; g.beginPath(); g.ellipse(x, y, w * 0.6, w * 0.12, 0, 0, 7); g.fill();
  if (kind === 'goat') {
    const step = Math.sin(now * 12) * w * 0.1;
    for (const k of [-0.32, -0.12, 0.16, 0.34]) box(g, x + k * w * 1.5 + (k > 0 ? step : -step), y - w * 0.6, w * 0.11, w * 0.6, '#4a2f1f');
    box(g, x - w * 0.62, y - w * 1.12, w * 1.24, w * 0.6, '#8a4a2a', w * 0.22); box(g, x + w * 0.45, y - w * 1.5, w * 0.36, w * 0.55, '#9a5632', w * 0.12);
    box(g, x + w * 0.46, y - w * 1.68, w * 0.07, w * 0.24, '#e9e0cf'); box(g, x + w * 0.64, y - w * 1.68, w * 0.07, w * 0.24, '#e9e0cf');
    return;
  }
  if (kind === 'okada') {
    box(g, x - w * 0.12, y - w * 0.95, w * 0.24, w * 0.95, '#1b1b1d', w * 0.1); box(g, x - w * 0.34, y - w * 2.1, w * 0.68, w * 1.1, '#256a9c', w * 0.2);
    box(g, x - w * 0.5, y - w * 1.15, w, w * 0.2, '#b51f1f', w * 0.08); g.fillStyle = '#f0b93a'; g.beginPath(); g.arc(x, y - w * 2.35, w * 0.28, 0, 7); g.fill();
    return;
  }
  const tall = kind === 'tanker' ? 1.2 : kind === 'danfo' ? 0.98 : 0.72, h = w * tall, body = { danfo: '#f2b01e', tanker: '#c9ced3', broken: '#7d8a96' }[kind as 'danfo'];
  box(g, x - w * 0.44, y - w * 0.2, w * 0.2, w * 0.22, '#17181a', w * 0.04); box(g, x + w * 0.24, y - w * 0.2, w * 0.2, w * 0.22, '#17181a', w * 0.04);
  if (kind === 'tanker') {
    g.fillStyle = body; g.beginPath(); g.ellipse(x, y - h * 0.56, w * 0.5, h * 0.44, 0, 0, 7); g.fill(); g.fillStyle = '#e8ebee'; g.beginPath(); g.ellipse(x, y - h * 0.58, w * 0.36, h * 0.32, 0, 0, 7); g.fill();
    box(g, x - w * 0.26, y - h * 0.66, w * 0.52, h * 0.16, '#c62f35'); box(g, x - w * 0.5, y - h * 0.2, w, h * 0.08, '#3c3f45');
  } else {
    box(g, x - w * 0.5, y - h, w, h * 0.88, body, w * 0.09); box(g, x - w * 0.4, y - h * 0.9, w * 0.8, h * 0.32, '#22313f', w * 0.05);
    if (kind === 'danfo') { box(g, x - w * 0.5, y - h * 0.46, w, h * 0.05, '#17181a'); box(g, x - w * 0.5, y - h * 0.36, w, h * 0.05, '#17181a'); }
    else { box(g, x - w * 0.46, y - h * 1.12, w * 0.92, h * 0.16, '#6a7680'); for (const k of [-0.85, 0.85]) { g.fillStyle = '#3f7a3a'; g.beginPath(); g.arc(x + k * w, y - w * 0.1, w * 0.16, 0, 7); g.fill(); } }
  }
  for (const k of [-0.42, 0.3]) box(g, x + k * w, y - h * 0.28, w * 0.12, h * 0.09, '#e0402f');
}

function drawSide(g: Pen, n: number, x: number, y: number, u: number) {
  const r = hash(n * 3.1), s = u * (0.8 + hash(n) * 0.5);
  if (r < 0.32) { // oil palm
    box(g, x - s * 0.05, y - s * 1.5, s * 0.1, s * 1.5, '#6d523a'); g.strokeStyle = '#2f7038'; g.lineWidth = Math.max(1, s * 0.09); g.lineCap = 'round';
    for (let i = 0; i < 7; i++) { const a = -2.9 + i * 0.44; g.beginPath(); g.moveTo(x, y - s * 1.5); g.quadraticCurveTo(x + Math.cos(a) * s * 0.4, y - s * 1.75 + Math.sin(a) * s * 0.22, x + Math.cos(a) * s * 0.66, y - s * 1.36 + Math.sin(a) * s * 0.12); g.stroke(); }
  } else if (r < 0.68) { // mango or neem
    box(g, x - s * 0.07, y - s * 0.7, s * 0.14, s * 0.7, '#5b4330'); g.fillStyle = hash(n * 7) > 0.5 ? '#3c7a35' : '#4d8a3c';
    for (const [a, b, c] of [[-0.3, 0.86, 0.36], [0.3, 0.9, 0.38], [0, 1.18, 0.42]]) { g.beginPath(); g.arc(x + a * s, y - b * s, c * s, 0, 7); g.fill(); }
  } else if (r < 0.86) { // kiosk
    const c = ['#d9582b', '#27407a', '#2a7a46', '#e3b04b'][Math.floor(hash(n * 5) * 4)];
    box(g, x - s * 0.4, y - s * 0.72, s * 0.8, s * 0.72, '#d8c7a0'); box(g, x - s * 0.5, y - s * 0.86, s, s * 0.2, c); box(g, x - s * 0.26, y - s * 0.5, s * 0.52, s * 0.26, '#3a2f26');
  } else { // somebody selling by the road
    box(g, x - s * 0.13, y - s * 0.5, s * 0.26, s * 0.5, ['#d9367c', '#256a9c', '#e3b04b'][Math.floor(hash(n * 11) * 3)], s * 0.08); g.fillStyle = '#5a3825'; g.beginPath(); g.arc(x, y - s * 0.6, s * 0.1, 0, 7); g.fill(); box(g, x - s * 0.2, y - s * 0.76, s * 0.4, s * 0.08, '#c98a4a', s * 0.04);
  }
}

function drawTruck(g: Pen, x: number, y: number, u: number, lean: number, shake: number) {
  const w = TRUCK * u, h = w * 1.05;
  g.save(); g.translate(x, y + shake); g.rotate(lean * 0.05);
  g.fillStyle = 'rgba(20,16,12,.35)'; g.beginPath(); g.ellipse(0, 0, w * 0.62, w * 0.12, 0, 0, 7); g.fill();
  for (const k of [-0.47, 0.25]) box(g, k * w, -w * 0.27, w * 0.22, w * 0.3, '#17181a', w * 0.05);
  // Sacks above the tailboard, roped down.
  for (const [a, b] of [[-0.3, 0.98], [0, 1.02], [0.3, 0.97], [-0.15, 1.13], [0.16, 1.14]]) { g.fillStyle = a > 0 ? '#d3b98a' : '#c6a873'; g.beginPath(); g.ellipse(a * w, -b * h, w * 0.19, w * 0.11, 0, 0, 7); g.fill(); }
  box(g, -w * 0.5, -h * 0.94, w, h * 0.72, '#2a6f46', w * 0.04); for (const k of [0.4, 0.62, 0.84]) box(g, -w * 0.5, -h * k, w, h * 0.035, '#1e5535');
  box(g, -w * 0.42, -h * 0.76, w * 0.84, h * 0.19, '#f6e6b8', w * 0.03);
  g.fillStyle = '#8b2f2f'; g.font = `800 ${w * 0.095}px Archivo, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NO FOOD FOR LAZY MAN', 0, -h * 0.66, w * 0.78);
  box(g, -w * 0.52, -h * 0.25, w * 1.04, h * 0.09, '#3c3f45'); for (const k of [-0.46, 0.34]) box(g, k * w, -h * 0.35, w * 0.12, h * 0.08, '#e0402f');
  g.restore();
}

interface Run { t: number; x: number; aim: number | null; keys: number; score: number; shake: number; lean: number; things: Thing[] }
const fresh = (): Run => ({ t: 0, x: 0, aim: null, keys: 0, score: 100, shake: 0, lean: 0, things: course() });

function paint(g: Pen, W: number, H: number, r: Run) {
  const k = r.t / TRIP, pos = r.t * SPEED, sky = H * 0.42, dusk = Math.max(0, (k - 0.62) / 0.38), dawn = Math.max(0, 1 - k / 0.22);
  const top = dawn > 0 ? mix([84, 160, 208], [120, 146, 190], dawn) : mix([84, 160, 208], [66, 62, 120], dusk), low = dawn > 0 ? mix([205, 232, 236], [250, 205, 150], dawn) : mix([205, 232, 236], [250, 158, 92], dusk);
  const air = g.createLinearGradient(0, 0, 0, sky * 1.15); air.addColorStop(0, top); air.addColorStop(1, low); g.fillStyle = air; g.fillRect(0, 0, W, H);
  // Hills at first, a city at the end.
  const far = curve(pos) * -W * 0.05 - pos * 0.12;
  const land = 1 - Math.max(0, Math.min(1, (k - 0.74) / 0.12));
  g.globalAlpha = land; g.fillStyle = mix([110, 142, 128], [92, 84, 110], dusk); g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W + 12; x += 12) g.lineTo(x, sky - (Math.sin((x - far) * 0.006) * 0.5 + 0.55) * H * 0.1 - Math.sin((x - far) * 0.019) * H * 0.018); g.lineTo(W, H); g.fill();
  g.globalAlpha = 1 - land;
  if (land < 1) for (let i = 0; i < 26; i++) { const x = ((i * 61 + far) % (W + 120) + W + 120) % (W + 120) - 60, h = H * (0.05 + hash(i) * 0.15), w = 20 + hash(i * 9) * 26; box(g, x, sky - h, w, h + 40, mix([96, 116, 140], [70, 62, 96], dusk)); g.fillStyle = `rgba(255,214,130,${0.25 + dusk * 0.6})`; for (let a = 0; a < 3; a++) for (let b = 0; b < h / 11 - 1; b++) if (hash(i * 31 + a * 7 + b) > 0.4) g.fillRect(x + 4 + a * (w / 3.4), sky - h + 6 + b * 11, 3, 4); }
  g.globalAlpha = 1;

  // The road, far to near. Each strip hides what is behind it.
  const base = Math.floor(pos / SEG), y0 = hill(pos), near = 2.6, D = H * 1.04, width = Math.min(W * 0.5, H * 0.82), cam = r.x * 0.72;
  const shade = (a: number[], b: number[]) => (n: number) => mix(n % 4 < 2 ? a : b, [70, 52, 70], dusk * 0.45);
  const grass = shade([112, 142, 62], [104, 133, 57]), edge = shade([176, 98, 56], [164, 89, 50]), tar = shade([88, 87, 88], [82, 81, 83]);
  const at = (z: number) => { const rel = Math.max(0.05, z - pos) + near, s = near / rel; return { s, y: sky + (D - sky) * s * (1 - (hill(z) - y0) * 0.16), x: W / 2 + (bend(z) - cam) * width * s }; };
  const drift = curve(pos); let slope = 0, sum = 0; const bends: number[] = [];
  for (let i = 0; i <= FAR + 1; i++) { bends.push(sum); slope += (curve(pos + i * SEG) + drift) * 0.004; sum += slope * SEG; }
  const bend = (z: number) => { const i = Math.max(0, Math.min(FAR, (z - pos) / SEG)), a = Math.floor(i); return bends[a] + (bends[a + 1] - bends[a]) * (i - a); };
  g.fillStyle = grass(0); g.fillRect(0, sky, W, H - sky);
  const things = r.things.map(o => ({ o, z: pos + (SPEED - THINGS[o.kind].v) * (o.t - r.t) })).filter(o => o.z > pos - 1.2 && o.z < pos + FAR * SEG);
  for (let i = FAR; i >= 0; i--) {
    const n = base + i, a = at(n * SEG), b = at((n + 1) * SEG), u = width * a.s;
    const strip = (half: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(a.x - half * u, a.y + 1); g.lineTo(a.x + half * u, a.y + 1); g.lineTo(b.x + half * width * b.s, b.y); g.lineTo(b.x - half * width * b.s, b.y); g.fill(); };
    if (a.y > b.y) { g.fillStyle = grass(n); g.fillRect(0, b.y, W, a.y - b.y + 1); strip(1.3, edge(n)); strip(1.04, tar(n)); if (n % 4 < 2) for (const l of [-0.33, 0.33]) { g.fillStyle = '#e9e3d2'; g.beginPath(); g.moveTo(a.x + (l - 0.018) * u, a.y); g.lineTo(a.x + (l + 0.018) * u, a.y); g.lineTo(b.x + (l + 0.018) * width * b.s, b.y); g.lineTo(b.x + (l - 0.018) * width * b.s, b.y); g.fill(); } }
    if (n % 3 === 0 && n * SEG > pos - 0.5) { const side = hash(n) > 0.5 ? 1 : -1; drawSide(g, n, a.x + side * (1.75 + hash(n * 2) * 1.3) * u, a.y, u); }
    for (const [when, name] of TOWNS) {
      const z = when * TRIP * SPEED; if (z < n * SEG || z >= (n + 1) * SEG || z < pos) continue;
      for (const side of [-1.35, 1.35]) box(g, a.x + side * u - u * 0.03, a.y - u * 1.75, u * 0.06, u * 1.75, '#8f979e');
      box(g, a.x - u * 1.4, a.y - u * 1.9, u * 2.8, u * 0.5, '#1f7a46', u * 0.05); g.fillStyle = '#fff'; g.font = `700 ${u * 0.3}px Archivo, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, a.x, a.y - u * 1.64);
    }
    for (const { o, z } of things) if (z >= n * SEG && z < (n + 1) * SEG) { const p = at(z), v = width * p.s; if (!(o.hit && o.kind === 'goat')) drawThing(g, o.kind, p.x + o.x * v, p.y, v, r.t); }
  }
  const me = at(pos); drawTruck(g, me.x + r.x * width, D - H * 0.09, width, r.lean, r.shake);
}

/** The drive to Lagos: steer round what is on the road, with a finger, the arrow keys or A and D. */
export default function Drive() {
  const s = useGameStore(), [phase, setPhase] = useState<'ready' | 'go' | 'done'>('ready'), [score, setScore] = useState(100), [ouch, setOuch] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null), run = useRef<Run | null>(null), bar = useRef<HTMLElement>(null);
  const close = useCallback(() => useGameStore.getState().play(null), []);

  useEffect(() => {
    const el = canvas.current, g = el?.getContext('2d');
    if (!el || !g) return;
    run.current ??= fresh();
    const calm = reducedMotion(); let raf = 0, last = performance.now(), told = 0;
    const size = () => { const dpr = Math.min(2, window.devicePixelRatio || 1); el.width = Math.round(el.clientWidth * dpr); el.height = Math.round(el.clientHeight * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); const watch = new ResizeObserver(size); watch.observe(el);
    const frame = (now: number) => {
      const r = run.current!, dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (phase === 'go') {
        const was = r.t, x0 = r.x; r.t = Math.min(TRIP, r.t + dt);
        const want = r.keys ? r.x + r.keys * 1.7 * dt : r.aim === null ? r.x : r.x + Math.max(-1.9 * dt, Math.min(1.9 * dt, r.aim - r.x));
        r.x = Math.max(-0.86, Math.min(0.86, want - curve(r.t * SPEED) * 0.05 * dt)); r.lean += (Math.max(-1, Math.min(1, (r.x - x0) / Math.max(dt, 0.001) / 1.7)) - r.lean) * Math.min(1, dt * 9);
        for (const o of r.things) if (!o.hit && o.t > was && o.t <= r.t && Math.abs(o.x - r.x) < (THINGS[o.kind].w + TRUCK) / 2 - 0.05) {
          o.hit = true; r.score = Math.max(0, r.score - THINGS[o.kind].hurt); r.shake = 1; told = r.t; setScore(r.score); setOuch(THINGS[o.kind].says);
        }
        if (told && r.t - told > 1.1) { told = 0; setOuch(null); }
        if (bar.current) bar.current.style.width = `${(r.t / TRIP) * 100}%`;
        if (r.t >= TRIP) { setOuch(null); setPhase('done'); playReward(); useGameStore.getState().finishDrive(r.score); }
      }
      r.shake *= Math.max(0, 1 - dt * 5);
      const shown = calm ? 0 : Math.sin(now * 0.05) * r.shake * 9 + (phase === 'go' ? Math.sin(now * 0.03) * 0.7 : 0);
      paint(g, el.clientWidth, el.clientHeight, { ...r, shake: shown });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); watch.disconnect(); };
  }, [phase]);

  useEffect(() => {
    const held = new Set<string>(), way = (c: string) => (c === 'ArrowLeft' || c === 'KeyA' ? -1 : c === 'ArrowRight' || c === 'KeyD' ? 1 : 0);
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { e.stopPropagation(); close(); return; }
      if (!way(e.code)) return;
      e.preventDefault(); e.stopPropagation();
      if (e.type === 'keydown') held.add(e.code); else held.delete(e.code);
      if (run.current) { run.current.keys = Math.sign([...held].reduce((t, c) => t + way(c), 0)); run.current.aim = null; }
    };
    window.addEventListener('keydown', key, true); window.addEventListener('keyup', key, true);
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('keyup', key, true); };
  }, [close]);

  const steer = (e: React.PointerEvent) => { const r = run.current, b = e.currentTarget.getBoundingClientRect(); if (r && phase === 'go') r.aim = Math.max(-0.86, Math.min(0.86, ((e.clientX - b.left) / b.width - 0.5) * 2.3)); };
  const start = () => { run.current = fresh(); setScore(100); setOuch(null); setPhase('go'); playLorry(); };
  const moving = s.shipments.some(x => x.stage === 'road' && x.daysLeft > 1), paid = s.village.hands.driveDay === s.day && phase === 'ready';
  return (
    <div className="modal-backdrop">
      <div className="modal drive" role="dialog" aria-modal="true" aria-label="Drive to Lagos">
        <canvas ref={canvas} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); steer(e); }} onPointerMove={e => { if (e.buttons || e.pointerType === 'touch') steer(e); }} aria-label="The road ahead" role="img" />
        <button className="close" onClick={close} aria-label="Stop driving"><X size={17} aria-hidden /></button>
        <div className="drive-top"><div className="trip" aria-hidden><i ref={bar} />{TOWNS.map(([k, n]) => <span key={n} style={{ left: `${k * 100}%` }} className={n === 'Lagos' || n === 'Abuja' ? 'named' : ''}>{n}</span>)}</div><b className={score < DRIVE_GOOD ? 'low' : ''}>{score}<small> points</small></b></div>
        {ouch && <p className="ouch" role="status">{ouch}</p>}
        {phase !== 'go' && <div className="drive-card">
          {phase === 'ready' ? <>
            <h2>Drive to Lagos</h2>
            <p>Slide your finger, or use the arrow keys, to steer. Miss the potholes, the goats and everybody else.</p>
            <p className="muted">{paid ? 'Today’s load is paid for already. This one is for the points.' : `A clean drive pays ${money(drivePay(s, 100))}, once a day.`}{moving && !paid ? ` With ${DRIVE_GOOD} points or more, your container gets there a day sooner.` : ''}</p>
            <button className="btn primary" onClick={start}>Start the engine</button>
          </> : <>
            <h2>{score >= 92 ? 'Lagos, without a scratch' : score >= DRIVE_GOOD ? 'You made it to Lagos' : 'Lagos, more or less in one piece'}</h2>
            <p>{score} points. {s.toast.replace(/^\d+ points\. /, '')}</p>
            <div className="drive-ends"><button className="btn primary" onClick={() => { close(); if (s.place === 'farm') s.goTo('port'); }}>{s.place === 'farm' ? 'Get down at the port' : 'Done'}</button><button className="btn" onClick={start}>Drive again</button>{s.place === 'farm' && <button className="btn" onClick={close}>Ride home</button>}</div>
          </>}
        </div>}
      </div>
    </div>
  );
}
