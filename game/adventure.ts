import { noteScore } from './contest';
import { RACE_TIMES } from './contestData';
import { RELICS, expedition, type Outcome } from './expeditions';
import { recordLedgerEntry } from './ledger';
import { BOND_GIFTS, CHATS, person } from './people';
import { createRng } from './rng';
import { addXp, blocked, earn, fail, log, money, spend } from './state';
import type { AdventureState, GameState, LedgerCategory, PersonId } from './types';

export const GIFT_COST = 5_000;
export const MAX_HEARTS = 5;
export const FULL_COLLECTION_REWARD = 1_500_000;
const RELIC_REWARD = 15_000;

const patch = (s: GameState, p: Partial<AdventureState>): GameState => ({ ...s, adventure: { ...s.adventure, ...p } });
const book = (s: GameState, category: LedgerCategory, amount: number, description: string): GameState =>
  recordLedgerEntry(s, { id: `adventure-${s.day}-${s.ledger.length}`, day: s.day, category, amount, description });
export const gain = (s: GameState, cash: number, why: string) => (cash > 0 ? book(earn(s, cash), 'domesticSales', cash, why) : s);
export const pay = (s: GameState, cash: number, energy: number, why: string) => book(spend(s, cash, energy), 'logistics', cash, why);

// ---- Friendship ----

export const bondOf = (s: GameState, id: PersonId) => s.adventure.bonds[id] ?? 0;
export const heartsOf = (s: GameState, id: PersonId) => Math.min(MAX_HEARTS, Math.floor(bondOf(s, id) / 20));
export const chattedToday = (s: GameState, id: PersonId) => s.adventure.lastChat[id] === s.day;
export const giftedToday = (s: GameState, id: PersonId) => s.adventure.lastGift[id] === s.day;
export const todaysChat = (s: GameState, id: PersonId) => CHATS[id][s.day % CHATS[id].length];

export function addBond(s: GameState, id: PersonId, amount: number): GameState {
  let next = patch(s, { bonds: { ...s.adventure.bonds, [id]: Math.min(100, bondOf(s, id) + amount) } });
  for (const hearts of [3, 5] as const) {
    const key = `${id}:${hearts}`;
    if (heartsOf(next, id) < hearts || next.adventure.milestones.includes(key)) continue;
    const g = BOND_GIFTS[hearts], who = person(id).name;
    next = patch(gain(next, g.cash, `A gift from ${who}`), { milestones: [...next.adventure.milestones, key] });
    next = { ...next, reputation: next.reputation + g.reputation };
    next = addXp(log(next, { text: `${who} is now a ${hearts === 5 ? 'friend for life' : 'good friend'} and gave you ${money(g.cash)}.`, severity: 'good' }), g.xp);
    next = { ...next, toast: `💛 ${who}: ${hearts} hearts! ${money(g.cash)} and new respect in the village.` };
  }
  return next;
}

export function chatWith(s: GameState, id: PersonId, reply: number): GameState {
  if (chattedToday(s, id)) return fail(s, `You already talked with ${person(id).name} today.`);
  const r = todaysChat(s, id).replies[reply];
  if (!r) return s;
  return addBond(addXp(patch(s, { lastChat: { ...s.adventure.lastChat, [id]: s.day } }), 5), id, r.bond);
}

export function giveGift(s: GameState, id: PersonId): GameState {
  if (giftedToday(s, id)) return fail(s, 'One gift a day is plenty.');
  const why = blocked(s, { cash: GIFT_COST });
  if (why) return fail(s, why);
  const next = patch(pay(s, GIFT_COST, 0, `Gift for ${person(id).name}`), { lastGift: { ...s.adventure.lastGift, [id]: s.day } });
  return addBond({ ...next, toast: `${person(id).name} loved it.` }, id, 7);
}

// ---- Expeditions ----

export function expeditionBlocked(s: GameState, id: string): string | null {
  const e = expedition(id);
  if (!e) return 'Unknown expedition.';
  if (s.adventure.expedition) return 'You are already on an expedition.';
  if (s.level < e.minLevel) return `Unlocks at Level ${e.minLevel}`;
  if (heartsOf(s, e.guide) < e.minHearts) return `Reach ${e.minHearts} heart${e.minHearts > 1 ? 's' : ''} with ${person(e.guide).name}`;
  if (s.adventure.lastExpeditionDay === s.day) return 'One expedition a day. Rest first.';
  return null;
}

export function startExpedition(s: GameState, id: string): GameState {
  const e = expedition(id);
  if (!e) return s;
  const why = expeditionBlocked(s, id) ?? blocked(s, { cash: e.cost, energy: e.energy });
  if (why) return fail(s, why);
  return patch(pay(s, e.cost, e.energy, `Expedition: ${e.title}`), { expedition: { id, step: 0, loot: 0, story: [], relic: null }, lastExpeditionDay: s.day });
}

export function chooseExpedition(s: GameState, choice: number): GameState {
  const run = s.adventure.expedition;
  const option = run && expedition(run.id)?.scenes[run.step]?.choices[choice];
  if (!run || !option) return s;
  const rng = createRng(s.rng);
  const won = rng.chance(option.chance);
  const out: Outcome = won ? option.win : option.lose;
  // A relic already on the shelf isn't found twice; it turns up as cash instead.
  const isNew = !!out.relic && !s.adventure.relics.includes(out.relic);
  const next = patch({ ...s, rng: rng.state() }, {
    expedition: {
      ...run, step: run.step + 1, loot: Math.max(0, run.loot + (out.loot ?? 0) + (out.relic && !isNew ? RELIC_REWARD : 0)),
      story: [...run.story, { choice: option.label, text: out.text, won }], relic: isNew ? out.relic! : run.relic,
    },
  });
  return out.xp ? addXp(next, out.xp) : next;
}

/** All scenes played: come home, get paid, shelve the relic. */
export function finishExpedition(s: GameState): GameState {
  const run = s.adventure.expedition, e = run && expedition(run.id);
  if (!run || !e || run.step < e.scenes.length) return s;
  const cash = e.reward + run.loot;
  let next = gain(patch(s, { expedition: null, completed: { ...s.adventure.completed, [e.id]: (s.adventure.completed[e.id] ?? 0) + 1 } }), cash, `Expedition: ${e.title}`);
  next = addBond(addXp(log(next, { text: `${e.icon} ${e.title}: home safe with ${money(cash)}.`, severity: 'good' }), e.xp), e.guide, 12);
  next = { ...next, reputation: next.reputation + 1, toast: `${e.icon} Expedition complete: ${money(cash)}` };
  return run.relic ? collectRelic(next, run.relic) : next;
}

// ---- Relics ----

export function collectRelic(s: GameState, id: string): GameState {
  const r = RELICS.find(x => x.id === id);
  if (!r || s.adventure.relics.includes(id)) return s;
  const relics = [...s.adventure.relics, id];
  let next = addXp(gain(patch(s, { relics }), RELIC_REWARD, `Finder's fee: ${r.name}`), 40);
  next = { ...next, toast: `${r.icon} Found: ${r.name} (${relics.length}/${RELICS.length})` };
  if (relics.length < RELICS.length) return next;
  next = gain({ ...next, reputation: next.reputation + 10 }, FULL_COLLECTION_REWARD, 'Jos Museum: complete collection');
  return log({ ...next, toast: `🏛️ The collection is complete! Jos Museum pays ${money(FULL_COLLECTION_REWARD)}.` }, { text: 'Jos Museum opened a gallery in your name.', severity: 'good' });
}

// ---- Mini-games: one prize a day each, practice is free ----

export type Medal = 'gold' | 'silver' | 'bronze';
export const RACE_PRIZES: Record<Medal, number> = { gold: 25_000, silver: 15_000, bronze: 6_000 };
export const raceMedal = (seconds: number): Medal | null =>
  seconds <= RACE_TIMES.gold ? 'gold' : seconds <= RACE_TIMES.silver ? 'silver' : seconds <= RACE_TIMES.bronze ? 'bronze' : null;

export function finishRace(s: GameState, seconds: number): GameState {
  if (!Number.isFinite(seconds) || seconds <= 0) return s;
  const medal = raceMedal(seconds), first = s.adventure.lastRaceDay !== s.day;
  const best = s.adventure.bestRace === null ? seconds : Math.min(s.adventure.bestRace, seconds);
  let next = noteScore(patch(s, { bestRace: best }), 'race', seconds);
  const time = `${seconds.toFixed(1)}s`;
  if (!medal) return { ...next, toast: `${time}. Tunde yawns. Bronze is ${RACE_TIMES.bronze}s.` };
  if (!first) return { ...next, toast: `${time}: ${medal}! Today's prize is already claimed.` };
  next = gain(patch(next, { lastRaceDay: s.day }), RACE_PRIZES[medal], 'Okada race prize');
  return addBond(addXp({ ...next, toast: `🏁 ${time}: ${medal}! You win ${money(RACE_PRIZES[medal])}.` }, 25), 'tunde', 8);
}

export const CRANE_LIFTS = 5;
/** `score` is 0-100: average accuracy over the lifts. */
export const cranePay = (score: number) => Math.round((Math.max(0, Math.min(100, score)) * 300) / 500) * 500;
export function finishCrane(s: GameState, score: number): GameState {
  if (!Number.isFinite(score)) return s;
  const first = s.adventure.lastCraneDay !== s.day, wage = cranePay(score);
  const next = noteScore(patch(s, { bestCrane: Math.max(s.adventure.bestCrane, Math.round(score)) }), 'crane', Math.round(score));
  if (!first) return { ...next, toast: `Accuracy ${Math.round(score)}%. Today's shift is already paid.` };
  return addBond(addXp({ ...gain(patch(next, { lastCraneDay: s.day }), wage, 'Crane shift at Apapa'), toast: `🏗️ Accuracy ${Math.round(score)}%: Emeka pays you ${money(wage)}.` }, 20), 'emeka', 6);
}
