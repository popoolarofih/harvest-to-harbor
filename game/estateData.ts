// Things to spend money on beyond the ginger itself. Data only, so state.ts can use it without an import cycle.
import type { EstateState } from './types';

export type EstateId =
  | 'okada' | 'garden' | 'lights' | 'villa' | 'fountain' | 'statue'
  | 'hens' | 'bees' | 'goats' | 'fishpond' | 'cattle'
  | 'stall' | 'kitchen' | 'guesthouse'
  | 'villageWell' | 'school' | 'clinic' | 'pavedRoad'
  | 'teaFactory' | 'fuelStation' | 'plaza' | 'hotel' | 'university' | 'stadium';
export type EstateGroup = 'comfort' | 'livestock' | 'business' | 'community' | 'ventures';

export interface EstateItem {
  id: EstateId; group: EstateGroup; label: string; icon: string; cost: number; minLevel: number; blurb: string;
  /** ₦ earned every night, after feed and staff. */
  income?: number;
  /** Extra energy every morning. */
  energy?: number;
  /** Reputation when built. Every later level adds half as much again. */
  reputation?: number;
  requires?: EstateId;
  /** What owning it does for the farm, beyond money. The rule itself lives where it applies: search for estatePerk. */
  perk?: string;
}

export const ESTATE_GROUPS: Record<EstateGroup, { label: string; blurb: string }> = {
  comfort: { label: 'Home & comfort', blurb: 'Live better, rest better, get around faster.' },
  livestock: { label: 'Livestock', blurb: 'Animals that pay every night and help your fields.' },
  business: { label: 'Side businesses', blurb: 'Roadside ventures at Kafanchan Junction. They earn every night, and each one makes the farm itself better.' },
  community: { label: 'Community projects', blurb: 'Give back to the village. Your name opens doors.' },
  ventures: { label: 'Big ventures', blurb: 'For farmers with serious money. Each one goes up on the west side of the highway, south of the village.' },
};

export const ESTATE_ITEMS: EstateItem[] = [
  { id: 'okada', group: 'comfort', label: 'Your own okada', icon: '🏍️', cost: 180_000, minLevel: 1, blurb: 'Press F, or use the ⋯ button, to ride: more than twice your running speed.' },
  { id: 'garden', group: 'comfort', label: 'Flower garden', icon: '🌺', cost: 60_000, minLevel: 1, energy: 3, blurb: 'Hibiscus beds around the farmhouse. Good for the soul: +3 energy a day.' },
  { id: 'lights', group: 'comfort', label: 'Solar compound lights', icon: '💡', cost: 140_000, minLevel: 3, energy: 4, blurb: 'Lamp posts that glow from dusk. Safer evenings: +4 energy a day.' },
  { id: 'villa', group: 'comfort', label: 'Family villa', icon: '🏡', cost: 2_200_000, minLevel: 8, energy: 20, reputation: 4, blurb: 'A proper two-storey home on the homestead. +20 energy a day.' },
  { id: 'fountain', group: 'comfort', label: 'Courtyard fountain', icon: '⛲', cost: 650_000, minLevel: 10, energy: 5, reputation: 2, requires: 'villa', blurb: 'Buyers remember a farm with a fountain. +5 energy a day.' },
  { id: 'statue', group: 'comfort', label: 'Golden ginger monument', icon: '🏆', cost: 10_000_000, minLevel: 25, reputation: 25, requires: 'villa', blurb: 'A golden rhizome at the junction. Entirely unnecessary. Everyone will talk about it.' },

  { id: 'hens', group: 'livestock', label: 'Layer hen house', icon: '🐔', cost: 90_000, minLevel: 1, income: 2_200, blurb: 'Fresh eggs for the junction traders.', perk: 'Droppings make a free bag of fertilizer every other day.' },
  { id: 'bees', group: 'livestock', label: 'Beehives', icon: '🐝', cost: 70_000, minLevel: 2, income: 1_600, blurb: 'Six hives of wild-flower honey.', perk: 'Bees work the soya flowers: +20% soybean harvest.' },
  { id: 'goats', group: 'livestock', label: 'Goat herd', icon: '🐐', cost: 220_000, minLevel: 4, income: 5_000, blurb: 'Hardy red Sokoto goats. They will eat the fence.', perk: 'They clear the weeds pests hide in: 40% fewer pest attacks.' },
  { id: 'fishpond', group: 'livestock', label: 'Catfish pond', icon: '🐟', cost: 420_000, minLevel: 7, income: 9_500, blurb: 'Point-and-kill catfish for the restaurants.', perk: 'Pond water tops up your tank: +300 L every morning.' },
  { id: 'cattle', group: 'livestock', label: 'White Fulani cattle', icon: '🐄', cost: 1_400_000, minLevel: 12, income: 29_000, blurb: 'Long-horned dairy cattle with their own herder.', perk: 'Manure becomes a free bag of compost every day.' },

  { id: 'stall', group: 'business', label: 'Roadside ginger stall', icon: '🛖', cost: 260_000, minLevel: 3, income: 6_000, blurb: 'Ginger tea and dried slices for travellers.', perk: 'Sells up to 15 kg of your spare dried ginger a night, 30% above market price.' },
  { id: 'kitchen', group: 'business', label: 'Mama Put kitchen', icon: '🍲', cost: 750_000, minLevel: 9, income: 16_500, blurb: 'Jollof, egusi and cold zobo for lorry drivers.', perk: 'Feeds your workers: field and factory crews do 20% more a day.' },
  { id: 'guesthouse', group: 'business', label: 'Harbor Guest House', icon: '🏨', cost: 3_200_000, minLevel: 15, income: 66_000, reputation: 5, blurb: 'Rooms for buyers, hikers and adventurers.', perk: 'Buyers stay over: contract offers come nearly twice as often and pay 5% more.' },

  { id: 'villageWell', group: 'community', label: 'Village borehole', icon: '🚰', cost: 350_000, minLevel: 3, reputation: 6, blurb: 'Clean water at the junction for 200 families.', perk: 'Neighbours lend a hand: day labourers cost ₦1,000 a bed, not ₦1,500.' },
  { id: 'pavedRoad', group: 'community', label: 'Tar the farm road', icon: '🛣️', cost: 1_800_000, minLevel: 9, reputation: 8, blurb: 'Asphalt from the farm to the highway. Trucks break down far less, for good.', perk: 'Truck breakdowns drop by 60%.' },
  { id: 'school', group: 'community', label: 'Primary school block', icon: '🏫', cost: 2_600_000, minLevel: 12, reputation: 14, blurb: 'Three classrooms with your farm name over the door.', perk: 'Night classes for your staff: they gain experience 50% faster.' },
  { id: 'clinic', group: 'community', label: 'Health clinic', icon: '🏥', cost: 4_500_000, minLevel: 18, reputation: 20, energy: 8, blurb: 'A nurse, a solar fridge, a maternity ward. A healthy crew: +8 energy a day.', perk: 'Healthy crews: worker shortages are three times rarer.' },

  { id: 'teaFactory', group: 'ventures', label: 'Ginger tea factory', icon: '🍵', cost: 12_000_000, minLevel: 18, income: 170_000, blurb: 'Your own brand of tea bags, on shelves from Jos to Lagos.', perk: 'Buys up to 60 kg of your spare dried ginger a night, 40% above market price.' },
  { id: 'fuelStation', group: 'ventures', label: 'Filling station', icon: '⛽', cost: 20_000_000, minLevel: 20, income: 290_000, blurb: 'Four pumps on the highway. The queue never quite ends.', perk: 'Diesel for the farm costs 30% less.' },
  { id: 'plaza', group: 'ventures', label: 'Shopping plaza', icon: '🛍️', cost: 35_000_000, minLevel: 22, income: 500_000, reputation: 8, blurb: 'Rent from tailors, phone shops and a very busy suya spot.', perk: 'Everything your crews need is close by: they do 10% more a day.' },
  { id: 'hotel', group: 'ventures', label: 'Harbor Grand Hotel', icon: '🏨', cost: 60_000_000, minLevel: 24, income: 850_000, reputation: 12, blurb: 'Conference hall, rooftop view, power that stays on.', perk: 'Foreign buyers feel at home: new contracts pay 5% more.' },
  { id: 'university', group: 'ventures', label: 'College of Agriculture', icon: '🎓', cost: 90_000_000, minLevel: 26, income: 700_000, reputation: 40, energy: 10, blurb: 'Lecture halls and trial plots for a thousand students.', perk: 'Lecturers train your staff: they gain experience 50% faster.' },
  { id: 'stadium', group: 'ventures', label: 'Town stadium', icon: '🏟️', cost: 140_000_000, minLevel: 28, income: 1_900_000, reputation: 50, blurb: 'Home of Kafanchan United. Every seat is louder than the last.', perk: 'Match crowds: your roadside stall sells three times as much.' },
];
export const estateItem = (id: EstateId) => ESTATE_ITEMS.find(i => i.id === id)!;
/** 0 before it is bought, 1 when it is, and one more for every improvement after. There is no last level. */
export const estateLevel = (e: EstateState, id: string) => (e.owned.includes(id) ? 1 + (e.levels?.[id] ?? 0) : 0);
/** Nightly income of one thing at a level: each level earns as much as the first. */
export const incomeAt = (i: EstateItem, level: number) => (i.income ?? 0) * level;
/** Later comforts add half of what the first did. */
export const energyAt = (i: EstateItem, level: number) => (i.energy && level > 0 ? i.energy + Math.ceil(i.energy / 2) * (level - 1) : 0);
export const estateIncome = (e: EstateState) => ESTATE_ITEMS.reduce((t, i) => t + incomeAt(i, estateLevel(e, i.id)), 0);
export const estateEnergy = (e: EstateState) => ESTATE_ITEMS.reduce((t, i) => t + energyAt(i, estateLevel(e, i.id)), 0);
/** How much faster the okada goes: every tune-up helps, and it never quite reaches 40%. */
export const rideTune = (level: number) => 1 + 0.4 * (1 - 0.88 ** Math.max(0, level - 1));
export const estatePerk = (s: { estate: { owned: readonly string[] } }, id: EstateId) => s.estate.owned.includes(id);
