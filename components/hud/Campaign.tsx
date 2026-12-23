'use client';
import { NPCS, currentMission, money } from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import { Glyph } from './icons';

/** The active "Farm to Fortune" mission, shown under the top bar. */
export function MissionCard() {
  const s = useGameStore();
  const m = currentMission(s);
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

export function CampaignJournal() {
  const s = useGameStore();
  const current = currentMission(s);
  return (
    <div className="campaign-list">
      {s.missions.map((m, i) => (
        <div key={m.id} className={`campaign-row ${m.complete ? 'done' : m === current ? 'now' : 'later'}`}>
          <span>{m.complete ? <Glyph e="✓" size={14} /> : i + 1}</span>
          <div><b>{m.title}</b><small>{m === current || m.complete ? m.description : 'Locked'}</small></div>
          {m.reward > 0 && <em>{money(m.reward)}</em>}
        </div>
      ))}
    </div>
  );
}
