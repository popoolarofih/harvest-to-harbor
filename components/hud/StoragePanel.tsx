'use client';
import { useState } from 'react';
import {
  RACK_UPGRADE_KG, recipeMakes, sunDrying, upgradeCost,
  BUYERS, CUT, DEFAULT_PREP, GRIND_MAX_MOISTURE, GRIND_YIELD, PACKAGING, PRODUCTS, RECIPES, SAFE_MOISTURE, SORT, UPGRADES, WASH, WEATHER_INFO,
  checkSale, dryKgOf, formatKg, recipePlan, getInputPriceTrend, getInputUnitPrice, gradeForBatch, gradeLabel, grindCost, isExportReady, money, packagingCost, prepPlan, previewPurchase, rackCapacity, rackLoadKg, rackSpaceKg,
  storedKg, valueOptions, warehouseCapacity, buyerOf, isReservedNow, upgradeBlocked, type InputItem, type RecipeId,
} from '../../game/simulation';
import type { Batch, CutStyle, Packaging, PrepChoices, Product, SortLevel, WashMethod } from '../../game/types';
import { currentStep } from '../../game/tutorial';
import { useGameStore } from '../../stores/gameStore';
import { Tip } from './Menus';
import { Tabs } from './Section';
import { GRADE_TIP } from './PlotPanel';
import { Glyph } from './icons';

const STAGES = ['Wash', 'Sort', 'Slice', 'Dry', 'Grind', 'QC', 'Pack'] as const;

/** FRESH → WASH → SORT → SLICE → DRY → GRIND → QC → PACK, with done and current states. Milling is left out where it isn't part of the plan. */
function Pipeline({ current, skipGrind }: { current: (typeof STAGES)[number]; skipGrind?: boolean }) {
  const at = STAGES.indexOf(current);
  return (
    <div className="pipeline">
      {STAGES.map((st, i) => (st === 'Grind' && skipGrind ? null
        : <span key={st} className={i < at ? 'done' : i === at ? 'now' : ''}>{st}</span>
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
        <span><Glyph e="🔒" /> {c ? <>Reserved for <b>{buyerOf(c).name}</b> (contract #{c.id}, due day {c.deadlineDay})</> : 'Reserved for active contract'}</span>
        <small className="muted" style={{ display: 'block', fontSize: '12px', marginTop: '2px' }}>Held for contract fulfillment · tap Release to sell locally or mill.</small>
      </div>
      <button
        className="action release-btn"
        onClick={() => s.releaseReservation(batch.reservedFor ?? 0, batch.id)}
        title="Release reservation so you can sell or mill this batch"
      >
        <strong><Glyph e="🔓" /> Release</strong>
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
  const days = Math.ceil((80 - SAFE_MOISTURE) / (13 * plan.rate * sunDrying(s)));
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
  const room = rackSpaceKg(s), kg = Math.min(b.kg, room), plan = prepPlan(b, DEFAULT_PREP, kg);
  const offers = isReservedNow(s, b) ? [] : BUYERS.flatMap(x => { const sale = x.product === 'fresh' ? checkSale(s, b, x) : null; return sale?.ok ? [{ id: x.id, pays: sale.revenue }] : []; });
  const best = offers.sort((p, q) => q.pays - p.pays)[0];
  // The first sale is a lesson of its own: nothing else on the page should look like the next thing to press.
  const lesson = currentStep(s.tutorial)?.id === 'sell';
  const why = room < 50 ? 'The drying racks are full' : plan.litres > s.water ? 'Not enough water in the tank' : s.cash < plan.cost ? `Need ${money(plan.cost - s.cash)} more` : null;
  return (
    <div className="batch">
      <div className="batch-head"><b>{Math.round(b.kg).toLocaleString()} kg fresh</b>{gradeChip(b)}</div>
      <small className="muted">Quality {Math.round(b.quality)} of 100, {s.day - b.createdDay} days in store</small>
      <div className="decision three">
        {valueOptions(s, b).map(o => (
          <div key={o.id} className={o.locked ? 'locked' : ''}><span>{o.label}</span><b>{money(o.net)}</b><small>{o.locked ?? `${o.detail} Risk: ${o.risk.toLowerCase()}.`}</small>
            {o.id === 'sellFresh' && best && <button className={`buy ${lesson ? '' : 'quiet'}`} onClick={() => s.sell(b.id, best.id)}>Sell now</button>}
          </div>
        ))}
      </div>
      <button className={`action wide ${lesson ? '' : 'primary'}`} disabled={!!why} onClick={() => s.process(b.id, DEFAULT_PREP)}><strong>Wash, slice and dry</strong><small>{why ?? `${Math.round(plan.keptKg).toLocaleString()} kg onto the racks for ${money(plan.cost)}`}</small></button>
      <details className="dispatch"><summary>Choose how it is prepared</summary><ProcessForm batch={b} onDone={() => {}} /></details>
      <BuyerButtons batch={b} />
    </div>
  );
}

function PackButtons({ kg, onPick, verb, quiet }: { kg: number; onPick: (p: Packaging) => void; verb: string; /** Not the thing to do yet: don't point at either button. */ quiet?: boolean }) {
  const s = useGameStore();
  return (
    <div className="action-grid">
      {(Object.keys(PACKAGING) as Packaging[]).map(p => (
        <button key={p} className={`action ${p === 'sealed' && !quiet ? 'primary' : ''}`} onClick={() => onPick(p)} title={PACKAGING[p].blurb}>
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
            <strong><Glyph e="⚙" /> {RECIPES[id].label}</strong>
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
      <div className="batch-head"><b><Glyph e={p.icon} /> {p.label} #{b.id} · {formatKg(b.kg)}</b>{gradeChip(b)}</div>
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
  const outs = Object.entries(recipeMakes(s, id)) as [Product, number][];
  const buyers = BUYERS.filter(b => outs.some(([p]) => p === b.product)).map(b => b.name);
  const lock = upgradeBlocked(s, recipe.needs);
  return (
    <div className="batch soya-station">
      <div className="batch-head"><b><Glyph e={icon} /> {name}</b><span className={`state ${owned ? 'good' : ''}`}>{owned ? 'Installed' : 'Not bought yet'}</span></div>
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

const VIEWS = [['ginger', 'Ginger'], ['soya', 'Soya'], ['supplies', 'Seeds & supplies']] as const;

export default function StoragePanel() {
  const s = useGameStore();
  const asked = useGameStore(x => x.tab);
  const [view, setView] = useState<(typeof VIEWS)[number][0]>(VIEWS.find(([id]) => id === asked)?.[0] ?? 'ginger');
  const fresh = s.batches.filter(b => b.product === 'fresh'), dried = s.batches.filter(b => b.product === 'dried'), powder = s.batches.filter(b => b.product === 'powder');
  const of = (...ps: Product[]) => s.batches.filter(b => ps.includes(b.product));
  const oil = of('gingerOil');
  const used = storedKg(s), cap = warehouseCapacity(s);
  return <>
    <Tabs label="Kind of goods" value={view} options={VIEWS} onChange={setView} />
    {used > cap && <div className="alert danger">The warehouse is over full. Sell something before goods spoil.</div>}
    {view === 'soya' && <SoyaSection />}
    {view === 'supplies' && <InputSuppliesShop />}
    {view === 'ginger' && <>

    <h4>Fresh ginger <Tip text="Fresh ginger loses quality every day in storage. Sell it now, or process it: drying takes days and costs money, but dried ginger keeps and sells for far more per kilo." align="left" /></h4>
    {!fresh.length && <p className="muted">Nothing harvested yet.</p>}
    {fresh.map(b => <FreshBatch key={b.id} b={b} />)}

    <h4>Drying racks <small className="muted">({Math.round(rackLoadKg(s)).toLocaleString()} / {rackCapacity(s).toLocaleString()} kg{s.upgrades.solarDryer ? ', solar tunnel' : ', open air'})</small></h4>
    {!s.dryingJobs.length && <p className="muted">Racks are empty.</p>}
    <div className="row"><div><b>{UPGRADES.racks.label}</b><small>Room for another {RACK_UPGRADE_KG.toLocaleString()} kg.</small></div><button className={`buy ${rackSpaceKg(s) < 50 ? '' : 'quiet'}`} onClick={() => s.upgrade('racks')} disabled={s.cash < upgradeCost(s, 'racks')}>Add racks<small>{money(upgradeCost(s, 'racks'))}</small></button></div>
    {s.dryingJobs.map(j => {
      const kg = dryKgOf(j), safe = j.moisture <= SAFE_MOISTURE;
      return (
        <div key={j.id} className="batch">
          <Pipeline current={safe ? 'QC' : 'Dry'} skipGrind />
          <div className="batch-head"><b>Rack #{j.id} · {Math.round(j.freshKg).toLocaleString()} kg sliced</b><span>{j.days} {j.days === 1 ? "day" : "days"}{j.covered ? ' · covered' : ''}</span></div>
          <div className="bar-label"><span>Moisture (target ≤ {SAFE_MOISTURE}%) <Tip text={`Buyers reject dried ginger above ${SAFE_MOISTURE}% moisture, and damp bags go mouldy. Cover the racks when rain is forecast and bag only at ${SAFE_MOISTURE}% or below.`} align="left" /></span><b className={safe ? '' : 'warn'}>{j.moisture.toFixed(1)}%</b></div>
          <div className="progress"><i style={{ width: `${Math.max(0, Math.min(100, ((80 - j.moisture) / (80 - SAFE_MOISTURE)) * 100))}%` }} /></div>
          <small className="muted">Quality {Math.round(j.quality)}/100{j.soiled ? ' · soil left from rinsing' : ''} · ≈{Math.round(kg)} kg if bagged now · tomorrow looks {WEATHER_INFO[s.forecast[0].weather].label.toLowerCase()}.</small>
          {!s.upgrades.solarDryer && <button className="action wide" onClick={() => s.cover(j.id)}><strong>{j.covered ? 'Uncover racks' : 'Cover with tarpaulin'}</strong><small>{j.covered ? 'Resume drying' : 'Protect from rain; pauses drying'}</small></button>}
          {!safe && <div className="alert">Still too damp to store safely. Bagging now risks mould and rejection.</div>}
          <PackButtons kg={kg} verb={safe ? 'QC & bag' : 'Bag anyway'} quiet={!safe} onPick={p => s.bag(j.id, p)} />
        </div>
      );
    })}

    <h4>Dried ginger</h4>
    {!dried.length && <p className="muted">No dried ginger yet.</p>}
    {dried.map(b => (
      <div key={b.id} className="batch">
        <div className="batch-head"><b>Batch #{b.id} · {Math.round(b.kg).toLocaleString()} kg</b>{gradeChip(b)}</div>
        <small className="muted">Moisture {b.moisture.toFixed(1)}% · quality {Math.round(b.quality)}/100 · {b.packaging ? PACKAGING[b.packaging].label.toLowerCase() : 'loose'}{isExportReady(b) ? <> · ✈ export-ready <span className="brand-tag"><Glyph e="★" /> {s.profile.exportBrand}</span></> : ''} <button className="link" onClick={() => s.inspectBatch(b.id)}>Inspect</button></small>
        {s.upgrades.mill && !isReservedNow(s, b) ? <>
          {b.moisture > GRIND_MAX_MOISTURE && <div className="alert">Above {GRIND_MAX_MOISTURE}% moisture: powder will cake in the mill.</div>}
          <div className="action-grid">
            {(Object.keys(PACKAGING) as Packaging[]).map(p => (
              <button key={p} className="action" onClick={() => s.grind(b.id, p)}><strong><Glyph e="⚙" /> Mill to powder ({PACKAGING[p].label.toLowerCase()})</strong><small>≈{Math.round(b.kg * GRIND_YIELD)} kg · {money(grindCost(s, b, p))}</small></button>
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
        <small className="muted">Moisture {b.moisture.toFixed(1)}% · {b.packaging ? PACKAGING[b.packaging].label.toLowerCase() : ''}{isExportReady(b) ? <> · ✈ export-ready <span className="brand-tag"><Glyph e="★" /> {s.profile.exportBrand}</span></> : ''} <button className="link" onClick={() => s.inspectBatch(b.id)}>Inspect</button></small>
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

const PACKS = [1, 5, 10, 25];

/** Every pack size is its own button with its price, so stocking up is one tap. */
function InputSuppliesShop() {
  const s = useGameStore(), trend = getInputPriceTrend(s);
  return <>
    <p className={trend === 'rising' ? 'warn' : 'muted'}>{trend === 'rising' ? 'Prices are climbing with the planting season.' : trend === 'falling' ? 'Prices are falling: a good time to stock up.' : 'Prices are steady.'} Stock is used by itself when you plant or feed a bed.</p>
    <div className="rows">
      {SHOP_ITEMS.map(item => {
        const plan1 = previewPurchase(s, item.id, 1), have = s.stock?.[item.id] ?? 0;
        return (
          <div key={item.id} className="row supply">
            <Glyph e={item.icon} size={20} tile />
            <div><b>{item.label}</b><small>{item.blurb.replaceAll(' · ', ', ')}. {money(getInputUnitPrice(s, item.id))} each.</small><small className={have ? 'good' : ''}>{have ? `${have} in stock` : 'None in stock'}</small></div>
            {plan1.locked ? <span className="muted">{plan1.locked}</span> : <div className="packs">{PACKS.map(n => { const p = previewPurchase(s, item.id, n); return <button key={n} className="buy" disabled={!p.fits || !p.canAfford} title={!p.fits ? 'No room in the warehouse' : !p.canAfford ? 'Not enough cash' : undefined} onClick={() => s.buyInput(item.id, n)} aria-label={`Buy ${n} ${item.label}`}>{n}<small>{money(p.totalCost)}</small></button>; })}</div>}
          </div>
        );
      })}
    </div>
  </>;
}
