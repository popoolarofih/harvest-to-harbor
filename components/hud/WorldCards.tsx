'use client';
import { useState } from 'react';
import {
  EXPEDITIONS, GIFT_COST, LITRES_PER_FUEL_LITRE, MAX_HEARTS, chattedToday, currentMission, expeditionBlocked, fuelPrice, giftedToday, heartsOf,
  isNpc, money, npcAdvice, person, plotName, tankCapacity, todaysChat, type Chat,
} from '../../game/simulation';
import { useGameStore, type Target } from '../../stores/gameStore';
import { STATIONS } from '../world/layout';
import { startRace } from '../world/race';
import { X } from 'lucide-react';
import { Glyph } from './icons';

/** "Prepare plot B2", "Talk to Baba Musa": what pressing E next to this target will do. */
export function describeTarget(t: Target, plots: { x: number; z: number; status: string }[]) {
  if (t.kind === 'plot') {
    const p = plots[t.id];
    const verb = p.status === 'empty' ? 'Prepare' : p.status === 'prepared' ? 'Plant' : p.status === 'ready' ? 'Harvest' : 'Tend';
    return `${verb} plot ${plotName(p)}`;
  }
  if (t.kind === 'npc') return `Talk to ${person(t.id).name}`;
  return STATIONS[t.id].label;
}

export function TankCard() {
  const s = useGameStore();
  if (!s.tankOpen) return null;
  const cap = tankCapacity(s), missing = cap - s.water;
  const cost = Math.round(Math.ceil(missing / LITRES_PER_FUEL_LITRE) * fuelPrice(s));
  return (
    <div className="card plot-panel">
      <button className="close" onClick={() => s.select(null)}><X size={17} aria-hidden /></button>
      <div className="eyebrow">Water tank & borehole</div>
      <h3>{s.water.toLocaleString()} / {cap.toLocaleString()} L</h3>
      <div className="progress"><i style={{ width: `${(s.water / cap) * 100}%`, background: '#6fb7e8' }} /></div>
      <p className="muted small">400 L per bed. Rain refills tank free; pump burns diesel.</p>
      <div className="action-grid">
        <button className="action primary" onClick={s.pump} disabled={missing <= 0 || s.cash < cost}><strong><Glyph e="⛽" /> Run the pump</strong><small>{missing > 0 ? `${money(cost)} fuel` : 'Tank is full'}</small></button>
        <button className="action" onClick={() => s.openPanel('business')}><strong>{s.upgrades.irrigation ? 'Drip lines on' : 'Drip irrigation'}</strong><small>{s.upgrades.irrigation ? 'Waters dry beds daily' : 'See business upgrades'}</small></button>
      </div>
    </div>
  );
}

export function Hearts({ n }: { n: number }) {
  return <span className="hearts" role="img" aria-label={`${n} of ${MAX_HEARTS} hearts`}>{Array.from({ length: MAX_HEARTS }, (_, i) => <i key={i} className={i < n ? 'full' : ''}>♥</i>)}</span>;
}

/** Talk, choose a reply, bring a gift, or set off on an adventure together. */
export function NpcCard() {
  const s = useGameStore();
  // What was said just now, kept while the card is open: the day's question would otherwise vanish once answered.
  const [said, setSaid] = useState<{ id: string; day: number; chat: Chat; reply: number } | null>(null);
  const id = s.talkingTo;
  if (!id) return null;
  const who = person(id);
  const tips = isNpc(id) ? npcAdvice(s, id) : [];
  const mission = currentMission(s);
  const theirs = isNpc(id) && mission?.npc === id ? mission : null;
  const chat = todaysChat(s, id), done = chattedToday(s, id), gifted = giftedToday(s, id);
  const now = said?.id === id && said.day === s.day ? said : null;
  const trip = EXPEDITIONS.find(e => e.guide === id);
  const blocked = trip ? expeditionBlocked(s, trip.id) : null;
  const answer = (reply: number) => { setSaid({ id, day: s.day, chat, reply }); s.chat(id, reply); };
  return (
    <div className="card plot-panel npc-card">
      <button className="close" onClick={() => s.select(null)} aria-label="Close"><X size={17} aria-hidden /></button>
      <div className="eyebrow">{who.role}</div>
      <h3>{who.name} <Hearts n={heartsOf(s, id)} /></h3>
      {id === 'bulus' && <button className="link" onClick={() => s.openPanel('village', 'rival')}>See how your farms compare</button>}
      {now ? <div className="talk">
        <p className="quote">“{now.chat.ask}”</p>
        <p className="reply-said">You: {now.chat.replies[now.reply].text}</p>
        <p className="quote">“{now.chat.replies[now.reply].answer}”</p>
      </div> : <p className="quote">“{theirs ? theirs.intro : done ? who.quip : who.greeting}”</p>}
      {theirs && <p className="tip mission-tip"><b>{theirs.title}:</b> {theirs.hint}</p>}
      {!done && <div className="talk">
        <p className="small"><b>“{chat.ask}”</b></p>
        <div className="replies">{chat.replies.map((r, i) => <button key={r.text} onClick={() => answer(i)}>{r.text}</button>)}</div>
      </div>}
      {tips.map(t => <p key={t} className="tip">{t}</p>)}
      <div className="action-grid">
        <button className="action" onClick={() => s.gift(id)} disabled={gifted || s.cash < GIFT_COST}><strong><Glyph e="🎁" /> Give a gift</strong><small>{gifted ? 'Given today' : money(GIFT_COST)}</small></button>
        {id === 'tunde' && <button className="action primary" onClick={startRace}><strong><Glyph e="🏁" /> Race a lap</strong><small>{s.adventure.bestRace ? `Best ${s.adventure.bestRace.toFixed(1)}s` : 'He lends you a bike'}</small></button>}
        {id === 'emeka' && <button className="action primary" onClick={() => s.setCraneGame(true)}><strong><Glyph e="🏗" /> Work the crane</strong><small>{s.adventure.bestCrane ? `Best ${s.adventure.bestCrane}%` : 'Five lifts'}</small></button>}
        {trip && <button className="action primary wide" onClick={() => s.startExpedition(trip.id)} disabled={!!blocked || s.cash < trip.cost || s.energy < trip.energy}>
          <strong><Glyph e={trip.icon} /> {trip.title}</strong><small>{blocked ?? `${money(trip.cost)} · ${trip.energy} energy · pays ${money(trip.reward)} and what you find`}</small>
        </button>}
      </div>
    </div>
  );
}
