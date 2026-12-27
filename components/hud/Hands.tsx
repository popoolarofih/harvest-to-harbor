'use client';
import { X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PULLS, TRADERS, formatKg, money, plotName, productName, type Move } from '../../game/simulation';
import { playAction, playReward } from '../../lib/audio';
import { useGameStore } from '../../stores/gameStore';
import Drive from './Drive';
import { Face } from './icons';

/** Whatever the player is doing in person right now. */
export default function Hands() {
  const playing = useGameStore(s => s.playing), sitting = useGameStore(s => !!s.village.hands.haggle);
  if (sitting) return <Table />;
  return playing?.kind === 'drive' ? <Drive /> : playing?.kind === 'pull' ? <Pull key={playing.plot} plot={playing.plot} /> : null;
}

const MOVES: { id: Move; label: string; note: string }[] = [
  { id: 'little', label: 'Ask for a little more', note: 'Safe, but slow' },
  { id: 'lot', label: 'Ask for a lot more', note: 'Works while there is room' },
  { id: 'quality', label: 'Break a piece open', note: 'Only if it is good ginger' },
  { id: 'walk', label: 'Start to walk away', note: 'They call you back, or they don’t' },
];

/** Bargaining: one buyer, a few words each way, and what they show of what they can still pay. */
function Table() {
  const s = useGameStore(), h = s.village.hands.haggle!, t = TRADERS[h.who], b = s.batches.find(x => x.id === h.batchId), over = Math.round((h.offer - 1) * 100), price = h.fair * h.offer;
  const leave = s.endHaggle, ended = !!h.over;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.code === 'Escape') { e.stopPropagation(); leave(); } };
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true);
  }, [leave]);
  return (
    <div className="modal-backdrop">
      <div className="modal bargain" role="dialog" aria-modal="true" aria-label={`Bargaining with ${t.name}`}>
        <button className="close" onClick={leave} aria-label="Leave without selling"><X size={17} aria-hidden /></button>
        <div className="trader"><Face name={t.face} size={88} /><div><h2>{t.name}</h2><small>{t.role}</small></div></div>
        <p className="said" aria-live="polite">{h.line}</p>
        <div className="on-table">
          <div><small>{h.over === 'sold' ? 'Paid' : h.over ? 'Last offer' : 'On the table'}</small><b>{money(price * h.kg)}</b></div>
          <div><small>{formatKg(h.kg)}{b ? ` ${productName(b.product)}` : ''}, {money(price)}/kg</small><b className={over > 0 ? 'good' : over < 0 ? 'warn' : ''}>{over === 0 ? 'The usual price' : `${Math.abs(over)}% ${over > 0 ? 'above' : 'below'} usual`}</b></div>
        </div>
        {ended ? <>
          <p className="muted">{h.over === 'sold' ? 'The market packs up. You can bargain again tomorrow.' : 'You still have your ginger. There is always tomorrow’s market.'}</p>
          <button className="btn primary wide" onClick={leave}>Done</button>
        </> : <>
          <div className="patience" role="img" aria-label={`Patience left: ${h.patience} of ${t.patience}`}><small>Patience</small>{Array.from({ length: t.patience }, (_, i) => <i key={i} className={i < h.patience ? 'left' : ''} />)}</div>
          <div className="moves">{MOVES.map(m => <button key={m.id} onClick={() => s.bargain(m.id)} disabled={h.used.includes(m.id)}><b>{m.label}</b><small>{h.used.includes(m.id) ? 'You have done that' : m.note}</small></button>)}</div>
          <button className="btn primary wide" onClick={() => { s.bargain('shake'); playReward(); }}>Shake hands on {money(price * h.kg)}</button>
        </>}
      </div>
    </div>
  );
}

/** One clump at a time: hold to pull, let go while the strain is in the gold. */
function Pull({ plot }: { plot: number }) {
  const s = useGameStore(), p = s.plots.find(x => x.id === plot), [scores, setScores] = useState<number[]>([]), [said, setSaid] = useState<string | null>(null), [bands] = useState(() => Array.from({ length: PULLS }, (_, i) => ({ mid: 0.52 + Math.random() * 0.34, half: 0.1 - i * 0.012, rate: 0.55 + i * 0.09 + Math.random() * 0.12 })));
  const close = useCallback(() => useGameStore.getState().play(null), []);
  const n = scores.length, over = n >= PULLS, band = bands[Math.min(n, PULLS - 1)], average = n ? scores.reduce((a, b) => a + b, 0) / n : 0;
  const strain = useRef(0), holding = useRef(false), resting = useRef(false), clump = useRef<SVGGElement>(null), gauge = useRef<HTMLElement>(null), wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const release = useCallback((snapped = false) => {
    if (!holding.current) return;
    holding.current = false; resting.current = true;
    const off = Math.abs(strain.current - band.mid), low = strain.current < band.mid, score = snapped ? 0 : off <= band.half ? 100 : Math.max(0, Math.round(100 - (off - band.half) * 330));
    setSaid(snapped ? 'It snapped' : score === 100 ? 'Whole and clean' : score >= 60 ? (low ? 'Nearly, a little more next time' : 'Nearly, a little less next time') : low ? 'Half of it stayed in the ground' : 'Too hard, it broke');
    if (score >= 60) playAction('harvest');
    wait.current = setTimeout(() => { strain.current = 0; resting.current = false; setSaid(null); setScores(x => [...x, score]); }, 900);
  }, [band]);
  const grab = useCallback(() => { if (!resting.current && !over) holding.current = true; }, [over]);
  useEffect(() => () => clearTimeout(wait.current), []);
  useEffect(() => {
    let raf = 0, last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (holding.current) { strain.current = Math.min(1, strain.current + dt * (band.rate + strain.current * 0.5)); if (strain.current >= 1) release(true); }
      if (gauge.current) gauge.current.style.height = `${strain.current * 100}%`;
      clump.current?.setAttribute('transform', `translate(${holding.current ? Math.sin(now * 0.06) * strain.current * 1.6 : 0} ${-strain.current * 46})`);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame); return () => cancelAnimationFrame(raf);
  }, [band, release]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code === 'Escape') { e.stopPropagation(); close(); } if (e.code === 'Space') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) grab(); } };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') { e.preventDefault(); e.stopPropagation(); release(); } };
    window.addEventListener('keydown', down, true); window.addEventListener('keyup', up, true);
    return () => { window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); };
  }, [close, grab, release]);
  if (!p) return null;
  return (
    <div className="modal-backdrop">
      <div className="modal pull" role="dialog" aria-modal="true" aria-label="Lift the ginger by hand">
        <button className="close" onClick={close} aria-label="Leave the bed"><X size={17} aria-hidden /></button>
        <h2>{over ? `${Math.round(average)}% clean` : `Clump ${n + 1} of ${PULLS}`}</h2>
        <p className="muted">{over ? 'The rest of the bed comes up the same way.' : 'Hold to pull. Let go while the strain is in the gold.'}</p>
        <div className="pull-stage">
          <svg viewBox="0 0 220 190" aria-hidden>
            <rect x="-500" width="1220" height="190" fill="#cfe4d6" /><path d="M-500 104 Q-250 60 0 92 Q60 70 120 86 T220 78 Q460 50 720 100 V190 H-500Z" fill="#8fae6a" />
            <g ref={clump}>
              {[[-26, -8], [-14, 6], [0, 0], [13, 9], [27, -3]].map(([lean, up], i) => <g key={i}><path d={`M110 122 Q${110 + lean * 0.5} ${80 - up} ${110 + lean} ${38 - up}`} stroke="#5d8f3a" strokeWidth="3.4" fill="none" />{[0.3, 0.5, 0.7, 0.9].map((k, j) => { const x = 110 + lean * k, y = 122 - (84 + up) * k, side = j % 2 ? 1 : -1; return <path key={k} d={`M${x} ${y} q${side * 15} -13 ${side * 27} -7 q${-side * 14} 9 ${-side * 27} 7`} fill={i % 2 ? '#6da544' : '#82b850'} />; })}</g>)}
              <g fill="#e2bf7d" stroke="#b98f4e" strokeWidth="1.6"><ellipse cx="110" cy="132" rx="25" ry="12" /><ellipse cx="88" cy="137" rx="15" ry="9" transform="rotate(-24 88 137)" /><ellipse cx="133" cy="138" rx="16" ry="9" transform="rotate(26 133 138)" /><ellipse cx="104" cy="146" rx="13" ry="8" transform="rotate(-10 104 146)" /><ellipse cx="122" cy="148" rx="10" ry="7" /></g>
              <g stroke="#cdb48a" strokeWidth="1.2" fill="none">{[84, 98, 112, 126, 138].map(x => <path key={x} d={`M${x} 148 q${(x - 110) * 0.2} 9 ${(x - 110) * 0.35} 17`} />)}</g>
            </g>
            <path d="M-500 118 Q-240 126 0 122 Q28 114 58 120 T112 118 T168 121 T220 117 Q460 126 720 118 V190 H-500Z" fill="#7a4a2c" /><path d="M-500 118 Q-240 126 0 122 Q28 114 58 120 T112 118 T168 121 T220 117 Q460 126 720 118" stroke="#9a6340" strokeWidth="5" fill="none" />
          </svg>
          <div className="strain" aria-hidden><span style={{ bottom: `${(band.mid - band.half) * 100}%`, height: `${band.half * 200}%` }} /><i ref={gauge} /></div>
          {said && <b className="pull-said" role="status">{said}</b>}
        </div>
        <div className="steps" aria-hidden>{Array.from({ length: PULLS }, (_, i) => <i key={i} className={scores[i] === undefined ? (i === n ? 'now' : '') : scores[i] >= 60 ? 'won' : 'lost'} />)}</div>
        {over ? <button className="btn primary wide" onClick={() => { s.harvestByHand(plot, average); close(); }}>Lift the whole of {plotName(p)}</button>
          : <button className="btn primary wide hold" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); grab(); }} onPointerUp={() => release()} onPointerCancel={() => release()} onContextMenu={e => e.preventDefault()}>Hold to pull</button>}
      </div>
    </div>
  );
}
