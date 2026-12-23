'use client';
import { ESTATE_GROUPS, ESTATE_ITEMS, estateBlocked, estateEnergy, estateIncome, money, type EstateGroup } from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';

/** Everything money can buy that isn't ginger. Each purchase appears in the world. */
export default function EstatePanel() {
  const s = useGameStore(), owned = s.estate.owned;
  return (
    <div className="estate">
      <div className="hero-strip">
        <div><b>{owned.length} of {ESTATE_ITEMS.length} built</b><p className="small">Everything you buy here is built in the world, on your homestead or at the junction.</p></div>
        <div className="hero-stats"><span><b>{money(estateIncome(owned))}</b> a night</span><span><b>+{estateEnergy(owned)}</b> energy a day</span></div>
      </div>
      {(Object.keys(ESTATE_GROUPS) as EstateGroup[]).map(g => (
        <section key={g}>
          <h4>{ESTATE_GROUPS[g].label}</h4>
          <p className="muted small">{ESTATE_GROUPS[g].blurb}</p>
          <div className="tile-grid">
            {ESTATE_ITEMS.filter(i => i.group === g).map(i => {
              const have = owned.includes(i.id), why = have ? null : estateBlocked(s, i.id);
              return (
                <div key={i.id} className={`tile ${have ? 'owned' : why ? 'locked' : ''}`}>
                  <span className="tile-icon">{i.icon}</span><b>{i.label}</b>
                  <p className="small">{i.blurb}</p>
                  <div className="perks">{i.income && <span>{money(i.income)}/night</span>}{i.energy && <span>+{i.energy} energy</span>}{i.reputation && <span>+{i.reputation} reputation</span>}</div>
                  <button onClick={() => s.buyEstate(i.id)} disabled={have || !!why || s.cash < i.cost}>{have ? '✓ Yours' : why ?? (s.cash < i.cost ? `${money(i.cost)} · need ${money(i.cost - s.cash)} more` : `Buy · ${money(i.cost)}`)}</button>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
