'use client';
import { Bus, Droplets, Factory, Home, Mountain, Package, Ship, Sprout, Tag, TreeDeciduous, Truck, Trees, User, Users, X, type LucideIcon } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Vector3 } from 'three';
import { compoundSite, money, planHarvest, plural } from '../../game/simulation';
import { useGameStore, type Panel } from '../../stores/gameStore';
import { currentSouth, routeTo, travelSeconds } from '../world/ground';
import { mapFrame, plotPosition } from '../world/layout';
import { mapPins, peopleNear, pinElements, type MapPin, type PinIcon, type PinKind } from '../world/mapPins';
import { pathLength } from '../world/path';
import { player, setCameraMode, view, walkTo } from '../world/playerState';

const ICONS: Record<PinIcon, LucideIcon> = { field: Sprout, house: Home, warehouse: Package, shed: Factory, water: Droplets, truck: Truck, bus: Bus, tree: TreeDeciduous, falls: Mountain, ship: Ship, estate: Trees, person: User };
const FILTERS: { id: PinKind | 'all'; label: string }[] = [{ id: 'all', label: 'Everything' }, { id: 'field', label: 'Fields' }, { id: 'place', label: 'Places' }, { id: 'person', label: 'People' }, { id: 'estate', label: 'Estate' }];
const PANEL_NAMES: Partial<Record<Panel, string>> = { business: 'Open business', storage: 'Open storage', trade: 'Open trade', estate: 'Open estate' };

/** Swoops up over the world. A wide screen shows all of it; a tall one starts over the player. */
export function openMap() {
  const s = useGameStore.getState();
  s.closeOverlays();
  const [x, z] = mapFrame(s.place === 'port' ? 'port' : s.site ? 'farm' : 'world', currentSouth());
  if (window.innerWidth > window.innerHeight) view.mapFocus.set(x, 0, z); else view.mapFocus.copy(player.pos);
  setCameraMode('map');
}

/** The whole world from above: pins for every field, place and person, and a sheet to go there from. */
export default function MapOverview() {
  const s = useGameStore();
  const [filter, setFilter] = useState<PinKind | 'all'>('all');
  const [names, setNames] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const pins = mapPins(s), shown = pins.filter(p => filter === 'all' || p.kind === filter);
  const pin = pins.find(p => p.id === open) ?? null;
  const kinds = new Set(pins.map(p => p.kind)), filters = FILTERS.filter(f => f.id === 'all' || kinds.has(f.id));
  /** Another farm is another map: start over its middle. */
  const travel = (go: () => void) => { setOpen(null); go(); openMap(); };
  return (
    <div className={`map-ui ${names ? '' : 'no-names'}`}>
      <div className="map-pins">
        {shown.map((p, i) => <Pin key={p.id} pin={p} order={i + 1} on={p.id === open} onOpen={() => setOpen(p.id === open ? null : p.id)} />)}
        <div className="pin you" ref={el => place('you', el, [0, 0, 0], 0)}><span className="pin-dot" /><span className="pin-name">You</span></div>
      </div>
      <div className="map-bar">
        {(s.compounds.length > 0 || s.place === 'port') && (
          <div className="chips" role="group" aria-label="Travel between your farms">
            <button className={s.place === 'farm' && !s.site ? 'on' : ''} onClick={() => travel(() => (s.place === 'port' ? s.goTo('farm') : s.travel(undefined)))}><Home size={14} aria-hidden />Home</button>
            {s.compounds.map(c => <button key={c.site} className={s.site === c.site ? 'on' : ''} onClick={() => travel(() => s.travel(c.site))}>{compoundSite(c.site).place}</button>)}
          </div>
        )}
        <div className="chips" role="group" aria-label="Show on the map">
          {filters.map(f => <button key={f.id} className={filter === f.id ? 'on' : ''} aria-pressed={filter === f.id} onClick={() => { setFilter(f.id); setOpen(null); }}>{f.label}</button>)}
          <button className={names ? 'on' : ''} aria-pressed={names} onClick={() => setNames(!names)}><Tag size={14} aria-hidden />Names</button>
        </div>
      </div>
      {pin ? <PlaceSheet key={pin.id} pin={pin} near={peopleNear(pins, pin)} onOpen={setOpen} onClose={() => setOpen(null)} />
        : <p className="map-hint"><span className="hint-mouse">Drag to move · Scroll to zoom · Click a pin to go there</span><span className="hint-touch">Drag to move · Pinch to zoom · Tap a pin</span></p>}
    </div>
  );
}

function place(id: string, el: HTMLElement | null, pos: [number, number, number], order: number) {
  if (!el) return;
  pinElements.set(id, { el, pos, order, width: el.querySelector<HTMLElement>('.pin-name')?.scrollWidth ?? 0 });
  return () => { if (pinElements.get(id)?.el === el) pinElements.delete(id); };
}

function Pin({ pin, order, on, onOpen }: { pin: MapPin; order: number; on: boolean; onOpen: () => void }) {
  const Icon = ICONS[pin.icon], ready = pin.ready?.length ?? 0;
  return (
    <button ref={el => place(pin.id, el, pin.pos, on ? 0 : order)} className={`pin ${pin.kind} ${on ? 'on' : ''} ${pin.mission ? 'mission-pin' : ''}`} onClick={onOpen} aria-label={ready ? `${pin.label}, ${ready} ready` : pin.label} aria-pressed={on}>
      <span className="pin-dot"><Icon size={16} aria-hidden />{ready > 0 && <i>{ready}</i>}</span>
      <span className="pin-name">{pin.label}</span>
    </button>
  );
}

function PlaceSheet({ pin, near, onOpen, onClose }: { pin: MapPin; near: MapPin[]; onOpen: (id: string) => void; onClose: () => void }) {
  const s = useGameStore();
  const Icon = ICONS[pin.icon], canRide = s.estate.owned.includes('okada') && s.place === 'farm';
  const goal = useRef(new Vector3(...pin.pos));
  // A field is a big place: head for the bed that needs someone.
  const bed = pin.target?.kind === 'plot' ? s.plots[pin.target.id] : null;
  const steps = useMemo(() => {
    const [x, , z] = bed ? plotPosition(bed.x, bed.z) : pin.pos;
    goal.current.set(x, 0, z);
    return pathLength([player.pos.x, player.pos.z], routeTo(x, z));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin.id]);
  const go = (ride: boolean) => {
    setCameraMode('follow');
    if (ride !== s.riding) s.toggleRide();
    walkTo(goal.current, pin.target ?? null);
  };
  const plan = pin.ready?.length ? planHarvest(s, pin.ready) : null;
  return (
    <section className="place-sheet" aria-label={pin.label}>
      <header>
        <span className={`pin-dot ${pin.kind}`}><Icon size={18} aria-hidden /></span>
        <div><h3>{pin.label}</h3><small>{pin.sub}</small></div>
        <button className="round-btn" onClick={onClose} aria-label="Close place"><X size={18} aria-hidden /></button>
      </header>
      <p>{pin.person ? `“${pin.text}”` : pin.text}</p>
      {near.length > 0 && <div className="here"><Users size={14} aria-hidden />{near.map(p => <button key={p.id} onClick={() => onOpen(p.id)}>{p.label}</button>)}</div>}
      <div className="place-actions">
        <button className="btn primary" onClick={() => go(false)}>Walk there<small>{travelSeconds(steps, false)} s</small></button>
        {canRide && <button className="btn" onClick={() => go(true)}>Ride there<small>{travelSeconds(steps, true)} s</small></button>}
        {plan && <button className="btn" onClick={() => s.sendCrew(plan.ids)} disabled={s.cash < plan.cost}>Send workers to harvest<small>{plan.cost ? money(plan.cost) : plural(plan.ids.length, 'bed')}</small></button>}
        {pin.id === 'bus' && <button className="btn" onClick={() => { onClose(); s.goTo('port'); openMap(); }}>Bus to Lagos port</button>}
        {pin.id === 'portBus' && <button className="btn" onClick={() => { onClose(); s.goTo('farm'); openMap(); }}>Bus home</button>}
        {pin.panel && <button className="btn" onClick={() => s.openPanel(pin.panel!)}>{PANEL_NAMES[pin.panel]}</button>}
      </div>
    </section>
  );
}
