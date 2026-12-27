'use client';
import { NPCS, PARTS, SAGA, currentMission, money, person, sagaDone, sagaProgress, sagaStep } from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import { Glyph } from './icons';

/** The active "Farm to Fortune" mission, shown under the top bar. */
export function MissionCard() {
  const s = useGameStore();
  const m = currentMission(s);
  if (!m && !sagaDone(s)) return <SagaCard />;
  if (!m) {
    return (
      <div className="mission campaign">
        <span className="mission-step">Story complete</span>
        <b>Farm to Fortune complete</b>
        <p>Your Kafanchan farm is an established international exporter.</p>
        {!s.sandboxMode ? (
          <button
            className="action primary"
            onClick={s.enterSandbox}
            style={{ marginTop: '8px', width: '100%', fontSize: '12px' }}
          >
            <Glyph e="🌟" /> Keep playing
          </button>
        ) : (
          <small style={{ display: 'block', marginTop: '6px', color: 'var(--soft)' }}>
            <Glyph e="🌟" /> Endless farming
          </small>
        )}
      </div>
    );
  }
  const n = s.missions.indexOf(m) + 1;
  const showBar = m.target > 1;
  return (
    <div className="mission campaign">
      <span className="mission-step">Mission {n} of {s.missions.length}{m.npc ? `, for ${NPCS[m.npc].name}` : ''}</span>
      <b>{m.title}</b>
      {showBar && (
        <span className="compact-prog-badge">
          ({Math.round(m.progress)}/{m.target})
        </span>
      )}
      <p>{m.description}</p>
      {showBar && <>
        <div className="progress"><i style={{ width: `${(m.progress / m.target) * 100}%` }} /></div>
        <small className="muted">{Math.round(m.progress).toLocaleString()} / {m.target.toLocaleString()}</small>
      </>}
      {m.id === 'storm' && s.flags.stormDay && <small className="warn">Storm due on day {s.flags.stormDay}.</small>}
      <small className="hint-line">{m.hint}</small>
    </div>
  );
}

/** The story after the first container. */
function SagaCard() {
  const s = useGameStore(), step = sagaStep(s), p = sagaProgress(s);
  if (!step) return <div className="mission campaign"><span className="mission-step">Story</span><b>Baba Musa wants a word</b></div>;
  const say = (n: number) => (step.goal?.money ? money(n) : `${Math.round(n).toLocaleString('en-NG')} ${step.goal?.unit ?? ''}`);
  return (
    <div className="mission campaign">
      <span className="mission-step">{PARTS[step.part]}</span>
      <b>{step.title}</b>
      <p>{step.goal?.text ?? `${person(step.who).name} is waiting for your decision.`}</p>
      {p && <><div className="progress"><i style={{ width: `${(p.now / p.target) * 100}%` }} /></div><small className="muted">{say(p.now)} of {say(p.target)}</small></>}
      {step.goal ? <small className="hint-line">{step.goal.hint}</small> : <button className="btn primary" onClick={s.hearOut}>Decide</button>}
    </div>
  );
}

export function CampaignJournal() {
  const s = useGameStore(), current = currentMission(s), { step: at, brand, shop } = s.village.saga;
  const first = s.missions.map((m, i) => (
    <div key={m.id} className={`campaign-row ${m.complete ? 'done' : m === current ? 'now' : 'later'}`}>
      <span>{m.complete ? <Glyph e="✓" size={14} /> : i + 1}</span>
      <div><b>{m.title}</b><small>{m === current || m.complete ? m.description : 'Locked'}</small></div>
      {m.reward > 0 && <em>{money(m.reward)}</em>}
    </div>
  ));
  if (current) return <div className="campaign-list">{first}</div>;
  const line = (i: number) => { const x = SAGA[i], who = person(x.who).name; return i > at ? 'Locked' : i < at ? `With ${who}` : x.goal?.text ?? `${who} is waiting for your decision.`; };
  return (
    <div className="campaign-list">
      {brand && <p className="own-brand"><b>{brand}</b><small>Your own name on every packet of powder, for a tenth more.{shop ? ` The shop in ${shop.city} brings in ${money(shop.income)} a day.` : ''}</small></p>}
      {PARTS.map((part, k) => <div key={part} className="saga-part"><h4>{part}</h4>{SAGA.map((x, i) => x.part === k && (
        <div key={x.id} className={`campaign-row ${i < at ? 'done' : i === at ? 'now' : 'later'}`}>
          <span>{i < at ? <Glyph e="✓" size={14} /> : i + 1}</span>
          <div><b>{i <= at ? x.title : 'Not yet told'}</b><small>{line(i)}</small></div>
        </div>
      ))}</div>)}
      <div className="saga-part"><h4>The first container</h4>{first}</div>
    </div>
  );
}
