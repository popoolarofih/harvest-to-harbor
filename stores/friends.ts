'use client';
import { create } from 'zustand';
import {
  OFFER_LIMIT, buyFromFriend, cleanCard, cleanOffer, dayIdAt, farmSnapshot, farmValue, friendScore, isBoosted, isCode, makeCode, offerBlocked, openGift, paidByFriend, publicName, putUpBatch, settleContest, takeBackOffer, thanksForHelping,
  tidyCode, weekIdAt, weekSales, type FriendCard, type GiftId, type Offer,
} from '../game/simulation';
import { cloudConfigured, loadFirebase, type Firebase } from '../lib/firebase';
import { useCloud } from './cloud';
import { gameOf, useGameStore } from './gameStore';
import { endVisit, startVisit, useSession } from './session';

// Friends never need to be online together. Each player keeps a card friends can read; presents, help and goods for
// sale wait on it until the other player next looks. firestore.rules decides who may read and write what.

export type Link = { card: FriendCard; pair: string; state: 'friends' | 'asked' | 'wants' };
export interface Present { id: string; from: string; item: string }
export type MyOffer = Offer & { buyer: string | null };
export interface RankRow { uid: string; name: string; sales: number; level: number; avatar: string; skin: number; mine: boolean }
interface Friends {
  state: 'idle' | 'loading' | 'ready' | 'error';
  /** Null until the player has chosen to join. */
  code: string | null;
  links: Link[]; waiting: number; gifts: Present[]; mine: MyOffer[]; market: Offer[];
  rank: RankRow[] | null;
  /** Today's presents and help already sent, as "gift:uid" and "help:uid". */
  sent: string[];
  /** A code that came with the link the player opened. */
  invited: string | null;
  busy: string | null; note: string | null; error: string | null;
}
const EMPTY: Friends = { state: 'idle', code: null, links: [], waiting: 0, gifts: [], mine: [], market: [], rank: null, sent: [], invited: null, busy: null, note: null, error: null };
export const useFriends = create<Friends>(() => ({ ...EMPTY }));
export const FRIEND_LIMIT = 50;

/** A sentence meant for the player, as opposed to something breaking. */
class Told extends Error {}
function words(e: unknown): string {
  if (e instanceof Told) return e.message;
  const code = (e as { code?: string })?.code ?? '';
  console.error('Friends', code || e);
  if (code.includes('permission-denied')) return 'That is not possible any more. Refresh to see what has changed.';
  if (code.includes('unavailable') || code.includes('network') || code.includes('deadline')) return 'You seem to be offline. Your farm is fine; try again when you are connected.';
  if (code.includes('resource-exhausted')) return 'Friends is very busy today. Try again tomorrow.';
  return 'That did not work. Try again in a minute.';
}

interface Here extends Firebase { uid: string }
async function here(): Promise<Here> {
  const uid = useCloud.getState().user?.uid;
  if (!uid) throw new Told('Sign in first.');
  return { ...await loadFirebase(), uid };
}
const pairId = (a: string, b: string) => [a, b].sort().join('_');
const game = () => useGameStore.getState();
const online = (fn: Parameters<ReturnType<typeof game>['online']>[0]) => game().online(fn);
const nameOf = (uid: string) => useFriends.getState().links.find(l => l.card.uid === uid)?.card.name ?? 'A friend';

/** One action at a time, with its name in `busy` so the button that started it can show it. */
async function act(name: string, run: (h: Here) => Promise<string | void>): Promise<boolean> {
  if (useFriends.getState().busy) return false;
  useFriends.setState({ busy: name, error: null, note: null });
  try { const note = await run(await here()); useFriends.setState({ note: note || null }); return true; }
  catch (e) { useFriends.setState({ error: words(e) }); return false; }
  finally { useFriends.setState({ busy: null }); }
}

function cardData(h: Here, code: string) {
  const s = gameOf(game());
  return {
    code, name: s.profile.farmerName.trim().slice(0, 24), farm: s.profile.farmName.trim().slice(0, 40), emblem: s.profile.emblem, avatar: s.profile.avatar, skin: s.profile.skinTone,
    hat: s.shop.hat, level: s.level, day: s.day, value: Math.round(farmValue(s)), snapshot: farmSnapshot(s), updatedAt: h.dbSdk.serverTimestamp(),
  };
}

let sharedAt = 0;
/** Brings the card friends see, and this week's ranking, up to date. */
async function shareCard(h: Here, code: string) {
  if (useSession.getState().phase !== 'playing') return;
  game().checkCalendar();
  const { doc, setDoc, deleteDoc } = h.dbSdk, s = gameOf(game()), sales = weekSales(s), rank = doc(h.db, 'ranks', h.uid);
  sharedAt = Date.now();
  await setDoc(doc(h.db, 'players', h.uid), cardData(h, code));
  if (isBoosted(s)) await deleteDoc(rank);
  else if (sales > 0) await setDoc(rank, { week: s.week.id, sales, level: s.level, avatar: s.profile.avatar, skin: s.profile.skinTone });
}

async function fetchAll(h: Here) {
  const { collection, doc, getDoc, getDocs, query, where } = h.dbSdk, me = await getDoc(doc(h.db, 'players', h.uid));
  if (!me.exists()) { useFriends.setState(f => ({ ...EMPTY, state: 'ready', invited: f.invited, busy: f.busy })); return; }
  const code = me.data().code as string;
  const [pairs, gifts, mine] = await Promise.all([
    getDocs(query(collection(h.db, 'friends'), where('members', 'array-contains', h.uid))),
    getDocs(collection(h.db, 'players', h.uid, 'gifts')),
    getDocs(collection(h.db, 'players', h.uid, 'offers')),
  ]);
  const read = await Promise.all(pairs.docs.map(async p => {
    const d = p.data() as { members: string[]; from: string; ok: boolean }, uid = d.members.find(m => m !== h.uid)!;
    const state = d.ok ? 'friends' : d.from === h.uid ? 'asked' : 'wants';
    // Until they say yes, their card stays closed to us.
    if (state === 'asked') return { uid, pair: p.id, state, card: null, offers: [] };
    const [card, offers] = await Promise.all([
      getDoc(doc(h.db, 'players', uid)).catch(() => null),
      state === 'friends' ? getDocs(collection(h.db, 'players', uid, 'offers')).catch(() => null) : null,
    ]);
    const c = card?.exists() ? cleanCard(uid, { ...card.data(), seenAt: card.data().updatedAt?.toMillis?.() ?? 0 }) : null;
    return { uid, pair: p.id, state, card: c, offers: offers?.docs.filter(o => o.data().buyer === null).map(o => cleanOffer(o.id, uid, o.data())) ?? [] };
  }));
  const today = dayIdAt(Date.now()), links = read.flatMap(r => (r.card ? [{ card: r.card, pair: r.pair, state: r.state as Link['state'] }] : []));
  // Presents already opened are cleared once their day has passed.
  const old = gifts.docs.filter(g => g.data().open && g.data().day < today);
  void Promise.all(old.map(g => h.dbSdk.deleteDoc(g.ref))).catch(() => { /* next time */ });
  useFriends.setState({
    state: 'ready', code, links: links.sort((a, b) => Number(b.state === 'wants') - Number(a.state === 'wants') || b.card.value - a.card.value),
    waiting: read.filter(r => r.state === 'asked').length, gifts: gifts.docs.filter(g => !g.data().open).map(g => ({ id: g.id, from: g.data().from, item: g.data().item })),
    mine: mine.docs.flatMap(o => { const c = cleanOffer(o.id, h.uid, o.data()); return c ? [{ ...c, buyer: (o.data().buyer as string | null) ?? null }] : []; }),
    market: read.flatMap(r => r.offers.filter(o => o !== null)),
  });
  if (Date.now() - sharedAt > 60_000) await shareCard(h, code);
  // Last week's contest is settled the first time friends are looked up in the new week.
  const last = game().village.contest.last?.week;
  if (last) online(s => settleContest(s, links.filter(l => l.state === 'friends').map(l => ({ name: l.card.name, score: friendScore(l.card, last) ?? 0 }))));
}

/** Fetches friends, presents and goods for sale. */
export async function loadFriends() {
  if (!cloudConfigured || !useCloud.getState().user || useFriends.getState().state === 'loading') return;
  useFriends.setState({ state: 'loading', error: null });
  try { await fetchAll(await here()); }
  catch (e) { useFriends.setState({ state: 'error', error: words(e) }); }
}

/** Gives the player a code and a card friends can see. */
export const joinFriends = () => act('join', async h => {
  const { doc, setDoc } = h.dbSdk;
  for (let tries = 0; ; tries++) {
    const code = makeCode();
    // A taken code can't be claimed twice, so a refusal just means trying another.
    try { await setDoc(doc(h.db, 'codes', code), { uid: h.uid }); } catch (e) { if (tries > 3 || !String((e as { code?: string }).code).includes('permission')) throw e; continue; }
    await shareCard(h, code);
    break;
  }
  await fetchAll(h);
});

export const addFriend = (typed: string) => act('add', async h => {
  const { doc, getDoc, setDoc, serverTimestamp, updateDoc } = h.dbSdk, code = tidyCode(typed), f = useFriends.getState();
  if (!isCode(code)) throw new Told('A friend code has 6 letters and numbers. Check it with your friend.');
  if (code === f.code) throw new Told('That is your own code. Send it to a friend instead.');
  if (f.links.length + f.waiting >= FRIEND_LIMIT) throw new Told(`You can have up to ${FRIEND_LIMIT} friends.`);
  const found = await getDoc(doc(h.db, 'codes', code));
  if (!found.exists()) throw new Told('Nobody has that code. Check it with your friend.');
  const uid = found.data().uid as string, link = f.links.find(l => l.card.uid === uid), ref = doc(h.db, 'friends', pairId(h.uid, uid));
  if (link?.state === 'friends') throw new Told(`${link.card.name} is already your friend.`);
  if (link?.state === 'wants') await updateDoc(ref, { ok: true });
  else {
    try { await setDoc(ref, { members: [h.uid, uid].sort(), from: h.uid, ok: false, at: serverTimestamp() }); }
    catch (e) { if (String((e as { code?: string }).code).includes('permission')) throw new Told('You have already asked them. They need to open Friends and say yes.'); throw e; }
  }
  await fetchAll(h);
  return link ? `You and ${link.card.name} are friends.` : 'Asked. They will see it when they next open Friends.';
});
export const acceptFriend = (l: Link) => act(`yes:${l.card.uid}`, async h => { await h.dbSdk.updateDoc(h.dbSdk.doc(h.db, 'friends', l.pair), { ok: true }); await fetchAll(h); return `You and ${l.card.name} are friends.`; });
export const removeFriend = (l: Link) => act(`no:${l.card.uid}`, async h => { await h.dbSdk.deleteDoc(h.dbSdk.doc(h.db, 'friends', l.pair)); await fetchAll(h); });

async function send(h: Here, to: string, kind: 'gift' | 'help', item: string) {
  const day = dayIdAt(Date.now()), mark = `${kind}:${to}`;
  try { await h.dbSdk.setDoc(h.dbSdk.doc(h.db, 'players', to, 'gifts', `${day}_${kind}_${h.uid}`), { from: h.uid, kind, item, day, open: false }); }
  catch (e) {
    if (!String((e as { code?: string }).code).includes('permission')) throw e;
    useFriends.setState(f => ({ sent: [...f.sent, mark] }));
    throw new Told(kind === 'gift' ? 'You have already sent them something today.' : 'You have already helped here today.');
  }
  useFriends.setState(f => ({ sent: [...f.sent, mark] }));
}
export const sendGift = (l: Link, item: GiftId) => act(`gift:${l.card.uid}`, async h => { await send(h, l.card.uid, 'gift', item); return `Sent to ${l.card.name}. You can send another tomorrow.`; });
export const openPresent = (g: Present) => act(`open:${g.id}`, async h => {
  // Marked open first: a present that can be opened twice is worse than one that needs a second tap.
  await h.dbSdk.updateDoc(h.dbSdk.doc(h.db, 'players', h.uid, 'gifts', g.id), { open: true });
  online(s => openGift(s, g.item, nameOf(g.from)));
  useFriends.setState(f => ({ gifts: f.gifts.filter(x => x.id !== g.id) }));
});

export function visit(l: Link) {
  if (!startVisit(l.card)) useFriends.setState({ error: `${l.card.name}’s farm can’t be shown right now. They may need to open the game again.` });
}
/** Carries water to the farm being visited, then heads home. */
export async function lendHand() {
  const friend = game().visiting?.friend;
  if (!friend) return;
  const done = await act('help', h => send(h, friend.uid, 'help', 'help'));
  if (done) endVisit(s => thanksForHelping(s, friend.name));
}

// ---- Goods for sale ----
export const putUp = (batchId: number, price: number) => act('sell', async h => {
  if (useFriends.getState().mine.length >= OFFER_LIMIT) throw new Told(`You can have ${OFFER_LIMIT} batches up at once.`);
  const plan = putUpBatch(gameOf(game()), batchId, price);
  if (!plan) throw new Told('That batch can’t be sold to friends. It may be set aside for a contract.');
  const ref = h.dbSdk.doc(h.dbSdk.collection(h.db, 'players', h.uid, 'offers')), offer: MyOffer = { ...plan.offer, id: ref.id, seller: h.uid, buyer: null };
  // Out of the warehouse first, and back in if the offer never went up.
  online(s => putUpBatch(s, batchId, price)?.state ?? s);
  try { await h.dbSdk.setDoc(ref, { ...plan.offer, buyer: null, at: h.dbSdk.serverTimestamp() }); }
  catch (e) { online(s => takeBackOffer(s, offer)); throw e; }
  useFriends.setState(f => ({ mine: [...f.mine, offer] }));
});
export const settleOffer = (o: MyOffer) => act(`mine:${o.id}`, async h => {
  const ref = h.dbSdk.doc(h.db, 'players', h.uid, 'offers', o.id);
  // Someone may have bought it since the list was fetched, so the database has the last word.
  const buyer = await h.dbSdk.runTransaction(h.db, async tx => { const d = await tx.get(ref); if (!d.exists()) return undefined; tx.delete(ref); return d.data().buyer as string | null; });
  if (buyer === undefined) throw new Told('That one has already been settled.');
  online(s => (buyer ? paidByFriend(s, o) : takeBackOffer(s, o)));
  useFriends.setState(f => ({ mine: f.mine.filter(x => x.id !== o.id) }));
});
export const buyOffer = (o: Offer) => act(`buy:${o.id}`, async h => {
  const why = offerBlocked(gameOf(game()), o);
  if (why) throw new Told(`${why}.`);
  const ref = h.dbSdk.doc(h.db, 'players', o.seller, 'offers', o.id);
  const got = await h.dbSdk.runTransaction(h.db, async tx => {
    const d = await tx.get(ref), now = d.exists() && d.data().buyer === null ? cleanOffer(o.id, o.seller, d.data()) : null;
    if (now) tx.update(ref, { buyer: h.uid });
    return now;
  });
  useFriends.setState(f => ({ market: f.market.filter(x => x.id !== o.id) }));
  if (!got) throw new Told('Someone bought it first.');
  online(s => buyFromFriend(s, got, nameOf(o.seller)));
});

// ---- Ranking ----
export const loadRanking = () => act('rank', async h => {
  const f = useFriends.getState();
  if (f.code) await shareCard(h, f.code);
  const { collection, getDocs, limit, orderBy, query, where } = h.dbSdk;
  const rows = await getDocs(query(collection(h.db, 'ranks'), where('week', '==', weekIdAt(Date.now())), orderBy('sales', 'desc'), limit(50)));
  const me = game().profile;
  useFriends.setState({ rank: rows.docs.map(d => {
    const r = d.data(), mine = d.id === h.uid, friend = f.links.find(l => l.card.uid === d.id && l.state === 'friends');
    return { uid: d.id, mine, name: mine ? me.farmName : friend ? friend.card.farm : publicName(d.id), sales: r.sales, level: r.level, avatar: r.avatar, skin: r.skin };
  }) });
});

/** Removes everything friends and rankings hold about this player. */
export async function eraseFriends() {
  const h = await here(), { collection, doc, getDoc, getDocs, query, where, writeBatch } = h.dbSdk, card = doc(h.db, 'players', h.uid);
  const [me, pairs, gifts, offers] = await Promise.all([
    getDoc(card), getDocs(query(collection(h.db, 'friends'), where('members', 'array-contains', h.uid))),
    getDocs(collection(h.db, 'players', h.uid, 'gifts')), getDocs(collection(h.db, 'players', h.uid, 'offers')),
  ]);
  // Goods nobody has bought go back to the warehouse, and money owed is paid.
  if (useSession.getState().phase === 'playing') for (const o of offers.docs) { const c = cleanOffer(o.id, h.uid, o.data()); if (c) online(s => (o.data().buyer ? paidByFriend(s, c) : takeBackOffer(s, c))); }
  const batch = writeBatch(h.db);
  [...pairs.docs, ...gifts.docs, ...offers.docs].slice(0, 490).forEach(d => batch.delete(d.ref));
  if (me.exists()) { batch.delete(card); batch.delete(doc(h.db, 'codes', me.data().code)); }
  batch.delete(doc(h.db, 'ranks', h.uid));
  await batch.commit();
  useFriends.setState({ ...EMPTY, state: 'ready' });
}
export const leaveFriends = () => act('leave', eraseFriends);

let installed = false;
/** Once per page: keep the card fresh for friends, and forget everything on sign-out. */
export function installFriends() {
  if (installed || !cloudConfigured || typeof window === 'undefined') return;
  installed = true;
  let uid: string | null = null;
  const url = new URL(window.location.href), code = tidyCode(url.searchParams.get('friend') ?? '');
  if (url.searchParams.has('friend')) { url.searchParams.delete('friend'); window.history.replaceState(null, '', url); }
  if (isCode(code)) useFriends.setState({ invited: code });
  let shown = false;
  const look = () => {
    const now = useCloud.getState().user?.uid ?? null;
    if (now !== uid) { uid = now; sharedAt = 0; useFriends.setState(f => ({ ...EMPTY, invited: f.invited })); }
    // Someone who followed a friend's link came for this, unless they are still learning the farm.
    if (isCode(code) && !shown && useSession.getState().phase === 'playing' && game().tutorial.status !== 'active') { shown = true; game().openPanel('friends'); }
    if (uid && useSession.getState().phase === 'playing' && useFriends.getState().state === 'idle') void loadFriends();
  };
  useCloud.subscribe(look); useSession.subscribe(look);
  // A new day is when a farm looks different, but a fast player should not send one update after another.
  useGameStore.subscribe((s, prev) => {
    if (s.tutorial.status !== prev.tutorial.status) look();
    const { code, state, busy } = useFriends.getState();
    if (s.day === prev.day || !code || state !== 'ready' || busy || Date.now() - sharedAt < 5 * 60_000) return;
    void here().then(h => shareCard(h, code)).catch(e => console.error('Friends', e));
  });
}
