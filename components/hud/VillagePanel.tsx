'use client';
import { useState } from 'react';
import {
  DEAL_LEVEL, SHOW_KG, buyoutPrice, calendar, choiceById, dealBlocked, dealPay, farmValue, formatKg, gradeForBatch, gradeLabel, isReservedNow, money, planCost, planFor, plural, productName, showPrize, showable, type Coming,
} from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import { RIVAL_SPOT } from '../world/layout';
import { walkTo } from '../world/playerState';
import { Vector3 } from 'three';
import { Tabs } from './Section';
import { Face, Glyph } from './icons';

type Part = 'calendar' | 'rival';

/** The village: what is coming up, and the man across the road. */
export default function VillagePanel() {
  const s = useGameStore(), [part, setPart] = useState<Part>(s.tab === 'rival' ? 'rival' : 'calendar'), open = s.village.choice, asking = open && choiceById(open.id), from = open && asking?.from(s, open.facts);
  return <>
    {open && asking && from && <div className="row work asks"><Face name={from.face} size={48} /><div><b>{asking.title}</b><small>{from.name} is waiting for an answer, until day {open.until}.</small></div><button className="buy" onClick={s.hearOut}>Hear them out</button></div>}
    <Tabs label="Parts of the village" value={part} onChange={setPart} options={[['calendar', 'Festivals'], ['rival', 'Bulus']]} />
    {part === 'calendar' ? <Calendar /> : <Rival />}
  </>;
}

const when = (c: Coming) => (c.on ? 'On now' : c.inDays === 1 ? 'Tomorrow' : `In ${c.inDays} days`);

function Calendar() {
  const s = useGameStore(), { fair } = s.village;
  return <div className="festivals">
    {calendar(s.day).map(c => { const f = c.festival, plan = planFor(s, f.id, c.year); return (
      <section key={f.id} className={`festival ${c.on ? 'on' : ''}`}>
        <div className="between"><h4><Glyph e={f.icon} size={20} />{f.name}</h4><span className="when">{when(c)}<small>Day {c.day}{f.lasts > 1 ? ` to ${c.day + f.lasts - 1}` : ''}</small></span></div>
        <p>{f.blurb}</p>
        {f.id === 'show' ? <ShowEntry c={c} /> : plan ? <p className="good">Arranged: {f.plans[plan - 1].label.toLowerCase()}.</p> : c.open ? <>
          <p className="muted">{f.prepare}</p>
          <div className="rows">{f.plans.map((p, i) => { const cost = planCost(s, f.id, i + 1); return <div key={p.label} className="row"><div><b>{p.label}</b><small>{p.note}</small></div><button className="buy" onClick={() => s.planFestival(f.id, i + 1)} disabled={s.cash < cost}>{s.cash < cost ? 'Too costly' : 'Arrange'}<small>{money(cost)}</small></button></div>; })}</div>
        </> : !c.on && <p className="muted">{f.prepare} You can get ready from day {c.day - f.ahead}.</p>}
        {f.id === 'show' && fair.best > 0 && <p className="muted">{fair.trophies ? `${plural(fair.trophies, 'trophy').replace('trophys', 'trophies')} on your shelf.` : `Your best so far: place ${fair.best}.`}</p>}
      </section>
    ); })}
  </div>;
}

function ShowEntry({ c }: { c: Coming }) {
  const s = useGameStore(), entry = s.village.fair.entry?.year === c.year ? s.village.fair.entry : null;
  const best = s.batches.filter(b => showable(b) && !isReservedNow(s, b)).sort((a, b) => b.quality - a.quality).slice(0, 3);
  return <>
    <p className="muted">First prize {money(showPrize(s, 1))} and the trophy, then {money(showPrize(s, 2))} and {money(showPrize(s, 3))}. Judges look only at quality, out of 100.</p>
    {entry && <p className="good">You have entered {entry.label}, quality {entry.quality}. You can still put in something better.</p>}
    {!c.open ? !c.on && <p className="muted">Entries open on day {c.day - c.festival.ahead}. Harvest a healthy bed at its peak shortly before.</p>
      : best.length ? <div className="rows">{best.map(b => <div key={b.id} className="row"><div><b>{gradeLabel(gradeForBatch(b))} {productName(b.product)}</b><small>Quality {Math.round(b.quality)}, {formatKg(b.kg)} in store</small></div><button className={`buy ${entry && entry.quality >= Math.round(b.quality) ? 'quiet' : ''}`} onClick={() => s.enterShow(b.id)}>Enter {SHOW_KG} kg</button></div>)}</div>
        : <p className="muted">You have no free ginger to enter. Harvest a bed first.</p>}
  </>;
}

function Rival() {
  const s = useGameStore(), r = s.village.rival, mine = farmValue(s), top = Math.max(mine, r.worth), why = dealBlocked(s), price = buyoutPrice(s);
  const visit = () => { s.openPanel('farm'); walkTo(new Vector3(RIVAL_SPOT[0] - 5.4, 0, RIVAL_SPOT[1] + 5), { kind: 'npc', id: 'bulus' }); };
  return <section className="rival">
    <div className="speaker"><Face name="bulus" size={72} /><div><h4>Bulus Kantiok</h4><p>{r.deal === 'bought' ? 'He runs Kantiok Farms for you now, hat and all.' : r.deal === 'partner' ? 'Your partner. The fence came down.' : r.worth > mine ? 'He is ahead of you, and he has mentioned it to everyone.' : 'You are ahead of him. He says it is temporary.'}</p></div></div>
    <div className="worths">
      <div><span>{s.profile.farmName}</span><b>{money(mine)}</b><i style={{ width: `${Math.max(3, (mine / top) * 100)}%` }} /></div>
      <div className="his"><span>Kantiok Farms</span><b>{money(r.worth)}</b><i style={{ width: `${Math.max(3, (r.worth / top) * 100)}%` }} /></div>
    </div>
    {r.deal ? <p className="good">It pays you {money(dealPay(s, r.deal))} every night.</p> : <>
      <p className="muted">He bids for your orders, asks after your workers and enters the ginger show. {r.yours + r.theirs === 0 ? 'Neither of you has got the better of the other yet.' : `Rounds won: you ${r.yours}, him ${r.theirs}.`}</p>
      <h4>Settle it</h4>
      <p className="muted">{why ?? 'You have outgrown him, and he knows it. He will hear an offer.'}{why && s.level >= DEAL_LEVEL ? ` That means ${money(r.worth * 1.5)}.` : ''}</p>
      <div className="rows">
        <div className="row"><div><b>Go into business together</b><small>Free. +15 reputation, no more bidding against you, and {money(dealPay(s, 'partner'))} a night.</small></div><button className="buy" disabled={!!why} onClick={() => s.settleRival('partner')}>Shake hands</button></div>
        <div className="row"><div><b>Buy him out</b><small>His whole farm, with him running it: {money(dealPay(s, 'bought'))} a night.</small></div><button className="buy" disabled={!!why || s.cash < price} onClick={() => s.settleRival('bought')}>{!why && s.cash < price ? 'Not enough cash' : 'Buy'}<small>{money(price)}</small></button></div>
      </div>
    </>}
    {s.place === 'farm' && !s.site && <button className="link" onClick={visit}>Walk over to his farm</button>}
  </section>;
}
