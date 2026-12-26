'use client';
import { useState } from 'react';
import {
  EQUIPMENT_FINANCE, IRRIGATION_REPAIR_COST, PRESTIGE_DEFINITIONS, UPGRADES, equipmentLevel, isMachine, levelText, lockedReason, rackCapacity, money, ownsUpgrade, upgradesCost, plotsAt, tankCapacity, upgradeBlocked, upgradeCost, warehouseCapacity, type UpgradeId,
} from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import ExpansionPanel from './ExpansionPanel';
import MoneyPanel from './MoneyPanel';
import OwnersPanel from './OwnersPanel';
import { BuyCount, Stepper, Switch, Tabs } from './Section';
import TeamPanel from './TeamPanel';
import { Glyph } from './icons';

function Equipment() {
  const s = useGameStore(), a = s.automation, finance = !lockedReason(s, 'equipmentFinance'), beds = s.plots.length;
  const [n, setN] = useState(1);
  const all = (Object.keys(UPGRADES) as UpgradeId[]).map(id => ({ id, owned: ownsUpgrade(s, id), why: upgradeBlocked(s, id), cost: ownsUpgrade(s, id) || !isMachine(id) ? upgradesCost(s, id, n) : upgradeCost(s, id) }));
  const size = (id: UpgradeId) => (id === 'warehouse' ? `Holds ${warehouseCapacity(s).toLocaleString()} kg now. ` : id === 'tank' ? `Holds ${tankCapacity(s).toLocaleString()} L now. ` : id === 'racks' ? `Room for ${rackCapacity(s).toLocaleString()} kg now. ` : id === 'land' ? `You have ${plotsAt(s.plots).length} beds now. ` : '');
  const pay = (id: UpgradeId, cost: number) => finance && n === 1 && cost >= 200_000 && s.cash < cost && <button className="buy quiet" onClick={() => s.financeUpgrade(id)}>Pay over {EQUIPMENT_FINANCE.days} days<small>{money(cost * EQUIPMENT_FINANCE.downPayment)} now</small></button>;
  const sale = all.filter(u => !u.owned && !u.why?.startsWith('Unlocks')), later = all.filter(u => !u.owned && u.why?.startsWith('Unlocks')), have = all.filter(u => u.owned);
  return <>
    <BuyCount value={n} onChange={setN} />
    {have.length > 0 && <>
      <h4>Working on your farm</h4>
      <p className="muted">Every machine can be made better, as many times as you like. It gets bigger in the yard too.</p>
      <div className="rows">{have.map(({ id, cost }) => isMachine(id) && <div key={id} className="row machine"><div><b>{UPGRADES[id].label} <span className="level">Level {equipmentLevel(s, id)}</span></b><small>Now: {levelText(s, id).now}.</small><small>Level {equipmentLevel(s, id) + n}: {levelText(s, id, n).next}.</small></div>
        <div className="btns">{pay(id, cost)}<button className="buy" onClick={() => s.upgrade(id, n)} disabled={s.cash < cost} aria-label={`Improve ${UPGRADES[id].label} to level ${equipmentLevel(s, id) + n}`}>{s.cash < cost ? `Need ${money(cost - s.cash)} more` : 'Improve'}<small>{money(cost)}</small></button></div></div>)}</div>
    </>}
    <h4>For sale</h4>
    <p className="muted">Each machine has a small daily running cost, so buy what you will use.</p>
    <div className="rows">{sale.map(({ id, cost }) => (
      <div key={id} className="row"><div><b>{UPGRADES[id].label}</b><small>{size(id)}{UPGRADES[id].blurb}</small></div>
        <div className="btns">
          {pay(id, cost)}
          <button className="buy" onClick={() => s.upgrade(id, isMachine(id) ? 1 : n)} disabled={s.cash < cost}>{s.cash < cost ? `Need ${money(cost - s.cash)} more` : n > 1 && !isMachine(id) ? `Buy ${n}` : 'Buy'}<small>{money(cost)}</small></button>
        </div></div>
    ))}</div>
    {s.upgrades.irrigation && <>
      <h4>Drip irrigation</h4>
      <div className="row"><div><b>{Math.round(s.irrigationCondition)}% condition</b><small>Waters dry beds each morning. Worn lines leak.</small></div><button className="buy" onClick={s.repairIrrigation} disabled={s.irrigationCondition >= 100 || s.cash < IRRIGATION_REPAIR_COST}>Service<small>{money(IRRIGATION_REPAIR_COST)}</small></button></div>
      <Stepper label="Water below" note="Soil moisture, in percent" value={a.irrigationThreshold} min={25} max={60} onChange={n => s.configureAutomation({ irrigationThreshold: Math.max(25, Math.min(60, a.irrigationThreshold + (n > a.irrigationThreshold ? 5 : -5))) })} />
      <Stepper label="Beds a day" value={a.irrigationDailyLimit} min={1} max={Math.max(8, beds)} step={a.irrigationDailyLimit < 8 ? 1 : 8} onChange={irrigationDailyLimit => s.configureAutomation({ irrigationDailyLimit })} />
      <Switch label="Pump when the tank runs dry" on={a.autoPump} onChange={autoPump => s.configureAutomation({ autoPump })} />
      <Switch label="Feed tired beds" on={a.autoFertilize} onChange={autoFertilize => s.configureAutomation({ autoFertilize })}><Stepper label="Beds to feed a day" value={a.fertilizerDailyLimit} min={1} max={Math.max(8, beds)} step={a.fertilizerDailyLimit < 8 ? 1 : 8} onChange={fertilizerDailyLimit => s.configureAutomation({ fertilizerDailyLimit })} /></Switch>
      <Switch label="Cover the racks when it rains" on={a.autoCoverRacks} onChange={autoCoverRacks => s.configureAutomation({ autoCoverRacks })} />
    </>}

    {later.length > 0 && <><h4>Coming up</h4><div className="rows compact">{later.map(({ id, why, cost }) => <div key={id} className="row"><div><b>{UPGRADES[id].label}</b><small>{UPGRADES[id].blurb}</small></div><span className="muted">{why}<br />{money(cost)}</span></div>)}</div></>}
  </>;
}

function Community() {
  const s = useGameStore();
  const asks = (s.cooperativeEvents ?? []).filter(e => e.status === 'pending'), goals = s.recurringGoals ?? [], done = s.missions.filter(m => m.complete).length;
  return <>
    {!s.sandboxMode && done === s.missions.length && <div className="row"><div><b>Every mission is done</b><small>Keep farming with no end date.</small></div><button className="buy" onClick={s.enterSandbox}>Keep playing</button></div>}
    {(s.coopRoadBenefitDays ?? 0) > 0 && <div className="alert good">The village graded the road. Your trucks break down 60% less for {s.coopRoadBenefitDays} more days.</div>}
    <h4>The village asks</h4>
    {!asks.length && <p className="muted">Nobody needs help right now. Neighbours come by when the season turns or the weather is hard.</p>}
    <div className="rows">{asks.map(e => (
      <div key={e.id} className="row"><div><b>{e.title}</b><small>{e.description}</small><small>Costs {e.costLabel}. {e.benefitLabel}</small></div>
        <div className="btns"><button className="buy quiet" onClick={() => s.respondCoop(e.id, 'decline')}>Not now</button><button className="buy" onClick={() => s.respondCoop(e.id, 'accept')}>Help</button></div></div>
    ))}</div>
    <h4>Season export goals</h4>
    {!goals.length && <p className="muted">These start at Level 6, or when the story is finished.</p>}
    {goals.map(g => (
      <div key={g.id} className="goal"><div className="between"><b>{g.title}</b><span className={g.completed ? 'good' : 'muted'}>{g.completed ? 'Done' : `By day ${g.deadlineDay}`}</span></div><p className="muted">{g.description} Pays {money(g.rewardMoney)} and {g.rewardReputation} reputation.</p>
        <div className="progress"><i style={{ width: `${Math.min(100, (g.progressKg / g.targetKg) * 100)}%` }} /></div><small>{g.progressKg.toLocaleString()} of {g.targetKg.toLocaleString()} kg</small></div>
    ))}
    <h4>Honours</h4>
    <div className="honours">{PRESTIGE_DEFINITIONS.map(d => { const got = s.prestige?.find(p => p.id === d.id); return <div key={d.id} className={got ? 'got' : ''}><Glyph e={d.badge} size={20} tile /><div><b>{d.title}</b><small>{d.description}</small>{got && <small className="good">Earned on day {got.unlockedDay}</small>}</div></div>; })}</div>
  </>;
}

const TABS = [['team', 'Team'], ['equipment', 'Equipment'], ['money', 'Money'], ['owners', 'Owners'], ['farms', 'Farms'], ['community', 'Community']] as const;
export default function BusinessPanel() {
  const asked = useGameStore(s => s.tab);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>(TABS.find(([id]) => id === asked)?.[0] ?? 'team');
  return <>
    <Tabs label="Parts of the business" value={tab} options={TABS} onChange={setTab} />
    {tab === 'team' && <TeamPanel />}
    {tab === 'equipment' && <Equipment />}
    {tab === 'money' && <MoneyPanel />}
    {tab === 'owners' && <OwnersPanel />}
    {tab === 'farms' && <ExpansionPanel />}
    {tab === 'community' && <Community />}
  </>;
}
