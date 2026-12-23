'use client';
import { useEffect, useRef, useState } from 'react';
import { CRANE_LIFTS, PEOPLE, RACE_TIMES, RELICS, cranePay, expedition, money, person, plotsAt } from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import {
  BUILDINGS, EAST_ROAD_X, FARM_BOUNDS, HOUSES, POOL, RACE_CHECKPOINTS, ROADS, STATIONS, STREAM_Z, personPlace, personSpot, plotPosition,
} from '../world/layout';
import { player, view } from '../world/playerState';
import { cancelRace, raceClock, useRace } from '../world/race';

/** A story played out in three scenes. It can't be closed half-way: the choices are the game. */
export function ExpeditionModal() {
  const run = useGameStore(s => s.adventure.expedition), choose = useGameStore(s => s.chooseExpedition), finish = useGameStore(s => s.finishExpedition);
  const e = run && expedition(run.id);
  if (!run || !e) return null;
  const scene = e.scenes[run.step], last = run.story[run.story.length - 1];
  const relic = RELICS.find(r => r.id === run.relic);
  return (
    <div className="modal-backdrop expedition-backdrop">
      <div className={`modal expedition ${e.id}`} role="dialog" aria-modal="true" aria-label={e.title}>
        <div className="expedition-art" aria-hidden><span>{e.icon}</span></div>
        <div className="eyebrow">With {person(e.guide).name} · {scene ? `Scene ${run.step + 1} of ${e.scenes.length}` : 'Home again'}</div>
        <h2>{e.title}</h2>
        <div className="steps" aria-hidden>{e.scenes.map((_, i) => <i key={i} className={run.story[i] ? (run.story[i].won ? 'won' : 'lost') : i === run.step ? 'now' : ''} />)}</div>
        {last && <p className={`outcome ${last.won ? 'won' : 'lost'}`}><b>{last.choice}.</b> {last.text}</p>}
        {scene ? <>
          <p className="scene-text">{scene.text}</p>
          <div className="choices">{scene.choices.map((c, i) => <button key={c.label} className="action" onClick={() => choose(i)}><strong>{c.label}</strong><small>{c.chance >= 0.75 ? 'Safe bet' : c.chance >= 0.6 ? 'Some risk' : 'Risky'}</small></button>)}</div>
        </> : <>
          <p className="scene-text">You walk home dusty and grinning, with {money(e.reward + run.loot)} to show for it{relic ? `, and the ${relic.name.toLowerCase()} ${relic.icon}` : ''}.</p>
          <button className="action primary big" onClick={finish}><strong>Collect {money(e.reward + run.loot)}</strong></button>
        </>}
        <small className="muted">Found so far: {money(run.loot)}</small>
      </div>
    </div>
  );
}

/** Countdown, clock and next-gate counter for Tunde's lap. */
export function RaceHud() {
  const { phase, next, count } = useRace();
  const clock = useRef<HTMLElement>(null);
  useEffect(() => {
    if (phase !== 'running') return;
    let raf = 0;
    const tick = () => { if (clock.current) clock.current.textContent = `${raceClock.seconds.toFixed(1)}s`; raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase]);
  if (phase === 'idle') return null;
  return (
    <div className="race-hud" role="status">
      {phase === 'countdown' ? <b className="count" key={count}>{count}</b> : <>
        <b ref={clock}>0.0s</b><span>Gate {next + 1}/{RACE_CHECKPOINTS.length}</span><small>Gold {RACE_TIMES.gold}s</small>
      </>}
      <button onClick={cancelRace}>Quit</button>
    </div>
  );
}

/** Stop the swinging load over the painted square. The wind picks up with every lift. */
export function CraneGame() {
  const open = useGameStore(s => s.craneGame);
  return open ? <CraneShift /> : null;
}
function CraneShift() {
  const close = useGameStore(s => s.setCraneGame), finish = useGameStore(s => s.finishCrane);
  const [scores, setScores] = useState<number[]>([]);
  const [target, setTarget] = useState(50);
  const [dropped, setDropped] = useState<number | null>(null);
  const load = useRef<HTMLDivElement>(null), at = useRef(50), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lift = scores.length, over = lift >= CRANE_LIFTS;
  const average = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (over || dropped !== null) return;
    let raf = 0; const start = performance.now(), speed = 1.5 + lift * 0.45;
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      at.current = 50 + Math.sin(t * speed) * 34 + Math.sin(t * speed * 2.3 + lift) * (3 + lift * 1.4);
      if (load.current) load.current.style.left = `${at.current}%`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [lift, over, dropped]);
  const drop = () => {
    if (over || dropped !== null) return;
    const score = Math.max(0, Math.round(100 - Math.abs(at.current - target) * 5));
    setDropped(score);
    timer.current = setTimeout(() => { setDropped(null); setScores(x => [...x, score]); setTarget(22 + Math.random() * 56); }, 950);
  };
  const dropRef = useRef(drop);
  useEffect(() => { dropRef.current = drop; });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) dropRef.current(); }
      if (e.code === 'Escape') { e.stopPropagation(); close(false); }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [close]);
  return (
    <div className="modal-backdrop">
      <div className="modal crane-game" role="dialog" aria-modal="true" aria-label="Crane shift">
        <button className="close" onClick={() => close(false)}>✕ Close</button>
        <div className="eyebrow">Apapa · crane two</div>
        <h2>{over ? `Shift done: ${Math.round(average)}% accuracy` : `Lift ${lift + 1} of ${CRANE_LIFTS}`}</h2>
        <div className="crane-stage" onPointerDown={drop}>
          <div className="crane-beam" />
          <div className="crane-target" style={{ left: `${target}%` }} />
          {!over && <div ref={load} className={`crane-load ${dropped !== null ? 'down' : ''}`} style={{ left: '50%' }}><i /><span /></div>}
          {dropped !== null && <b className="crane-score">{dropped >= 90 ? 'Perfect!' : dropped >= 60 ? 'Good' : dropped > 0 ? 'Crooked' : 'Splash!'} {dropped}%</b>}
        </div>
        <div className="steps" aria-hidden>{Array.from({ length: CRANE_LIFTS }, (_, i) => <i key={i} className={scores[i] === undefined ? (i === lift ? 'now' : '') : scores[i] >= 60 ? 'won' : 'lost'} />)}</div>
        {over
          ? <button className="action primary big" onClick={() => { finish(average); close(false); }}><strong>Sign off</strong><small>Worth {money(cranePay(average))} once a day</small></button>
          : <button className="action primary big" onClick={drop} disabled={dropped !== null}><strong>Lower the container</strong><small>Click, tap or press Space when it is over the yellow square</small></button>}
      </div>
    </div>
  );
}

const MAP = 168, SCALE = MAP / 78;
/** North-up map around the player, redrawn about 12 times a second straight onto a canvas. */
export function Minimap() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current, ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    el.width = el.height = MAP * 2;
    const draw = () => {
      const s = useGameStore.getState(), port = s.place === 'port', home = !s.site && !port;
      const px = player.pos.x, pz = player.pos.z, X = (x: number) => MAP / 2 + (x - px) * SCALE, Z = (z: number) => MAP / 2 + (z - pz) * SCALE;
      const rect = (x: number, z: number, w: number, d: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(X(x - w / 2), Z(z - d / 2), w * SCALE, d * SCALE); };
      const dot = (x: number, z: number, r: number, c: string) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(X(x), Z(z), r, 0, 7); ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#fff'; ctx.stroke(); };
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      if (port) {
        ctx.fillStyle = '#4b8fa8'; ctx.fillRect(0, 0, MAP, MAP); rect(0, 40, 200, 94.8, '#bdb6a6'); rect(0, -14, 48, 7, '#1d3247');
        rect(-15.5, -1, 5, 5, '#d9541e'); rect(15.5, -2, 5, 5, '#d9541e'); rect(14, 7.4, 5, 3, '#2f6b8a');
        dot(STATIONS.portBus.pos[0], STATIONS.portBus.pos[2], 4, '#e8b400');
      } else {
        ctx.fillStyle = '#8fb35a'; ctx.fillRect(0, 0, MAP, MAP);
        rect(0, STREAM_Z, 240, 2.4, '#4b9fb0');
        const F = FARM_BOUNDS; rect((F.minX + F.maxX) / 2, (F.minZ + F.maxZ) / 2, F.maxX - F.minX, F.maxZ - F.minZ, '#a9c777');
        for (const r of ROADS) rect((r.from[0] + r.to[0]) / 2, (r.from[1] + r.to[1]) / 2, Math.max(r.width, Math.abs(r.to[0] - r.from[0])), Math.max(r.width, Math.abs(r.to[1] - r.from[1])), '#c98a5e');
        for (const x of [0, EAST_ROAD_X]) rect(x, STREAM_Z, 2.4, 3, '#8b6340');
        for (const p of plotsAt(s.plots, s.site)) { const [x, , z] = plotPosition(p.x, p.z); rect(x, z, 1.8, 1.8, p.status === 'ready' ? '#f2c230' : p.status === 'growing' ? '#2f7a34' : '#7a5638'); }
        if (home) {
          for (const b of Object.values(BUILDINGS)) rect(b.pos[0], b.pos[2], b.size[0], b.size[1], '#8d4a33');
          for (const h of HOUSES) rect(h.pos[0], h.pos[1], 3.4, 3, '#a0563a');
          ctx.fillStyle = '#4b9fb0'; ctx.beginPath(); ctx.arc(X(POOL.x), Z(POOL.z), POOL.r * SCALE, 0, 7); ctx.fill();
          dot(STATIONS.bus.pos[0], STATIONS.bus.pos[2], 4, '#e8b400');
        }
      }
      if (!s.site) for (const id of PEOPLE) if ((personPlace(id) === 'port') === port) { const [x, , z] = personSpot(id).pos; dot(x, z, 3.2, '#c2347a'); }
      const race = useRace.getState();
      if (race.phase !== 'idle') { const c = RACE_CHECKPOINTS[race.next]; if (c) dot(Math.max(px - 36, Math.min(px + 36, c[0])), Math.max(pz - 36, Math.min(pz + 36, c[1])), 6, '#ffb400'); }
      ctx.save(); ctx.translate(MAP / 2, MAP / 2); ctx.rotate(Math.PI - player.heading);
      ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 6); ctx.lineTo(0, 3); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fillStyle = '#0b5a34'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.restore();
    };
    draw();
    const t = setInterval(draw, 80);
    return () => clearInterval(t);
  }, []);
  return <div className="minimap" aria-hidden={view.mode === 'inspect'}><canvas ref={canvas} role="img" aria-label="Map of the area around you: people are pink, the bus is yellow" /><span>N</span></div>;
}
