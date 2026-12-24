'use client';
import { useEffect, useState } from 'react';
import {
  LOOKS, MONTHLY_LIMIT, SEASON_STEPS, SHOP_ITEMS, lookById, plural, rewardState, rewardText, seasonDaysLeft, seasonPlan, shopItem, supplyText, wearing, type Look, type LookSlot, type Reward, type ShopItem, type Track,
} from '../../game/simulation';
import { useCloud } from '../../stores/cloud';
import { useGameStore } from '../../stores/gameStore';
import { buy, checkPurchases, loadShop, useShop } from '../../stores/shop';
import { SignIn } from './CloudSave';
import { ConfirmDialog } from './Menus';
import { Tabs } from './Section';
import { Glyph } from './icons';

/** Real naira, never to be confused with the farm's money. */
const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`;
// eslint-disable-next-line @next/next/no-img-element
const Picture = ({ id, size }: { id: string; size: number }) => <img src={`/looks/${id}.webp`} alt="" width={size} height={size} loading="lazy" />;
const SLOTS: [LookSlot, string][] = [['hat', 'Hats'], ['decor', 'For the farm'], ['ride', 'Okada paint'], ['tag', 'Name']];

export default function ShopPanel() {
  const wanted = useGameStore(s => s.tab), [tab, setTab] = useState<'looks' | 'season' | 'packs'>(wanted === 'packs' || wanted === 'season' ? wanted : 'season');
  const shop = useShop(), user = useCloud(c => c.user), [asking, setAsking] = useState<ShopItem | null>(null), [adult, setAdult] = useState(false);
  useEffect(() => { useGameStore.getState().checkCalendar(); void loadShop(); return () => useShop.setState({ note: null, error: null }); }, []);
  const pick = (id: string) => { setAdult(false); setAsking(shopItem(id)!); };
  return <>
    <Tabs label="Parts of the shop" value={tab} onChange={setTab} options={[['season', 'Season'], ['looks', 'Looks'], ['packs', 'Packs and boosts']]} />
    {shop.test && <p className="alert small">Test mode: payments here are pretend and no money moves.</p>}
    {(shop.error || shop.note) && <p className={`alert small ${shop.error ? '' : 'good'}`} role={shop.error ? 'alert' : 'status'}>{shop.error ?? shop.note}</p>}
    {tab === 'season' && <Season onBuy={pick} />}
    {tab === 'looks' && <Looks onBuy={pick} />}
    {tab === 'packs' && <Packs onBuy={pick} />}
    <footer className="shop-foot">
      {shop.open ? <>
        <p className="muted small">Prices with a buy button are real money, paid in naira on Paystack’s secure page. One account can spend up to {naira(MONTHLY_LIMIT)} a month. If something goes wrong, see <a href="/terms" target="_blank" rel="noopener">buying and refunds</a>.</p>
        {user && <button className="link" onClick={() => void checkPurchases()} disabled={!!shop.busy}>{shop.busy === 'check' ? 'Checking…' : 'Check my purchases'}</button>}
      </> : <p className="muted small">Buying with real money is not open yet. Season rewards are free to earn now.</p>}
    </footer>
    {asking && (user
      ? <ConfirmDialog title={`${asking.label}, ${naira(asking.price)}`} confirm={shop.busy ? 'Opening Paystack…' : `Pay ${naira(asking.price)}`} ready={adult && !shop.busy} onCancel={() => setAsking(null)} onConfirm={() => { if (adult) { void buy(asking.id).then(() => setAsking(null)); } }}>
        <p>{asking.note}</p><p>This is real money, not farm money. You pay on Paystack’s page and come straight back.</p>
        {asking.kind === 'boost' && <p>A boost leaves your farm out of this week’s ranking.</p>}
        <label className="adult"><input type="checkbox" checked={adult} onChange={e => setAdult(e.target.checked)} /><span>I am 18 or older, or the person paying has said yes.</span></label>
      </ConfirmDialog>
      : <ConfirmDialog title="Sign in to buy" confirm="Close" onCancel={() => setAsking(null)} onConfirm={() => setAsking(null)}><SignIn why="What you buy belongs to your Google account, so you keep it on any device." /></ConfirmDialog>)}
  </>;
}

/** The buy button, or why there isn't one. */
function Price({ id, onBuy }: { id: string; onBuy: (id: string) => void }) {
  const { open, busy } = useShop(), p = shopItem(id)!;
  return <button className="buy" onClick={() => onBuy(id)} disabled={!open || !!busy} aria-label={open ? `Buy ${p.label} for ${naira(p.price)} of real money` : `${p.label}: buying is not open yet`}>{open ? 'Buy' : 'Not open yet'}<small>{naira(p.price)}</small></button>;
}

function Looks({ onBuy }: { onBuy: (id: string) => void }) {
  const s = useGameStore(), from = (l: Look) => (['tag-gold', 'decor-statue', 'hat-supporter'].includes(l.id) ? 'In the supporter pack' : 'A season reward');
  return <div className="looks">{SLOTS.map(([slot, title]) => <section key={slot}><h4>{title}</h4><div className="look-grid">
    {LOOKS.filter(l => l.slot === slot).sort((a, b) => Number(s.shop.looks.includes(b.id)) - Number(s.shop.looks.includes(a.id)) || Number(!!b.price) - Number(!!a.price)).map(l => { const have = s.shop.looks.includes(l.id), on = wearing(s, l.id); return (
      <div key={l.id} className={`look ${have ? 'have' : ''}`}><Picture id={l.id} size={200} /><b>{l.label}</b><small>{l.note}</small>
        {have ? <button className={`buy ${on ? '' : 'quiet'}`} aria-pressed={on} onClick={() => s.wear(l.id)}>{on ? (slot === 'decor' ? 'Take down' : 'Take off') : slot === 'decor' ? 'Put up' : 'Use'}</button> : l.price ? <Price id={l.id} onBuy={onBuy} /> : <span className="muted small">{from(l)}</span>}
      </div>); })}
  </div></section>)}</div>;
}

function Season({ onBuy }: { onBuy: (id: string) => void }) {
  const s = useGameStore(), { id, points, pass } = s.season, plan = seasonPlan(id), [now] = useState(() => Date.now());
  const next = SEASON_STEPS.find(n => n > points), prev = [...SEASON_STEPS].reverse().find(n => n <= points) ?? 0;
  const owned = Object.values(plan.pass).every(r => 'look' in r! && s.shop.looks.includes(r.look));
  return <>
    <section className="season-head">
      <h3>{plan.name}</h3><p>{plan.blurb} {plural(seasonDaysLeft(now), 'day')} left.</p>
      <div className="progress" role="img" aria-label={`${points} season points`}><i style={{ width: `${next ? ((points - prev) / (next - prev)) * 100 : 100}%` }} /></div>
      <p className="muted small">{next ? `${(next - points).toLocaleString()} points to the next step.` : 'You have reached the last step.'} Whatever you learn on the farm each day turns into points at night.</p>
    </section>
    <div className="track" role="table" aria-label="Season rewards">
      <div role="row" className="track-top"><span role="columnheader">Points</span><span role="columnheader">Free</span><span role="columnheader">Season pass</span></div>
      {SEASON_STEPS.map((need, i) => <div role="row" key={need} className={points >= need ? 'reached' : ''}><span role="rowheader"><b>{need.toLocaleString()}</b></span><Cell step={i + 1} track="free" r={plan.free[i + 1]} /><Cell step={i + 1} track="pass" r={plan.pass[i + 1]} /></div>)}
    </div>
    {pass ? <p className="mine"><Glyph e="✓" size={14} /> You have this month’s pass</p> : owned ? <p className="muted">You already have every look in this month’s pass, so there is nothing more to buy.</p> : <div className="pass-card"><div><b>Season pass</b><small>Four looks, on top of the free rewards. Steps you have already passed count. It lasts until the season ends and does not renew by itself.</small></div><Price id="pass" onBuy={onBuy} /></div>}
  </>;
}
function Cell({ step, track, r }: { step: number; track: Track; r?: Reward }) {
  const s = useGameStore(), state = rewardState(s, step, track);
  if (!r) return <span role="cell" className="cell none" />;
  const look = 'look' in r ? lookById(r.look) : null;
  return <div role="cell" className={`cell ${state}`}>{look && <Picture id={look.id} size={52} />}<div><span>{rewardText(r)}</span>
    {state === 'ready' ? <button className="buy" onClick={() => s.collectReward(step, track)} aria-label={`Collect ${rewardText(r)}`}>Collect</button> : state === 'got' ? <small className="good">Collected</small> : state === 'pass' ? <small>Needs the pass</small> : null}</div></div>;
}

function Packs({ onBuy }: { onBuy: (id: string) => void }) {
  const s = useGameStore(), pack = shopItem('supporter')!, have = pack.looks!.every(id => s.shop.looks.includes(id));
  return <>
    <section className="supporter"><div className="trio">{pack.looks!.map(id => <Picture key={id} id={id} size={120} />)}</div><div><h3>{pack.label}</h3><p>{pack.note}</p>{have ? <span className="mine"><Glyph e="✓" size={14} /> Yours. Thank you.</span> : <Price id="supporter" onBuy={onBuy} />}</div></section>
    <h4>Boosts</h4>
    <p className="muted">A little help for the farm. A boost leaves your farm out of the ranking for that week, so nobody can buy first place.</p>
    <div className="rows">{SHOP_ITEMS.filter(p => p.kind === 'boost').map(p => <div key={p.id} className="row work"><Glyph e={p.gives!.cash ? '💰' : p.gives!.growthNights ? '🌱' : '🧺'} size={20} tile /><div><b>{p.label}</b><small>{p.note}</small></div><Price id={p.id} onBuy={onBuy} /></div>)}</div>
    {s.shop.growthNights > 0 && <p className="good">{supplyText({ growthNights: s.shop.growthNights })} left.</p>}
  </>;
}
