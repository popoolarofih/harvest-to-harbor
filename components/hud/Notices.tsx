'use client';
import { X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { NPCS, WEATHER_INFO, gradeLabel, lessonForDay, money, plural, titleFor } from '../../game/simulation';
import type { DayReport } from '../../game/types';
import { useGameStore } from '../../stores/gameStore';
import { Face, Glyph, plain } from './icons';
import { openShareFarm } from './ShareFarm';

/** A small card in the corner. It never blocks the farm, and leaves by itself unless you are reading it. */
function Notice({ kind, seconds, onDone, children }: { kind: string; seconds?: number; onDone: () => void; children: ReactNode }) {
  const [held, setHeld] = useState(false);
  useEffect(() => { if (!seconds || held) return; const t = setTimeout(onDone, seconds * 1000); return () => clearTimeout(t); }, [seconds, held, onDone]);
  return (
    <aside className={`notice ${kind}`} role="status" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <button className="round-btn" onClick={onDone} aria-label="Dismiss"><X size={16} aria-hidden /></button>
      {children}
    </aside>
  );
}

const count = (n: number | undefined, noun: string, verb: string) => (n ? `${verb} ${plural(n, noun)}` : null);
/** What the crew did overnight, in plain words. */
function workDone(r: DayReport): string[] {
  const a = r.automation;
  return [
    a.harvestedPlots ? `Harvested ${plural(a.harvestedPlots, 'bed')}: ${Math.round(a.harvestedKg ?? 0).toLocaleString()} kg` : null,
    ...(a.contractWork ?? []), count(a.shippedContracts, 'order', 'Sent'), count(a.plantedPlots, 'bed', 'Planted'), count(a.treatedPlots, 'sick bed', 'Treated'),
    count((a.wateredPlots ?? 0) + a.irrigatedPlots, 'bed', 'Watered'), count(a.fertilizedPlots, 'bed', 'Fed'), count(a.gapFilledPlots, 'bed', 'Filled gaps in'),
    a.pumpedLitres ? `Pumped ${a.pumpedLitres.toLocaleString()} L for ${money(a.pumpingCost)}` : null, a.milledKg ? `Milled ${Math.round(a.milledKg).toLocaleString()} kg of powder` : null,
    count(a.baggedRacks, 'rack', 'Bagged'), count(a.coveredRacks, 'rack', 'Covered'), count(a.openedRacks, 'rack', 'Opened'),
  ].filter((x): x is string => !!x);
}

/** Last night in full. Lives under the day in the top bar, so nothing in a notice is ever lost. */
export function LastNight() {
  const r = useGameStore(s => s.lastReport);
  if (!r) return null;
  const work = workDone(r), lesson = lessonForDay(r.day), a = r.automation;
  return (
    <section className="last-night">
      <h4>Last night</h4>
      {a.managerNote && <p className="said">{a.managerNote}</p>}
      <ul>{work.map(w => <li key={w}>{w}</li>)}{(a.blocked ?? []).map(b => <li key={b} className="warn">{b}</li>)}{a.irrigationNeedsRepair && <li className="warn">The drip lines need a service.</li>}{r.lines.slice(1).map((l, i) => <li key={i} className={l.severity === 'warning' || l.severity === 'danger' ? 'warn' : l.severity}>{plain(l.text)}</li>)}</ul>
      {r.wages > 0 && <p className="muted">Paid {money(r.wages)} in wages{r.insurance ? ` and ${money(r.insurance)} insurance` : ''}.</p>}
      <p className="lesson"><b>{lesson.topic}.</b> {lesson.text}</p>
    </section>
  );
}

/** One notice at a time: what you just made, then a visitor, then a level, then the morning. */
export default function Notices({ onDetails }: { onDetails: () => void }) {
  const s = useGameStore();
  const seen = s.lastInspection, story = s.story, up = s.levelUp, r = s.lastReport;
  // In a section the page is what you are reading. A routine result is already in the toast and the list; other news waits for the farm.
  const reading = s.panel !== 'farm', routine = reading && !!seen && !!s.toast && !seen.warnings.length;
  const clearInspection = s.clearInspection;
  useEffect(() => { if (routine) clearInspection(); }, [routine, clearInspection]);
  if (routine) return null;
  if (seen) return (
    <Notice key={seen.title} kind="inspection" seconds={seen.warnings.length ? 16 : 8} onDone={s.clearInspection}>
      <div className="between"><b>{plain(seen.title)}</b><span className={`grade g${seen.grade}`}>{gradeLabel(seen.grade)}</span></div>
      <dl>{seen.stats.map(x => <div key={x.label}><dt>{x.label}</dt><dd className={x.ok ? '' : 'warn'}>{x.value}</dd></div>)}</dl>
      {seen.warnings.map(w => <p key={w} className="warn">{plain(w)}</p>)}
      {seen.warnings.length > 0 && seen.consequences.slice(0, 2).map(c => <p key={c} className="muted">{plain(c)}</p>)}
    </Notice>
  );
  if (reading) return null;
  if (story) {
    const who = story.speaker ? NPCS[story.speaker] : null;
    return (
      <Notice key={story.title} kind="story" onDone={s.dismissStory}>
        <div className="speaker">{story.speaker && <Face name={story.speaker} size={56} />}<div><b>{who?.name ?? story.title}</b>{who && <small>{who.role}</small>}</div></div>
        <p>{plain(story.text)}</p>
        <button className="btn primary" onClick={s.dismissStory}>{who ? 'Got it' : 'Continue'}</button>
      </Notice>
    );
  }
  // A level or the morning's news can wait until the bed you are working on is put away.
  if (s.selectedPlot !== null) return null;
  if (up) return (
    <Notice key={up.level} kind="level" seconds={10} onDone={s.dismissLevelUp}>
      <div className="speaker"><span className="level-badge">{up.level}</span><div><b>{up.title ?? titleFor(up.level)}</b><small>You reached Level {up.level}</small></div></div>
      {up.unlocks.length > 0 && <ul>{up.unlocks.map(u => <li key={u}>{plain(u)}</li>)}</ul>}
      {up.level >= 3 && <button className="link" onClick={() => { s.dismissLevelUp(); openShareFarm(); }}>Share my farm</button>}
    </Notice>
  );
  if (!r || s.reportSeenDay >= r.day) return null;
  const urgent = [...(r.automation.blocked ?? []), ...r.lines.slice(1).filter(l => l.severity !== 'info').map(l => l.text)], lines = [...urgent.slice(0, 2), ...workDone(r)].slice(0, 3);
  return (
    <Notice key={r.day} kind="morning" seconds={8} onDone={s.dismissReport}>
      <div className="speaker"><Glyph e={WEATHER_INFO[r.weather].icon} size={20} tile /><div><b>Day {r.day}, {WEATHER_INFO[r.weather].label.toLowerCase()}</b>{r.automation.managerNote && <small>{r.automation.managerNote}</small>}</div></div>
      {lines.length > 0 && <ul>{lines.map(l => <li key={l}>{plain(l)}</li>)}</ul>}
      <button className="link" onClick={() => { s.dismissReport(); onDetails(); }}>See everything from last night</button>
    </Notice>
  );
}
