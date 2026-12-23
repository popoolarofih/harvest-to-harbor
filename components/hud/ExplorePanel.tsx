'use client';
import {
  EXPEDITIONS, PEOPLE, RACE_PRIZES, RACE_TIMES, RELICS, chattedToday, cranePay, expeditionBlocked, heartsOf, money, person, type PersonId,
} from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import { Hearts } from './WorldCards';

/** Plain directions from the farmhouse, so nobody has to search for people. */
const WHERE: Record<PersonId, string> = {
  baba: 'Farmhouse yard', amaka: 'Beside the drying shed', chinedu: 'By the farm truck', hauwa: 'Outside the warehouse',
  zara: 'Dig site: out of the back gate, straight north', danladi: 'Camp: north track, beside the dig site', ngozi: 'Matsirga Falls: north track, then east',
  tunde: 'On the highway, outside the main gate', titi: 'Kafanchan Junction: west of the highway',
  folake: 'Lagos port, west quay', emeka: 'Lagos port, by the east crane', ibrahim: 'Lagos port, centre of the quay',
};

export default function ExplorePanel() {
  const s = useGameStore();
  const a = s.adventure, port = s.place === 'port';
  return (
    <div className="explore">
      <div className="hero-strip">
        <div><b>{port ? 'You are in Lagos' : 'There is a world outside the gate'}</b><p className="small">{port ? 'Walk the quay, meet the harbour crew and watch your ginger leave.' : 'Follow the roads to the village, the dig site and the waterfall, or take the bus to the coast.'}</p></div>
        <button className="action primary" onClick={() => s.goTo(port ? 'farm' : 'port')}><strong>{port ? '🚌 Bus home' : '🚌 Go to Lagos port'}</strong></button>
      </div>

      <h4>Expeditions</h4>
      <div className="tile-grid">
        {EXPEDITIONS.map(e => {
          const why = expeditionBlocked(s, e.id), times = a.completed[e.id] ?? 0;
          return (
            <div key={e.id} className={`tile ${why ? 'locked' : ''}`}>
              <span className="tile-icon">{e.icon}</span><b>{e.title}</b>
              <small className="muted">with {person(e.guide).name}{times ? ` · done ${times}×` : ''}</small>
              <p className="small">{e.blurb}</p>
              <small>{money(e.cost)} · {e.energy} energy · pays {money(e.reward)} and what you find</small>
              <button onClick={() => { s.startExpedition(e.id); }} disabled={!!why || s.cash < e.cost || s.energy < e.energy}>{why ?? (s.cash < e.cost ? `Need ${money(e.cost - s.cash)} more` : s.energy < e.energy ? 'Too tired today' : 'Set off')}</button>
            </div>
          );
        })}
      </div>

      <h4>People</h4>
      <div className="people-grid">
        {PEOPLE.map(id => (
          <div key={id} className="person">
            <div><b>{person(id).name}</b><small className="muted">{person(id).role}</small></div>
            <Hearts n={heartsOf(s, id)} />
            <small className="where">📍 {WHERE[id]}{chattedToday(s, id) ? '' : ' · wants to chat'}</small>
          </div>
        ))}
      </div>

      <h4>Challenges</h4>
      <div className="tile-grid two">
        <div className="tile"><span className="tile-icon">🏁</span><b>Lightning Lap</b><p className="small">One lap around the farm on Tunde&apos;s okada. One prize a day.</p>
          <small>Gold {RACE_TIMES.gold}s {money(RACE_PRIZES.gold)} · Silver {RACE_TIMES.silver}s {money(RACE_PRIZES.silver)} · Bronze {RACE_TIMES.bronze}s {money(RACE_PRIZES.bronze)}</small>
          <small><b>Your best: {a.bestRace ? `${a.bestRace.toFixed(1)}s` : 'none yet'}</b></small></div>
        <div className="tile"><span className="tile-icon">🏗️</span><b>Crane shift</b><p className="small">Land five containers for Emeka at the port. Pays up to {money(cranePay(100))} a day.</p>
          <small><b>Your best: {a.bestCrane ? `${a.bestCrane}% accuracy` : 'none yet'}</b></small></div>
      </div>

      <h4>Relics {a.relics.length}/{RELICS.length}</h4>
      <div className="relic-grid">
        {RELICS.map(r => { const got = a.relics.includes(r.id); return <div key={r.id} className={`relic ${got ? 'got' : ''}`}><span>{got ? r.icon : '?'}</span><b>{got ? r.name : 'Not found'}</b><small>{got ? 'In your collection' : r.hint}</small></div>; })}
      </div>
    </div>
  );
}
