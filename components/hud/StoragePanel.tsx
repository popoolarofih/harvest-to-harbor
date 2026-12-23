'use client';
import { useState } from 'react';
import {
  BUYERS, CUT, DEFAULT_PREP, GRIND_MAX_MOISTURE, GRIND_YIELD, PACKAGING, PRODUCTS, RECIPES, SAFE_MOISTURE, SORT, UPGRADES, WASH, WEATHER_INFO,
  checkSale, dryKgOf, formatKg, recipePlan, getInputPriceTrend, getInputUnitPrice, gradeForBatch, gradeLabel, grindCost, isExportReady, money, packagingCost, prepPlan, previewPurchase, rackCapacity, rackLoadKg, rackSpaceKg,
  storedKg, valueOptions, warehouseCapacity, buyerOf, isReservedNow, upgradeBlocked, type InputItem, type RecipeId,
} from '../../game/simulation';
import type { Batch, CutStyle, Packaging, PrepChoices, Product, SortLevel, WashMethod } from '../../game/types';
import { useGameStore } from '../../stores/gameStore';
import { Tip } from './Menus';
import { GRADE_TIP } from './PlotPanel';

const STAGES = ['Wash', 'Sort', 'Slice', 'Dry', 'Grind', 'QC', 'Pack'] as const;

/** FRESH → WASH → SORT → SLICE → DRY → GRIND → QC → PACK, with done/current/skipped states. */
function Pipeline({ current, skipGrind }: { current: (typeof STAGES)[number]; skipGrind?: boolean }) {
  const at = STAGES.indexOf(current);
  return (
    <div className="pipeline">
      {STAGES.map((st, i) => (
        <span key={st} className={i < at ? 'done' : i === at ? 'now' : st === 'Grind' && skipGrind ? 'skip' : ''}>{st}</span>
      ))}
    </div>
  );
}

const gradeChip = (b: Pick<Batch, 'product' | 'quality' | 'moisture' | 'packaging' | 'soiled'>) => {
  const g = gradeForBatch(b);
  return <span className="grade-wrap"><span className={`grade g${g}`}>{gradeLabel(g)}</span><Tip text={GRADE_TIP} align="right" /></span>;
};

/** A batch locked to an open contract: say who it's for and let the player free it right here. */
function ReservedNote({ batch }: { batch: Batch }) {
  const s = useGameStore();
  const c = batch.reservedFor ? s.contracts.find(x => x.id === batch.reservedFor) : null;
  return (
    <div className="reserved-banner">
      <div className="reserved-info">
        <span>🔒 {c ? <>Reserved for <b>{buyerOf(c).name}</b> (contract #{c.id}, due day {c.deadlineDay})</> : 'Reserved for active contract'}</span>
        <small className="muted" style={{ display: 'block', fontSize: '12px', marginTop: '2px' }}>Held for contract fulfillment · tap Release to sell locally or mill.</small>
      </div>
      <button
        className="action release-btn"
        onClick={() => s.releaseReservation(batch.reservedFor ?? 0, batch.id)}
        title="Release reservation so you can sell or mill this batch"
      >
        <strong>🔓 Release</strong>
      </button>
    </div>
  );
}

function BuyerButtons({ batch }: { batch: Batch }) {
  const s = useGameStore();
  if (isReservedNow(s, batch)) return <ReservedNote batch={batch} />;
  return (
    <div className="buyers">
      {BUYERS.filter(b => b.product === batch.product).map(b => {
        const check = checkSale(s, batch, b);
        return (
          <button key={b.id} className={`buyer ${check.ok ? '' : 'blocked'}`} onClick={() => s.sell(batch.id, b.id)} title={b.blurb}>
            <strong>{b.name}</strong>
            <span className={check.ok ? '' : 'warn'}>{check.ok ? money(check.revenue) : check.reason.replace(/^Rejected: /, '')}</span>
          </button>
        );
      })}
    </div>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Record<T, { label: string; blurb: string; costPerKg: number }>; onChange: (v: T) => void }) {
  return (
    <div className="station">
      <span className="station-label">{label}</span>
      <div className="seg">
        {(Object.keys(options) as T[]).map(k => (
          <button key={k} className={k === value ? 'on' : ''} onClick={() => onChange(k)} title={options[k].blurb}>
            {options[k].label}{options[k].costPerKg ? <small> +₦{options[k].costPerKg}/kg</small> : null}
          </button>
        ))}
      </div>
      <small className="muted">{options[value].blurb}</small>
    </div>
  );
}

function ProcessForm({ batch, onDone }: { batch: Batch; onDone: () => void }) {
  const s = useGameStore();
  const [c, setC] = useState<PrepChoices>(DEFAULT_PREP);
  const kg = Math.min(batch.kg, rackSpaceKg(s));
  const plan = prepPlan(batch, c, kg);
  const dryKg = plan.dryMatterKg / 0.9;
  const days = Math.ceil((80 - SAFE_MOISTURE) / (13 * plan.rate * (s.upgrades.solarDryer ? 1.3 : 1)));
  const problem = kg < 50 ? 'The drying racks are full.' : plan.litres > s.water ? `Needs ${plan.litres.toLocaleString()} L of water; the tank has ${s.water.toLocaleString()} L.` : s.cash < plan.cost ? 'Not enough cash.' : null;
  return (
    <div className="process-form">
      <Pipeline current="Wash" />
      <Choice<WashMethod> label="1 · Wash" value={c.wash} options={WASH} onChange={wash => setC({ ...c, wash })} />
      <Choice<SortLevel> label="2 · Sort" value={c.sort} options={SORT} onChange={sort => setC({ ...c, sort })} />
      <Choice<CutStyle> label="3 · Slice" value={c.cut} options={CUT} onChange={cut => setC({ ...c, cut })} />
      <div className="preview">
        <div><span>Into the racks</span><b>{Math.round(plan.keptKg).toLocaleString()} kg</b><small>{kg < batch.kg ? `${Math.round(batch.kg - kg)} kg waits for rack space` : `${Math.round(kg - plan.keptKg)} kg culled`}</small></div>
        <div><span>Expected dried</span><b>≈{Math.round(dryKg)} kg</b><small>{days}+ dry days to ≤{SAFE_MOISTURE}%</small></div>
        <div><span>Quality going in</span><b>{Math.round(plan.quality)}/100</b><small>{plan.soiled ? 'Soil left: max Grade B' : 'Clean'}</small></div>
        <div><span>Cost</span><b>{money(plan.cost)}</b><small>{plan.litres ? `${plan.litres.toLocaleString()} L tank water` : 'No water used'}</small></div>
      </div>
      {problem && <div className="alert">{problem}</div>}
      <button className="action primary wide" disabled={!!problem} onClick={() => { s.process(batch.id, c); onDone(); }}><strong>Start processing</strong><small>Wash, slice & load racks</small></button>
    </div>
  );
}

function FreshBatch({ b }: { b: Batch }) {
  const s = useGameStore();
  const [open, setOpen] = useState(false);
  const options = valueOptions(s, b);
  return (
    <div className="batch">
      <div className="batch-head"><b>Fresh batch #{b.id} · {Math.round(b.kg).toLocaleString()} kg</b>{gradeChip(b)}</div>
      <small className="muted">Quality {Math.round(b.quality)}/100 · {s.day - b.createdDay}d stored</small>
      <div className="decision three">
        {options.map(o => (
          <div key={o.id} className={o.locked ? 'locked' : ''}>
            <span>{o.label}</span><b>{money(o.net)}</b>
            <small>{o.cost ? `Net: ${money(o.revenue)} − ${money(o.cost)}` : 'Direct sale'} · {o.risk}</small>
            <small>{o.locked ?? o.detail}</small>
          </div>
        ))}
      </div>
      {open ? <ProcessForm batch={b} onDone={() => setOpen(false)} /> : (
        <button className="action wide" onClick={() => setOpen(true)} disabled={rackSpaceKg(s) < 50}><strong>⚙ Process this batch</strong><small>{rackSpaceKg(s) < 50 ? 'Drying racks full' : 'Wash, sort & slice'}</small></button>
      )}
      <BuyerButtons batch={b} />
    </div>
  );
}

function PackButtons({ kg, onPick, verb }: { kg: number; onPick: (p: Packaging) => void; verb: string }) {
  const s = useGameStore();
  return (
    <div className="action-grid">
      {(Object.keys(PACKAGING) as Packaging[]).map(p => (
        <button key={p} className={`action ${p === 'sealed' ? 'primary' : ''}`} onClick={() => onPick(p)} title={PACKAGING[p].blurb}>
          <strong>{verb}: {PACKAGING[p].label}</strong><small>{money(packagingCost(s, kg, p))}</small>
        </button>
      ))}
    </div>
  );
}

/** One button per recipe that starts from this batch, or what to buy to unlock it. */
function RecipeButtons({ batch, ids }: { batch: Batch; ids: RecipeId[] }) {
  const s = useGameStore();
  if (isReservedNow(s, batch)) return null;
  const owned = ids.filter(id => s.upgrades[RECIPES[id].needs]), missing = ids.filter(id => !s.upgrades[RECIPES[id].needs]);
  return <>
    {owned.length > 0 && <div className="action-grid">
      {owned.map(id => {
        const plan = recipePlan(s, batch, id);
        return (
          <button key={id} className="action" disabled={s.cash < plan.cost} onClick={() => s.runRecipe(batch.id, id)} title={RECIPES[id].blurb}>
            <strong>⚙ {RECIPES[id].label}</strong>
            <small>{plan.out.map(o => `${formatKg(o.kg)} ${PRODUCTS[o.product].label.toLowerCase()}`).join(' + ')}</small>
            <small>Costs {money(plan.cost)} · worth about {money(plan.value)}{plan.damp ? ' · damp: lower quality' : ''}</small>
          </button>
        );
      })}
    </div>}
    {missing.map(id => {
      const need = RECIPES[id].needs, lock = upgradeBlocked(s, need);
      return <small key={id} className="muted recipe-hint">{RECIPES[id].label}: needs a {UPGRADES[need].label.toLowerCase()} (Business, {money(UPGRADES[need].cost)}{lock ? `, ${lock.toLowerCase()}` : ''}).</small>;
    })}
  </>;
}

/** Soya goods and ginger oil: what it is and who buys it. */
function GoodsBatch({ b }: { b: Batch }) {
  const s = useGameStore();
  const p = PRODUCTS[b.product];
  return (
    <div className="batch">
      <div className="batch-head"><b>{p.icon} {p.label} #{b.id} · {formatKg(b.kg)}</b>{gradeChip(b)}</div>
      <small className="muted">Quality {Math.round(b.quality)}/100 · {p.liquid ? 'sealed drums' : `moisture ${b.moisture.toFixed(1)}%`} · market {money(s.market[b.product])}/kg <button className="link" onClick={() => s.inspectBatch(b.id)}>Inspect</button></small>
      <BuyerButtons batch={b} />
    </div>
  );
}

const SOYA: Product[] = ['soybean', 'soyFlour', 'soyOil', 'soyCake'];

/** One soya machine: what it makes, who buys that, and the button that comes next (process, or buy the machine). */
function SoyaStation({ id, name, icon }: { id: 'soyFlour' | 'soyOil'; name: string; icon: string }) {
  const s = useGameStore();
  const recipe = RECIPES[id], machine = UPGRADES[recipe.needs], owned = s.upgrades[recipe.needs];
  const beans = s.batches.filter(b => b.product === 'soybean' && !isReservedNow(s, b));
  const outs = Object.entries(recipe.makes) as [Product, number][];
  const buyers = BUYERS.filter(b => outs.some(([p]) => p === b.product)).map(b => b.name);
  const lock = upgradeBlocked(s, recipe.needs);
  return (
    <div className="batch soya-station">
      <div className="batch-head"><b>{icon} {name}</b><span className={`state ${owned ? 'good' : ''}`}>{owned ? 'Installed' : 'Not bought yet'}</span></div>
      <small className="muted">100 kg of soybeans makes {outs.map(([p, per]) => `${Math.round(per * 100)} kg ${PRODUCTS[p].label.toLowerCase()}`).join(' and ')}, worth about {money(outs.reduce((sum, [p, per]) => sum + per * 100 * s.market[p], 0))}. The beans alone sell for {money(100 * s.market.soybean)}.</small>
      <small className="muted">Bought by {buyers.join(', ')}.</small>
      {!owned ? (
        <button className="action primary wide" disabled={!!lock || s.cash < machine.cost} onClick={() => s.upgrade(recipe.needs)}>
          <strong>Buy {machine.label.toLowerCase()} · {money(machine.cost)}</strong><small>{lock ?? (s.cash < machine.cost ? 'Not enough cash yet' : 'Ready to use straight away')}</small>
        </button>
      ) : beans.length ? beans.map(b => {
        const plan = recipePlan(s, b, id);
        return (
          <button key={b.id} className="action primary wide" disabled={s.cash < plan.cost} onClick={() => s.runRecipe(b.id, id)}>
            <strong>Process {formatKg(b.kg)} of soybeans</strong>
            <small>Makes {plan.out.map(o => `${formatKg(o.kg)} ${PRODUCTS[o.product].label.toLowerCase()}`).join(' + ')} · costs {money(plan.cost)}{plan.damp ? ' · damp: lower quality' : ''}</small>
          </button>
        );
      }) : <p className="muted">Ready. Harvest soybeans and they can be processed here.</p>}
    </div>
  );
}

function SoyaSection() {
  const s = useGameStore();
  const store = s.batches.filter(b => SOYA.includes(b.product));
  const growing = s.plots.filter(p => p.crop === 'soybean' && (p.status === 'growing' || p.status === 'ready')).length;
  return <>
    <h4>Process soybeans <Tip text="Mill soybeans into flour, or press them into cooking oil and feed cake. Growing them also rests the soil after ginger." align="left" /></h4>
    <SoyaStation id="soyFlour" name="Flour mill" icon="🌾" />
    <SoyaStation id="soyOil" name="Oil press" icon="🛢️" />
    <h4>Soya in store</h4>
    {!store.length && <p className="muted">{growing ? `Nothing yet. ${growing === 1 ? '1 bed of soybean is' : `${growing} beds of soybean are`} in the ground.` : 'Nothing yet. Open any prepared bed on the farm and plant soybean.'}</p>}
    {store.map(b => <GoodsBatch key={b.id} b={b} />)}
  </>;
}

const VIEWS = [{ id: 'ginger', label: '🫚 Ginger' }, { id: 'soya', label: '🫘 Soya' }, { id: 'supplies', label: '🌱 Seeds & supplies' }] as const;

export default function StoragePanel() {
  const s = useGameStore();
  const [view, setView] = useState<(typeof VIEWS)[number]['id']>('ginger');
  const fresh = s.batches.filter(b => b.product === 'fresh'), dried = s.batches.filter(b => b.product === 'dried'), powder = s.batches.filter(b => b.product === 'powder');
  const of = (...ps: Product[]) => s.batches.filter(b => ps.includes(b.product));
  const oil = of('gingerOil');
  const used = storedKg(s), cap = warehouseCapacity(s);
  return <>
    <div className="modal-row"><span>Warehouse</span><b className={used > cap ? 'warn' : ''}>{Math.round(used).toLocaleString()} / {cap.toLocaleString()} kg</b></div>
    <div className="modal-row"><span>Facilities</span><b>Open racks{s.upgrades.solarDryer ? ' · Solar tunnel dryer' : ''}{s.upgrades.mill ? ' · Hammer mill' : ''}{s.upgrades.oilPress ? ' · Oil press' : ''}{s.upgrades.still ? ' · Steam distillery' : ''}</b></div>
    <div className="biz-subtabs" role="group" aria-label="Kind of goods">
      {VIEWS.map(v => <button key={v.id} className={`tab ${view === v.id ? 'active' : ''}`} aria-pressed={view === v.id} onClick={() => setView(v.id)}>{v.label}</button>)}
    </div>
    {view === 'soya' && <SoyaSection />}
    {view === 'supplies' && <InputSuppliesShop />}
    {view === 'ginger' && <>

    <h4>Fresh ginger <Tip text="Fresh ginger loses quality every day in storage. Sell it now, or process it: drying takes days and costs money, but dried ginger keeps and sells for far more per kilo." align="left" /></h4>
    {!fresh.length && <p className="muted">Nothing harvested yet.</p>}
    {fresh.map(b => <FreshBatch key={b.id} b={b} />)}

    <h4>Drying racks <small className="muted">({Math.round(rackLoadKg(s)).toLocaleString()} / {rackCapacity(s).toLocaleString()} kg{s.upgrades.solarDryer ? ', solar tunnel' : ', open air'})</small></h4>
    {(s.automation.processingWorkers ?? 0) > 0 && (
      <div className="worker-banner">
        👷 <b>Processing workers on duty</b> · racks automatically covered in rain and opened in the sun to dry.
      </div>
    )}
    {!s.dryingJobs.length && <p className="muted">Racks are empty.</p>}
    {s.dryingJobs.map(j => {
      const kg = dryKgOf(j), safe = j.moisture <= SAFE_MOISTURE;
      return (
        <div key={j.id} className="batch">
          <Pipeline current={safe ? 'QC' : 'Dry'} skipGrind />
          <div className="batch-head"><b>Rack #{j.id} · {Math.round(j.freshKg).toLocaleString()} kg sliced</b><span>{j.days} days{j.covered ? ' · covered' : ''}</span></div>
          <div className="bar-label"><span>Moisture (target ≤ {SAFE_MOISTURE}%) <Tip text={`Buyers reject dried ginger above ${SAFE_MOISTURE}% moisture, and damp bags go mouldy. Cover the racks when rain is forecast and bag only at ${SAFE_MOISTURE}% or below.`} align="left" /></span><b className={safe ? '' : 'warn'}>{j.moisture.toFixed(1)}%</b></div>
          <div className="progress"><i style={{ width: `${Math.max(0, Math.min(100, ((80 - j.moisture) / (80 - SAFE_MOISTURE)) * 100))}%` }} /></div>
          <small className="muted">Quality {Math.round(j.quality)}/100{j.soiled ? ' · soil left from rinsing' : ''} · ≈{Math.round(kg)} kg if bagged now · tomorrow looks {WEATHER_INFO[s.forecast[0].weather].label.toLowerCase()}.</small>
          {!s.upgrades.solarDryer && <button className="action wide" onClick={() => s.cover(j.id)}><strong>{j.covered ? 'Uncover racks' : '⛺ Cover with tarpaulin'}</strong><small>{j.covered ? 'Resume drying' : 'Protect from rain; pauses drying'}</small></button>}
          {!safe && <div className="alert">Still too damp to store safely. Bagging now risks mould and rejection.</div>}
          <PackButtons kg={kg} verb="QC & bag" onPick={p => s.bag(j.id, p)} />
        </div>
      );
    })}

    <h4>Dried ginger</h4>
    {!dried.length && <p className="muted">No dried ginger yet.</p>}
    {dried.map(b => (
      <div key={b.id} className="batch">
        <div className="batch-head"><b>Batch #{b.id} · {Math.round(b.kg).toLocaleString()} kg</b>{gradeChip(b)}</div>
        <small className="muted">Moisture {b.moisture.toFixed(1)}% · quality {Math.round(b.quality)}/100 · {b.packaging ? PACKAGING[b.packaging].label.toLowerCase() : 'loose'}{isExportReady(b) ? <> · ✈ export-ready <span className="brand-tag">★ {s.profile.exportBrand}</span></> : ''} <button className="link" onClick={() => s.inspectBatch(b.id)}>Inspect</button></small>
        {s.upgrades.mill && !isReservedNow(s, b) ? <>
          {b.moisture > GRIND_MAX_MOISTURE && <div className="alert">Above {GRIND_MAX_MOISTURE}% moisture: powder will cake in the mill.</div>}
          <div className="action-grid">
            {(Object.keys(PACKAGING) as Packaging[]).map(p => (
              <button key={p} className="action" onClick={() => s.grind(b.id, p)}><strong>⚙ Mill to powder ({PACKAGING[p].label.toLowerCase()})</strong><small>≈{Math.round(b.kg * GRIND_YIELD)} kg · {money(grindCost(s, b, p))}</small></button>
            ))}
          </div>
        </> : !s.upgrades.mill && <small className="muted">Buy a hammer mill (Business) to turn this into powder.</small>}
        <RecipeButtons batch={b} ids={['gingerOil']} />
        <BuyerButtons batch={b} />
      </div>
    ))}

    <h4>Ginger powder</h4>
    {!powder.length && <p className="muted">{s.upgrades.mill ? 'No powder yet. Mill a dried batch.' : 'Needs a hammer mill.'}</p>}
    {powder.map(b => (
      <div key={b.id} className="batch">
        <div className="batch-head"><b>Powder #{b.id} · {Math.round(b.kg).toLocaleString()} kg</b>{gradeChip(b)}</div>
        <small className="muted">Moisture {b.moisture.toFixed(1)}% · {b.packaging ? PACKAGING[b.packaging].label.toLowerCase() : ''}{isExportReady(b) ? <> · ✈ export-ready <span className="brand-tag">★ {s.profile.exportBrand}</span></> : ''} <button className="link" onClick={() => s.inspectBatch(b.id)}>Inspect</button></small>
        <BuyerButtons batch={b} />
      </div>
    ))}

    <h4>Ginger oil <Tip text="Essential oil distilled from dried ginger. A tonne makes about 22 kg, worth more than the same ginger as powder. It keeps for months and takes almost no space." align="left" /></h4>
    {!oil.length && <p className="muted">{s.upgrades.still ? 'No oil yet. Distil a dried batch.' : 'Needs a steam distillery.'}</p>}
    {oil.map(b => <GoodsBatch key={b.id} b={b} />)}
    </>}
  </>;
}

const SHOP_ITEMS: { id: InputItem; label: string; icon: string; blurb: string }[] = [
  { id: 'local', label: 'Farm-saved setts', icon: '🌱', blurb: '20 kg/unit · standard local ginger rhizomes' },
  { id: 'improved', label: 'Improved variety', icon: '🌾', blurb: '20 kg/unit · higher germination and yield' },
  { id: 'certified', label: 'Certified disease-free', icon: '⭐', blurb: '20 kg/unit · clean foundation seed stock' },
  { id: 'fertilizer', label: 'NPK Fertilizer', icon: '🧪', blurb: '50 kg/bag · essential for field soil fertility' },
  { id: 'soybean', label: 'Soybean seed (TGX-1448-2E)', icon: '🌿', blurb: '25 kg/bag · nitrogen-fixing rotation legume' },
  { id: 'compost', label: 'Village farmyard compost', icon: '🍂', blurb: '100 kg/bag · restores humus, OM & breaks compaction' },
];

const BUNDLE_OPTIONS = [1, 5, 10, 25];

function InputSuppliesShop() {
  const s = useGameStore();
  const [quantities, setQuantities] = useState<Record<InputItem, number>>({
    local: 5,
    improved: 5,
    certified: 5,
    fertilizer: 5,
    soybean: 5,
    compost: 5,
  });
  const trend = getInputPriceTrend(s);
  const trendLabel = trend === 'rising' ? '▲ Rising (peak season)' : trend === 'falling' ? '▼ Falling (off-peak)' : '■ Stable';
  const trendClass = trend === 'rising' ? 'warn' : trend === 'falling' ? 'good' : '';

  return (
    <div className="input-shop">
      <div className="batch-head" style={{ marginBottom: 10 }}>
        <h4 style={{ fontSize: 16 }}>Farm Inputs & Stockroom <Tip text="Purchase ginger setts and fertilizer ahead of time. Inputs are stored in the warehouse and automatically used when planting or fertilizing beds, avoiding emergency market price spikes." align="left" /></h4>
        <small className={trendClass} style={{ fontSize: 13, fontWeight: 600 }}>Price trend: <b>{trendLabel}</b></small>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14, marginTop: 10 }}>
        {SHOP_ITEMS.map(item => {
          const qty = quantities[item.id] ?? 5;
          const plan = previewPurchase(s, item.id, qty);
          const currentStock = s.stock?.[item.id] ?? 0;
          const unitPrice = getInputUnitPrice(s, item.id);

          return (
            <div key={item.id} className="batch" style={{ margin: 0, padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <div className="batch-head" style={{ marginBottom: 6 }}>
                  <b style={{ fontSize: 15 }}>{item.icon} {item.label}</b>
                  <span className="grade-wrap" style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                    In stock: <strong style={{ color: currentStock > 0 ? 'var(--green)' : 'var(--muted)', fontWeight: 700 }}>{currentStock} units</strong>
                  </span>
                </div>
                <small className="muted" style={{ display: 'block', marginBottom: 10, fontSize: 13 }}>
                  {item.blurb} · <b>{money(unitPrice)}</b>/unit today
                </small>

                <div className="station-label" style={{ fontSize: 12.5, marginBottom: 6, fontWeight: 600 }}>Order size:</div>
                <div className="seg" style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
                  {BUNDLE_OPTIONS.map(b => (
                    <button
                      key={b}
                      className={b === qty ? 'on' : ''}
                      onClick={() => setQuantities({ ...quantities, [item.id]: b })}
                      style={{ flex: 1, padding: '7px 8px', fontSize: 12.5, fontWeight: 600 }}
                    >
                      {b} {b >= 25 ? '(-10%)' : b >= 10 ? '(-6%)' : b >= 5 ? '(-3%)' : ''}
                    </button>
                  ))}
                </div>

                <div className="preview" style={{ marginBottom: 12, padding: '10px 14px', background: 'var(--panel2)', border: '1px solid var(--green-border-subtle)', borderRadius: 10, fontSize: 13.5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Quantity & weight:</span>
                    <b>{qty} units ({plan.weightKg} kg)</b>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
                    <span>Total cost:</span>
                    <b>{money(plan.totalCost)} {plan.discountRate > 0 && <small style={{ color: 'var(--green)', fontWeight: 700 }}>(-{Math.round(plan.discountRate * 100)}%)</small>}</b>
                  </div>
                </div>
              </div>

              <div>
                {plan.locked && <div className="alert" style={{ margin: '6px 0', fontSize: 12.5 }}>{plan.locked}</div>}
                {!plan.locked && !plan.fits && <div className="alert" style={{ margin: '6px 0', fontSize: 12.5 }}>Warehouse full (+{plan.weightKg} kg exceeds free space)</div>}
                {!plan.locked && plan.fits && !plan.canAfford && <div className="alert" style={{ margin: '6px 0', fontSize: 12.5 }}>Need {money(plan.totalCost)} (short by {money(plan.totalCost - s.cash)})</div>}

                <button
                  className="action primary wide"
                  style={{ width: '100%', marginTop: 8, padding: '10px 16px', fontSize: 14 }}
                  disabled={!!plan.locked || !plan.fits || !plan.canAfford}
                  onClick={() => s.buyInput(item.id, qty)}
                >
                  <strong>Buy {qty} {qty > 1 ? 'units' : 'unit'}</strong>
                  <small>{money(plan.totalCost)}</small>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

