import { recordLedgerEntry } from './ledger';
import { GRADE_MULT, SAFE_MOISTURE } from './config';
import { gradeForBatch } from './quality';
import { addXp, blocked, earn, fail, formatKg, listSome, log, money, spend, storedKg, tankCapacity, warehouseCapacity } from './state';
import { ESTATE_ITEMS, energyAt, estateIncome, estateItem, estateLevel, estatePerk, type EstateId } from './estateData';
import { levelPrice, levelsWorth } from './machines';
import type { GameState, LogLine } from './types';

export const ownsEstate = (s: GameState, id: EstateId) => s.estate.owned.includes(id);

/** What the next level of something costs, or its first price. */
export const estateCost = (s: GameState, id: EstateId) => Math.round(estateItem(id).cost * levelPrice(estateLevel(s.estate, id)));
/** What everything on the estate cost to build up. */
export const estateWorth = (s: GameState) => ESTATE_ITEMS.reduce((t, i) => t + (i.income ? Math.round(i.cost * levelsWorth(estateLevel(s.estate, i.id))) : 0), 0);

/** Why something can't be bought right now (ignoring cash), or null. What you own can always be made better. */
export function estateBlocked(s: GameState, id: EstateId): string | null {
  const item = estateItem(id);
  if (ownsEstate(s, id)) return null;
  if (item.requires && !ownsEstate(s, item.requires)) return `Needs: ${estateItem(item.requires).label}`;
  return s.level < item.minLevel ? `Unlocks at Level ${item.minLevel}` : null;
}

/** Builds something, or adds a level to it. */
export function buyEstate(s: GameState, id: EstateId): GameState {
  const item = estateItem(id), had = estateLevel(s.estate, id), cost = estateCost(s, id);
  const why = estateBlocked(s, id) ?? blocked(s, { cash: cost });
  if (why) return fail(s, why);
  let next: GameState = {
    ...spend(s, cost),
    estate: had ? { ...s.estate, levels: { ...s.estate.levels, [id]: had } } : { ...s.estate, owned: [...s.estate.owned, id] },
    reputation: s.reputation + (had ? Math.ceil((item.reputation ?? 0) / 2) : item.reputation ?? 0),
    // Comforts lift tonight's rest, but the farmer feels the difference right away.
    energy: s.energy + energyAt(item, had + 1) - energyAt(item, had),
  };
  next = recordLedgerEntry(next, {
    id: had ? `estate-${id}-${had + 1}` : `estate-${id}`, day: s.day, category: 'capitalExpenditure', amount: cost, referenceId: id, description: had ? `${item.label}, level ${had + 1}` : `Bought ${item.label}`,
  });
  next = log(next, { text: had ? `${item.icon} ${item.label} is now level ${had + 1} (${money(cost)}).` : `${item.icon} ${item.label} (${money(cost)}): ${item.blurb}`, severity: 'good' });
  return addXp({ ...next, toast: had ? `${item.icon} ${item.label} is now level ${had + 1}.` : `${item.icon} ${item.label} is yours!` }, Math.min(250, 20 + Math.round(cost / 25_000)));
}

/** Free inputs stop arriving at this many bags, so they never crowd out the harvest. */
const SPARE_BAGS = 6;
export const STALL_KG = 15, STALL_PREMIUM = 1.3, TEA_KG = 60, TEA_PREMIUM = 1.4;

/** Dried ginger the roadside stall may sell tonight: never anything an open order for ginger still needs. */
export function stallStock(s: GameState) {
  const promised = s.contracts.some(c => c.status === 'active' && (c.product === 'dried' || c.product === 'powder' || c.product === 'gingerOil'));
  return promised ? [] : s.batches.filter(b => b.product === 'dried' && !b.reservedFor && b.moisture <= SAFE_MOISTURE).sort((a, b) => a.quality - b.quality);
}

/** What the homestead gives the farm: manure, pond water, and a stall selling your own ginger. */
function helpFarm(s: GameState, lines: LogLine[]): GameState {
  let next = s;
  const gifts: string[] = [];
  const room = () => storedKg(next) + 50 <= warehouseCapacity(next);
  // A bigger herd or flock fills more bags.
  const bag = (item: 'fertilizer' | 'compost', from: 'hens' | 'cattle') => {
    const level = estateLevel(s.estate, from);
    let got = 0;
    while (got < level && next.stock[item] < SPARE_BAGS * level && room()) { next = { ...next, stock: { ...next.stock, [item]: next.stock[item] + 1 } }; got++; }
    if (got) gifts.push(`${got > 1 ? `${got} bags` : 'a bag'} of ${item} from the ${from}`);
  };
  if (estatePerk(s, 'hens') && s.day % 2 === 0) bag('fertilizer', 'hens');
  if (estatePerk(s, 'cattle')) bag('compost', 'cattle');
  if (estatePerk(s, 'fishpond') && next.water < tankCapacity(next)) {
    const water = Math.min(tankCapacity(next), next.water + 300 * estateLevel(s.estate, 'fishpond'));
    gifts.push(`${Math.round(water - next.water)} L of pond water`); next = { ...next, water };
  }
  if (gifts.length) lines.push({ text: `Your homestead gave the farm ${gifts.join(', ')}.`, severity: 'info' });

  // Your own shops buy spare dried ginger above the market price. The tea factory pays best, so it chooses first.
  const outlets = [
    { id: 'tea', on: 'teaFactory', kg: TEA_KG, premium: TEA_PREMIUM, says: 'The tea factory bought', of: 'Tea factory: own dried ginger' },
    { id: 'stall', on: 'stall', kg: STALL_KG * (estatePerk(s, 'stadium') ? 3 : 1), premium: STALL_PREMIUM, says: 'The roadside stall sold', of: 'Roadside stall: own dried ginger' },
  ] as const;
  for (const o of outlets) {
    const most = o.kg * estateLevel(s.estate, o.on);
    let left = most, takings = 0;
    for (const b of stallStock(next)) {
      if (left <= 0) break;
      const kg = Math.min(b.kg, left);
      left -= kg; takings += kg * next.market.dried * GRADE_MULT[gradeForBatch(b)] * o.premium;
      next = { ...next, batches: b.kg - kg > 1 ? next.batches.map(x => (x.id === b.id ? { ...x, kg: x.kg - kg } : x)) : next.batches.filter(x => x.id !== b.id) };
    }
    if (!takings) continue;
    takings = Math.round(takings);
    lines.push({ text: `${o.says} ${formatKg(most - left)} of your dried ginger for ${money(takings)}.`, severity: 'good' });
    next = recordLedgerEntry(earn(next, takings), { id: `day-${s.day}-${o.id}`, day: s.day, category: 'domesticSales', amount: takings, description: o.of });
  }
  return next;
}

/** Nightly takings from livestock and side businesses, and what they do for the farm. */
export function tickEstate(s: GameState, lines: LogLine[]): GameState {
  s = helpFarm(s, lines);
  const income = estateIncome(s.estate);
  if (!income) return s;
  const earners = ESTATE_ITEMS.filter(i => i.income && s.estate.owned.includes(i.id));
  lines.push({ text: `Your ${listSome(earners.map(i => i.label.toLowerCase()), 5)} brought in ${money(income)}.`, severity: 'info' });
  return recordLedgerEntry(earn(s, income), {
    id: `day-${s.day}-estate`, day: s.day, category: 'domesticSales', amount: income, description: 'Livestock and side businesses',
  });
}
