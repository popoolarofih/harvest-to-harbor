'use client';
import { ESTATE_GROUPS, ESTATE_ITEMS, estateBlocked, money, type EstateGroup } from '../../game/simulation';
import { useGameStore } from '../../stores/gameStore';
import { Glyph } from './icons';

/** Everything money can buy that isn't ginger. Each purchase appears in the world. */
export default function EstatePanel() {
  const s = useGameStore(), owned = s.estate.owned;
  return (
    <div className="estate">
      {(Object.keys(ESTATE_GROUPS) as EstateGroup[]).map(g => (
        <section key={g}>
          <h4>{ESTATE_GROUPS[g].label}</h4>
          <p className="muted small">{ESTATE_GROUPS[g].blurb}</p>
          <div className="tile-grid">
            {ESTATE_ITEMS.filter(i => i.group === g).map(i => {
              const have = owned.includes(i.id), why = have ? null : estateBlocked(s, i.id);
              return (
                <div key={i.id} className={`tile ${have ? 'owned' : why ? 'locked' : ''}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/estate/${i.id}.webp`} alt="" width={400} height={210} loading="lazy" /><b>{i.label}</b>
                  <p className="small">{i.blurb}</p>
                  {i.perk && <p className="perk">{i.perk}</p>}
                  <div className="perks">{i.income && <span>{money(i.income)} a night</span>}{i.energy && <span>+{i.energy} energy</span>}{i.reputation && <span>+{i.reputation} reputation</span>}</div>
                  {have ? <span className="mine"><Glyph e="✓" size={14} /> Yours</span>
                    : <button className="buy" onClick={() => s.buyEstate(i.id)} disabled={!!why || s.cash < i.cost}>{why ?? (s.cash < i.cost ? `Need ${money(i.cost - s.cash)} more` : 'Buy')}<small>{money(i.cost)}</small></button>}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
