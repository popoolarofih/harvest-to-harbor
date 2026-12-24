'use client';
import { JOBS, LIVINGS, OWN_THINGS, TREATS, canShare, jobBlocked, jobById, livingOf, money, moodEnergy, moodWord, treatReadyIn } from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import { Choice } from './OwnersPanel';
import { Face, Glyph } from './icons';

const PUT_IN = [50_000, 250_000, 1_000_000];
const energyNote = (n: number) => (n > 0 ? `You wake up with ${n} more energy.` : n < 0 ? `You wake up with ${-n} less energy.` : 'It neither lifts you nor wears you out.');

/** The farmer as a person: a purse, work outside the farm, things in their own name, and a family. */
export default function LifePanel() {
  const s = useGameStore(), o = s.owner, job = jobById(o.job), can = canShare(s), wait = treatReadyIn(s), living = livingOf(s);
  return <>
    <section className="lead-card">
      <Face name={`look-${s.profile.avatar}-${s.profile.skinTone}`} size={104} />
      <div className="lead-body">
        <h3>{money(o.purse)} of your own</h3>
        <p className="muted">This money is yours, not the farm’s. The farm’s bills, loans and investors can’t touch it.</p>
        <div className="purse-moves">
          <button className="buy" onClick={() => s.openPanel('business', 'owners')}>Take profit home{can > 0 && <small>The farm can spare {money(can)}</small>}</button>
          <div className="keep"><span id="put-in">Put into the farm</span><div className="seg" role="group" aria-labelledby="put-in">{PUT_IN.map(n => <button key={n} disabled={o.purse < n} aria-label={`Put ${money(n)} into the farm`} onClick={() => s.putMoneyIn(n)}>{n >= 1e6 ? `₦${n / 1e6}m` : `₦${n / 1e3}k`}</button>)}<button disabled={o.purse <= 0} aria-label="Put all my money into the farm" onClick={() => s.putMoneyIn(o.purse)}>All</button></div></div>
        </div>
      </div>
    </section>

    <h4>Work outside the farm</h4>
    <p className="muted">One job at a time. It pays you each night and takes some of the next day’s energy.</p>
    <div className="rows">{JOBS.map(j => { const why = jobBlocked(s, j.id), on = o.job === j.id; return (
      <div key={j.id} className={`row work ${on ? 'on' : ''}`}><Glyph e={j.icon} size={20} tile />
        <div><b>{j.label}</b><small>{j.blurb}</small><small className={on ? 'good' : ''}>{money(j.pay)} a night, uses {j.energy} energy</small></div>
        {why ? <span className="muted">{why}</span> : on ? <button className="buy quiet" onClick={() => s.setJob(null)}>Stop</button> : <button className="buy" onClick={() => s.setJob(j.id)} aria-label={`${job ? 'Switch to' : 'Start'} ${j.label.toLowerCase()}`}>{job ? 'Switch' : 'Start'}</button>}
      </div>); })}</div>

    <h4>Businesses in your own name</h4>
    <p className="muted">Bought with your own money. They pay you every night and ask nothing of your day.</p>
    <div className="rows">{OWN_THINGS.map(t => { const have = o.things.includes(t.id), short = t.cost - o.purse; return (
      <div key={t.id} className="row work"><Glyph e={t.icon} size={20} tile />
        <div><b>{t.label}</b><small>{t.blurb}{t.trouble ? ' Now and then it breaks down and costs you a repair.' : ''}</small><small className={have ? 'good' : ''}>{money(t.income)} a night</small></div>
        {have ? <span className="mine"><Glyph e="✓" size={14} /> Yours</span> : s.level < t.minLevel ? <span className="muted">Opens at Level {t.minLevel}<br />{money(t.cost)}</span>
          : <button className="buy" onClick={() => s.buyOwnThing(t.id)} disabled={short > 0}>{short > 0 ? `Need ${money(short)} more` : 'Buy'}<small>{money(t.cost)}</small></button>}
      </div>); })}</div>

    <h4>Home</h4>
    <div className="family"><span aria-hidden><Face name="mama" size={52} /><Face name="ene" size={52} /><Face name="sunday" size={52} /></span>
      <div><b>{moodWord(o.mood)}</b><small>{energyNote(moodEnergy(o.mood))}{job && o.mood < 58 ? ' Your work outside the farm keeps you away in the evenings.' : ''}</small>
        <div className="progress" role="img" aria-label={`Home life ${Math.round(o.mood)} out of 100`}><i style={{ width: `${o.mood}%` }} /></div></div></div>
    <Choice label="How you live" value={o.living} options={LIVINGS.map(l => [l.id, l.label] as const)} onChange={s.setLiving} />
    <p className="muted">{living.blurb} {living.cost ? `It costs you ${money(living.cost)} a night.` : 'It costs you nothing.'}</p>
    <div className="rows">{TREATS.map(t => <div key={t.id} className="row work"><Glyph e={t.icon} size={20} tile /><div><b>{t.label}</b><small>{t.blurb}</small></div>
      <button className="buy" onClick={() => s.giveTreat(t.id)} disabled={wait > 0 || o.purse < t.cost} aria-label={`${t.label}, ${money(t.cost)}`}>{wait > 0 ? `In ${wait} day${wait > 1 ? 's' : ''}` : 'Treat them'}<small>{money(t.cost)}</small></button></div>)}</div>
  </>;
}
