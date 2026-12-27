'use client';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  ESTATE_ITEMS, PEOPLE, sagaStep, calendar, farmValue, chattedToday, RELICS, currentMission, dailyFixedCosts, estateEnergy, estateIncome, expeditionBlocked, EXPEDITIONS, factoryHands, formatKg, managerOf, money, plural, rackLoadKg, storedKg, titleFor, totalDebt, warehouseCapacity, heartsOf,
  jobById, livingOf, moodWord, ownIncome, rewardsWaiting, seasonDaysLeft, seasonPlan, weekDaysLeft, weekSales,
 
  type GameState,
} from '../../game/simulation';
import { useFriends } from '../../stores/friends';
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
    case 'estate': return [['Built', `${s.estate.owned.length} of ${ESTATE_ITEMS.length}`], ['Earns each night', money(estateIncome(s.estate))], ['Energy each day', `+${estateEnergy(s.estate)}`]];
    case 'life': return [['Your own money', money(s.owner.purse)], ['Yours each night', money(ownIncome(s) + s.owner.pay * 0.9 - livingOf(s).cost)], ['Home', moodWord(s.owner.mood)], ['Work', jobById(s.owner.job)?.label ?? 'The farm only']];
    case 'village': { const c = calendar(s.day)[0], mine = farmValue(s), r = s.village.rival; return [[c.on ? 'On now' : 'Coming up', c.festival.name], ['Starts', c.on ? 'Today' : `Day ${c.day}`], ['Bulus is', r.deal ? 'With you' : r.worth > mine ? 'Ahead' : 'Behind']]; }
    case 'explore': return [['Friends', `${PEOPLE.filter(p => heartsOf(s, p) > 0).length} of ${PEOPLE.length}`], ['Trips open', String(EXPEDITIONS.filter(e => !expeditionBlocked(s, e.id)).length)], ['Relics', `${s.adventure.relics.length} of ${RELICS.length}`]];
    case 'friends': { const f = useFriends.getState(), n = f.links.filter(l => l.state === 'friends').length; return [['Friends', String(n)], ['Sold this week', money(weekSales(s))], ['Week ends in', plural(weekDaysLeft(Date.now()), 'day')]]; }
    case 'shop': return [['Season', seasonPlan(s.season.id).name], ['Points', s.season.points.toLocaleString()], ['Ends in', plural(seasonDaysLeft(Date.now()), 'day')], ['Looks', String(s.shop.looks.length)]];
    case 'journal': return [['Day', String(s.day)], ['Level', String(s.level)], ['Missions done', `${s.missions.filter(m => m.complete).length} of ${s.missions.length}`]];
  }
}

/** One line for the More menu: what is happening in there right now. */
export function sectionNote(s: GameState, id: SectionId): string {
  switch (id) {
    case 'business': { const m = managerOf(s); return `${plural(s.workers, 'worker')}, ${m ? `${m.name} manages` : 'no manager yet'}`; }
    case 'estate': return s.estate.owned.length ? `${money(estateIncome(s.estate))} a night from ${plural(s.estate.owned.length, 'project')}` : 'Animals, shops and village projects';
    case 'life': return `${money(s.owner.purse)} of your own, ${jobById(s.owner.job)?.label.toLowerCase() ?? 'no work outside the farm'}`;
    case 'village': { const c = calendar(s.day)[0]; return s.village.choice ? 'Someone is waiting for your answer' : c.on ? `${c.festival.name} is on` : `${c.festival.name} in ${plural(c.inDays, 'day')}`; }
    case 'explore': { const n = PEOPLE.filter(p => !chattedToday(s, p)).length; return n ? `${n} ${n === 1 ? 'person' : 'people'} to talk to today` : 'You have talked to everyone today'; }
    case 'friends': { const f = useFriends.getState(), asks = f.links.filter(l => l.state === 'wants').length; return f.gifts.length ? `${plural(f.gifts.length, 'present')} waiting` : asks ? `${plural(asks, 'person')} wants to be friends`.replace('persons wants', 'people want') : 'Visit, trade and compete'; }
    case 'shop': { const n = rewardsWaiting(s); return n ? `${plural(n, 'reward')} to collect` : 'Looks and season rewards'; }
    case 'journal': { const m = currentMission(s) ?? sagaStep(s); return m ? m.title : titleFor(s.level); }
    default: return '';
  }
}

/** The top of every section: a picture of the real place in your world, and the figures you came for. */
export function SectionHead({ id, title, onClose }: { id: SectionId; title: string; onClose: () => void }) {
  const s = useGameStore();
  useFriends(f => f.links); // The friend count in the strip follows the list below it.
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
/** How many to buy with one tap. */
export function BuyCount({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return <div className="buy-count" role="group" aria-label="How many to buy with one tap">{[1, 5, 10].map(n => <button key={n} className={n === value ? 'on' : ''} aria-pressed={n === value} onClick={() => onChange(n)}>Buy {n}</button>)}</div>;
}

export function Stepper({ label, note, value, min = 0, max, step = 1, onChange }: { step?: number; label: string; note?: ReactNode; value: number; min?: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="stepper">
      <div><b>{label}</b>{note && <small>{note}</small>}</div>
      <div className="step-ctl"><button onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min} aria-label={`${label}: one fewer`}>−</button><output>{value}</output><button onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max} aria-label={`${label}: one more`}>+</button></div>
    </div>
  );
}

export function Switch({ label, note, on, onChange, children }: { label: string; note?: string; on: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return <div className="switch-row"><label><input type="checkbox" role="switch" checked={on} onChange={e => onChange(e.target.checked)} /><span><b>{label}</b>{note && <small>{note}</small>}</span></label>{on && children}</div>;
}
