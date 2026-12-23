'use client';
import { useState } from 'react';
import {
  HAULAGE, ENERGY, UPGRADES, buyerOf, contractProductLabel, contractValue, dispatchCosts, eligibleKg, exportReadiness, formatPrice, formatValue,
  factoryCapacity, factoryHands, formatKg, getReservedKg, gradeLabel, haulageInfo, managerOf, planFactory, isExport, isUnlocked, lockedReason, money, recommendedDispatch, type OrderWork,
} from '../../game/simulation';
import type { Contract, Haulage, Shipment } from '../../game/types';
import { useGameStore } from '../../stores/gameStore';
import JourneyMap from './JourneyMap';
import { ExportCertificate, FerryChoicePanel, PortScene } from './PortDrama';
import { Stepper, Switch } from './Section';
import { Glyph } from './icons';

const TERMS = { advance: '30% advance, rest on delivery', onDelivery: 'Paid on delivery', net30: 'Paid 30 days after delivery' } as const;
const STAGE = { road: 'On the road', port: 'At Apapa port', sea: 'At sea', delivered: 'Delivered, awaiting payment', paid: 'Paid', lost: 'Lost' } as const;

function ContractHead({ c }: { c: Contract }) {
  const s = useGameStore();
  const b = buyerOf(c), days = c.deadlineDay - s.day;
  return <>
    <div className="batch-head"><b><Glyph e={b.flag} /> {b.name}</b><b>{formatValue(c)}</b></div>
    <div className="contract-terms">
      <span><b>{c.kg.toLocaleString()} kg</b> {contractProductLabel(c)}, {gradeLabel(c.minGrade)} or better</span>
      <span className={days <= 5 ? 'warn' : ''}>Due day {c.deadlineDay}, {days < 0 ? `${-days} days late` : `${days} days left`}</span>
      <span>{formatPrice(c)}{c.currency === 'USD' ? `, about ${money(contractValue(s, c))} today` : ''}. {TERMS[c.terms]}. Late costs {Math.round(c.latePenalty * 100)}%.</span>
      <span>{isExport(c) ? `Ships to ${b.port}, ${b.country}: ${b.seaDays} days at sea` : `By truck to ${b.port}`}</span>
    </div>
  </>;
}

/** Where an order stands: packed, drying, still to make, and what the factory does for it next. */
function OrderProgress({ c, work, staffed }: { c: Contract; work?: OrderWork; staffed: boolean }) {
  const s = useGameStore(), ready = Math.min(c.kg, exportReadiness(s, c).readyKg), racks = Math.min(c.kg - ready, work?.racksKg ?? 0);
  const short = Math.max(0, Math.round(c.kg - ready - racks));
  return (
    <div className="order">
      <div className="order-bar" role="img" aria-label={`${Math.round((ready / c.kg) * 100)}% ready`}><i style={{ width: `${(ready / c.kg) * 100}%` }} /><i className="racks" style={{ width: `${(racks / c.kg) * 100}%` }} /></div>
      <div className="order-key"><span><b>{Math.round(ready).toLocaleString()} kg</b> ready</span>{racks > 0 && <span className="racks"><b>{Math.round(racks).toLocaleString()} kg</b> drying</span>}{short > 0 && <span className="short"><b>{short.toLocaleString()} kg</b> to make</span>}</div>
      {short + racks > 0 && <p className="next-step">{!staffed ? 'No factory hands are on this yet.' : work?.problem ? work.problem : work?.did.length ? `By tomorrow morning the factory will have ${work.did.join(', ')}.` : 'The factory gets to this after the orders due sooner.'}</p>}
    </div>
  );
}

/** The easy path: what's ready, what's wrong and how to fix it, and one button that does the rest. */
function ShipChecklist({ c }: { c: Contract }) {
  const s = useGameStore();
  const r = exportReadiness(s, c);
  const rec = recommendedDispatch(s, c);
  const costs = dispatchCosts(s, c, rec.haulage, rec.insured);
  const total = costs.total + r.repackCost;
  const ready = r.readyKg >= r.needKg;
  const why = !r.canFill ? `${Math.max(0, r.needKg - r.readyKg - r.repackKg).toLocaleString()} kg short`
    : s.cash < total ? `Need ${money(total)} for ${r.repackCost ? 'bags and ' : ''}logistics`
    : s.energy < ENERGY.ship ? 'Not enough energy today' : null;
  return (
    <div className="ship-checklist">
      <div className="checklist">
        {!ready && r.repackKg > 0 && <div className="fixable">{r.repackKg.toLocaleString()} kg more once it is repacked <small>{money(r.repackCost)}</small></div>}
        {r.issues.map(i => (
          <div key={i.kind} className={i.kind === 'packaging' ? 'fixable' : 'todo'}>
            {i.text} <small>{i.fix}</small>
          </div>
        ))}
      </div>
      <button className="action primary wide" disabled={!!why} onClick={() => s.quickShip(c.id)}>
        <strong><Glyph e="⚡" /> Prepare &amp; ship</strong>
        <small>{why ?? `${r.repackKg ? 'Repack, then load' : 'Load'} with ${haulageInfo(s, rec.haulage).label}${rec.insured ? ' + insurance' : ''} · ${money(total)}`}</small>
      </button>
    </div>
  );
}

function DispatchForm({ c }: { c: Contract }) {
  const s = useGameStore();
  const [haulage, setHaulage] = useState<Haulage>('standard');
  const [insured, setInsured] = useState(false);
  const have = eligibleKg(s, c);
  const reserved = getReservedKg(s, c.id);
  const costs = dispatchCosts(s, c, haulage, insured);
  const fleetLock = lockedReason(s, 'fleet'), insuranceLock = lockedReason(s, 'cargoInsurance');
  const short = have < c.kg;
  return (
    <details className="dispatch">
      <summary>Choose haulage and reservations yourself</summary>
      <div className="bar-label"><span>Eligible stock{isExport(c) ? ' (export-ready)' : ''}</span><b className={short ? 'warn' : ''}>{Math.round(have).toLocaleString()} / {c.kg.toLocaleString()} kg</b></div>
      <div className="progress"><i style={{ width: `${Math.min(100, (have / c.kg) * 100)}%` }} /></div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '8px 0', fontSize: '13.5px' }}>
        <span><Glyph e="🔒" /> Reserved: <b>{Math.round(reserved).toLocaleString()} / {c.kg.toLocaleString()} kg</b></span>
        <div style={{ display: 'flex', gap: '8px' }}>
          {reserved < c.kg && (
            <button
              className="action"
              style={{ padding: '6px 12px', fontSize: '12.5px', fontWeight: 600 }}
              onClick={() => s.reserveContract(c.id)}
              disabled={have <= reserved}
              title="Reserve eligible stock specifically for this contract"
            >
              Lock stock
            </button>
          )}
          {reserved > 0 && (
            <button
              className="action"
              style={{ padding: '6px 12px', fontSize: '12.5px', fontWeight: 600 }}
              onClick={() => s.releaseReservation(c.id)}
              title="Release reserved stock"
            >
              Release
            </button>
          )}
        </div>
      </div>
      <div className="seg">
        {(Object.keys(HAULAGE) as Haulage[]).map(h => (
          <button key={h} className={h === haulage ? 'on' : ''} disabled={h === 'fleet' && !!fleetLock} onClick={() => setHaulage(h)} title={haulageInfo(s, h).blurb}>
            {haulageInfo(s, h).label} <small>{Math.round(haulageInfo(s, h).breakdownChance * 100)}% breakdowns/day{h === 'fleet' && fleetLock ? ` · ${fleetLock}` : ''}</small>
          </button>
        ))}
      </div>
      {isExport(c) && (
        <>
          <div className="brand-dispatch-badge">
            <Glyph e="📦" /> Certified Export Lot: <strong>{s.profile.exportBrand}</strong> · Packed at {s.profile.farmName}
          </div>
          <label className={`check ${insuranceLock ? 'locked' : ''}`}>
            <input type="checkbox" checked={insured} disabled={!!insuranceLock} onChange={e => setInsured(e.target.checked)} /> Cargo insurance (2% of value){insuranceLock ? ` · ${insuranceLock}` : ''}
          </label>
        </>
      )}
      <div className="costs">
        <span>Haulage {money(costs.haulage)}</span>
        {costs.exportFees > 0 && <span>Export documents, phytosanitary & port {money(costs.exportFees)}</span>}
        {costs.insurance > 0 && <span>Insurance {money(costs.insurance)}</span>}
        <b>Pay now: {money(costs.total)}</b>
      </div>
      <button className="action primary wide" disabled={short || s.cash < costs.total} onClick={() => s.dispatch(c.id, haulage, insured)}>
        <strong><Glyph e="🚛" /> Load the truck</strong><small>{short ? `${Math.round(c.kg - have)} kg short` : s.cash < costs.total ? 'Not enough cash for logistics' : `${buyerOf(c).name}: ${TERMS[c.terms].toLowerCase()}`}</small>
      </button>
    </details>
  );
}

/** The export office ships for you; before it's bought, say what it would do. */
function AutoShip() {
  const s = useGameStore();
  if (s.upgrades.exportOffice) {
    return <Switch label="Send orders when they are full" note="Your export office repacks and loads them each morning" on={!!s.automation.autoShip} onChange={autoShip => s.configureAutomation({ autoShip })} />;
  }
  const lock = lockedReason(s, 'exportOffice');
  return <p className="muted">An {UPGRADES.exportOffice.label.toLowerCase()} ({money(UPGRADES.exportOffice.cost)}{lock ? `, ${lock.toLowerCase()}` : ''}) halves paperwork fees and sends full orders by itself.</p>;
}

function ShipmentCard({ sh }: { sh: Shipment }) {
  const s = useGameStore();
  const c = s.contracts.find(x => x.id === sh.contractId)!;
  const b = buyerOf(c);
  return (
    <div className="batch shipment">
      <div className="batch-head">
        <b><Glyph e={b.flag} /> {sh.kg.toLocaleString()} kg to {b.name}</b>
        <span>{STAGE[sh.stage]}{sh.daysLeft > 0 ? ` · ${sh.daysLeft}d` : ''}</span>
      </div>
      {isExport(c) && (
        <div style={{ margin: '2px 0 6px' }}>
          <span className="brand-tag"><Glyph e="★" /> {s.profile.exportBrand} Export Lot</span>
        </div>
      )}
      <JourneyMap shipment={sh} buyer={b} />
      <FerryChoicePanel sh={sh} />
      <PortScene stage={sh.stage} />
      {(sh.stage === 'port' || sh.stage === 'sea') && <button className="action port-visit" onClick={() => s.goTo('port')}><strong><Glyph e="🚌" /> Visit the port in 3D</strong></button>}
      {isExport(c) && <ExportCertificate sh={sh} c={c} />}
      <ul className="ship-events">{[...sh.events].reverse().slice(0, 5).map((e, i) => <li key={i} className={e.severity}><small>Day {e.day}</small> {e.text}</li>)}</ul>
      {sh.stage === 'delivered' && sh.payDay !== null && <small className="muted">Payment expected on day {sh.payDay}.</small>}
    </div>
  );
}

export default function TradePanel() {
  const s = useGameStore();
  const offers = s.contracts.filter(c => c.status === 'offered');
  const active = s.contracts.filter(c => c.status === 'active');
  const moving = s.shipments.filter(sh => sh.stage !== 'paid' && sh.stage !== 'lost');
  const done = s.shipments.filter(sh => sh.stage === 'paid').slice(-5).reverse();
  const boardLock = !isUnlocked(s, 'forwardContracts') && !s.flags.exportUnlocked;
  const hands = s.automation.processingWorkers ?? 0, managed = managerOf(s), plan = planFactory(s);
  return <>
    <h4>Signed contracts</h4>
    {!active.length && <p className="muted">None yet. Sign an offer below and your factory hands start on it the next morning.</p>}
    {active.length > 0 && <div className="factory-line">
      <Stepper label="Factory hands" value={hands} max={s.workers - (s.automation.fieldWorkers ?? 0)} onChange={processingWorkers => s.configureAutomation({ processingWorkers, workContracts: true })}
        note={managed ? `${managed.name} sets this each morning` : hands ? `They handle ${formatKg(factoryCapacity(s, factoryHands(s)))} a day, nearest deadline first` : s.workers ? 'Add people and they make what these orders need' : 'Hire staff under Business to work on these orders'} />
      {s.workers === 0 && <button className="buy" onClick={() => s.openPanel('business', 'team')}>Hire staff</button>}
      <AutoShip />
    </div>}
    {active.map(c => <div key={c.id} className="batch contract"><ContractHead c={c} /><OrderProgress c={c} staffed={hands > 0} work={plan.find(w => w.contractId === c.id)} /><ShipChecklist c={c} /><DispatchForm c={c} /></div>)}

    {moving.length > 0 && <><h4>On the move</h4>{moving.map(sh => <ShipmentCard key={sh.id} sh={sh} />)}</>}

    <h4>New offers</h4>
    {boardLock && <p className="muted">Buyers start sending offers at Level 3.</p>}
    {!boardLock && !offers.length && <p className="muted">No offers right now. New ones arrive every few days, and bigger buyers appear as you level up.</p>}
    {offers.map(c => (
      <div key={c.id} className="batch contract">
        <ContractHead c={c} />
        <small className="muted">Offer open until day {c.offerExpiresDay}. You have {Math.round(eligibleKg(s, c)).toLocaleString()} kg that qualifies today.</small>
        <div className="action-grid">
          <button className="action primary" onClick={() => s.accept(c.id)}><strong>Sign contract</strong><small>{c.terms === 'advance' ? `Receive ${money(contractValue(s, c) * 0.3)} now` : 'Commit to deliver'}</small></button>
          <button className="action" onClick={() => s.decline(c.id)}><strong>Decline</strong><small>Let it go</small></button>
        </div>
      </div>
    ))}

    {done.length > 0 && <><h4>Completed</h4>{done.map(sh => {
      const c = s.contracts.find(x => x.id === sh.contractId)!;
      return <div key={sh.id} className="modal-row"><span>{buyerOf(c).name}, {sh.kg.toLocaleString()} kg, day {sh.arrivedDay}</span><b>{money(sh.payout ?? 0)}</b></div>;
    })}</>}
  </>;
}
