import { PEOPLE, compoundSite, currentMission, estateItem, listSome, person, plotName, plotsAt, sagaPerson, plural, type EstateId, type PersonId, type Plot } from '../../game/simulation';
import type { Panel, Store, Target } from '../../stores/gameStore';
import { BAOBAB, ESTATE_SPOTS, FAR_BLOCK, FAR_ROW, RIVAL_SPOT, STATIONS, WATERFALL, personPlace, personSpot, plotPosition } from './layout';

export type PinKind = 'field' | 'place' | 'person' | 'estate';
export type PinIcon = 'field' | 'house' | 'warehouse' | 'shed' | 'water' | 'truck' | 'bus' | 'tree' | 'falls' | 'ship' | 'estate' | 'person';
export interface MapPin {
  id: string;
  kind: PinKind;
  icon: PinIcon;
  label: string;
  /** One line under the name on the sheet. */
  sub: string;
  text: string;
  pos: [number, number, number];
  /** Used on arrival, exactly as if the player had walked up and pressed E. */
  target?: Target;
  /** A section this place stands for, open to look at from anywhere. */
  panel?: Panel;
  /** Beds here that can be lifted now. */
  ready?: number[];
  person?: PersonId;
  mission?: boolean;
}


const field = (id: string, label: string, beds: Plot[]): MapPin[] => {
  if (!beds.length) return [];
  const spots = beds.map(p => plotPosition(p.x, p.z)), mid = (i: 0 | 2) => (Math.min(...spots.map(p => p[i])) + Math.max(...spots.map(p => p[i]))) / 2;
  const count = (status: Plot['status']) => beds.filter(p => p.status === status).length;
  const ready = beds.filter(p => p.status === 'ready'), sick = beds.filter(p => p.issue?.detected);
  // Walk to whichever bed needs someone most.
  const next = ready[0] ?? sick[0] ?? beds.find(p => p.status === 'empty' || p.status === 'prepared') ?? beds[0];
  return [{
    id, kind: 'field', icon: 'field', label, pos: [mid(0), 0, mid(2)], target: { kind: 'plot', id: next.id }, ready: ready.map(p => p.id),
    sub: `${plural(beds.length, 'bed')} · ${count('growing')} growing · ${ready.length} ready`,
    text: ready.length ? `${listSome(ready.map(plotName))} can be harvested now.` : sick.length ? `${listSome(sick.map(plotName))} need treatment.` : count('empty') ? `${plural(count('empty'), 'empty bed')} to prepare and plant.` : 'Everything here is growing. Nothing needs you yet.',
  }];
};

/** The land past the south road, one pin for every eight rows so a long farm stays easy to read. */
function farFields(beds: Plot[]): MapPin[] {
  const strips = new Map<number, Plot[]>();
  for (const p of beds) if (p.z >= FAR_ROW) { const n = Math.floor((p.z - FAR_ROW) / (2 * FAR_BLOCK)) + 1; strips.set(n, [...(strips.get(n) ?? []), p]); }
  return [...strips].flatMap(([n, own]) => field(`far-field-${n}`, `Far field ${n}`, own));
}

const station = (id: keyof typeof STATIONS, icon: PinIcon, label: string, sub: string, text: string, panel?: Panel): MapPin => ({ id, kind: 'place', icon, label, sub, text, panel, pos: STATIONS[id].pos, target: { kind: 'station', id } });

/** Everything worth finding in the 3D scene the player is in, most important first (labels give way in this order). */
export function mapPins(s: Store): MapPin[] {
  const beds = plotsAt(s.plots, s.site);
  if (s.site) return [...field('field', compoundSite(s.site).name, beds.filter(p => p.z < FAR_ROW)), ...farFields(beds)];
  const mission = currentMission(s)?.npc ?? sagaPerson(s);
  const people = PEOPLE.filter(id => personPlace(id) === s.place).map((id): MapPin => {
    const p = person(id);
    return { id, kind: 'person', icon: 'person', label: p.name, sub: p.role, text: p.greeting, pos: personSpot(id).pos, target: { kind: 'npc', id }, person: id, mission: mission === id };
  }).sort((a, b) => Number(b.mission) - Number(a.mission));
  if (s.place === 'port') return [
    station('portOffice', 'ship', 'Shipping office', 'Apapa Port', 'Contracts, customs papers and every shipment at sea.', 'trade'),
    station('portBus', 'bus', 'Bus home', 'Apapa Port', 'The bus back to Kafanchan Junction leaves from here.'),
    ...people,
  ];
  return [
    ...field('home-field', 'Home field', beds.filter(p => p.z < 4)),
    ...field('south-field', 'South Field', beds.filter(p => p.z >= 4 && p.z < FAR_ROW)),
    ...farFields(beds),
    ...people.filter(p => p.mission),
    station('home', 'house', 'Family home', 'Across the east road', 'Your own money, work outside the farm, and Mama’s cooking.', 'life'),
    station('office', 'house', 'Farmhouse & office', 'Your farm', 'Staff, equipment, loans and new land.', 'business'),
    station('warehouse', 'warehouse', 'Warehouse', 'Your farm', 'Everything you have harvested, dried and bagged.', 'storage'),
    station('shed', 'shed', 'Processing shed', 'Your farm', 'Wash, slice and dry ginger; mill, press and distil.', 'storage'),
    station('tank', 'water', 'Water tank', `${s.water.toLocaleString()} L stored`, 'The tank and borehole that water every bed.'),
    station('truck', 'truck', 'Farm truck', 'Your farm', 'Load up for buyers in Kafanchan, Kaduna and beyond.', 'trade'),
    station('bus', 'bus', 'Kafanchan Junction', 'Bus to Lagos port', 'Traders, okadas and the coach to Apapa.'),
    { id: 'falls', kind: 'place', icon: 'falls', label: 'Matsirga Falls', sub: 'Kagoro foothills', text: 'Cold water off the plateau, and a good place for a story.', pos: [WATERFALL[0] - 2, 0, WATERFALL[1] + 9.5] },
    { id: 'rival', kind: 'place', icon: 'house', label: 'Kantiok Farms', sub: 'Across the north road', text: s.village.rival.deal ? 'Bulus’s farm. The two of you are on the same side now.' : 'Bulus’s farm. He says it is the best in Kafanchan.', pos: [RIVAL_SPOT[0] - 2, 0, RIVAL_SPOT[1] + 4.6], panel: 'village' },
    { id: 'baobab', kind: 'place', icon: 'tree', label: 'The old baobab', sub: 'Kafanchan village', text: 'Older than the road. Everyone meets in its shade.', pos: [BAOBAB[0], 0, BAOBAB[1] + 2] },
    ...people.filter(p => !p.mission),
    ...s.estate.owned.filter((id): id is EstateId & keyof typeof ESTATE_SPOTS => id in ESTATE_SPOTS).map((id): MapPin => {
      const item = estateItem(id), [x, z] = ESTATE_SPOTS[id];
      return { id: `estate-${id}`, kind: 'estate', icon: 'estate', label: item.label, sub: 'Your estate', text: item.blurb, pos: [x, 0, z], panel: 'estate' };
    }),
  ];
}

/** Who is standing within a few steps of a spot. */
export const peopleNear = (pins: MapPin[], pin: MapPin, radius = 7) => pins.filter(p => p.person && p.id !== pin.id && Math.hypot(p.pos[0] - pin.pos[0], p.pos[2] - pin.pos[2]) < radius);

/** Pin buttons in the page, placed every frame by the camera (see MapProjector) instead of by React. */
export const pinElements = new Map<string, { el: HTMLElement; pos: [number, number, number]; order: number; width: number }>();
