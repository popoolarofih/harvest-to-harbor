'use client';
import { WEATHER_INFO, lessonForDay, money } from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';

/** "QUALITY INSPECTION" card: teaches through consequences instead of a bare "bad drying" message. */
export function InspectionModal() {
  const r = useGameStore(s => s.lastInspection), clear = useGameStore(s => s.clearInspection);
  if (!r) return null;
  return (
    <div className="modal-backdrop" onClick={clear}>
      <div className="modal inspection" onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
          <div className="eyebrow" style={{ margin: 0 }}>Quality inspection</div>
          <button className="close" onClick={clear} style={{ float: 'none', margin: 0, padding: '4px 12px', fontSize: '13px' }}>✕ Close</button>
        </div>
        <h2>{r.title}</h2>
        <div className={`grade big g${r.grade}`}>Grade {r.grade}</div>
        {r.stats.map(st => <div key={st.label} className="modal-row"><span>{st.label}</span><b className={st.ok ? '' : 'warn'}>{st.value}{st.ok ? '' : ' ⚠'}</b></div>)}
        {r.warnings.map(w => <div key={w} className="alert danger">⚠ {w}</div>)}
        {r.consequences.length > 0 && <div className="lesson"><b>Potential consequences</b><ul>{r.consequences.map(c => <li key={c}>{c}</li>)}</ul></div>}
        {!r.warnings.length && <div className="alert good">No problems found.</div>}
      </div>
    </div>
  );
}

export function MorningReport() {
  const s = useGameStore();
  const r = s.lastReport;
  if (!r || s.reportSeenDay >= r.day || s.lastInspection) return null;
  const a = r.automation;
  const automated = a.irrigatedPlots || a.pumpedLitres || a.fertilizedPlots || a.coveredRacks || a.irrigationNeedsRepair || (a.plantedPlots ?? 0) > 0 || (a.wateredPlots ?? 0) > 0 || (a.treatedPlots ?? 0) > 0 || (a.gapFilledPlots ?? 0) > 0 || (a.harvestedPlots ?? 0) > 0 || (a.openedRacks ?? 0) > 0 || (a.baggedRacks ?? 0) > 0 || (a.milledKg ?? 0) > 0 || (a.shippedContracts ?? 0) > 0;
  const lesson = lessonForDay(r.day);
  return (
    <div className="report card">
      <div className="eyebrow">Morning report · day {r.day}</div>
      <h3>{WEATHER_INFO[r.weather].icon} {WEATHER_INFO[r.weather].label}</h3>
      {automated && <div className="report-automation">
        <b>Operations</b>
        {a.pumpedLitres > 0 && <span>Pumped {a.pumpedLitres.toLocaleString()} L ({money(a.pumpingCost)})</span>}
        {a.irrigatedPlots > 0 && <span>Watered {a.irrigatedPlots} bed{a.irrigatedPlots > 1 ? 's' : ''} ({a.irrigationLitres.toLocaleString()} L)</span>}
        {(a.plantedPlots ?? 0) > 0 && <span>Planted {a.plantedPlots} bed{a.plantedPlots! > 1 ? 's' : ''} ({money(a.plantedCost ?? 0)})</span>}
        {(a.treatedPlots ?? 0) > 0 && <span>Treated {a.treatedPlots} issue{a.treatedPlots! > 1 ? 's' : ''} ({money(a.treatmentCost ?? 0)})</span>}
        {(a.wateredPlots ?? 0) > 0 && <span>Watered {a.wateredPlots} bed{a.wateredPlots! > 1 ? 's' : ''}</span>}
        {a.fertilizedPlots > 0 && <span>Fertilized {a.fertilizedPlots} bed{a.fertilizedPlots > 1 ? 's' : ''} ({money(a.fertilizerCost)})</span>}
        {(a.gapFilledPlots ?? 0) > 0 && <span>Gap-filled {a.gapFilledPlots} bed{a.gapFilledPlots! > 1 ? 's' : ''}</span>}
        {(a.harvestedPlots ?? 0) > 0 && <span className="good">🧺 Crew harvested {a.harvestedPlots} bed{a.harvestedPlots! > 1 ? 's' : ''}: {Math.round(a.harvestedKg ?? 0).toLocaleString()} kg into the warehouse</span>}
        {(a.milledKg ?? 0) > 0 && <span>Milled {Math.round(a.milledKg!).toLocaleString()} kg powder</span>}
        {(a.shippedContracts ?? 0) > 0 && <span className="good">🚛 Export office shipped {a.shippedContracts} contract{a.shippedContracts! > 1 ? 's' : ''}</span>}
        {a.coveredRacks > 0 && <span>Covered {a.coveredRacks} rack{a.coveredRacks > 1 ? 's' : ''}</span>}
        {(a.openedRacks ?? 0) > 0 && <span>Opened {a.openedRacks} rack{a.openedRacks! > 1 ? 's' : ''}</span>}
        {(a.baggedRacks ?? 0) > 0 && <span>Bagged {a.baggedRacks} rack{a.baggedRacks! > 1 ? 's' : ''}</span>}
        {a.irrigationNeedsRepair && <span className="warn">Drip lines need service</span>}
      </div>}
      {(a.blocked ?? []).length > 0 && <ul className="report-blocked">{a.blocked!.map(b => <li key={b} className="warning">{b}</li>)}</ul>}
      <ul>{r.lines.slice(1).map((l, i) => <li key={i} className={l.severity}>{l.text}</li>)}</ul>
      <div className="lesson report-lesson"><b>📖 Farm lesson · {lesson.topic}</b><p>{lesson.text}</p></div>
      {(r.wages > 0 || r.insurance > 0) && <small className="muted">Paid {money(r.wages)} wages{r.insurance ? ` and ${money(r.insurance)} insurance` : ''} {(r.nights ?? 1) > 1 ? `over ${r.nights} nights` : 'last night'}.</small>}
      <button className="action primary" onClick={s.dismissReport}><strong>Start the day</strong></button>
    </div>
  );
}
