'use client';
import { ESTATE_GROUPS, ESTATE_ITEMS, energyAt, estateBlocked, estateCost, estateLevel, incomeAt, money, rideTune, type EstateGroup } from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';

/** Everything money can buy that isn't ginger. Each purchase appears in the world. */
export default function EstatePanel() {
  const s = useGameStore();
  return (
    <div className="estate">
      <p className="muted">Everything here can be improved for ever. Each level earns or gives more, and stands bigger outside.</p>
      {(Object.keys(ESTATE_GROUPS) as EstateGroup[]).map(g => (
        <section key={g}>
          <h4>{ESTATE_GROUPS[g].label}</h4>
          <p className="muted small">{ESTATE_GROUPS[g].blurb}</p>
          <div className="tile-grid">
            {ESTATE_ITEMS.filter(i => i.group === g).map(i => {
              const level = estateLevel(s.estate, i.id), why = estateBlocked(s, i.id), cost = estateCost(s, i.id), next = level + 1;
              const rep = level ? Math.ceil((i.reputation ?? 0) / 2) : i.reputation;
              return (
                <div key={i.id} className={`tile ${level ? 'owned' : why ? 'locked' : ''}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/estate/${i.id}.webp`} alt="" width={400} height={210} loading="lazy" /><b>{i.label}{level > 0 && <span className="level">Level {level}</span>}</b>
                  <p className="small">{i.blurb}</p>
                  {i.perk && <p className="perk">{i.perk}</p>}
                  {level > 0 && (i.income || i.energy || i.id === 'okada') && <p className="small">Now {i.income ? `${money(incomeAt(i, level))} a night` : i.energy ? `+${energyAt(i, level)} energy a day` : `${Math.round((rideTune(level) - 1) * 100)}% over its first speed`}.</p>}
                  <div className="perks">{i.income && <span>{money(incomeAt(i, next))} a night</span>}{i.energy && <span>+{energyAt(i, next)} energy</span>}{rep ? <span>+{rep} reputation</span> : null}{i.id === 'okada' && level > 0 && <span>{Math.round((rideTune(next) - 1) * 100)}% faster</span>}</div>
                  <button className="buy" onClick={() => s.buyEstate(i.id)} disabled={!!why || s.cash < cost} aria-label={level ? `Improve ${i.label} to level ${next}` : undefined}>{why ?? (s.cash < cost ? `Need ${money(cost - s.cash)} more` : level ? 'Improve' : 'Buy')}<small>{money(cost)}</small></button>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
