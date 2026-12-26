'use client';
import {
  COMPOUND_SITES, UPGRADES, upgradeBlocked, upgradesCost, compoundBlocked, compoundLeaseCost, money, ownsCompound, plotsAt, type CompoundSite,
} from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import { Glyph } from './icons';
import { BuyCount } from './Section';
import { useState } from 'react';

const pct = (n: number) => `${Math.round(n * 100)}%`;

/** A one-line read of a site's soil, so the player can compare land before buying it. */
function SoilSummary({ c }: { c: CompoundSite }) {
  const avg = (k: 'drainage' | 'fertility' | 'moisture') => c.rows.reduce((t, r) => t + r[k], 0) / c.rows.length;
  return (
    <div className="site-soil">
      <span>Drainage <b>{pct(avg('drainage'))}</b></span>
      <span>Fertility <b>{Math.round(avg('fertility'))}</b></span>
      <span>Soil moisture <b>{Math.round(avg('moisture'))}%</b></span>
    </div>
  );
}

/** Buy more farms, lease land beside them and travel between them. */
export default function ExpansionPanel() {
  const s = useGameStore();
  const [n, setN] = useState(1), landBlocked = upgradeBlocked(s, 'land'), landCost = upgradesCost(s, 'land', n);
  const homeBeds = plotsAt(s.plots).length;
  const growing = (site?: CompoundSite['id']) => plotsAt(s.plots, site).filter(p => p.status === 'growing' || p.status === 'ready').length;
  return (
    <div>
      <h4>Your farms</h4>
      <p className="muted">There is always more land. New fields open south of each farm, and the country grows with them.</p>
      <BuyCount value={n} onChange={setN} />
      <div className={`site-card ${!s.site ? 'current' : ''}`}>
        <div className="site-head">
          <b><Glyph e={s.profile.emblem} /> {s.profile.farmName}</b>
          <span className="muted small">Kafanchan · home farm · {homeBeds} beds · {growing()} planted</span>
        </div>
        <div className="btns">
          <button onClick={() => s.travel(undefined)} disabled={!s.site}>{s.site ? 'Travel here' : 'You are here'}</button>
          <button onClick={() => s.upgrade('land', n)} disabled={!!landBlocked || s.cash < landCost} title={UPGRADES.land.blurb}>{landBlocked ?? `Lease +${n * 8} beds, ${money(landCost)}`}</button>
        </div>
      </div>
      {(s.compounds ?? []).map(owned => {
        const c = COMPOUND_SITES.find(x => x.id === owned.site)!;
        const beds = plotsAt(s.plots, c.id).length, leaseCost = compoundLeaseCost(s, c.id, n);
        return (
          <div key={c.id} className={`site-card ${s.site === c.id ? 'current' : ''}`}>
            <div className="site-head">
              <b><Glyph e="🌍" /> {c.name}</b>
              <span className="muted small">{c.place} · bought day {owned.boughtDay} · {beds} beds · {growing(c.id)} planted · upkeep {money(c.upkeep)}/day</span>
            </div>
            <div className="btns">
              <button onClick={() => s.travel(c.id)} disabled={s.site === c.id}>{s.site === c.id ? 'You are here' : 'Travel here'}</button>
              <button onClick={() => s.leaseCompound(c.id, n)} disabled={s.cash < leaseCost} title="New fields beside this farm">
                {`Lease +${n * 8} beds, ${money(leaseCost)}`}
              </button>
            </div>
          </div>
        );
      })}
      {(s.compounds ?? []).length > 0 && (s.automation.fieldWorkers ?? 0) === 0 && (
        <div className="alert warning"><Glyph e="⚠" /> No one is on the field crew. Add someone under Team, or your new farms will sit idle.</div>
      )}

      <h4>Land for sale</h4>
      <p className="muted">Your field crew works every farm each morning, and harvests are trucked to the main warehouse.</p>
      {COMPOUND_SITES.filter(c => !ownsCompound(s, c.id)).map(c => {
        const blockedBy = compoundBlocked(s, c.id);
        const locked = !!blockedBy?.startsWith('Unlocks');
        return (
          <div key={c.id} className={`site-card for-sale ${locked ? 'locked' : ''}`}>
            <div className="site-head">
              <b><Glyph e={locked ? '🔒' : '🏡'} /> {c.name}</b>
              <span className="muted small">{c.place} · 16 beds · {money(c.cost)} · upkeep {money(c.upkeep)}/day{locked ? ` · ${blockedBy}` : ''}</span>
            </div>
            <p className="small">{c.blurb}</p>
            <SoilSummary c={c} />
            <div className="btns">
              <button className="primary" onClick={() => s.buyCompound(c.id)} disabled={locked || s.cash < c.cost}>
                {locked ? 'Locked' : s.cash < c.cost ? `Need ${money(c.cost - s.cash)} more` : `Buy for ${money(c.cost)}`}
              </button>
            </div>
          </div>
        );
      })}
      {COMPOUND_SITES.every(c => ownsCompound(s, c.id)) && <p className="muted">You own every compound in the region. Each one can still grow: lease more land beside it above.</p>}
    </div>
  );
}
