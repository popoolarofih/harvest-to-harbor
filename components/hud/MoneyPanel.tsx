'use client';
import { useState } from 'react';
import {
  BANK_LOANS, INSURANCE_PREMIUM, cashForecast, creditLimit, exportLedgerCsv, generateFinancialReport, getAvailablePeriods, loanBlocked, maintenanceCost, managerWage, money, totalWages, type CashPoint,
} from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import { Switch, Tabs } from './Section';

/** 30-day cash projection: where the money goes if nothing else is sold. */
function CashChart({ points }: { points: CashPoint[] }) {
  const W = 100, H = 36;
  const values = points.map(p => p.cash);
  const min = Math.min(0, ...values), max = Math.max(...values, 1);
  const x = (i: number) => (i / (points.length - 1)) * W, y = (v: number) => H - ((v - min) / (max - min)) * H;
  const low = points.reduce((a, p) => (p.cash < a.cash ? p : a), points[0]);
  const notes = points.filter(p => p.note).slice(0, 3);
  return (
    <div className="cash-chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Projected cash over the next 30 days">
        {min < 0 && <rect x={0} y={y(0)} width={W} height={H - y(0)} className="danger-zone" />}
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="zero" />
        <polyline points={points.map((p, i) => `${x(i)},${y(p.cash)}`).join(' ')} className="cash-line" />
      </svg>
      <p className={low.cash < 0 ? 'warn' : 'muted'}>{low.cash < 0 ? `Cash runs out around day ${points.find(p => p.cash < 0)!.day} unless you sell something.` : `At its lowest you have ${money(low.cash)}, on day ${low.day}.`}</p>
      {notes.map(p => <p key={p.day + p.note!} className="muted">Day {p.day}: {p.note}</p>)}
    </div>
  );
}

type Row = [label: string, value: number, kind?: 'less' | 'sum' | 'total'];
function Statement({ rows }: { rows: Row[] }) {
  return <table className="statement"><tbody>{rows.filter(([, v, k]) => v !== 0 || k === 'sum' || k === 'total').map(([label, v, k]) => <tr key={label} className={k}><th scope="row">{label}</th><td className={k === 'total' ? (v >= 0 ? 'good' : 'warn') : ''}>{k === 'less' ? `−${money(v)}` : money(v)}</td></tr>)}</tbody></table>;
}

const KINDS = [['all', 'Everything'], ['revenue', 'Sales'], ['cogs', 'Inputs'], ['opex', 'Running costs'], ['financing', 'Loans and owners'], ['capex', 'Equipment']] as const;

export default function MoneyPanel() {
  const s = useGameStore(), f = s.finance, loanNo = loanBlocked(s);
  const [view, setView] = useState<'profit' | 'worth' | 'moves' | 'ledger'>('profit');
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>('all');
  const [at, setAt] = useState(0);
  const periods = getAvailablePeriods(s), period = periods[at] ?? periods[0];
  const report = generateFinancialReport(s, period.fromDay, period.toDay, period.label), inc = report.incomeStatement, bal = report.balanceSheet, cf = report.cashFlow;
  const ledger = (s.ledger ?? []).filter(t => t.day >= period.fromDay && t.day <= period.toDay && (kind === 'all' || t.type === kind)).slice().reverse();
  const download = () => {
    const url = URL.createObjectURL(new Blob([exportLedgerCsv(s.ledger ?? [])], { type: 'text/csv;charset=utf-8;' }));
    Object.assign(document.createElement('a'), { href: url, download: `h2h_ledger_day${s.day}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <>
    <h4>The next 30 days</h4>
    <CashChart points={cashForecast(s, 30)} />
    <p className="muted">Every night: {money(totalWages(s))} wages{managerWage(s) ? `, ${money(managerWage(s))} for your manager` : ''}${s.owner.pay ? `, ${money(s.owner.pay)} for you` : ''}, {money(maintenanceCost(s))} upkeep{s.upgrades.insurance ? `, ${money(INSURANCE_PREMIUM)} insurance` : ''}.</p>

    <h4>Loans and insurance</h4>
    <div className="rows">
      {s.loans.map(l => (
        <div key={l.id} className="row"><div><b>{l.label}{l.defaulted ? ' (in default)' : ''}</b><small>{money(l.balance)} owed, due day {l.dueDay} ({l.dueDay - s.day} days), {(l.dailyRate * 365 * 100).toFixed(0)}% a year</small></div><button className="buy" onClick={() => s.repay(l.id)} disabled={s.cash <= 0}>Repay</button></div>
      ))}
      {BANK_LOANS.map((o, i) => (
        <div key={i} className="row"><div><b>Borrow {money(o.amount)}</b><small>Bank of Agriculture, {Math.round(o.annualRate * 100)}% a year over {o.days} days. {loanNo ?? `Your limit is ${money(creditLimit(s))}.`}</small></div><button className="buy" onClick={() => s.borrow(i)} disabled={!!loanNo}>Borrow</button></div>
      ))}
    </div>
    <Switch label={`Crop insurance, ${money(INSURANCE_PREMIUM)} a day`} note={`Pays 70% of storm and flood damage to standing crops. So far: ${money(f.insurancePremiums)} paid in, ${money(f.insurancePayouts)} paid out.`} on={!!s.upgrades.insurance} onChange={s.toggleInsurance} />

    <h4>Accounts</h4>
    {report.insights.map(i => <div key={i.title} className={`insight ${i.type}`}><b>{i.title}</b> {i.message}</div>)}
    <div className="between wrap">
      <Tabs label="Statement" value={view} onChange={setView} options={[['profit', 'Profit'], ['worth', 'Net worth'], ['moves', 'Cash moves'], ['ledger', 'Ledger']]} />
      <select aria-label="Period" value={at} onChange={e => setAt(Number(e.target.value))}>{periods.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}</select>
    </div>
    {view === 'profit' && <Statement rows={[
      ['Sales in Nigeria', inc.domesticSales], ['Export contracts', inc.exportSales], ['Processing for others', inc.processingRevenue], ['Total sales', inc.totalRevenue, 'sum'],
      ['Seed, fertilizer and compost', inc.inputCosts, 'less'], ['Bags and milling', inc.processingPackaging, 'less'], ['Left after direct costs', inc.grossMargin, 'sum'],
      ['Wages', inc.wages, 'less'], ['Your own wage', inc.ownerPay, 'less'], ['Diesel and water', inc.fuelUtilities, 'less'], ['Machine upkeep', inc.equipmentMaintenance, 'less'], ['Haulage and port', inc.logistics, 'less'], ['Insurance', inc.insurancePremiums, 'less'],
      ['Loan interest', inc.loanInterest, 'less'], ['Late loan penalties', inc.loanPenalties, 'less'], ['Insurance claims paid to you', inc.insurancePayouts], ['Profit', inc.netProfit, 'total'],
    ]} />}
    {view === 'worth' && <Statement rows={[
      ['Cash', bal.cash], ['Money buyers owe you', bal.accountsReceivable], ['Goods in store', bal.inventoryValuation], ['Machines and buildings', bal.equipmentValuation], ['What you own', bal.totalAssets, 'sum'],
      ['Loans', bal.outstandingDebt, 'less'], ['Advances still to deliver on', bal.contractLiabilities, 'less'], ['Net worth', bal.equity, 'total'],
    ]} />}
    {view === 'moves' && <Statement rows={[['From running the farm', cf.operatingCashFlow], ['Into machines and land', cf.investingCashFlow], ['Loans in and out', cf.financingCashFlow - cf.ownersCashFlow], ['You and your investors', cf.ownersCashFlow], ['Change in cash', cf.netCashFlow, 'total']]} />}
    {view === 'ledger' && <>
      <div className="between wrap"><select aria-label="Kind of entry" value={kind} onChange={e => setKind(e.target.value as typeof kind)}>{KINDS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select><button className="link" onClick={download}>Download as a spreadsheet</button></div>
      {ledger.length ? <div className="ledger"><table className="statement"><tbody>{ledger.map((t, i) => <tr key={i}><th scope="row"><small>Day {t.day}</small> {t.description}</th><td className={t.direction === 'inflow' ? 'good' : ''}>{t.direction === 'inflow' ? '+' : '−'}{money(t.amount)}</td></tr>)}</tbody></table></div> : <p className="muted">No entries for this period.</p>}
    </>}
  </>;
}
