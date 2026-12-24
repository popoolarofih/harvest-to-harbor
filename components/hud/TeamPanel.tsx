'use client';
import { useState } from 'react';
import {
  KEEP_CASH_CHOICES, LEVEL_REQUIREMENTS, MANAGERS, ROLE_DETAILS, TRAIT_DETAILS, WORKER_ENERGY, crewByPost, factoryCapacity, factoryHands, farmHand, formatKg, harvestCapacity, isUnlocked, managerOf, maxWorkers, money, plantingCapacity, planFactory, buyerOf,
  type Packaging, type PrepMethod, type SeedTier,
} from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import { Stepper, Switch } from './Section';
import { Face } from './icons';

/** The manager runs the daily round: who stands where, what is planted, what gets shipped. */
function Manager() {
  const s = useGameStore(), m = managerOf(s), run = s.manager;
  if (m && run) return (
    <section className="lead-card">
      <Face name={m.name} size={104} />
      <div className="lead-body">
        <h3>{m.name}</h3>
        <p className="muted">Farm manager since day {run.sinceDay}, {money(m.wage)} a day. {m.perk}</p>
        {s.lastReport?.automation.managerNote && <p className="said">{s.lastReport.automation.managerNote}</p>}
        <div className="switches">
          <Switch label="Replant empty beds" on={run.plant} onChange={plant => s.configureManager({ plant })} />
          <Switch label="Bring in day labourers" note="When more beds are ripe than your crew can lift" on={run.dayLabour} onChange={dayLabour => s.configureManager({ dayLabour })} />
          <Switch label="Send finished orders" on={run.ship} onChange={ship => s.configureManager({ ship })} />
        </div>
        <div className="keep"><span id="keep-cash">Always leave me</span><div className="seg" role="group" aria-labelledby="keep-cash">{KEEP_CASH_CHOICES.map(n => <button key={n} className={run.keepCash === n ? 'on' : ''} aria-pressed={run.keepCash === n} aria-label={n ? money(n) : 'None'} onClick={() => s.configureManager({ keepCash: n })}>{!n ? 'None' : n >= 1e6 ? `₦${n / 1e6}m` : `₦${n / 1e3}k`}</button>)}</div></div>
        <button className="link" onClick={s.dismissManager}>Let {m.name} go</button>
      </div>
    </section>
  );
  return (
    <section>
      <h4>Hire a farm manager</h4>
      <p className="muted">A manager does the daily round for you: posts the crew, waters, harvests, replants, and points the factory at your signed orders.</p>
      <div className="people-cards">
        {MANAGERS.map(x => {
          const why = s.level < x.minLevel ? `Works for farms at Level ${x.minLevel} and up` : s.cash < x.fee ? `Need ${money(x.fee - s.cash)} more` : null;
          return (
            <article key={x.id} className={`person-card ${why ? 'locked' : ''}`}>
              <Face name={x.name} size={72} />
              <div><b>{x.name}</b><small>{x.home}</small></div>
              <p>{x.bio}</p>
              <p className="perk">{x.perk}</p>
              <button className="buy" disabled={!!why} onClick={() => s.hireManager(x.id)}>{why ?? `Hire for ${money(x.fee)}`}<small>{money(x.wage)} a day</small></button>
            </article>
          );
        })}
      </div>
    </section>
  );
}

/** Who works in the field and who works in the factory, and the jobs each side does by itself. */
function Posts() {
  const s = useGameStore(), a = s.automation, set = s.configureAutomation;
  const field = a.fieldWorkers ?? 0, factory = a.processingWorkers ?? 0, spare = s.workers - field - factory, managed = !!managerOf(s);
  const orders = planFactory(s);
  return (
    <section>
      <h4>Where everyone works</h4>
      {managed && <p className="muted">{managerOf(s)!.name} moves people each morning to where the work is. Your settings below are kept for when you run the farm yourself.</p>}
      <div className="posts">
        <div className="post">
          <Stepper label="Field crew" value={field} max={field + spare} onChange={fieldWorkers => set({ fieldWorkers })}
            note={field ? `Lift ${harvestCapacity(s, field)} beds and plant ${plantingCapacity(s, field)} each morning` : 'Nobody is tending the beds'} />
          {field > 0 && !managed && <details className="jobs">
            <summary>What they do</summary>
            <Switch label="Harvest ripe beds" on={a.autoHarvest ?? true} onChange={autoHarvest => set({ autoHarvest })} />
            <Switch label="Plant empty beds" on={a.autoPlant} onChange={autoPlant => set({ autoPlant })}>
              <div className="pair">
                <select aria-label="Bed preparation" value={a.prepMethod ?? 'ridge'} onChange={e => set({ prepMethod: e.target.value as PrepMethod })}><option value="ridge">On raised ridges</option><option value="clear">On flat ground</option></select>
                <select aria-label="Seed" value={a.plantSeed ?? 'improved'} onChange={e => set({ plantSeed: e.target.value as SeedTier })}><option value="local">Local seed</option><option value="improved">Improved seed</option>{isUnlocked(s, 'certifiedSeed') && <option value="certified">Certified seed</option>}</select>
              </div>
            </Switch>
            <Switch label="Water dry beds" on={a.autoWater ?? true} onChange={autoWater => set({ autoWater })} />
            <Switch label="Find and treat pests" on={a.autoTreat ?? true} onChange={autoTreat => set({ autoTreat })} />
            <Switch label="Fill gaps in weak stands" on={a.autoGapFill ?? true} onChange={autoGapFill => set({ autoGapFill })} />
          </details>}
        </div>
        <div className="post">
          <Stepper label="Factory hands" value={factory} max={factory + spare} onChange={processingWorkers => set({ processingWorkers })}
            note={factory ? `Handle ${formatKg(factoryCapacity(s, factoryHands(s)))} a day${orders.length ? `, ${buyerOf(s.contracts.find(c => c.id === orders[0].contractId)!).name} first` : ''}` : 'Nobody is making goods for your orders'} />
          {factory > 0 && !managed && <details className="jobs">
            <summary>What they do</summary>
            <Switch label="Work on signed contracts" note="Nearest deadline first" on={a.workContracts} onChange={workContracts => set({ workContracts })} />
            <Switch label="Set finished stock aside for contracts" on={a.autoReserve} onChange={autoReserve => set({ autoReserve })} />
            <Switch label="Open the racks on dry mornings" on={a.autoOpenRacks} onChange={autoOpenRacks => set({ autoOpenRacks })} />
            <Switch label="Bag ginger once it is dry" on={a.autoBagRacks} onChange={autoBagRacks => set({ autoBagRacks })}>
              <select aria-label="Bags for dried ginger" value={a.bagPackaging ?? 'bulk'} onChange={e => set({ bagPackaging: e.target.value as Packaging })}><option value="bulk">In jute sacks</option><option value="sealed">In lined, sealed bags</option></select>
            </Switch>
            {s.upgrades.factory && s.upgrades.mill && <Switch label="Mill spare dried ginger to powder" on={a.autoMill} onChange={autoMill => set({ autoMill })}>
              <select aria-label="Bags for powder" value={a.millPackaging ?? 'sealed'} onChange={e => set({ millPackaging: e.target.value as Packaging })}><option value="sealed">In lined, sealed bags</option><option value="bulk">In jute sacks</option></select>
            </Switch>}
          </details>}
        </div>
      </div>
      {spare > 0 && <p className="muted">{spare} with no post, helping you instead: +{spare * WORKER_ENERGY} energy a day.</p>}
    </section>
  );
}

export default function TeamPanel() {
  const s = useGameStore(), [open, setOpen] = useState<number | null>(null);
  const crew = crewByPost(s.crew ?? []), field = s.automation.fieldWorkers ?? 0, factory = s.automation.processingWorkers ?? 0, full = s.workers >= maxWorkers(s.level);
  return <>
    <Manager />
    {s.workers > 0 && <Posts />}
    <h4>Your staff <small>{s.workers} of {maxWorkers(s.level)} places</small></h4>
    {!crew.length && <p className="muted">Nobody yet. Everyone below is looking for work.</p>}
    <div className="staff">
      {crew.map((w, i) => {
        const p = farmHand(w.name), role = ROLE_DETAILS[w.role], trait = TRAIT_DETAILS[w.trait], req = LEVEL_REQUIREMENTS[w.level], goal = req.nextLevel ? LEVEL_REQUIREMENTS[req.nextLevel].minXp : 0;
        const post = i < factory ? 'Factory' : i < factory + field ? 'Field' : 'With you', shown = open === w.id;
        return (
          <article key={w.id} className={shown ? 'open' : ''}>
            <button className="staff-row" aria-expanded={shown} onClick={() => setOpen(shown ? null : w.id)}>
              <Face name={w.name} /><span><b>{w.name}</b><small>{role.title}, {w.level}</small></span><em className={`post-tag ${post === 'Factory' ? 'factory' : ''}`}>{post}</em>
            </button>
            {shown && <div className="staff-more">
              <p>{p.bio} From {p.home}.</p>
              <p className="muted">{role.perkDesc} {trait.label}: {trait.desc}</p>
              {goal > 0 && <><div className="bar-label"><span>Until {req.nextLevel}</span><b>{w.xp} of {goal} XP</b></div><div className="progress"><i style={{ width: `${Math.min(100, (w.xp / goal) * 100)}%` }} /></div></>}
              <div className="between"><span>{money(w.dailyWage)} a day, {w.daysEmployed} days with you</span><button className="link" onClick={() => s.dismissWorkerById(w.id)}>Let go</button></div>
            </div>}
          </article>
        );
      })}
    </div>
    <h4>Looking for work</h4>
    {full && <p className="muted">You have no free places at Level {s.level}. More open up as you level up.</p>}
    <div className="people-cards">
      {(s.candidates ?? []).map(c => {
        const p = farmHand(c.name), role = ROLE_DETAILS[c.role], short = s.cash < c.hireCost;
        return (
          <article key={c.id} className="person-card">
            <Face name={c.name} size={72} />
            <div><b>{c.name}</b><small>{role.title}, {c.level}</small><small>{p.home}</small></div>
            <p>{p.bio}</p>
            <p className="perk">{role.perkDesc}</p>
            <button className="buy" disabled={full || short} onClick={() => s.hireCandidate(c.id)}>{full ? 'No free places' : short ? `Need ${money(c.hireCost - s.cash)} more` : `Hire for ${money(c.hireCost)}`}<small>{money(c.dailyWage)} a day</small></button>
          </article>
        );
      })}
    </div>
  </>;
}
