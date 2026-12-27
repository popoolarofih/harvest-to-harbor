// What happens after the first container: the paper in the tin, a name on the packet, and a door in another country.
import { addBond, gain, pay } from './adventure';
import { person } from './people';
import { addXp, blocked, money } from './state';
import type { Caller, GameState, PersonId, SagaState } from './types';
import { bigMoney, tell } from './villageData';

interface Goal { text: string; hint: string; /** Somebody to go and talk to. */ meet?: PersonId; measure?: (s: GameState) => number; target?: (s: GameState) => number; money?: boolean; unit?: string }
export interface SagaOption { label: string | ((s: GameState) => string); note: (s: GameState) => string; blocked?: (s: GameState) => string | null; go: (s: GameState) => GameState }
export interface SagaStep {
  id: string; part: 0 | 1 | 2; title: string; who: PersonId; intro: (s: GameState) => string;
  goal?: Goal; options?: SagaOption[];
  /** What they say once it is done. */
  end: (s: GameState, pick: number) => string; prize: number;
}
export const PARTS = ['The paper in the tin', 'A name on the packet', 'Over the water'] as const;

const set = (s: GameState, p: Partial<SagaState>): GameState => ({ ...s, village: { ...s.village, saga: { ...s.village.saga, ...p } } });
const rep = (s: GameState, by: number): GameState => ({ ...s, reputation: Math.max(0, s.reputation + by) });
const picked = (s: GameState, id: string) => s.village.saga.picks[id] ?? -1;
const rival = (s: GameState, k: number): GameState => ({ ...s, village: { ...s.village, rival: { ...s.village.rival, worth: Math.round(s.village.rival.worth * k) } } });
const cost = (s: GameState, base: number) => bigMoney(s, base);
const can = (base: number) => (s: GameState) => blocked(s, { cash: cost(s, base) });
/** A shop abroad pays itself back in about forty nights. */
const openShop = (city: string, base: number) => (s: GameState): GameState => set(pay(s, cost(s, base), 0, `Opened a shop in ${city}`), { shop: { city, income: Math.round(cost(s, base) / 40 / 500) * 500 } });
const shopNote = (base: number) => (s: GameState) => `${money(cost(s, base))}. Pays about ${money(Math.round(cost(s, base) / 40 / 500) * 500)} a night`;
export const brandNames = (s: GameState) => [s.profile.farmName, 'Two Families', 'Kafanchan Fire'];

export const SAGA: SagaStep[] = [
  { id: 'tin', part: 0, title: 'Something in a tin', who: 'baba', prize: 0,
    intro: () => 'The first container has gone, so now I can tell you something. Not across a field. Come and sit with me.',
    goal: { text: 'Go and sit with Baba Musa.', hint: 'He is at the farm, by your beds.', meet: 'baba' },
    end: () => 'He opens an old Milo tin. Inside is a land paper from 1961, with two names on it: your grandfather’s, and Yakubu Kantiok’s. “They cleared this valley together. Then they stopped talking. Danladi’s father was there. Ask him.”' },
  { id: 'witness', part: 0, title: 'The witness', who: 'danladi', prize: 0,
    intro: () => 'So Musa has opened the tin. Come up to my camp. What my father saw is not for the market to hear.',
    goal: { text: 'Find Danladi at his camp.', hint: 'Out of the back gate and north, below the waterfall.', meet: 'danladi' },
    end: () => '“It was the dry year. Yakubu sold his half for two bags of guinea corn, so his children could eat. Your grandfather wrote that he could buy it back for the same two bags, any time. He never told him the paper existed. My father signed it. He was not proud.”' },
  { id: 'season', part: 0, title: 'Do not decide hungry', who: 'baba', prize: 80_000,
    intro: () => 'So half your valley was promised to Bulus’s family for two bags of corn. Do not decide anything hungry. Bring in one more good harvest first, and see what the land really gives.',
    goal: { text: 'Harvest 1,500 kg.', hint: 'Anything from your beds counts, whoever lifts it.', measure: s => s.stats.harvestedKg, target: () => 1_500, unit: 'kg' },
    end: () => 'There. That is what two bags of guinea corn turned into. Now you know what you would be keeping, and what you would be giving.' },
  { id: 'promise', part: 0, title: 'Two bags of guinea corn', who: 'baba', prize: 0,
    intro: () => 'The paper is yours now. Bulus does not know it exists. His father died thinking he had sold for good. What will you do with it?',
    options: [
      { label: 'Take Bulus the paper', note: () => '+15 reputation. His farm gains a sixth', go: s => addBond(rep(rival(s, 1.17), 15), 'bulus', 40) },
      { label: 'Tell him, and pay what it is worth', note: s => `${money(cost(s, 600_000))}. +10 reputation, and the land is yours for good`, blocked: can(600_000), go: s => addBond(rep(pay(s, cost(s, 600_000), 0, 'Settled the land with the Kantiok family'), 10), 'bulus', 25) },
      { label: 'Put it back in the tin', note: () => 'Free. Danladi knows, and Danladi talks', go: s => rep(s, -8) },
    ],
    end: (_, p) => ['Bulus read it twice, standing up. Then he sat down on his very expensive fence. In the evening two bags of guinea corn were at your gate, and he said you could go on farming his half for as long as you greet him first in the mornings.',
      'He counted the money, then pushed a little of it back. “For my father,” he said, “not for me.” He took the paper home in his hat.',
      'It was out in a week. Bulus did not shout. He took down the part of his sign that said best farm in Kafanchan, looked at it, and put it back up higher. −8 reputation.'][p] },

  { id: 'jar', part: 1, title: 'The jar from London', who: 'amaka', prize: 100_000,
    intro: () => 'My cousin sent me a jar from a shop in London. Ginger powder. The label says “product of more than one country”. That is us in there, with no name! Make me 500 kilos of powder, and we will fill our own.',
    goal: { text: 'Make 500 kg of ginger powder.', hint: 'You need a mill or a solar dryer, then choose powder in the processing shed.', measure: s => s.stats.powderKg, target: () => 500, unit: 'kg' },
    end: () => 'Five hundred kilos, fine as talc, and it bites! Now it needs something nobody ever gave Kafanchan ginger: a name.' },
  { id: 'name', part: 1, title: 'What shall we call it?', who: 'amaka', prize: 0,
    intro: () => 'The printer is waiting and he charges by the hour. What goes on the packet? You will be looking at it for a long time.',
    options: [0, 1, 2].map(i => ({ label: (s: GameState) => brandNames(s)[i], note: () => ['Your own farm, so everyone knows whose it is', 'For the two names on the paper', 'It bites, and it says so'][i], go: (s: GameState) => set(s, { brand: brandNames(s)[i] }) })),
    end: s => `“${s.village.saga.brand}.” Say it again. Yes. From now on powder in your own packet sells for 10% more.` },
  { id: 'kiosks', part: 1, title: 'Every kiosk to Kaduna', who: 'titi', prize: 150_000,
    intro: s => `I saw your ${s.village.saga.brand ?? 'packet'}. Pretty! But a packet is only paper until every kiosk from here to Kaduna has it by the till. Sell, sell, sell, and I will do the shouting.`,
    goal: { text: 'Sell your goods.', hint: 'Every sale counts: the market, bargains, orders and your own businesses.', measure: s => s.finance.revenue, target: s => bigMoney(s, 1_500_000), money: true },
    end: () => 'My sister in Zaria bought it without knowing it was yours! That is the day it stopped being a packet and became a brand.' },
  { id: 'copy', part: 1, title: 'The other packet', who: 'chinedu', prize: 0,
    intro: s => `Trouble. I bought this “${s.village.saga.brand ?? 'ginger'}” at a motor park in Onitsha. Same colours, same name, and inside it is mostly cassava flour. I know the shop that prints it.`,
    options: [
      { label: 'Take him to court', note: s => `${money(cost(s, 300_000))}. +10 reputation`, blocked: can(300_000), go: s => rep(pay(s, cost(s, 300_000), 0, 'Court case over copied packets'), 10) },
      { label: 'Put a seal on yours', note: s => `${money(cost(s, 120_000))}. +5 reputation`, blocked: can(120_000), go: s => rep(pay(s, cost(s, 120_000), 0, 'New seal for the packets'), 5) },
      { label: 'Go and offer him a job', note: () => 'Free. Nobody prints a better packet', go: s => rep(gain(s, cost(s, 60_000), 'Printing saved this season'), 2) },
    ],
    end: (_, p) => ['The judge tasted both. In court. That was the end of the case. +10 reputation.', 'A little gold ginger flower that changes colour in the sun. By Friday, children were collecting them. +5 reputation.',
      'He thought you had come to break his legs. He has already improved your colours, and he prints for you at cost.'][p] },

  { id: 'three', part: 2, title: 'One is luck, three is a business', who: 'chinedu', prize: 250_000,
    intro: () => 'One container is luck. Anybody can have luck. Send enough that the port knows your truck by its horn, and then we can talk about the thing I want to talk about.',
    goal: { text: 'Export 1,200 kg.', hint: 'Orders in dollars count once they have been dispatched.', measure: s => s.stats.exportedKg, target: () => 1_200, unit: 'kg' },
    end: () => 'At Apapa they waved us through. Waved! Captain Folake was asking about you. She has something to show you at the quay.' },
  { id: 'quay', part: 2, title: 'The photograph', who: 'folake', prize: 0,
    intro: () => 'Come down to the quay when you are next in Lagos. I sail to Tilbury and back, and last month I walked past a door you should know about.',
    goal: { text: 'Meet Captain Folake at Lagos port.', hint: 'Take the bus from Kafanchan Junction, or drive the truck down.', meet: 'folake' },
    end: () => 'It is a photograph of a shop front with the shutters down. Someone has written on the back: “To let. The Nigerians on this road ask for ginger every day.”' },
  { id: 'door', part: 2, title: 'A door of your own', who: 'folake', prize: 0,
    intro: () => 'It does not have to be that door. I know three. Take your time: a shop abroad is like a goat, it eats before it gives.',
    options: [
      { label: 'Rye Lane, London', note: shopNote(2_500_000), blocked: can(2_500_000), go: openShop('London', 2_500_000) },
      { label: 'The spice market in Dubai', note: shopNote(4_000_000), blocked: can(4_000_000), go: openShop('Dubai', 4_000_000) },
      { label: 'Balogun market, Lagos', note: shopNote(700_000), blocked: can(700_000), go: openShop('Lagos', 700_000) },
    ],
    end: s => `The keys are in your hand. ${s.village.saga.shop?.city ?? 'It'} is a long way from two hectares and a wheelbarrow. Now fill the shelves.` },
  { id: 'shelves', part: 2, title: 'Fill the shelves', who: 'folake', prize: 400_000,
    intro: s => `The shutters go up in ${s.village.saga.shop?.city ?? 'the new shop'} as soon as there is something behind them. Send another 800 kilos, and send the good stuff.`,
    goal: { text: 'Export 800 kg more.', hint: 'Any order in dollars counts once it has been dispatched.', measure: s => s.stats.exportedKg, target: () => 800, unit: 'kg' },
    end: s => `Baba Musa cut the ribbon in ${s.village.saga.shop?.city ?? 'the new shop'}, in a coat somebody lent him. ${['Bulus stood beside him and told every customer that half of it was grown on his land.', 'Bulus sent his father’s old hat, to hang behind the till.', 'There was a space beside him where somebody should have been. He did not say who.'][picked(s, 'promise')] ?? ''} On the counter, in a glass box, is a Milo tin.` },
];

export const sagaStep = (s: GameState): SagaStep | null => (s.village.saga.started ? SAGA[s.village.saga.step] ?? null : null);
export const sagaDone = (s: GameState) => s.village.saga.step >= SAGA.length;
export const callerOf = (id: PersonId): Caller => { const p = person(id); return { face: id, name: p.name, role: p.role }; };
/** Who the story is waiting for you to go and see. */
export const sagaPerson = (s: GameState): PersonId | null => sagaStep(s)?.goal?.meet ?? null;
export function sagaProgress(s: GameState): { now: number; target: number } | null {
  const g = sagaStep(s)?.goal;
  return g?.measure ? { now: Math.min(s.village.saga.goal, Math.max(0, g.measure(s) - s.village.saga.base)), target: s.village.saga.goal } : null;
}

function begin(s: GameState): GameState {
  const step = SAGA[s.village.saga.step];
  if (!step) return s;
  const next = set(s, { started: true, met: false, base: step.goal?.measure?.(s) ?? 0, goal: step.goal?.target?.(s) ?? 1 });
  // A question is asked on a card of its own; everything else starts with a word from whoever it is about.
  return step.options ? next : tell(next, { from: callerOf(step.who), title: step.title, text: step.intro(s), good: true });
}
function finish(s: GameState, pick = -1): GameState {
  const step = sagaStep(s)!, prize = step.prize ? bigMoney(s, step.prize) : 0;
  let next = set(s, { picks: { ...s.village.saga.picks, ...(pick >= 0 ? { [step.id]: pick } : {}) }, step: s.village.saga.step + 1, started: false });
  next = addXp(prize ? gain(next, prize, `Story: ${step.title}`) : next, 80);
  next = tell(next, { from: callerOf(step.who), title: step.title, text: `${step.end(next, pick)}${prize ? ` You receive ${money(prize)}.` : ''}`, good: true });
  return begin(next);
}

/** Moves the story on when what it was waiting for has happened. It begins once the campaign is over. */
export function checkSaga(s: GameState): GameState {
  if (s.missions.some(m => !m.complete) || sagaDone(s)) return s;
  if (!s.village.saga.started) return begin(s);
  const step = sagaStep(s)!, p = sagaProgress(s);
  return (step.goal?.meet && s.village.saga.met) || (p && p.now >= p.target) ? finish(s) : s;
}
/** You have walked up to somebody: if the story was about them, it goes on. */
export const sagaMeet = (s: GameState, id: PersonId): GameState => (sagaPerson(s) === id ? checkSaga(set(s, { met: true })) : s);
export function sagaChoose(s: GameState, pick: number): GameState {
  const o = sagaStep(s)?.options?.[pick];
  if (!o) return s;
  const why = o.blocked?.(s);
  return why ? { ...s, toast: why } : finish(o.go(s), pick);
}
export const tickSaga = (s: GameState): GameState => (s.village.saga.shop ? gain(s, s.village.saga.shop.income, `Your shop in ${s.village.saga.shop.city}`) : s);
