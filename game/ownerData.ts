// The farmer as a person: their own money, the people who put money into the farm, work outside it and life at home.
// Data and small look-ups only, so the rest of the simulation can use them. The rules are in owner.ts.
import type { GameState, InvestorId, JobId, LivingId, OwnerState, OwnThingId, TreatId } from './types';

export const initialOwner = (): OwnerState => ({
  purse: 15_000, pay: 0, sharePct: 0, lastShareDay: 1, shared: 0, capital: 0, received: 0,
  investors: [], job: null, jobSince: 0, things: [], living: 'simple', mood: 50, lastTreatDay: 0,
});

/** What the taxman keeps of anything the farm pays you. */
export const OWNER_TAX = 0.1;
export const PAY_CHOICES = [0, 5_000, 15_000, 40_000, 100_000];
export const SHARE_CHOICES = [0, 0.25, 0.5, 0.75];
export const SHARE_NIGHTS = 14;
/** The farmer always keeps control: this much of the farm is the most that can be sold. */
export const MAX_SOLD = 49;

export type InvestorPerk = 'supplies' | 'market' | 'export' | 'haulage' | 'patient';
export interface InvestorProfile {
  id: InvestorId; name: string; role: string; home: string; bio: string; hello: string;
  /** Percent of the farm they would like, and the most they will pay. */
  stake: number; most: number;
  /** What they pay compared with what the farm is worth. */
  offer: number;
  /** Nights they will wait for a share of the profit before they lose heart. */
  patience: number;
  minLevel: number; perk: InvestorPerk; perkText: string;
  look: { variant: string; tone: number; hat?: 'hijab' | 'fila' | 'brimTan' | 'scarf' | 'cap'; hatColor?: string };
}
export const INVESTORS: InvestorProfile[] = [
  { id: 'danjuma', name: 'Alhaji Garba Danjuma', role: 'Grain and seed merchant', home: 'Kaduna', stake: 10, most: 3_000_000, offer: 0.95, patience: 28, minLevel: 2, perk: 'supplies', perkText: 'Seed, fertilizer and compost cost you 8% less.', bio: 'Started with one table in Kawo market. He counts every bag twice.', hello: 'Allah ya sa albarka. Now show me your books, not only your beds.', look: { variant: 'male-f', tone: 3, hat: 'fila', hatColor: '#1f6b4a' } },
  { id: 'nkechi', name: 'Nkechi Umeh', role: 'Nurse, investing from abroad', home: 'Manchester and Enugu', stake: 8, most: 2_500_000, offer: 1.1, patience: 45, minLevel: 3, perk: 'patient', perkText: 'Pays 10% over the odds and waits six weeks for her share.', bio: 'Twelve years of night shifts, saving for something that grows at home.', hello: 'Send me photos of the first harvest. That is all I ask.', look: { variant: 'female-b', tone: 2 } },
  { id: 'effiong', name: 'Chief Effiong Bassey', role: 'Hotel owner', home: 'Calabar', stake: 12, most: 12_000_000, offer: 1, patience: 28, minLevel: 6, perk: 'market', perkText: 'Speaks up for you: market buyers pay 4% more.', bio: 'Three hotels and a voice that fills all of them.', hello: 'Mesiere! Your ginger will be on every table I own.', look: { variant: 'male-b', tone: 1, hat: 'brimTan' } },
  { id: 'priya', name: 'Priya Nair', role: 'Spice importer', home: 'Kochi, India', stake: 15, most: 30_000_000, offer: 1.05, patience: 30, minLevel: 9, perk: 'export', perkText: 'Opens doors overseas: new export orders pay 4% more.', bio: 'Third generation in spices. Can name a ginger’s valley by its smell.', hello: 'My grandmother bought Nigerian ginger. It is time we owned some.', look: { variant: 'female-f', tone: 4 } },
  { id: 'aicha', name: 'Aïcha Traoré', role: 'Runs a farming fund', home: 'Dakar, Senegal', stake: 15, most: 80_000_000, offer: 1, patience: 35, minLevel: 12, perk: 'haulage', perkText: 'Her fund’s lorries carry your orders for 15% less.', bio: 'Backs forty farms from Dakar to Douala and visits every one.', hello: 'Good soil, good people. We can build something here.', look: { variant: 'female-d', tone: 3, hat: 'scarf', hatColor: '#c4553a' } },
];

export interface Job { id: JobId; label: string; icon: string; pay: number; energy: number; minLevel: number; blurb: string; needs?: 'okada'; reputation?: boolean }
/** One job at a time. It pays you, not the farm, and takes some of each day's energy. */
export const JOBS: Job[] = [
  { id: 'classes', label: 'Evening classes', icon: '🏫', pay: 4_500, energy: 10, minLevel: 1, blurb: 'Teach reading and sums at the village school after sunset.' },
  { id: 'rides', label: 'Okada rides', icon: '🏍️', pay: 9_000, energy: 18, minLevel: 1, needs: 'okada', blurb: 'Carry passengers between Kafanchan and the villages.' },
  { id: 'radio', label: 'Farm hour on the radio', icon: '🎙️', pay: 14_000, energy: 12, minLevel: 5, reputation: true, blurb: 'Answer farmers’ calls on Kafanchan FM. People get to know your name: +1 reputation a week.' },
  { id: 'adviser', label: 'Adviser to the state', icon: '🏛️', pay: 28_000, energy: 20, minLevel: 10, blurb: 'Help the ministry in Kaduna spend its farming budget well.' },
  { id: 'lecturer', label: 'Guest lecturer', icon: '🎓', pay: 45_000, energy: 24, minLevel: 15, blurb: 'Two days a week with the farming students in Zaria.' },
  { id: 'board', label: 'Seat on an export board', icon: '🤝', pay: 85_000, energy: 28, minLevel: 22, blurb: 'Fly to Abuja, sit through the meetings, speak for growers.' },
];

export interface OwnThing { id: OwnThingId; label: string; icon: string; cost: number; income: number; minLevel: number; blurb: string; /** Chance each night that it needs mending instead of earning, and the bill. */ trouble?: { chance: number; bill: number; text: string } }
/** Bought with your own money, in your own name. The farm's creditors and investors have no claim on them. */
export const OWN_THINGS: OwnThing[] = [
  { id: 'pos', label: 'Mobile money stand', icon: '📱', cost: 200_000, income: 3_800, minLevel: 1, blurb: 'Withdrawals and airtime outside the Kafanchan bus park.' },
  { id: 'keke', label: 'Keke with a driver', icon: '🛺', cost: 1_100_000, income: 19_000, minLevel: 4, blurb: 'Your driver brings the day’s money each evening.', trouble: { chance: 0.07, bill: 24_000, text: 'The keke is at the mechanic' } },
  { id: 'shop', label: 'Fabric shop', icon: '👗', cost: 2_600_000, income: 38_000, minLevel: 8, blurb: 'Ankara and lace on Kafanchan high street, run by your cousin Rifkatu.' },
  { id: 'flats', label: 'Two flats to let', icon: '🏢', cost: 7_000_000, income: 88_000, minLevel: 13, blurb: 'Quiet tenants in Kaduna who pay on time.' },
  { id: 'minibus', label: 'Long-distance minibus', icon: '🚌', cost: 14_000_000, income: 205_000, minLevel: 18, blurb: 'Kafanchan to Abuja and back, six days a week.', trouble: { chance: 0.06, bill: 190_000, text: 'The minibus needs a new part' } },
];

export interface Living { id: LivingId; label: string; cost: number; mood: number; blurb: string }
export const LIVINGS: Living[] = [
  { id: 'simple', label: 'Simple', cost: 0, mood: 45, blurb: 'You eat from the farm and mend what breaks.' },
  { id: 'comfortable', label: 'Comfortable', cost: 4_000, mood: 65, blurb: 'Meat in the pot, light at night, data on the phone.' },
  { id: 'well', label: 'Very well', cost: 16_000, mood: 88, blurb: 'Good schools, a cook on Sundays, and a car for Mama.' },
];

export interface Treat { id: TreatId; label: string; icon: string; cost: number; mood: number; blurb: string }
export const TREATS: Treat[] = [
  { id: 'jollof', label: 'Sunday jollof for everyone', icon: '🍲', cost: 12_000, mood: 10, blurb: 'One pot, eleven cousins, no leftovers.' },
  { id: 'wrapper', label: 'New wrapper for Mama', icon: '🎁', cost: 45_000, mood: 17, blurb: 'She will say it is too much and wear it on Friday.' },
  { id: 'fees', label: 'Ene’s school fees', icon: '🎓', cost: 180_000, mood: 28, blurb: 'Your little sister wants to be an engineer.' },
  { id: 'trip', label: 'A weekend at Yankari', icon: '🐆', cost: 380_000, mood: 42, blurb: 'Warm springs, elephants, and nobody asks about ginger.' },
];
/** Nights between family treats: life is not a shop. */
export const TREAT_NIGHTS = 3;

export const investorById = (id: string) => INVESTORS.find(i => i.id === id);
export const jobById = (id: string | null) => JOBS.find(j => j.id === id);
export const ownThing = (id: string) => OWN_THINGS.find(t => t.id === id);
export const livingOf = (s: Pick<GameState, 'owner'>) => LIVINGS.find(l => l.id === s.owner?.living) ?? LIVINGS[0];

type HasOwner = { owner?: OwnerState };
/** An investor helps for as long as they feel looked after. */
export const investorPerk = (s: HasOwner, perk: InvestorPerk) => !!s.owner?.investors.some(i => !i.waiting && investorById(i.id)?.perk === perk);
export const soldPct = (s: HasOwner) => Math.round((s.owner?.investors ?? []).reduce((t, i) => t + i.stake, 0) * 10) / 10;
export const ownerPay = (s: HasOwner) => s.owner?.pay ?? 0;
export const moodEnergy = (mood: number) => (mood >= 75 ? 10 : mood >= 58 ? 5 : mood < 30 ? -8 : 0);
export const moodWord = (mood: number) => (mood >= 75 ? 'Happy' : mood >= 58 ? 'Content' : mood >= 30 ? 'Getting by' : 'Strained');
/** What life outside the farm adds to, or takes from, each morning's energy. */
export const ownerEnergy = (s: HasOwner) => (s.owner ? moodEnergy(s.owner.mood) - (jobById(s.owner.job)?.energy ?? 0) : 0);
/** What reaches your own pocket on an ordinary night. */
export const ownIncome = (s: HasOwner) => (jobById(s.owner?.job ?? null)?.pay ?? 0) + (s.owner?.things ?? []).reduce((t, id) => t + (ownThing(id)?.income ?? 0), 0);
