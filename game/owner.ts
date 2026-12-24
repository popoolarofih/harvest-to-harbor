// Taking money out of the farm, selling shares in it, and the farmer's own life. The farm's cash and the farmer's
// purse are two separate pots: every move between them goes through the ledger.
import { STARTING_CASH, compoundSite } from './config';
import { ESTATE_ITEMS } from './estateData';
import { dailyFixedCosts, totalDebt, totalWages } from './finance';
import { calculateAccountsReceivable, calculateContractLiabilities, calculateEquipmentValuation, calculateInventoryValuation, netProfitBetween, recordLedgerEntry } from './ledger';
import {
  JOBS, LIVINGS, MAX_SOLD, OWNER_TAX, OWN_THINGS, PAY_CHOICES, SHARE_CHOICES, SHARE_NIGHTS, TREATS, TREAT_NIGHTS, investorById, jobById, livingOf, ownThing, ownerPay, soldPct,
  type InvestorProfile,
} from './ownerData';
import { createRng } from './rng';
import { addXp, clamp, fail, log, money } from './state';
import type { GameState, InvestorId, JobId, LedgerCategory, LivingId, LogLine, OwnerState, OwnThingId, TreatId } from './types';

const patch = (s: GameState, p: Partial<OwnerState>): GameState => ({ ...s, owner: { ...s.owner, ...p } });
const round = (n: number, to = 1_000) => Math.round(n / to) * to;
/** Moves farm cash without calling it a sale or a cost: this is money between the farm and its owners. */
function move(s: GameState, category: LedgerCategory, amount: number, description: string, referenceId?: string): GameState {
  const into = category === 'ownerCapital' || category === 'investorCapital';
  return recordLedgerEntry({ ...s, cash: s.cash + (into ? amount : -amount) }, { id: `${category}-${s.day}-${s.ledger.length}`, day: s.day, category, amount, referenceId, description });
}

// ---- Profit ----
/** Profit the farm has made and not yet shared out. Money put in or borrowed is never counted as profit. */
export function profitLeft(s: GameState): number {
  const booked = netProfitBetween(s, 1, s.day) - s.owner.shared;
  // Prizes and gifts never reach the books, but cash above what was put in or borrowed can only have been earned.
  return Math.max(0, Math.round(Math.max(booked, s.cash - STARTING_CASH - totalDebt(s) - s.owner.capital)));
}
/** Cash the farm should not part with: three nights of bills, loans about to fall due, and advances still to be delivered on. */
export const cashToKeep = (s: GameState) =>
  Math.round(3 * dailyFixedCosts(s) + s.loans.filter(l => l.dueDay - s.day <= 14).reduce((t, l) => t + l.balance, 0) + calculateContractLiabilities(s));
export const canShare = (s: GameState) => Math.max(0, Math.min(profitLeft(s), Math.round(s.cash) - cashToKeep(s)));

/** Who gets what when `amount` of profit is shared out. */
export function sharePlan(s: GameState, amount: number) {
  const investors = s.owner.investors.map(i => ({ id: i.id, amount: Math.round((amount * i.stake) / 100) }));
  const mine = amount - investors.reduce((t, i) => t + i.amount, 0), tax = Math.round(mine * OWNER_TAX);
  return { amount, investors, toInvestors: amount - mine, mine, tax, net: mine - tax };
}

export function shareProfit(s: GameState, wanted: number): GameState {
  const most = canShare(s), amount = Math.round(wanted);
  if (!(amount > 0) || !most) return fail(s, profitLeft(s) ? 'The farm needs its cash for wages, loans and orders first.' : 'There is no profit to share out yet.');
  if (amount > most) return fail(s, `The farm can spare ${money(most)} right now.`);
  const plan = sharePlan(s, amount);
  let next = move(s, 'ownerDrawings', plan.mine, 'Profit paid to you');
  for (const i of plan.investors) if (i.amount) next = move(next, 'dividends', i.amount, `Profit paid to ${investorById(i.id)!.name}`, i.id);
  next = patch(next, {
    purse: s.owner.purse + plan.net, received: s.owner.received + plan.net, shared: s.owner.shared + amount, lastShareDay: s.day,
    investors: s.owner.investors.map((i, n) => ({ ...i, received: i.received + plan.investors[n].amount, lastPaidDay: s.day, waiting: false })),
  });
  const rest = plan.toInvestors ? ` Investors got ${money(plan.toInvestors)}.` : '';
  return { ...log(next, { text: `Shared out ${money(amount)} of profit. You took home ${money(plan.net)} after tax.${rest}`, severity: 'good' }), toast: `${money(plan.net)} is in your own purse.${rest}` };
}

export function setOwnerPay(s: GameState, pay: number): GameState {
  if (!PAY_CHOICES.includes(pay)) return s;
  return { ...patch(s, { pay }), toast: pay ? `The farm pays you ${money(pay)} a night from tonight.` : 'The farm no longer pays you a wage.' };
}
export function setShareOut(s: GameState, sharePct: number): GameState {
  if (!SHARE_CHOICES.includes(sharePct)) return s;
  return { ...patch(s, { sharePct }), toast: sharePct ? `${sharePct * 100}% of the profit is shared out every two weeks.` : 'Profit is shared out only when you say so.' };
}
export function putMoneyIn(s: GameState, wanted: number): GameState {
  const amount = Math.round(Math.min(wanted, s.owner.purse));
  if (!(amount > 0)) return fail(s, 'Your own purse is empty.');
  const next = move(s, 'ownerCapital', amount, 'Your own money put into the farm');
  return { ...log(patch(next, { purse: s.owner.purse - amount, capital: s.owner.capital + amount }), { text: `You put ${money(amount)} of your own money into the farm.`, severity: 'info' }), toast: `${money(amount)} moved from your purse to the farm.` };
}

// ---- Investors ----
/** Two hectares and a name people trust, before anything is built on it. */
const LAND_VALUE = 1_000_000;
/** What the whole farm would fetch: what it owns less what it owes, plus three months of recent profit. */
export function farmValue(s: GameState): number {
  const owns = s.cash + calculateAccountsReceivable(s) + calculateInventoryValuation(s) + calculateEquipmentValuation(s) - totalDebt(s) - calculateContractLiabilities(s);
  const land = LAND_VALUE + (s.compounds ?? []).reduce((t, c) => t + compoundSite(c.site).cost, 0);
  const sideWork = ESTATE_ITEMS.reduce((t, i) => t + (i.income && s.estate.owned.includes(i.id) ? i.cost : 0), 0);
  // A new farm has little to show yet, so one good sale does not make it look like a gold mine.
  const monthly = netProfitBetween(s, s.day - 29, s.day);
  return Math.max(500_000, round(owns + land + sideWork + 3 * Math.max(0, monthly), 10_000));
}
/** What an investor would pay today, and for how much of the farm. The biggest farms cost more than they carry, so they take a smaller part. */
export function investorOffer(s: GameState, i: InvestorProfile) {
  const value = farmValue(s) * i.offer, full = (value * i.stake) / (100 - i.stake);
  if (full <= i.most) return { stake: i.stake, amount: round(full, 10_000) };
  return { stake: Math.max(0.1, Math.round((i.most / (value + i.most)) * 1_000) / 10), amount: i.most };
}
export function investorBlocked(s: GameState, i: InvestorProfile): string | null {
  if (s.owner.investors.some(x => x.id === i.id)) return `${i.name} already owns part of the farm.`;
  if (s.level < i.minLevel) return `Talks to farms at Level ${i.minLevel} and up`;
  if (soldPct(s) + investorOffer(s, i).stake > MAX_SOLD) return 'You would lose control of the farm';
  return null;
}
export function acceptInvestor(s: GameState, id: InvestorId): GameState {
  const i = investorById(id);
  if (!i) return s;
  const why = investorBlocked(s, i);
  if (why) return fail(s, `${why}.`.replace('..', '.'));
  const { stake, amount } = investorOffer(s, i);
  const next = patch(move(s, 'investorCapital', amount, `${i.name} bought ${stake}% of the farm`, id), {
    capital: s.owner.capital + amount, investors: [...s.owner.investors, { id, stake, paid: amount, sinceDay: s.day, lastPaidDay: s.day, received: 0, waiting: false }],
  });
  return { ...addXp(log({ ...next, reputation: s.reputation + 2 }, { text: `${i.name} put ${money(amount)} into the farm for ${stake}% of it.`, severity: 'good' }), 60), toast: `${i.name}: "${i.hello}"` };
}
/** Buying someone out: a fair price for their part, and never less than a decent return on what they put in. */
export function buyBackPrice(s: GameState, id: InvestorId): number {
  const held = s.owner.investors.find(i => i.id === id);
  return held ? round(Math.max(held.paid * 1.15, (farmValue(s) * held.stake * 1.1) / 100), 10_000) : 0;
}
export function buyBackShares(s: GameState, id: InvestorId): GameState {
  const held = s.owner.investors.find(i => i.id === id), i = investorById(id);
  if (!held || !i) return s;
  const price = buyBackPrice(s, id);
  if (s.cash < price) return fail(s, `Not enough cash. You need ${money(price)}.`);
  const next = patch(move(s, 'shareBuyback', price, `Bought back ${held.stake}% from ${i.name}`, id), { capital: s.owner.capital - held.paid, investors: s.owner.investors.filter(x => x.id !== id) });
  return { ...log(next, { text: `You bought ${i.name}’s ${held.stake}% back for ${money(price)}.`, severity: 'info' }), toast: `That ${held.stake}% of the farm is yours again.` };
}

// ---- Life outside the farm ----
export function jobBlocked(s: GameState, id: JobId): string | null {
  const j = jobById(id);
  if (!j) return 'That work is not on offer';
  if (s.level < j.minLevel) return `Opens at Level ${j.minLevel}`;
  return j.needs && !s.estate.owned.includes(j.needs) ? 'Needs your own okada' : null;
}
/** Take up a job, or null to stop working outside the farm. */
export function setJob(s: GameState, id: JobId | null): GameState {
  if (!id) return s.owner.job ? { ...patch(s, { job: null }), toast: 'Your days belong to the farm again.' } : s;
  const j = JOBS.find(x => x.id === id), why = jobBlocked(s, id);
  if (!j || why) return fail(s, `${why}.`);
  return { ...patch(s, { job: id, jobSince: s.day }), toast: `${j.label}: ${money(j.pay)} a night for you, ${j.energy} less energy each morning.` };
}
export function buyOwnThing(s: GameState, id: OwnThingId): GameState {
  const t = OWN_THINGS.find(x => x.id === id);
  if (!t || s.owner.things.includes(id)) return s;
  if (s.level < t.minLevel) return fail(s, `Opens at Level ${t.minLevel}.`);
  if (s.owner.purse < t.cost) return fail(s, `You need ${money(t.cost - s.owner.purse)} more of your own money.`);
  return { ...log(patch(s, { purse: s.owner.purse - t.cost, things: [...s.owner.things, id] }), { text: `You bought a business of your own: ${t.label.toLowerCase()}.`, severity: 'good' }), toast: `${t.label} is yours. It brings you ${money(t.income)} a night.` };
}
export function setLiving(s: GameState, id: LivingId): GameState {
  const l = LIVINGS.find(x => x.id === id);
  if (!l || l.id === s.owner.living) return s;
  if (s.owner.purse < l.cost) return fail(s, `Your purse can't cover ${money(l.cost)} a night yet.`);
  return { ...patch(s, { living: id }), toast: l.cost ? `Home now costs you ${money(l.cost)} a night.` : 'Back to simple living.' };
}
export const treatReadyIn = (s: GameState) => (s.owner.lastTreatDay ? Math.max(0, s.owner.lastTreatDay + TREAT_NIGHTS - s.day) : 0);
export function giveTreat(s: GameState, id: TreatId): GameState {
  const t = TREATS.find(x => x.id === id);
  if (!t) return s;
  const wait = treatReadyIn(s);
  if (wait) return fail(s, `Everyone is still talking about the last one. Ask again in ${wait} day${wait > 1 ? 's' : ''}.`);
  if (s.owner.purse < t.cost) return fail(s, `You need ${money(t.cost - s.owner.purse)} more of your own money.`);
  return { ...patch(s, { purse: s.owner.purse - t.cost, mood: Math.min(100, s.owner.mood + t.mood), lastTreatDay: s.day }), toast: `${t.label}. ${t.blurb}` };
}

/** The farmer's own evening: pay and profit from the farm, money from outside it, the cost of home, and how everyone feels. */
export function tickOwner(s: GameState, lines: LogLine[]): GameState {
  // Its own dice, so adding this left the weather and events in existing seasons unchanged.
  const rng = createRng(s.rng ^ 0x0a11ce);
  let next = s;
  const inn: string[] = [], out: string[] = [];
  let earned = 0;
  const pay = ownerPay(s);
  if (pay && s.cash >= pay + totalWages(s)) {
    const net = Math.round(pay * (1 - OWNER_TAX));
    next = recordLedgerEntry({ ...next, cash: next.cash - pay, finance: { ...next.finance, expenses: next.finance.expenses + pay } }, { id: `day-${s.day}-owner-pay`, day: s.day, category: 'ownerPay', amount: pay, description: 'Your own wage' });
    next = patch(next, { purse: next.owner.purse + net, received: next.owner.received + net });
    inn.push(`${money(net)} wage from the farm`);
  } else if (pay) lines.push({ text: 'The farm could not pay your own wage tonight and keep tomorrow’s wages safe.', severity: 'warning' });

  const job = jobById(s.owner.job);
  if (job) {
    earned += job.pay; inn.push(`${money(job.pay)} from ${job.label.toLowerCase()}`);
    if (job.reputation && s.day > s.owner.jobSince && (s.day - s.owner.jobSince) % 7 === 0) next = { ...next, reputation: next.reputation + 1 };
  }
  for (const id of s.owner.things) {
    const t = ownThing(id);
    if (!t) continue;
    if (t.trouble && rng.chance(t.trouble.chance)) {
      const bill = Math.min(t.trouble.bill, next.owner.purse + earned);
      earned -= bill; lines.push({ text: `${t.trouble.text}: it cost you ${money(bill)} and earned nothing tonight.`, severity: 'warning' });
    } else { earned += t.income; inn.push(`${money(t.income)} from the ${t.label.toLowerCase()}`); }
  }
  let purse = next.owner.purse + earned, living = livingOf(s);
  if (living.cost > purse) {
    lines.push({ text: 'Your purse ran dry, so home is back to simple living.', severity: 'warning' });
    living = LIVINGS[0];
  }
  if (living.cost) { purse -= living.cost; out.push(`${money(living.cost)} went on home`); }
  const goal = living.mood - (job?.energy ?? 0) * 0.6, before = next.owner.mood;
  const mood = clamp(before + clamp(goal - before, -2, 2), 0, 100);
  next = patch(next, { purse, living: living.id, mood });
  if (before >= 30 && mood < 30) lines.push({ text: 'Things are strained at home. You wake up tired: spend some time and money on the family.', severity: 'warning' });

  // Profit day, if the farmer has set one.
  if (s.owner.sharePct && s.day - s.owner.lastShareDay >= SHARE_NIGHTS) {
    const amount = round(Math.min(canShare(next), profitLeft(next) * s.owner.sharePct));
    if (amount >= 5_000) {
      const plan = sharePlan(next, amount);
      next = shareProfit(next, amount);
      inn.push(`${money(plan.net)} of the farm’s profit`);
      if (plan.toInvestors) lines.push({ text: `Investors were paid ${money(plan.toInvestors)} of the profit.`, severity: 'info' });
    }
  }
  // Investors who hear nothing while the farm does well stop helping until they are paid.
  const good = next.owner.investors.length ? profitLeft(next) >= 50_000 : false;
  next = patch(next, { investors: next.owner.investors.map(i => {
    const who = investorById(i.id);
    if (i.waiting || !good || !who || s.day - i.lastPaidDay < who.patience) return i;
    lines.push({ text: `${who.name} has waited ${s.day - i.lastPaidDay} days for a share of the profit and has stopped helping until it comes.`, severity: 'warning' });
    return { ...i, waiting: true };
  }) });
  if (inn.length || out.length) lines.push({ text: `Your own purse: ${[...inn, ...out].join(', ')}.`, severity: 'info' });
  return next;
}
