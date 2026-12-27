// The calendar: three festivals a farm year, each seen coming in time to get ready for it.
import { addBond, gain, pay } from './adventure';
import { calendar, farmYear, festivalById, festivalOn, festivalPrice, planFor } from './festivalData';
import { FOLK } from './people';
import { gradeForBatch, gradeLabel } from './quality';
import type { Rng } from './rng';
import { addXp, blocked, fail, formatKg, money } from './state';
import type { Batch, FestivalId, FestivalState, GameState, LogLine, PersonId } from './types';
import { bigMoney, tell } from './villageData';

const patch = (s: GameState, p: Partial<FestivalState>): GameState => ({ ...s, village: { ...s.village, fair: { ...s.village.fair, ...p } } });
const villagers = Object.keys(FOLK).filter(id => FOLK[id as keyof typeof FOLK].where === 'world') as PersonId[];
const cheer = (s: GameState, morale: number): GameState => ({ ...s, crew: s.crew.map(w => ({ ...w, morale: Math.min(100, w.morale + morale) })) });
const cheerHome = (s: GameState, mood: number): GameState => ({ ...s, owner: { ...s.owner, mood: Math.min(100, s.owner.mood + mood) } });

export const planCost = (s: GameState, id: FestivalId, plan: number) => bigMoney(s, festivalById(id).plans[plan - 1]?.cost ?? 0);

/** Arrange something for the next time a festival comes round. */
export function planFestival(s: GameState, id: FestivalId, plan: number): GameState {
  const next = calendar(s.day).find(c => c.festival.id === id)!, item = next.festival.plans[plan - 1];
  if (!item) return fail(s, 'That can’t be arranged.');
  if (!next.open) return fail(s, `It is too early to arrange anything for the ${next.festival.name}.`);
  if (planFor(s, id, next.year)) return fail(s, `You have already arranged something for the ${next.festival.name}.`);
  const cost = planCost(s, id, plan), why = blocked(s, { cash: cost });
  if (why) return fail(s, why);
  return { ...patch(pay(s, cost, 0, `${next.festival.name}: ${item.label.toLowerCase()}`), { plans: { ...s.village.fair.plans, [`${id}:${next.year}`]: plan } }), toast: `${item.label}: arranged for day ${next.day}.` };
}

/** Ginger the judges will look at. */
export const showable = (b: Batch) => (b.product === 'fresh' || b.product === 'dried') && b.kg >= SHOW_KG;
export const SHOW_KG = 5;
export const showPrize = (s: GameState, place: number) => bigMoney(s, [250_000, 100_000, 40_000][place - 1] ?? 0);

/** Put a few kilos of a batch on the judges' table. A better one can take its place until the day. */
export function enterShow(s: GameState, batchId: number): GameState {
  const next = calendar(s.day).find(c => c.festival.id === 'show')!, b = s.batches.find(x => x.id === batchId);
  if (!next.open) return fail(s, 'The judges are not taking entries yet.');
  if (!b || !showable(b)) return fail(s, `The judges need ${SHOW_KG} kg of fresh or dried ginger.`);
  const label = `${gradeLabel(gradeForBatch(b))} ${b.product === 'fresh' ? 'fresh' : 'dried'} ginger`;
  const batches = s.batches.map(x => (x.id === b.id ? { ...x, kg: x.kg - SHOW_KG } : x)).filter(x => x.kg > 0.05);
  return { ...patch({ ...s, batches }, { entry: { year: next.year, label, quality: Math.round(b.quality) } }), toast: `${formatKg(SHOW_KG)} of ${label} entered for the show on day ${next.day}.` };
}

function judge(s: GameState, dice: Rng): GameState {
  const { fair, rival } = s.village, entry = fair.entry?.year === farmYear(s.day) ? fair.entry : null;
  const table = [
    { name: 'Mama Ladi, Kagoro', score: Math.round(dice.range(66, 84)) }, { name: 'Zonkwa young farmers', score: Math.round(dice.range(54, 78)) }, { name: 'Danjuma & Sons, Kachia', score: Math.round(dice.range(60, 82)) },
    ...(rival.deal === 'bought' ? [] : [{ name: 'Bulus Kantiok', score: Math.round(dice.range(76, 93)) }]),
    ...(entry ? [{ name: s.profile.farmName, score: Math.min(100, Math.round(entry.quality + dice.range(-3, 3))), you: true }] : []),
  ].sort((a, b) => b.score - a.score || Number('you' in b) - Number('you' in a));
  const place = table.findIndex(r => 'you' in r) + 1, bulus = table.findIndex(r => r.name === 'Bulus Kantiok') + 1, from = { face: 'dr-zainab-bello', name: 'Dr Zainab Bello', role: 'Chief judge, ginger show' };
  let next = patch(s, { entry: null, best: entry && place ? (fair.best ? Math.min(fair.best, place) : place) : fair.best, trophies: fair.trophies + (place === 1 ? 1 : 0) });
  if (!place) return tell(next, { from, title: 'The ginger show', text: `${table[0].name} took first prize. Nobody saw your ginger, because you did not put any in. The table will be here again next year.`, good: false, board: table });
  if (bulus) next = { ...next, village: { ...next.village, rival: { ...rival, yours: rival.yours + (place < bulus ? 1 : 0), theirs: rival.theirs + (place > bulus ? 1 : 0) } } };
  const prize = showPrize(s, place);
  if (prize) next = addXp(gain({ ...next, reputation: next.reputation + [0, 10, 5, 2][place] }, prize, `Ginger show, prize for place ${place}`), [0, 300, 150, 80][place]);
  const beat = bulus && place < bulus ? ' Bulus is studying his shoes.' : '';
  return tell(next, {
    from, good: place <= 3, board: table, title: place === 1 ? 'First prize!' : place <= 3 ? `You took ${place === 2 ? 'second' : 'third'} place` : 'The ginger show',
    text: place === 1 ? `Best ginger on the table, and it was not close to argue about. ${money(prize)} and the trophy are yours.${beat}` : prize ? `The judges liked your ${entry!.label}. You win ${money(prize)}.${beat}` : `Your ${entry!.label} came ${place}th. Judges look only at quality: harvest at the peak, and enter before it ages.`,
  });
}

/** Opens and closes festivals, and says so. */
export function tickFestivals(s: GameState, dice: Rng, lines: LogLine[]): GameState {
  for (const c of calendar(s.day)) {
    if (c.open && c.inDays === c.festival.ahead) lines.push({ text: `The ${c.festival.name} is in ${c.inDays} days. See the village calendar.`, severity: 'info' });
    if (c.inDays === 1) lines.push({ text: `The ${c.festival.name} is tomorrow.`, severity: 'good' });
  }
  const f = festivalOn(s.day), was = festivalOn(s.day - 1), year = farmYear(s.day);
  if (was && !f) lines.push({ text: `The ${was.name} is over for this year.`, severity: 'info' });
  if (!f || was) return s;
  const plan = planFor(s, f.id, year), from = { face: 'titi', name: 'Mama Titi', role: 'Queen of Kafanchan Junction' };
  lines.push({ text: `The ${f.name} is today.`, severity: 'good' });
  if (f.id === 'show') return judge(s, dice);
  if (f.id === 'christmas') return tell(s, {
    from, good: true, title: 'The Christmas market is open',
    text: `Four days, and every trader pays ${Math.round((festivalPrice(s, 'fresh') - 1) * 100)}% above the usual price for ginger, soya flour and oil. ${plan ? 'Your stall is on the main road, right beside mine.' : 'Bring what you have saved.'}`,
  });
  let next = cheerHome(cheer(s, [4, 6, 18, 30][plan]), [6, 8, 14, 20][plan]);
  next = { ...next, reputation: next.reputation + [0, 2, 6, 12][plan] };
  if (plan === 3) for (const id of villagers) next = addBond(next, id, 6);
  return tell(next, {
    from, good: true, title: 'New Yam Festival',
    text: [
      'Come and eat! Everyone is under the baobab. Next year, bring something: people notice.', 'You brought yams, and you peeled them too. The elders saw it.',
      'Three hundred plates, and nobody went home hungry. They are saying your farm’s name with their mouths full.', 'The masquerade danced from the junction to your gate! The children will talk about you until next year.',
    ][plan],
  });
}
