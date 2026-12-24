'use client';
import { useState } from 'react';
import {
  INVESTORS, MAX_SOLD, OWNER_TAX, PAY_CHOICES, SHARE_CHOICES, SHARE_NIGHTS, buyBackPrice, canShare, farmValue, investorBlocked, investorById, investorOffer, money, profitLeft, sharePlan, soldPct,
} from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import { Face } from './icons';

const short = (n: number) => (!n ? 'None' : n >= 1e6 ? `₦${n / 1e6}m` : `₦${n / 1e3}k`);
/** A row of choices where one is always on. */
export function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return <div className="keep"><span>{label}</span><div className="seg" role="group" aria-label={label}>{options.map(([v, text]) => <button key={v} className={value === v ? 'on' : ''} aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>)}</div></div>;
}

const PARTS = [[0.25, 'A quarter'], [0.5, 'Half'], [1, 'All of it']] as const;

/** Take profit home: see who gets what before anything moves. */
function Profit() {
  const s = useGameStore(), [part, setPart] = useState<number>(0.5);
  const left = profitLeft(s), can = canShare(s), plan = sharePlan(s, Math.floor(can * part));
  return <section>
    <h4>Take profit home</h4>
    <p className="muted">{!left ? 'The farm has no profit to share yet. Sell some ginger and it will show here.'
      : can <= 0 ? `The farm has made ${money(left)} of profit, but its cash is needed for wages, loans and orders first.`
        : <>The farm has <b>{money(left)}</b> of profit nobody has taken. {can < left ? <>It can spare <b>{money(can)}</b> of that today; the rest is tied up in the farm or kept for wages and loans.</> : 'It can spare all of it today.'}</>}</p>
    {can > 0 && <>
      <Choice label="Share out" value={part} options={PARTS} onChange={setPart} />
      <table className="statement"><tbody>
        <tr><th scope="row">Leaves the farm</th><td>{money(plan.amount)}</td></tr>
        {plan.investors.map(i => <tr key={i.id}><th scope="row">{investorById(i.id)!.name}</th><td>−{money(i.amount)}</td></tr>)}
        <tr><th scope="row">Tax on your part, {OWNER_TAX * 100}%</th><td>−{money(plan.tax)}</td></tr>
        <tr className="total"><th scope="row">Into your own purse</th><td className="good">{money(plan.net)}</td></tr>
      </tbody></table>
      <button className="buy take" onClick={() => s.shareProfit(plan.amount)} disabled={plan.net <= 0}>Share out {money(plan.amount)}</button>
    </>}
    <Choice label="Pay me a wage each night" value={s.owner.pay} options={PAY_CHOICES.map(n => [n, short(n)] as const)} onChange={s.setOwnerPay} />
    <Choice label="Share profit every two weeks" value={s.owner.sharePct} options={SHARE_CHOICES.map(n => [n, n ? `${n * 100}%` : 'Off'] as const)} onChange={s.setShareOut} />
    <p className="muted small">{s.owner.sharePct ? `Next share-out on day ${Math.max(s.day + 1, s.owner.lastShareDay + SHARE_NIGHTS)}. ` : ''}Your wage is a running cost, like any other. Both are taxed at {OWNER_TAX * 100}%. You have taken home {money(s.owner.received)} so far.</p>
  </section>;
}

export default function OwnersPanel() {
  const s = useGameStore(), sold = soldPct(s), value = farmValue(s), mine = Math.round((100 - sold) * 10) / 10;
  const open = INVESTORS.filter(i => !s.owner.investors.some(x => x.id === i.id));
  return <>
    <h4>Who owns the farm</h4>
    <div className="shares" role="img" aria-label={`You own ${mine}% of the farm`}><i style={{ flexGrow: mine }} />{s.owner.investors.map((i, n) => <i key={i.id} className={`p${n}`} style={{ flexGrow: i.stake }} />)}</div>
    <p>You own <b>{mine}%</b> of a farm worth about <b>{money(value)}</b>{sold ? `. Your part is worth ${money((value * mine) / 100)}.` : '. Every naira of profit is yours.'}</p>
    <Profit />
    {s.owner.investors.length > 0 && <>
      <h4>Your investors</h4>
      <div className="rows">{s.owner.investors.map((held, n) => { const i = investorById(held.id)!, price = buyBackPrice(s, held.id); return (
        <div key={held.id} className="row holder"><Face name={i.name} size={56} />
          <div><b><span className={`dot p${n}`} aria-hidden />{i.name}, {held.stake}%</b><small>Put in {money(held.paid)} on day {held.sinceDay}. {held.received ? `Paid ${money(held.received)} of profit so far.` : 'No profit paid yet.'}</small>
            <small className={held.waiting ? 'warn' : 'good'}>{held.waiting ? 'Waiting for a share of the profit, and not helping until it comes.' : i.perkText}</small></div>
          <button className="buy quiet" onClick={() => s.buyBackShares(held.id)} disabled={s.cash < price}>Buy back<small>{money(price)}</small></button></div>); })}</div>
    </>}
    {open.length > 0 && <>
      <h4>People ready to invest</h4>
      <p className="muted">Investors put cash into the farm now and own part of it from then on. They get that part of every share-out. There is nothing to repay, and you can buy them out later. You can sell up to {MAX_SOLD}%, so the farm always stays yours to run.</p>
      <div className="people-cards">{open.map(i => { const why = investorBlocked(s, i), offer = investorOffer(s, i); return (
        <article key={i.id} className={`person-card ${why ? 'locked' : ''}`}>
          <Face name={i.name} size={72} />
          <div><b>{i.name}</b><small>{i.role}, {i.home}</small></div>
          <p>{i.bio}</p>
          <p className="perk">{i.perkText}</p>
          <button className="buy" disabled={!!why} onClick={() => s.acceptInvestor(i.id)}>{why ?? `Take ${money(offer.amount)}`}<small>for {offer.stake}% of the farm</small></button>
        </article>); })}</div>
    </>}
  </>;
}
