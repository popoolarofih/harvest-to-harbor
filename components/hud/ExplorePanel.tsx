'use client';
import {
  EXPEDITIONS, PEOPLE, RACE_PRIZES, RACE_TIMES, RELICS, chattedToday, cranePay, drivePay, expeditionBlocked, heartsOf, money, person, type PersonId,
} from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import { Hearts } from './WorldCards';
import { Face, Glyph, plain } from './icons';

/** Plain directions from the farmhouse, so nobody has to search for people. */
const WHERE: Record<PersonId, string> = {
  baba: 'Farmhouse yard', amaka: 'Beside the drying shed', chinedu: 'By the farm truck', hauwa: 'Outside the warehouse',
  zara: 'Dig site: out of the back gate, straight north', danladi: 'Camp: north track, beside the dig site', ngozi: 'Matsirga Falls: north track, then east',
  tunde: 'On the highway, outside the main gate', titi: 'Kafanchan Junction: west of the highway',
  bulus: 'Kantiok Farms: out of the back gate, then east along the north road',
  folake: 'Lagos port, west quay', emeka: 'Lagos port, by the east crane', ibrahim: 'Lagos port, centre of the quay',
};

export default function ExplorePanel() {
  const s = useGameStore();
  const a = s.adventure, port = s.place === 'port';
  return (
    <div className="explore">
      <div className="row travel"><div><b>{port ? 'You are at Apapa Port, Lagos' : 'You are on the farm'}</b><small>{port ? 'Walk the quay, meet the harbour crew and watch your ginger leave.' : 'The village, dig site and waterfall are a walk away. The bus goes to the coast.'}</small></div>
        <button className="buy" onClick={() => s.goTo(port ? 'farm' : 'port')}>{port ? 'Bus home' : 'Go to Lagos port'}</button></div>

      <h4>Expeditions</h4>
      <div className="tile-grid">
        {EXPEDITIONS.map(e => {
          const why = expeditionBlocked(s, e.id), times = a.completed[e.id] ?? 0;
          return (
            <div key={e.id} className={`tile ${why ? 'locked' : ''}`}>
              <Glyph e={e.icon} size={20} tile /><b>{e.title}</b>
              <small className="muted">with {person(e.guide).name}{times ? ` · done ${times}×` : ''}</small>
              <p className="small">{e.blurb}</p>
              <small>{money(e.cost)} · {e.energy} energy · pays {money(e.reward)} and what you find</small>
              <button className="buy" onClick={() => { s.startExpedition(e.id); }} disabled={!!why || s.cash < e.cost || s.energy < e.energy}>{why ? plain(why) : (s.cash < e.cost ? `Need ${money(e.cost - s.cash)} more` : s.energy < e.energy ? 'Too tired today' : 'Set off')}</button>
            </div>
          );
        })}
      </div>

      <h4>People</h4>
      <div className="people-grid">
        {PEOPLE.map(id => (
          <div key={id} className="person">
            <Face name={id} size={52} />
            <div><b>{person(id).name}</b><small className="muted">{person(id).role}</small></div>
            <div className="between"><Hearts n={heartsOf(s, id)} />{!chattedToday(s, id) && <em className="post-tag">Wants to talk</em>}</div>
            <small className="where">{WHERE[id]}</small>
          </div>
        ))}
      </div>

      <h4>Challenges</h4>
      <div className="tile-grid two">
        <div className="tile"><Glyph e="🚛" size={20} tile /><b>Drive to Lagos</b><p className="small">Take the load down yourself, round the potholes and the goats. A clean drive pays {money(drivePay(s, 100))}, once a day.</p>
          <small><b>Your best: {s.village.hands.bestDrive ? `${s.village.hands.bestDrive} points` : 'none yet'}</b></small><button className="buy" onClick={() => s.play({ kind: 'drive' })}>Drive</button></div>
        <div className="tile"><Glyph e="🏁" size={20} tile /><b>Lightning Lap</b><p className="small">One lap around the farm on Tunde&apos;s okada. One prize a day.</p>
          <small>Gold {RACE_TIMES.gold}s {money(RACE_PRIZES.gold)} · Silver {RACE_TIMES.silver}s {money(RACE_PRIZES.silver)} · Bronze {RACE_TIMES.bronze}s {money(RACE_PRIZES.bronze)}</small>
          <small><b>Your best: {a.bestRace ? `${a.bestRace.toFixed(1)}s` : 'none yet'}</b></small></div>
        <div className="tile"><Glyph e="🏗" size={20} tile /><b>Crane shift</b><p className="small">Land five containers for Emeka at the port. Pays up to {money(cranePay(100))} a day.</p>
          <small><b>Your best: {a.bestCrane ? `${a.bestCrane}% accuracy` : 'none yet'}</b></small></div>
      </div>

      <h4>Relics {a.relics.length}/{RELICS.length}</h4>
      <div className="relic-grid">
        {RELICS.map(r => { const got = a.relics.includes(r.id); return <div key={r.id} className={`relic ${got ? 'got' : ''}`}><span>{got ? <Glyph e={r.icon} size={20} /> : '?'}</span><b>{got ? r.name : 'Not found'}</b><small>{got ? 'In your collection' : r.hint}</small></div>; })}
      </div>
    </div>
  );
}
