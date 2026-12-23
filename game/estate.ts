import { recordLedgerEntry } from './ledger';
import { GRADE_MULT, SAFE_MOISTURE } from './config';
import { gradeForBatch } from './quality';
import { addXp, blocked, earn, fail, formatKg, log, money, spend, storedKg, tankCapacity, warehouseCapacity } from './state';
import { ESTATE_ITEMS, estatePerk, estateIncome, estateItem, type EstateId } from './estateData';
import type { GameState, LogLine } from './types';

export const ownsEstate = (s: GameState, id: EstateId) => s.estate.owned.includes(id);

/** Why something can't be bought right now (ignoring cash), or null. */
export function estateBlocked(s: GameState, id: EstateId): string | null {
  const item = estateItem(id);
  if (ownsEstate(s, id)) return `You already own the ${item.label.toLowerCase()}.`;
  if (item.requires && !ownsEstate(s, item.requires)) return `Needs: ${estateItem(item.requires).label}`;
  return s.level < item.minLevel ? `Unlocks at Level ${item.minLevel}` : null;
}

export function buyEstate(s: GameState, id: EstateId): GameState {
  const item = estateItem(id);
  const why = estateBlocked(s, id) ?? blocked(s, { cash: item.cost });
  if (why) return fail(s, why);
  let next: GameState = {
    ...spend(s, item.cost),
    estate: { ...s.estate, owned: [...s.estate.owned, id] },
    reputation: s.reputation + (item.reputation ?? 0),
    // Comforts lift tonight's rest, but the farmer feels the difference right away.
    energy: s.energy + (item.energy ?? 0),
  };
  next = recordLedgerEntry(next, {
    id: `estate-${id}`, day: s.day, category: 'capitalExpenditure', amount: item.cost, referenceId: id, description: `Bought ${item.label}`,
  });
  next = log(next, { text: `${item.icon} ${item.label} (${money(item.cost)}): ${item.blurb}`, severity: 'good' });
  return addXp({ ...next, toast: `${item.icon} ${item.label} is yours!` }, Math.min(250, 20 + Math.round(item.cost / 25_000)));
}

/** Free inputs stop arriving at this many bags, so they never crowd out the harvest. */
const SPARE_BAGS = 6;
export const STALL_KG = 15, STALL_PREMIUM = 1.3;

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
  const bag = (item: 'fertilizer' | 'compost', from: string) => {
    if (next.stock[item] >= SPARE_BAGS || !room()) return;
    next = { ...next, stock: { ...next.stock, [item]: next.stock[item] + 1 } }; gifts.push(`a bag of ${item} from the ${from}`);
  };
  if (estatePerk(s, 'hens') && s.day % 2 === 0) bag('fertilizer', 'hens');
  if (estatePerk(s, 'cattle')) bag('compost', 'cattle');
  if (estatePerk(s, 'fishpond') && next.water < tankCapacity(next)) {
    const water = Math.min(tankCapacity(next), next.water + 300);
    gifts.push(`${Math.round(water - next.water)} L of pond water`); next = { ...next, water };
  }
  if (gifts.length) lines.push({ text: `Your homestead gave the farm ${gifts.join(', ')}.`, severity: 'info' });

  if (estatePerk(s, 'stall')) {
    let left = STALL_KG, takings = 0;
    for (const b of stallStock(next)) {
      if (left <= 0) break;
      const kg = Math.min(b.kg, left);
      left -= kg; takings += kg * next.market.dried * GRADE_MULT[gradeForBatch(b)] * STALL_PREMIUM;
      next = { ...next, batches: b.kg - kg > 1 ? next.batches.map(x => (x.id === b.id ? { ...x, kg: x.kg - kg } : x)) : next.batches.filter(x => x.id !== b.id) };
    }
    if (takings) {
      takings = Math.round(takings);
      lines.push({ text: `The roadside stall sold ${formatKg(STALL_KG - left)} of your dried ginger for ${money(takings)}.`, severity: 'good' });
      next = recordLedgerEntry(earn(next, takings), { id: `day-${s.day}-stall`, day: s.day, category: 'domesticSales', amount: takings, description: 'Roadside stall: own dried ginger' });
    }
  }
  return next;
}

/** Nightly takings from livestock and side businesses, and what they do for the farm. */
export function tickEstate(s: GameState, lines: LogLine[]): GameState {
  s = helpFarm(s, lines);
  const income = estateIncome(s.estate.owned);
  if (!income) return s;
  const earners = ESTATE_ITEMS.filter(i => i.income && s.estate.owned.includes(i.id));
  lines.push({ text: `Your ${earners.map(i => i.label.toLowerCase()).join(', ')} brought in ${money(income)}.`, severity: 'info' });
  return recordLedgerEntry(earn(s, income), {
    id: `day-${s.day}-estate`, day: s.day, category: 'domesticSales', amount: income, description: 'Livestock and side businesses',
  });
}
