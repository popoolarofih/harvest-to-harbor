import { recordLedgerEntry } from './ledger';
import { addXp, blocked, earn, fail, log, money, spend } from './state';
import { ESTATE_ITEMS, estateIncome, estateItem, type EstateId } from './estateData';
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

/** Nightly takings from livestock and side businesses. */
export function tickEstate(s: GameState, lines: LogLine[]): GameState {
  const income = estateIncome(s.estate.owned);
  if (!income) return s;
  const earners = ESTATE_ITEMS.filter(i => i.income && s.estate.owned.includes(i.id));
  lines.push({ text: `Your ${earners.map(i => i.label.toLowerCase()).join(', ')} brought in ${money(income)}.`, severity: 'info' });
  return recordLedgerEntry(earn(s, income), {
    id: `day-${s.day}-estate`, day: s.day, category: 'domesticSales', amount: income, description: 'Livestock and side businesses',
  });
}
