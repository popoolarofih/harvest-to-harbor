'use client';
import { useEffect, useState } from 'react';
import {
  GIFTS, displayBatch, formatKg, giftById, isBoosted, isReservedNow, money, offerBlocked, offerRange, plural, productName, weekDaysLeft, weekSales, type Batch, type Offer,
} from '../../game/simulation';
import { SITE_URL } from '../../lib/site';
import { useCloud } from '../../stores/cloud';
import {
  acceptFriend, addFriend, buyOffer, joinFriends, leaveFriends, loadFriends, loadRanking, openPresent, putUp, removeFriend, sendGift, settleOffer, useFriends, visit, type Link,
} from '../../stores/friends';
import { useGameStore } from '../../stores/gameStore';
import { SignIn } from './CloudSave';
import { ConfirmDialog } from './Menus';
import { Tabs } from './Section';
import { Face, Glyph } from './icons';

const look = (avatar: string, skin: number) => `look-${avatar}-${skin}`;
const big = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const seen = (at: number, now: number) => { const d = Math.floor((now - at) / 86_400_000); return !at ? '' : d < 1 ? 'Played today' : d < 2 ? 'Played yesterday' : `Last played ${d} days ago`; };

export default function FriendsPanel() {
  const user = useCloud(c => c.user), f = useFriends(), [tab, setTab] = useState<'friends' | 'market' | 'ranking'>('friends');
  useEffect(() => { useFriends.setState({ note: null, error: null }); if (user) void loadFriends(); }, [user]);
  useEffect(() => { useGameStore.getState().checkCalendar(); }, []);
  if (!user) return <Intro><SignIn why="Friends are tied to your Google account, so they stay with you on any phone or computer." /></Intro>;
  if (f.state === 'idle' || (f.state === 'loading' && !f.code)) return <p className="muted friends-wait" role="status">Looking for your friends…</p>;
  if (f.state === 'error' && !f.code) return <div className="friends-wait"><p className="alert" role="alert">{f.error}</p><button className="buy" onClick={() => void loadFriends()}>Try again</button></div>;
  if (!f.code) return <Intro><div className="sign-in"><p>Friends will see your farmer’s name, your farm’s name, how it looks and what it is worth. Use a made-up name, not your real one. Everyone else sees only an invented farm name in the ranking.</p>
    <button className="buy" onClick={() => void joinFriends()} disabled={!!f.busy}>{f.busy ? 'Setting up…' : 'Get my friend code'}</button>{f.error && <p className="alert small" role="alert">{f.error}</p>}</div></Intro>;
  const sold = f.mine.filter(o => o.buyer).length;
  return <>
    <Tabs label="Parts of friends" value={tab} onChange={t => { setTab(t); useFriends.setState({ note: null, error: null }); if (t === 'ranking') void loadRanking(); }}
      options={[['friends', 'Friends'], ['market', sold ? `Buy and sell (${sold})` : 'Buy and sell'], ['ranking', 'Ranking']]} />
    {(f.error || f.note) && <p className={`alert small ${f.error ? '' : 'good'}`} role={f.error ? 'alert' : 'status'}>{f.error ?? f.note}</p>}
    {tab === 'friends' && <FriendList />}
    {tab === 'market' && <Market />}
    {tab === 'ranking' && <Ranking />}
  </>;
}

function Intro({ children }: { children: React.ReactNode }) {
  return <section className="friends-intro">
    <span className="faces" aria-hidden><Face name="look-female-a-1" size={72} /><Face name="look-male-c-0" size={72} /><Face name="look-female-e-3" size={72} /></span>
    <h3>Farm with your friends</h3>
    <ul><li>Walk round each other’s farms and fill each other’s water tanks</li><li>Send a present every day</li><li>Buy and sell ginger between you</li><li>See who sells the most each week</li></ul>
    {children}
  </section>;
}

function FriendList() {
  const f = useFriends(), [typed, setTyped] = useState(f.invited ?? ''), [giving, setGiving] = useState<string | null>(null), [leaving, setLeaving] = useState(false), [dropping, setDropping] = useState<Link | null>(null), [now] = useState(() => Date.now());
  const wants = f.links.filter(l => l.state === 'wants'), friends = f.links.filter(l => l.state === 'friends');
  const invite = `Farm ginger with me in Harvest to Harbor. My friend code is ${f.code}: ${SITE_URL}/?friend=${f.code}`;
  return <>
    {f.gifts.map(g => { const from = f.links.find(l => l.card.uid === g.from)?.card.name ?? 'A friend', gift = giftById(g.item); return (
      <div key={g.id} className="row work present"><Glyph e={gift?.icon ?? '💧'} size={20} tile /><div><b>{gift ? `A present from ${from}` : `${from} brought water`}</b><small>{gift ? `${gift.label}, ${gift.note}` : 'For your tank'}</small></div>
        <button className="buy" onClick={() => void openPresent(g)} disabled={!!f.busy}>{gift ? 'Open' : 'Take it in'}</button></div>); })}
    {wants.map(l => <div key={l.pair} className="row work"><Face name={look(l.card.avatar, l.card.skin)} size={48} /><div><b>{l.card.name} wants to be friends</b><small>{l.card.farm}, level {l.card.level}</small></div>
      <div className="btns"><button className="buy" onClick={() => void acceptFriend(l)} disabled={!!f.busy}>Say yes</button><button className="buy quiet" onClick={() => void removeFriend(l)} disabled={!!f.busy} aria-label={`Turn down ${l.card.name}`}>No</button></div></div>)}

    <div className="code-card">
      <div><small>Your friend code</small><b className="code">{f.code}</b></div>
      <a className="buy" href={`https://wa.me/?text=${encodeURIComponent(invite)}`} target="_blank" rel="noopener">Send on WhatsApp</a>
      <form onSubmit={e => { e.preventDefault(); void addFriend(typed).then(ok => { if (ok) { setTyped(''); useFriends.setState({ invited: null }); } }); }}>
        <label htmlFor="friend-code">Have a friend’s code?</label>
        <div><input id="friend-code" value={typed} onChange={e => setTyped(e.target.value.toUpperCase())} maxLength={8} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABC234" /><button className="buy quiet" disabled={!!f.busy || !typed.trim()}>{f.busy === 'add' ? 'Asking…' : 'Add friend'}</button></div>
      </form>
    </div>

    <h4>Your friends</h4>
    {!friends.length && <p className="muted">{f.waiting ? `Waiting for ${plural(f.waiting, 'friend')} to say yes.` : 'Nobody yet. Send your code to someone who would enjoy this.'}</p>}
    <div className="rows">{friends.map(l => { const c = l.card, given = f.sent.includes(`gift:${c.uid}`); return (
      <div key={l.pair} className="friend"><div className="row work"><Face name={look(c.avatar, c.skin)} size={56} />
        <div><b>{c.farm}</b><small>{c.name}, level {c.level}. Farm worth {money(c.value)}.</small><small>{seen(c.seenAt, now)}</small></div>
        <div className="btns"><button className="buy" onClick={() => visit(l)} disabled={!!f.busy} aria-label={`Visit ${c.farm}`}>Visit</button>
          <button className="buy quiet" onClick={() => setGiving(giving === c.uid ? null : c.uid)} disabled={!!f.busy || given} aria-expanded={giving === c.uid} aria-label={`Send ${c.name} a present`}>{given ? 'Sent' : 'Present'}</button></div></div>
        {giving === c.uid && <div className="gift-picks"><p className="muted small">Choose one. It is free, and you can send one each day.</p><div>{GIFTS.map(g => <button key={g.id} className="buy quiet" onClick={() => { setGiving(null); void sendGift(l, g.id); }}><Glyph e={g.icon} size={18} />{g.label}<small>{g.note}</small></button>)}</div>
          <button className="link" onClick={() => setDropping(l)}>Stop being friends with {c.name}</button></div>}
      </div>); })}</div>
    {!!f.waiting && !!friends.length && <p className="muted">Waiting for {plural(f.waiting, 'more friend')} to say yes.</p>}
    <button className="link leave" onClick={() => setLeaving(true)}>Leave friends and rankings</button>
    {dropping && <ConfirmDialog title={`Stop being friends with ${dropping.card.name}?`} confirm="Stop being friends" danger onCancel={() => setDropping(null)} onConfirm={() => { void removeFriend(dropping); setDropping(null); }}><p>You will no longer see each other’s farms. They are not told.</p></ConfirmDialog>}
    {leaving && <ConfirmDialog title="Leave friends and rankings?" confirm="Leave" danger onCancel={() => setLeaving(false)} onConfirm={() => { setLeaving(false); void leaveFriends(); }}><p>Your friends, code and place in the ranking are deleted. Goods you have put up come back to your warehouse. Your farm is not touched.</p></ConfirmDialog>}
  </>;
}

const describe = (b: Pick<Batch | Offer, 'product' | 'kg' | 'quality' | 'moisture' | 'packaging'>) => { const d = displayBatch(b); return `${formatKg(b.kg)}, ${d}`; };

function Market() {
  const s = useGameStore(), f = useFriends(), ready = s.batches.filter(b => !isReservedNow(s, b) && !b.soiled && b.kg >= 1);
  const nameOf = (uid: string) => f.links.find(l => l.card.uid === uid)?.card.name ?? 'A friend';
  return <>
    <h4>From your friends</h4>
    {!f.market.length && <p className="muted">Nothing for sale right now.</p>}
    <div className="rows">{f.market.map(o => { const why = offerBlocked(s, o), r = offerRange(s, o), diff = Math.round((1 - o.price / r.fair) * 100); return (
      <div key={o.id} className="row work"><div><b>{big(productName(o.product))} from {nameOf(o.seller)}</b><small>{describe(o)}</small><small className={diff > 0 ? 'good' : ''}>{diff === 0 ? 'Today’s market price' : `${Math.abs(diff)}% ${diff > 0 ? 'below' : 'above'} today’s market price`}</small></div>
        <button className="buy" onClick={() => void buyOffer(o)} disabled={!!f.busy || !!why}>{why ?? 'Buy'}<small>{money(o.price)}</small></button></div>); })}</div>

    {!!f.mine.length && <><h4>Yours, up for sale</h4><div className="rows">{f.mine.map(o => <div key={o.id} className="row work"><div><b>{big(productName(o.product))}</b><small>{describe(o)}</small><small className={o.buyer ? 'good' : ''}>{o.buyer ? `Bought by ${nameOf(o.buyer)}` : `Up at ${money(o.price)}`}</small></div>
      <button className={`buy ${o.buyer ? '' : 'quiet'}`} onClick={() => void settleOffer(o)} disabled={!!f.busy}>{o.buyer ? <>Collect<small>{money(o.price)}</small></> : 'Take back'}</button></div>)}</div></>}

    <h4>Sell to friends</h4>
    <p className="muted">Friends can buy it while you are away. It stays up until someone does, or you take it back.</p>
    {!ready.length && <p className="muted">Your warehouse has nothing free to sell. Harvest a bed, or release stock set aside for a contract.</p>}
    <div className="rows">{ready.map(b => { const r = offerRange(s, b); return (
      <div key={b.id} className="row work"><div><b>{big(productName(b.product))}</b><small>{describe(b)}</small></div>
        <div className="btns" role="group" aria-label={`Sell ${formatKg(b.kg)} of ${productName(b.product)}`}>{([['Friend price', 0.85], ['Market price', 1], ['Ask for more', 1.15]] as const).map(([label, k]) => <button key={label} className="buy quiet" onClick={() => void putUp(b.id, r.fair * k)} disabled={!!f.busy}>{label}<small>{money(r.fair * k)}</small></button>)}</div></div>); })}</div>
  </>;
}

function Ranking() {
  const f = useFriends(), s = useGameStore(), rows = f.rank, [only, setOnly] = useState(false), [now] = useState(() => Date.now()), boosted = isBoosted(s);
  const friends = f.links.filter(l => l.state === 'friends').map(l => l.card.uid), shown = rows?.map((r, i) => ({ ...r, place: i + 1 })).filter(r => !only || r.mine || friends.includes(r.uid));
  return <>
    <div className="rank-head"><p>Whoever sells the most by Sunday night wins the week. {plural(weekDaysLeft(now), 'day')} to go. You have sold {money(weekSales(s))}.</p>
      <div className="seg" role="group" aria-label="Who to show"><button className={only ? '' : 'on'} aria-pressed={!only} onClick={() => setOnly(false)}>Everyone</button><button className={only ? 'on' : ''} aria-pressed={only} onClick={() => setOnly(true)}>Friends</button></div></div>
    {boosted && <p className="alert small">Your farm is not ranked this week, because it had paid help. You are back in when the next week starts{s.shop.growthNights ? ' and the growing week is over' : ''}.</p>}
    {!rows && <p className="muted" role="status">{f.busy ? 'Counting sales…' : 'The ranking could not be fetched.'}</p>}
    {shown && !shown.length && <p className="muted">{boosted ? 'Nobody is on the board yet.' : 'Nobody has sold anything yet this week. Sell a batch and you are first.'}</p>}
    {!!shown?.length && <ol className="ranks">{shown.map(r => <li key={r.uid} className={`${r.mine ? 'me' : ''} ${r.place < 4 ? `top${r.place}` : ''}`}><i>{r.place}</i><Face name={look(r.avatar, r.skin)} size={40} /><div><b>{r.name}</b><small>{r.mine ? 'You' : friends.includes(r.uid) ? 'Your friend' : `Level ${r.level}`}</small></div><strong>{money(r.sales)}</strong></li>)}</ol>}
    <p className="muted small">Farms that use a paid boost are left out of that week. Sales between friends don’t count.</p>
  </>;
}
