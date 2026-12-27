// Days with a real decision in them. Every few days somebody comes with a question that has no right answer, only
// a price. Some answers come back weeks later. Left alone, a question settles itself with its last option.
import { gain, pay } from './adventure';
import { buyerOf, contractProductLabel, declineContract, eligibleBatches, formatValue } from './contracts';
import { dismissWorkerById } from './economy';
import { isReservedNow } from './economy';
import type { Rng } from './rng';
import { addXp, blocked, clamp, fail, formatKg, money, plotName, tankCapacity } from './state';
import type { Caller, ChoiceFacts, GameState, LogLine, WorkerProfile } from './types';
import { BULUS, bigMoney, tell } from './villageData';

interface Answer { s: GameState; text: string; good: boolean; title?: string }
export interface ChoiceOption {
  label: string;
  /** What it costs or risks, as far as anybody could know. */
  note: (s: GameState, f: ChoiceFacts) => string;
  blocked?: (s: GameState, f: ChoiceFacts) => string | null;
  go: (s: GameState, f: ChoiceFacts, dice: Rng) => Answer;
}
export interface Dilemma {
  id: string; from: (s: GameState, f: ChoiceFacts) => Caller; title: string;
  /** The figures it is asked with, or null when it makes no sense today. */
  when: (s: GameState, dice: Rng) => ChoiceFacts | null;
  text: (s: GameState, f: ChoiceFacts) => string;
  /** The last option is what happens if nobody answers. */
  options: ChoiceOption[];
  /** False once there is nothing left to decide, like an order that has gone. */
  still?: (s: GameState, f: ChoiceFacts) => boolean;
}

const n = (f: ChoiceFacts, k = 'sum') => Number(f[k]);
const rep = (s: GameState, by: number): GameState => ({ ...s, reputation: Math.max(0, s.reputation + by) });
const afford = (k = 'sum') => (s: GameState, f: ChoiceFacts) => blocked(s, { cash: n(f, k) });
const worker = (s: GameState, f: ChoiceFacts) => s.crew.find(w => w.id === n(f, 'worker'));
const change = (s: GameState, id: number, p: Partial<WorkerProfile>): GameState => ({ ...s, crew: s.crew.map(w => (w.id === id ? { ...w, ...p, morale: clamp(p.morale ?? w.morale, 0, 100) } : w)) });
const mood = (s: GameState, by: number): GameState => ({ ...s, crew: s.crew.map(w => ({ ...w, morale: clamp(w.morale + by, 0, 100) })) });
const later = (s: GameState, id: string, days: number, facts: ChoiceFacts): GameState => ({ ...s, village: { ...s.village, later: [...s.village.later, { id, day: s.day + days, facts }] } });
const score = (s: GameState, who: 'yours' | 'theirs'): GameState => ({ ...s, village: { ...s.village, rival: { ...s.village.rival, [who]: s.village.rival[who] + 1 } } });
const crewFace = (w: WorkerProfile | undefined, f: ChoiceFacts): Caller => ({ face: String(w?.name ?? f.name), name: String(w?.name ?? f.name), role: 'Works on your farm' });
/** The world has moved on from the thing they were asking about. */
const gone = (s: GameState): Answer => ({ s, text: 'It sorted itself out before you got there.', good: true });

export const CHOICES: Dilemma[] = [
  {
    id: 'rivalBid', title: 'Bulus wants your order', from: () => BULUS,
    when: (s, dice) => {
      const open = s.village.rival.deal ? [] : s.contracts.filter(c => c.status === 'offered' && !c.campaign && c.offerExpiresDay - s.day >= 1);
      return open.length ? { contract: dice.pick(open).id, cut: dice.pick([6, 8, 10]) } : null;
    },
    still: (s, f) => s.contracts.some(c => c.id === n(f, 'contract') && c.status === 'offered'),
    text: (s, f) => { const c = s.contracts.find(x => x.id === n(f, 'contract')); return c ? `I hear ${buyerOf(c).name} offered you ${c.kg.toLocaleString()} kg of ${contractProductLabel(c)} for ${formatValue(c)}. I told them I will do it for ${f.cut}% less. What will you do about it?` : 'I have my eye on your buyers.'; },
    options: [
      {
        label: 'Match his price', note: (_, f) => `You keep the offer, at ${f.cut}% less`,
        go: (s, f) => ({ s: score({ ...s, contracts: s.contracts.map(c => (c.id === n(f, 'contract') ? { ...c, offerExpiresDay: c.offerExpiresDay + 2, pricePerKg: c.currency === 'USD' ? Math.round(c.pricePerKg * (100 - n(f, 'cut'))) / 100 : Math.round(c.pricePerKg * (1 - n(f, 'cut') / 100)) } : c)) }, 'yours'), good: true, text: 'They stay with you. Bulus says he never wanted it anyway. The offer is waiting in Trade.' }),
      },
      {
        label: 'Hold your price', note: s => (s.reputation >= 60 ? 'Your name should carry it' : s.reputation >= 25 ? 'It could go either way' : 'Few people know your name yet'),
        go: (s, f, dice) => (dice.chance(clamp(0.3 + s.reputation / 120, 0.3, 0.9))
          ? { s: score(rep(s, 2), 'yours'), good: true, text: 'They asked around and chose the better ginger at the better price: yours. The offer is waiting in Trade.' }
          : { s: score(declineContract(s, n(f, 'contract')), 'theirs'), good: false, text: 'They took the cheaper one. Bulus waved at you from the road, slowly.' }),
      },
      { label: 'Let him have it', note: () => 'The offer goes', go: (s, f) => ({ s: score(declineContract(s, n(f, 'contract')), 'theirs'), good: false, text: 'It is his now. He will be telling everyone at the junction.' }) },
    ],
  },
  {
    id: 'poach', title: 'Someone wants your worker', from: () => BULUS,
    when: (s, dice) => { if (s.village.rival.deal || !s.crew.length) return null; const w = dice.pick(s.crew); return { worker: w.id, name: w.name, wage: Math.round((w.dailyWage * 1.25) / 100) * 100 }; },
    still: (s, f) => !!worker(s, f),
    text: (_, f) => `No hard feelings, but I have offered ${f.name} ${money(n(f, 'wage'))} a day. They said they would talk to you first. Very proper.`,
    options: [
      { label: 'Pay the same', note: (_, f) => `${money(n(f, 'wage'))} a day from now on`, go: (s, f) => { const w = worker(s, f); return w ? { s: score(change(s, w.id, { dailyWage: n(f, 'wage'), morale: w.morale + 15 }), 'yours'), good: true, text: `${f.name} is staying, and working like someone who was asked to.` } : gone(s); } },
      {
        label: 'Remind them why they came', note: (s, f) => ((worker(s, f)?.morale ?? 0) >= 70 ? 'They seem happy here' : 'They have not been happy lately'),
        go: (s, f, dice) => { const w = worker(s, f); if (!w) return gone(s); return dice.chance(clamp(w.morale / 100, 0.15, 0.92)) ? { s: score(change(s, w.id, { morale: w.morale + 5 }), 'yours'), good: true, text: `“This is my farm too,” said ${f.name}, and went back to work.` } : { s: score(dismissWorkerById(s, w.id), 'theirs'), good: false, text: `${f.name} thanked you, packed a bag and crossed the road.` }; },
      },
      { label: 'Let them go', note: () => 'You lose the worker', go: (s, f) => { const w = worker(s, f); return w ? { s: score(dismissWorkerById(s, w.id), 'theirs'), good: false, text: `${f.name} left this morning. Bulus gave them a new cap.` } : gone(s); } },
    ],
  },
  {
    id: 'double', title: 'Double, for ginger you have promised', from: () => ({ face: 'look-male-e-2', name: 'Alhaji Sani', role: 'Trader passing through from Kano' }),
    when: s => {
      for (const c of s.contracts) {
        if (c.status !== 'active' || c.campaign || c.product === 'gingerOil') continue;
        const b = eligibleBatches(s, c).sort((x, y) => y.kg - x.kg)[0];
        if (b && b.kg >= 20) { const kg = Math.floor(Math.min(b.kg, c.kg)); return { contract: c.id, batch: b.id, kg, sum: Math.round(kg * s.market[b.product] * 2), buyer: buyerOf(c).name }; }
      }
      return null;
    },
    still: (s, f) => s.batches.some(b => b.id === n(f, 'batch') && b.kg >= n(f, 'kg')) && s.contracts.some(c => c.id === n(f, 'contract') && c.status === 'active'),
    text: (_, f) => `My lorry leaves at noon and it is half empty. I will pay ${money(n(f))} for ${formatKg(n(f, 'kg'))} of what is in your store: twice the market. I know it is meant for ${f.buyer}. They don’t have to know I was here.`,
    options: [
      {
        label: 'Take his money', note: (_, f) => `${money(n(f))} today. The order is still due`,
        go: (s, f) => ({ s: later(rep(gain({ ...s, batches: s.batches.map(b => (b.id === n(f, 'batch') ? { ...b, kg: b.kg - n(f, 'kg') } : b)).filter(b => b.kg > 0.05) }, n(f), 'Sold to a passing trader at double'), -2), 'doubleTold', 16, f), good: true, text: `He counted it out on the bonnet and was gone. Now find another ${formatKg(n(f, 'kg'))} before ${f.buyer} asks.` }),
      },
      { label: 'It is promised', note: () => 'Your word is worth something', go: (s, f) => ({ s: later(rep(s, 3), 'doubleKept', 14, f), good: true, text: 'He laughed, shook your hand and said he wished his own suppliers were like you. +3 reputation.' }) },
    ],
  },
  {
    id: 'checkpoint', title: 'Your truck has been stopped', from: () => ({ face: 'chinedu', name: 'Chinedu', role: 'Calling from the road' }),
    when: s => { const sh = s.shipments.find(x => x.stage === 'road'); return sh ? { shipment: sh.id, sum: bigMoney(s, 25_000) } : null; },
    still: (s, f) => s.shipments.some(x => x.id === n(f, 'shipment') && x.stage === 'road'),
    text: (_, f) => `They say our papers have the wrong stamp. The stamp is fine. For ${money(n(f))} it becomes very fine. Or I can sit here until the officer’s boss comes back from lunch. What do I do?`,
    options: [
      { label: 'Pay and move', note: (_, f) => money(n(f)), blocked: afford(), go: (s, f) => ({ s: later(pay(s, n(f), 0, 'Paid at a checkpoint'), 'checkpointAgain', 12, f), good: true, text: 'Moving again. They waved. They know this truck now, which may not be a good thing.' }) },
      {
        label: 'Call Inspector Ibrahim', note: s => ((s.adventure.bonds.ibrahim ?? 0) >= 40 ? 'He is a friend of yours' : 'You hardly know him'),
        go: (s, f, dice) => (dice.chance((s.adventure.bonds.ibrahim ?? 0) >= 40 ? 0.95 : 0.4)
          ? { s: rep(s, 2), good: true, text: 'The inspector asked to speak to the officer. It was a very short call. The truck is moving and nobody paid anything.' }
          : { s: hold(s, f, 1), good: false, text: 'He said he would see what he could do, on Monday. We lost a day.' }),
      },
      { label: 'Wait it out', note: () => 'A day late, and free', go: (s, f) => ({ s: rep(hold(s, f, 1), 1), good: true, text: 'The boss came back, looked at the stamp and shouted at everyone except me. A day lost, nothing paid.' }) },
    ],
  },
  {
    id: 'schoolFees', title: 'School fees', from: (s, f) => crewFace(worker(s, f), f),
    when: (s, dice) => { if (!s.crew.length) return null; const w = dice.pick(s.crew); return { worker: w.id, name: w.name, sum: bigMoney(s, 45_000) }; },
    still: (s, f) => !!worker(s, f),
    text: (_, f) => `My daughter passed her entrance exam. The school wants ${money(n(f))} by Friday or the place goes to someone else. I have never asked you for anything.`,
    options: [
      { label: 'Pay all of it', note: (_, f) => money(n(f)), blocked: afford(), go: (s, f) => { const w = worker(s, f); return w ? { s: later(mood(change(pay(s, n(f), 0, `School fees for ${f.name}’s daughter`), w.id, { morale: 100 }), 6), 'feesPaid', 24, f), good: true, text: `${f.name} could not speak, and then could not stop speaking. The whole crew heard about it.` } : gone(s); } },
      { label: 'Lend half', note: (_, f) => `${money(n(f) / 2)}, paid back from wages`, blocked: (s, f) => blocked(s, { cash: n(f) / 2 }), go: (s, f) => { const w = worker(s, f); return w ? { s: later(change(pay(s, n(f) / 2, 0, `Loan to ${f.name}`), w.id, { morale: w.morale + 8 }), 'feesLent', 20, f), good: true, text: `“Half is a start. I will find the rest.” ${f.name} shook your hand twice.` } : gone(s); } },
      { label: 'Not this time', note: () => 'They will remember', go: (s, f) => { const w = worker(s, f); return w ? { s: mood(change(s, w.id, { morale: w.morale - 22 }), -3), good: false, text: `${f.name} nodded and went back to the field. Nobody sang today.` } : gone(s); } },
    ],
  },
  {
    id: 'goats', title: 'Goats in the ginger', from: () => ({ face: 'baba', name: 'Baba Musa', role: 'Standing in your field with a stick' }),
    when: (s, dice) => { const beds = s.plots.filter(p => p.status === 'growing' && !p.compound && p.growth > 15); if (!beds.length || s.village.rival.deal) return null; const p = dice.pick(beds); return { plot: p.id, bed: plotName(p), sum: bigMoney(s, 18_000) }; },
    text: (_, f) => `Six goats, all with Bulus’s red string on them, having breakfast in bed ${f.bed}. I have chased five. The sixth is looking at me. Shall we send him the bill?`,
    options: [
      { label: 'Send him the bill', note: (_, f) => `${money(n(f))}, if he pays`, go: (s, f, dice) => { const hurt = eaten(s, f); return dice.chance(0.55) ? { s: gain(hurt, n(f), 'Bulus paid for the goats’ breakfast'), good: true, text: 'He paid in small notes, one at a time, looking at you all the way through.' } : { s: hurt, good: false, text: '“Which goats?” he said, with a goat standing behind him.' }; } },
      { label: 'Mend the fence together', note: () => '20 energy, and the start of some peace', blocked: s => blocked(s, { energy: 20 }), go: (s, f) => ({ s: later({ ...rep(eaten(s, f), 2), energy: s.energy - 20 }, 'fence', 15, f), good: true, text: 'You held the posts and he hit them. Nobody said sorry. He did bring water.' }) },
      { label: 'Keep the sixth goat', note: () => 'Until he says please', go: (s, f) => ({ s: later(eaten(s, f), 'goatBack', 6, f), good: true, text: 'It is tied to your gate, eating your gate.' }) },
      { label: 'Let it pass', note: () => 'The bed is a little worse for it', go: (s, f) => ({ s: eaten(s, f), good: true, text: 'The goats went home when they were full.' }) },
    ],
  },
  {
    id: 'water', title: 'The village well is dry', from: () => ({ face: 'titi', name: 'Mama Titi', role: 'With twenty women and forty buckets' }),
    when: s => (s.water >= 2_500 && !s.estate.owned.includes('villageWell') && ['sunny', 'heatwave', 'cloudy'].includes(s.weather) ? { litres: Math.min(8_000, Math.round((s.water * 0.4) / 500) * 500), sum: bigMoney(s, 9_000) } : null),
    text: (_, f) => `I would not ask if there was another way. ${n(f, 'litres').toLocaleString()} litres would carry us to the next rain. You have a tank. We have buckets.`,
    options: [
      { label: 'Open the tap', note: (_, f) => `${n(f, 'litres').toLocaleString()} L from your tank`, go: (s, f) => ({ s: later(rep({ ...s, water: Math.max(0, s.water - n(f, 'litres')) }, 5), 'waterBack', 18, f), good: true, text: 'They sang all the way back down the road. +5 reputation.' }) },
      { label: 'Sell it to them', note: (_, f) => `${money(n(f))} for the water`, go: (s, f) => ({ s: rep(gain({ ...s, water: Math.max(0, s.water - n(f, 'litres')) }, n(f), 'Sold water to the village'), -3), good: false, text: 'They paid. Mama Titi counted it into your hand without looking at your face. −3 reputation.' }) },
      { label: 'You need it for the beds', note: () => 'A dry week for them', go: s => ({ s: rep(s, -2), good: false, text: 'She said she understood. She did not say it twice. −2 reputation.' }) },
    ],
  },
  {
    id: 'fertilizer', title: 'Fertiliser off the back of a truck', from: () => ({ face: 'look-male-c-1', name: 'A man with no card', role: 'Parked by your gate' }),
    when: s => ({ sum: bigMoney(s, 30_000), bags: Math.max(4, Math.min(120, Math.round(s.plots.length / 3))) }),
    text: (_, f) => `${f.bags} bags, ${money(n(f))} for everything. That is less than half price, my friend, because I like your face. Receipt? What receipt?`,
    options: [
      { label: 'Buy the lot', note: (_, f) => `${money(n(f))}. It could be anything in there`, blocked: afford(), go: (s, f, dice) => { const paid = pay(s, n(f), 0, 'Fertiliser without a receipt'); return dice.chance(0.5) ? { s: { ...paid, stock: { ...paid.stock, fertilizer: paid.stock.fertilizer + n(f, 'bags') } }, good: true, text: `It is the real thing. ${f.bags} bags are in your store. Best not to wonder where they came from.` } : { s: paid, good: false, text: 'Chalk and sand. By the time you opened the second bag he was in Kaduna.' }; } },
      { label: 'Open one bag first', note: () => 'A quarter of the bags, checked, at a fair price', blocked: (s, f) => blocked(s, { cash: n(f) / 2 }), go: (s, f) => { const bags = Math.max(1, Math.round(n(f, 'bags') / 4)), paid = pay(s, n(f) / 2, 0, 'Fertiliser, checked before buying'); return { s: { ...paid, stock: { ...paid.stock, fertilizer: paid.stock.fertilizer + bags } }, good: true, text: `He sweated while you looked. You kept the ${bags} good ones and sent him off with the rest.` }; } },
      { label: 'Send him away', note: () => 'Nothing gained, nothing lost', go: s => ({ s, good: true, text: 'He tried the farm across the road next.' }) },
    ],
  },
  {
    id: 'mixing', title: 'Nobody will notice', from: () => ({ face: 'look-male-b-1', name: 'Uncle Festus', role: 'Middleman, always smiling' }),
    when: s => { const b = s.batches.find(x => x.product === 'dried' && x.kg >= 60 && !isReservedNow(s, x)); return b ? { batch: b.id, sum: Math.round(b.kg * s.market.dried * 0.18) } : null; },
    text: (_, f) => `I have some old ginger. Very old. We mix it with yours, one part in five, and sell it all under your name. ${money(n(f))} for you, today, for doing nothing at all.`,
    options: [
      { label: 'Do it', note: (_, f) => `${money(n(f))}, and your name on it`, go: (s, f) => ({ s: later(gain(s, n(f), 'A mixed lot, sold under your name'), 'mixFound', 14, f), good: true, text: 'Easy money. Hauwa has not said good morning to you since.' }) },
      { label: 'Tell the other farmers', note: () => 'He will not be smiling at you again', go: s => ({ s: rep(s, 6), good: true, text: 'By evening there was not a store in Kafanchan that would open for him. +6 reputation.' }) },
      { label: 'Show him the gate', note: () => 'And leave it there', go: s => ({ s: rep(s, 1), good: true, text: 'He went, still smiling.' }) },
    ],
  },
  {
    id: 'wedding', title: 'A wedding on Saturday', from: () => ({ face: 'baba', name: 'Baba Musa', role: 'His grandson is getting married' }),
    when: s => ({ sum: bigMoney(s, 30_000) }),
    text: (_, f) => `You are invited, of course. My son is worried about the food. I am not asking. I am only telling you that he is worried, and that a cow is ${money(n(f))}.`,
    options: [
      { label: 'Send the cow', note: (_, f) => money(n(f)), blocked: afford(), go: (s, f) => ({ s: mood(rep(pay(s, n(f), 0, 'A cow for Baba Musa’s family'), 5), 10), good: true, text: 'You sat with the family. The crew danced until the generator gave up. +5 reputation.' }) },
      { label: 'Send the crew to cook', note: () => '30 energy, no money', blocked: s => blocked(s, { energy: 30 }), go: s => ({ s: mood({ ...rep(s, 3), energy: s.energy - 30 }, 5), good: true, text: 'Four pots, one ladle, no recipe. People asked for more. +3 reputation.' }) },
      { label: 'Send good wishes', note: () => 'Free', go: s => ({ s, good: true, text: 'Baba thanked you. His son is still worried.' }) },
    ],
  },
  {
    id: 'purse', title: 'A bag under the truck seat', from: () => ({ face: 'chinedu', name: 'Chinedu', role: 'Your transporter' }),
    when: s => ({ sum: bigMoney(s, 70_000) }),
    text: (_, f) => `I gave an old woman a lift from Jos and she left this. There is ${money(n(f))} inside and no name, only a photograph of a boy in uniform. What do we do?`,
    options: [
      { label: 'Find her', note: () => '15 energy, asking along the road', blocked: s => blocked(s, { energy: 15 }), go: (s, f) => ({ s: later({ ...rep(s, 4), energy: s.energy - 15 }, 'purseBack', 21, f), good: true, text: 'Third village. She held your face in both hands and would not let go. +4 reputation.' }) },
      { label: 'Give it to the station', note: () => 'Properly done', go: s => ({ s: rep(s, 1), good: true, text: 'The sergeant wrote it all down very slowly.' }) },
      { label: 'Keep it', note: (_, f) => money(n(f)), go: (s, f) => ({ s: mood(rep(gain(s, n(f), 'Found under the truck seat'), -4), -8), good: false, text: 'Chinedu said nothing, all the way home. The crew know. −4 reputation.' }) },
    ],
  },
  {
    id: 'student', title: 'Someone wants to learn', from: () => ({ face: 'precious-dung', name: 'Precious Dung', role: 'Student, Kafanchan' }),
    when: s => (s.village.asked.student ? null : { sum: bigMoney(s, 12_000) }),
    text: () => 'Our lecturer has never touched soil. I want to spend a week here and learn how it is really done. I will be in the way, and I will ask questions the whole time.',
    options: [
      { label: 'Teach her yourself', note: () => '35 energy', blocked: s => blocked(s, { energy: 35 }), go: (s, f) => ({ s: later({ ...rep(s, 2), energy: s.energy - 35 }, 'studentBack', 28, f), good: true, text: 'Two hundred and six questions. You had never thought about some of the answers.' }) },
      { label: 'Put her with the crew', note: () => 'They can show her round', go: (s, f) => ({ s: later(s, 'studentBack', 28, f), good: true, text: 'She filled three notebooks and one boot.' }) },
      { label: 'Not this season', note: () => 'She will ask elsewhere', go: s => ({ s, good: true, text: 'She thanked you and crossed the road to ask Bulus.' }) },
    ],
  },
  {
    id: 'shelter', title: 'Rain on the way, and no roof', from: () => ({ face: 'halima-mohammed', name: 'Halima Mohammed', role: 'Farms two beds by the stream' }),
    when: s => (['rain', 'heavyRain', 'storm'].includes(s.forecast[0]?.weather) ? { sum: bigMoney(s, 20_000) } : null),
    text: () => 'My whole harvest is drying on the ground and the sky is black. If I could put it under your roof tonight, I would owe you for the rest of my life. Or until next season. One of them.',
    options: [
      { label: 'Bring it in', note: () => '10 energy, and a full shed', blocked: s => blocked(s, { energy: 10 }), go: (s, f) => ({ s: later({ ...rep(s, 4), energy: s.energy - 10 }, 'shelterBack', 17, f), good: true, text: 'Everybody carried. The first drops fell as the door shut. +4 reputation.' }) },
      { label: 'Buy it from her, cheap', note: (_, f) => `${money(n(f))} for ginger worth twice that`, blocked: afford(), go: (s, f) => ({ s: rep({ ...pay(s, n(f), 0, 'Bought Halima’s harvest'), nextId: s.nextId + 1, batches: [...s.batches, { id: s.nextId, product: 'fresh', kg: Math.round((n(f) * 2) / s.market.fresh), quality: 68, moisture: 78, createdDay: s.day }] }, -1), good: true, text: 'She took it, because she had to. It is in your store. −1 reputation.' }) },
      { label: 'There is no room', note: () => 'She will lose some of it', go: s => ({ s: rep(s, -2), good: false, text: 'She covered what she could with her own wrappers. −2 reputation.' }) },
    ],
  },
  {
    id: 'cousin', title: 'Cousin Philemon has an idea', from: () => ({ face: 'look-male-d-0', name: 'Cousin Philemon', role: 'Family, unfortunately' }),
    when: s => ({ sum: bigMoney(s, 60_000) }),
    text: (_, f) => `Snails. Hear me out. People in Lagos pay serious money for snails. Lend me ${money(n(f))} and I will double it. This is not like the ostriches.`,
    options: [
      { label: 'Lend it', note: (_, f) => `${money(n(f))}, on trust`, blocked: afford(), go: (s, f) => ({ s: later(pay(s, n(f), 0, 'Loan to Cousin Philemon'), 'snails', 22, f), good: true, text: 'He hugged you and ran, before you could change your mind.' }) },
      { label: 'Offer him work instead', note: () => 'Two days of an extra pair of hands', go: s => ({ s: { ...s, energy: s.energy + 25 }, good: true, text: 'He lasted until lunch on the second day. Still, a lot got carried. +25 energy today.' }) },
      { label: 'No', note: () => 'He will tell your mother', go: s => ({ s: { ...s, owner: { ...s.owner, mood: clamp(s.owner.mood - 4, 0, 100) } }, good: true, text: 'Your mother rang. You had to hold the phone away from your ear.' }) },
    ],
  },
  {
    id: 'radio', title: 'The radio is outside', from: () => ({ face: 'look-female-c-1', name: 'Talatu Bako', role: 'Kafanchan FM' }),
    when: s => (s.reputation >= 15 ? { sum: bigMoney(s, 25_000) } : null),
    text: () => 'We are on air in two minutes, live. Everyone wants to know how you do it. And, between us, everyone wants to know what you think of Kantiok Farms.',
    options: [
      { label: 'Talk about your crew', note: () => 'They will be listening', go: s => ({ s: mood(rep(s, 2), 14), good: true, text: 'You named every one of them. There was cheering from the shed. +2 reputation.' }) },
      { label: 'Say what you think of Bulus', note: s => (s.village.rival.deal ? 'He will be listening too' : 'It will be very good radio'), go: (s, _, dice) => (dice.chance(0.5) ? { s: score(rep(s, 7), 'yours'), good: true, text: 'The whole junction is repeating it. Even Bulus laughed, they say, eventually. +7 reputation.' } : { s: rep(s, -4), good: false, text: 'It sounded funnier in your head. −4 reputation.' }) },
      { label: 'Advertise your ginger', note: () => 'Free, and shameless', go: (s, f) => ({ s: gain(s, n(f), 'Orders after the radio programme'), good: true, text: 'Four people rang before the song finished.' }) },
      { label: 'Hide in the shed', note: () => 'Nobody will ever know', go: s => ({ s, good: true, text: 'They interviewed the goat.' }) },
    ],
  },
];
export const choiceById = (id: string) => CHOICES.find(c => c.id === id);

function hold(s: GameState, f: ChoiceFacts, days: number): GameState { return { ...s, shipments: s.shipments.map(x => (x.id === n(f, 'shipment') && x.stage === 'road' ? { ...x, daysLeft: x.daysLeft + days, stageDays: x.stageDays + days } : x)) }; }
function eaten(s: GameState, f: ChoiceFacts): GameState { return { ...s, plots: s.plots.map(p => (p.id === n(f, 'plot') && p.status === 'growing' ? { ...p, health: Math.max(20, p.health - 14) } : p)) }; }

/** Weeks later. */
const LATER: Record<string, { from: (s: GameState, f: ChoiceFacts) => Caller; go: (s: GameState, f: ChoiceFacts, dice: Rng) => Answer }> = {
  doubleTold: {
    from: (_, f) => ({ face: 'amaka', name: 'Amaka', role: `Has just had ${f.buyer} on the phone` }),
    go: (s, f, dice) => (dice.chance(0.6) ? { s: rep(s, -7), good: false, title: 'They found out', text: `${f.buyer} heard about the trader from Kano. They were very polite, which is worse. −7 reputation.` } : { s, good: true, title: 'Nobody ever said', text: `${f.buyer} asked if you knew a trader from Kano. I said it is a big city. Please don’t do that to me again.` }),
  },
  doubleKept: {
    from: (_, f) => ({ face: 'amaka', name: 'Amaka', role: `Has just had ${f.buyer} on the phone` }),
    go: (s, f) => { const thanks = Math.round(n(f) * 0.12); return { s: rep(gain(s, thanks, `A thank-you from ${f.buyer}`), 4), good: true, title: 'Your word got around', text: `The trader from Kano told ${f.buyer} what you did. They sent ${money(thanks)} and a note: “Keep it. We like knowing who we buy from.” +4 reputation.` }; },
  },
  checkpointAgain: {
    from: () => ({ face: 'chinedu', name: 'Chinedu', role: 'Calling from the road' }),
    go: (s, f, dice) => { const again = Math.min(Math.max(0, s.cash), Math.round(n(f) * 1.5)); return dice.chance(0.5) && again > 0 ? { s: pay(s, again, 0, 'The same checkpoint again'), good: false, title: 'The same checkpoint', text: `They remembered us. The very fine stamp now costs ${money(again)}. I paid, or I would still be there.` } : { s, good: true, title: 'The same checkpoint', text: 'New officers. They only wanted to know if we had any ginger. I gave them some. We were through in a minute.' }; },
  },
  feesPaid: {
    from: (s, f) => crewFace(worker(s, f), f),
    go: (s, f) => { const w = worker(s, f); return w ? { s: addXp(rep(change(s, w.id, { xp: w.xp + 60, morale: 100 }), 4), 60), good: true, title: 'First in her class', text: 'Here is her report card. First in everything except football. She wants to come and work for you, but I told her she will be your boss instead. +4 reputation.' } : { s: rep(s, 3), good: true, title: 'A letter', text: `${f.name} has moved on, but wrote to say the girl is first in her class. +3 reputation.` }; },
  },
  feesLent: { from: (s, f) => crewFace(worker(s, f), f), go: (s, f) => ({ s: gain(s, n(f) / 2, `${f.name} paid back the loan`), good: true, title: 'Paid back', text: `Every naira, as I said. ${money(n(f) / 2)}. She is in the second row, by the window.` }) },
  fence: { from: () => BULUS, go: (s, f) => ({ s: gain(s, n(f), 'Bulus paid for the bed his goats ate'), good: true, title: 'About that fence', text: `The fence is holding. My wife says I should pay for the bed, so here is ${money(n(f))}. This changes nothing.` }) },
  goatBack: { from: () => BULUS, go: (s, f) => ({ s: rep(gain(s, n(f) * 2, 'Bulus bought back his goat'), 1), good: true, title: 'He said please', text: `Please. There, I said it. ${money(n(f) * 2)} and give me my goat. Why is she fatter?` }) },
  waterBack: { from: () => ({ face: 'titi', name: 'Mama Titi', role: 'With twenty women and forty buckets' }), go: s => ({ s: { ...mood(s, 6), water: tankCapacity(s), energy: s.energy + 40 }, good: true, title: 'They came back', text: 'You gave us water, so today we work. Your tank is full, your paths are swept, and there is soup. +40 energy today.' }) },
  mixFound: {
    from: () => ({ face: 'hauwa', name: 'Hauwa', role: 'Quality controller' }),
    go: (s, f, dice) => { const back = Math.min(Math.max(0, s.cash), Math.round(n(f) * 1.6)); return dice.chance(0.65) ? { s: rep(pay(s, back, 0, 'Refund for the mixed lot'), -12), good: false, title: 'The mixed lot came back', text: `They tested it. It had your name on it, so you pay: ${money(back)} back to the buyer. I graded ginger here for years and nobody ever sent any back. −12 reputation.` } : { s, good: false, title: 'About the mixed lot', text: 'Nobody has complained. Yet. I want you to know that I know.' }; },
  },
  purseBack: { from: () => ({ face: 'look-male-f-2', name: 'Captain Danjuma Pam', role: 'The boy in the photograph' }), go: (s, f) => ({ s: rep(gain(s, n(f) * 2, 'From the son of the woman with the bag'), 3), good: true, title: 'The boy in the photograph', text: `That was my mother’s rent for the year. I buy food for the barracks now. Here is ${money(n(f) * 2)} for the first load, whenever you like. +3 reputation.` }) },
  studentBack: { from: () => ({ face: 'precious-dung', name: 'Precious Dung', role: 'First-class degree, Zaria' }), go: s => ({ s: addXp({ ...rep(s, 3), plots: s.plots.map(p => ({ ...p, fertility: Math.min(100, p.fertility + 12), organicMatter: Math.min(100, p.organicMatter + 6) })) }, 150), good: true, title: 'The student is back', text: 'I wrote my thesis about your soil. I also brought the whole class, and forty bags of compost we made ourselves. We have fed every bed you own. +3 reputation.' }) },
  shelterBack: { from: () => ({ face: 'halima-mohammed', name: 'Halima Mohammed', role: 'Farms two beds by the stream' }), go: (s, f) => ({ s: gain(s, n(f) * 2, 'Halima’s share of her harvest'), good: true, title: 'I said I would owe you', text: `It dried white and clean, and it sold. This is your share: ${money(n(f) * 2)}. Don’t argue, I have already told everybody.` }) },
  snails: {
    from: () => ({ face: 'look-male-d-0', name: 'Cousin Philemon', role: 'Family, unfortunately' }),
    go: (s, f, dice) => (dice.chance(0.55) ? { s: gain(s, n(f) * 2, 'Cousin Philemon’s snails'), good: true, title: 'The snails', text: `DOUBLE! I told you! Here is ${money(n(f) * 2)}. Now, have you ever thought about crocodiles?` } : { s: gain(s, Math.round(n(f) * 0.2), 'What was left of the snails'), good: false, title: 'The snails', text: `They escaped. Very slowly. I watched them go. Here is ${money(Math.round(n(f) * 0.2))}, which is what I got for the boxes.` }),
  },
};
export const LATER_IDS = Object.keys(LATER);

const village = (s: GameState, p: Partial<GameState['village']>): GameState => ({ ...s, village: { ...s.village, ...p } });
export const CHOICE_DAYS = 3;
/** How long before the same person asks the same thing again. */
const REST_DAYS = 45;

export function answerChoice(s: GameState, option: number, dice: Rng, ignored = false): GameState {
  const open = s.village.choice, d = open && choiceById(open.id), o = d?.options[option];
  if (!open || !d) return s;
  if (!o) return fail(s, 'That is not one of the choices.');
  const cleared = village(s, { choice: null });
  if (d.still && !d.still(s, open.facts)) return tell(cleared, { from: d.from(s, open.facts), title: d.title, text: 'It sorted itself out before you answered.', good: true });
  const why = o.blocked?.(s, open.facts);
  if (why) return fail(s, why);
  const a = o.go(cleared, open.facts, dice);
  return tell({ ...a.s, toast: s.toast }, { from: d.from(s, open.facts), title: a.title ?? (ignored ? `You did not answer: ${d.title.toLowerCase()}` : o.label), text: a.text, good: a.good });
}

/** Brings back old answers, settles a question left too long, and now and then asks a new one. */
export function tickChoices(s: GameState, dice: Rng, lines: LogLine[]): GameState {
  let next = s;
  const due = next.village.later.find(l => l.day <= s.day);
  if (due) {
    next = village(next, { later: next.village.later.filter(l => l !== due) });
    const back = LATER[due.id];
    if (back) { const a = back.go(next, due.facts, dice); next = tell(a.s, { from: back.from(next, due.facts), title: a.title ?? 'Weeks later', text: a.text, good: a.good }); }
  }
  const open = next.village.choice, asking = open && choiceById(open.id);
  if (open && !asking) next = village(next, { choice: null });
  // What they asked about has been dealt with some other way.
  else if (open && asking?.still && !asking.still(next, open.facts)) return village(next, { choice: null });
  else if (open && asking) {
    if (s.day > open.until) return answerChoice(next, asking.options.length - 1, dice, true);
    if (s.day === open.until) lines.push({ text: `${asking.from(next, open.facts).name} needs an answer today: ${asking.title.toLowerCase()}.`, severity: 'warning' });
    return next;
  }
  if (s.day < next.village.nextChoice || due) return next;
  const ready = CHOICES.filter(c => s.day - (next.village.asked[c.id] ?? -REST_DAYS) >= (c.id === 'rivalBid' || c.id === 'poach' ? 14 : REST_DAYS));
  const asked = ready.map(c => ({ c, facts: c.when(next, dice) })).filter((x): x is { c: Dilemma; facts: ChoiceFacts } => !!x.facts);
  if (!asked.length) return village(next, { nextChoice: s.day + 2 });
  // Bulus gets the first word when there is something of yours to take.
  const mine = asked.filter(x => x.c.id === 'rivalBid' || x.c.id === 'poach' || x.c.id === 'double' || x.c.id === 'checkpoint'), pick = dice.pick(mine.length && dice.chance(0.55) ? mine : asked);
  return village(next, {
    choice: { id: pick.c.id, day: s.day, until: s.day + CHOICE_DAYS, facts: pick.facts },
    asked: { ...next.village.asked, [pick.c.id]: s.day }, nextChoice: s.day + Math.round(dice.range(5, 9)),
  });
}
