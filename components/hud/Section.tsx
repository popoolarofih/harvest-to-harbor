'use client';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  ESTATE_ITEMS, PEOPLE, chattedToday, RELICS, currentMission, dailyFixedCosts, estateEnergy, estateIncome, expeditionBlocked, EXPEDITIONS, factoryHands, formatKg, managerOf, money, plural, rackLoadKg, storedKg, titleFor, totalDebt, warehouseCapacity, heartsOf,
  type GameState,
} from '../../game/simulation';
import { useGameStore, type Panel } from '../../stores/gameStore';

export type SectionId = Exclude<Panel, 'farm'>;
type Fact = [label: string, value: string];
const live = (s: GameState) => ({ open: s.contracts.filter(c => c.status === 'active').length, offers: s.contracts.filter(c => c.status === 'offered').length, moving: s.shipments.filter(x => x.stage !== 'paid' && x.stage !== 'lost').length });

/** The three or four numbers that matter for a section, taken from the farm as it is now. */
function facts(s: GameState, id: SectionId): Fact[] {
  switch (id) {
    case 'storage': return [['In the warehouse', `${Math.round(storedKg(s)).toLocaleString()} of ${formatKg(warehouseCapacity(s))}`], ['On the racks', formatKg(rackLoadKg(s))], ['Batches', String(s.batches.length)]];
    case 'market': return [['Fresh ginger', `${money(s.market.fresh)}/kg`], ['Dried ginger', `${money(s.market.dried)}/kg`], ['US dollar', `₦${Math.round(s.fxRate).toLocaleString()}`]];
    case 'trade': { const t = live(s); return [['Signed contracts', String(t.open)], ['On the move', String(t.moving)], ['New offers', String(t.offers)], ['Factory hands', String(factoryHands(s))]]; }
    case 'business': return [['Cash', money(s.cash)], ['Paid each night', money(dailyFixedCosts(s))], ['Staff', String(s.workers)], ['Debt', money(totalDebt(s))]];
    case 'estate': return [['Built', `${s.estate.owned.length} of ${ESTATE_ITEMS.length}`], ['Earns each night', money(estateIncome(s.estate.owned))], ['Energy each day', `+${estateEnergy(s.estate.owned)}`]];
    case 'explore': return [['Friends', `${PEOPLE.filter(p => heartsOf(s, p) > 0).length} of ${PEOPLE.length}`], ['Trips open', String(EXPEDITIONS.filter(e => !expeditionBlocked(s, e.id)).length)], ['Relics', `${s.adventure.relics.length} of ${RELICS.length}`]];
    case 'journal': return [['Day', String(s.day)], ['Level', String(s.level)], ['Missions done', `${s.missions.filter(m => m.complete).length} of ${s.missions.length}`]];
  }
}

/** One line for the More menu: what is happening in there right now. */
export function sectionNote(s: GameState, id: SectionId): string {
  switch (id) {
    case 'business': { const m = managerOf(s); return `${plural(s.workers, 'worker')}, ${m ? `${m.name} manages` : 'no manager yet'}`; }
    case 'estate': return s.estate.owned.length ? `${money(estateIncome(s.estate.owned))} a night from ${plural(s.estate.owned.length, 'project')}` : 'Animals, shops and village projects';
    case 'explore': { const n = PEOPLE.filter(p => !chattedToday(s, p)).length; return n ? `${n} ${n === 1 ? 'person' : 'people'} to talk to today` : 'You have talked to everyone today'; }
    case 'journal': { const m = currentMission(s); return m ? m.title : titleFor(s.level); }
    default: return '';
  }
}

/** The top of every section: a picture of the real place in your world, and the figures you came for. */
export function SectionHead({ id, title, onClose }: { id: SectionId; title: string; onClose: () => void }) {
  const s = useGameStore();
  return (
    <header className="sheet-head">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/sections/${id}.webp`} alt="" width={1120} height={490} />
      <h2>{title}</h2>
      <button className="round-btn" onClick={onClose} aria-label="Close panel"><X size={18} aria-hidden /></button>
      <dl className="facts-strip">{facts(s, id).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </header>
  );
}

/** Tabs inside a section. They stay in view while the content scrolls. */
export function Tabs<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, ReactNode])[]; onChange: (v: T) => void }) {
  return <div className="biz-subtabs" role="group" aria-label={label}>{options.map(([id, text]) => <button key={id} className={`tab ${value === id ? 'active' : ''}`} aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>)}</div>;
}

/** A number with a button either side: one tap per change, no slider to aim at. */
export function Stepper({ label, note, value, min = 0, max, onChange }: { label: string; note?: ReactNode; value: number; min?: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="stepper">
      <div><b>{label}</b>{note && <small>{note}</small>}</div>
      <div className="step-ctl"><button onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`${label}: one fewer`}>−</button><output>{value}</output><button onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`${label}: one more`}>+</button></div>
    </div>
  );
}

export function Switch({ label, note, on, onChange, children }: { label: string; note?: string; on: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return <div className="switch-row"><label><input type="checkbox" role="switch" checked={on} onChange={e => onChange(e.target.checked)} /><span><b>{label}</b>{note && <small>{note}</small>}</span></label>{on && children}</div>;
}
