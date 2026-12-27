'use client';
import { BASE_PRICES, BUYERS, GRADE_MULT, HAGGLE_KG, bargainable, festivalPrice, gradeForBatch, gradeLabel, productName, usualPrice, formatKg, hasEvent, isReservedNow, money, PRODUCTS } from '../../game/simulation';
import type { Product } from '../../game/types';
import { useGameStore } from '../../stores/gameStore';
import { Glyph } from './icons';

function Sparkline({ values, base }: { values: number[]; base: number }) {
  if (values.length < 2) return null;
  const min = Math.min(base * 0.6, ...values), max = Math.max(base * 1.3, ...values);
  const y = (v: number) => 30 - ((v - min) / (max - min)) * 30;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${y(v)}`).join(' ');
  return (
    <svg className="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden>
      <line x1="0" x2="100" y1={y(base)} y2={y(base)} className="spark-base" />
      <polyline points={pts} className="spark-line" />
    </svg>
  );
}

/** What is in store for a product, and who buys it, next to its price. Selling happens right here. */
function PriceCard({ product }: { product: Product }) {
  const s = useGameStore();
  const now = s.market[product], normal = BASE_PRICES[product], diff = Math.round((now / normal - 1) * 100);
  const kg = s.batches.filter(b => b.product === product && !isReservedNow(s, b)).reduce((t, b) => t + b.kg, 0);
  return (
    <button className="price-card" onClick={() => s.openPanel('storage', PRODUCTS[product].label.startsWith('Soy') ? 'soya' : 'ginger')} disabled={!kg}>
      <span><Glyph e={PRODUCTS[product].icon} size={18} tile /> {PRODUCTS[product].label}</span>
      <b>{money(now)}<small>/kg</small></b>
      <em className={diff >= 0 ? 'good' : 'warn'}>{diff === 0 ? 'Normal price' : `${Math.abs(diff)}% ${diff > 0 ? 'above' : 'below'} normal`}</em>
      <Sparkline values={s.priceHistory.map(h => h[product])} base={normal} />
      <small>{kg ? `Sell ${formatKg(kg)}, worth about ${money(kg * now)}` : 'None in store'}</small>
    </button>
  );
}

/** Sit down with one of today's traders and see what you can get. */
function Bargain() {
  const s = useGameStore(), today = s.village.hands.haggleDay !== s.day, lots = today ? bargainable(s).slice(0, 3) : [], best = s.village.hands.bestHaggle;
  return <section className="bargains">
    <h4>Bargain in person</h4>
    <p className="muted">{!today ? 'You have bargained today. The traders are back tomorrow.' : lots.length ? 'One trader, one batch, once a day. Listen to what they say: it tells you how much is left.' : 'Harvest or dry some ginger or soya, and there will be somebody to bargain with.'}{best > 0 ? ` Your best so far: ${best}% above the usual price.` : ''}</p>
    {lots.length > 0 && <div className="rows">{lots.map(b => <div key={b.id} className="row"><div><b>{gradeLabel(gradeForBatch(b))} {productName(b.product)}</b><small>{formatKg(Math.min(HAGGLE_KG, Math.floor(b.kg)))}{b.kg > HAGGLE_KG ? ` of ${formatKg(b.kg)}` : ''}, usually {money(usualPrice(s, b)! * Math.min(HAGGLE_KG, Math.floor(b.kg)))}</small></div><button className="buy" onClick={() => s.sitDown(b.id)}>Sit down</button></div>)}</div>}
  </section>;
}

export default function MarketPanel() {
  const s = useGameStore(), festive = festivalPrice(s, 'dried');
  const crash = hasEvent(s, 'priceCrash'), pct = (g: keyof typeof GRADE_MULT) => Math.round((GRADE_MULT[g] - 1) * 100);
  return <>
    {crash && <div className="alert danger">Prices have crashed for {crash.daysLeft} more days. Dried ginger keeps, so hold it if you can.</div>}
    {festive > 1 && <div className="alert">Christmas market: ginger and soya for the kitchen sell for {Math.round((festive - 1) * 100)}% more until it closes.</div>}
    <Bargain />
    <h4>Ginger</h4>
    <div className="price-grid">{(['fresh', 'dried', 'powder', 'gingerOil'] as const).map(p => <PriceCard key={p} product={p} />)}</div>
    <h4>Soya</h4>
    <div className="price-grid">{(['soybean', 'soyFlour', 'soyOil', 'soyCake'] as const).map(p => <PriceCard key={p} product={p} />)}</div>
    <h4>What quality adds</h4>
    <div className="grades"><div><span className="grade gPremium">Premium</span><b>+{pct('Premium')}%</b></div><div><span className="grade gA">Grade A</span><b>+{pct('A')}%</b></div><div><span className="grade gB">Grade B</span><b>Market price</b></div><div><span className="grade gC">Grade C</span><b>{pct('C')}%</b></div></div>
    <h4>Who buys</h4>
    <div className="rows">{BUYERS.map(b => (
      <div key={b.id} className="row"><div><b>{b.name}</b><small>{b.blurb} Takes {PRODUCTS[b.product].label.toLowerCase()}, Grade {b.minGrade} or better{b.minKg ? `, from ${b.minKg} kg` : ''}{b.maxMoisture ? `, up to ${b.maxMoisture}% moisture` : ''}.</small></div><b>{money(s.market[b.product] * b.priceMult)}<small>/kg</small></b></div>
    ))}</div>
  </>;
}
