import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, limit, orderBy, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { dayIdAt, weekIdAt } from '../game/shopData';
import { afterAll, describe, expect, it } from 'vitest';

const apps: FirebaseApp[] = [];
/** A Firestore client signed in as `uid`, or signed out. */
function client(uid?: string) {
  const app = initializeApp({ projectId: 'demo-harvest', apiKey: 'demo' }, `app${apps.length}`);
  apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080, uid ? { mockUserToken: { sub: uid } } : undefined);
  return db;
}
const save = (over: object = {}) => ({ data: '{"version":6}', savedAt: 1766476800000, version: 6, day: 3, level: 2, updatedAt: serverTimestamp(), ...over });
const denied = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: 'permission-denied' });
const ada = client('ada'), bola = client('bola'), chidi = client('chidi'), guest = client();
afterAll(() => Promise.all(apps.map(deleteApp)));

describe('firestore.rules', () => {
  it('lets a player write, read, replace and delete their own save', async () => {
    const ref = doc(ada, 'saves/ada');
    await setDoc(ref, save());
    expect((await getDoc(ref)).data()).toMatchObject({ day: 3, data: '{"version":6}' });
    await setDoc(ref, save({ day: 4 }));
    await deleteDoc(ref);
    expect((await getDoc(ref)).exists()).toBe(false);
  });
  it('keeps everyone else out', async () => {
    await setDoc(doc(ada, 'saves/ada'), save());
    for (const db of [bola, guest]) {
      await denied(getDoc(doc(db, 'saves/ada')));
      await denied(setDoc(doc(db, 'saves/ada'), save()));
      await denied(deleteDoc(doc(db, 'saves/ada')));
      await denied(getDocs(collection(db, 'saves')));
    }
  });
  it('refuses anything that is not a save', async () => {
    const ref = doc(bola, 'saves/bola');
    await denied(setDoc(ref, save({ data: 'x'.repeat(900_001) })));
    await denied(setDoc(ref, save({ data: 42 })));
    await denied(setDoc(ref, save({ extra: true })));
    await denied(setDoc(ref, save({ updatedAt: new Date(0) })));
    await setDoc(ref, save());
    await denied(updateDoc(ref, { day: 'many' }));
  });
  it('closes every other collection', async () => {
    await denied(setDoc(doc(ada, 'admin/ada'), { a: 1 }));
    await denied(getDoc(doc(ada, 'users/ada')));
  });
});

describe('friends', () => {
  const today = dayIdAt(Date.now()), week = weekIdAt(Date.now());
  const card = (over: object = {}) => ({ code: 'ABC234', name: 'Ada', farm: 'Ada Farm', emblem: '', avatar: 'female-a', skin: 1, hat: null, level: 2, day: 3, value: 100, snapshot: '{}', updatedAt: serverTimestamp(), ...over });
  const pair = (from: string, over: object = {}) => ({ members: ['ada', 'bola'], from, ok: false, at: serverTimestamp(), ...over });
  const gift = (from: string, over: object = {}) => ({ from, kind: 'gift', item: 'seed', day: today, open: false, ...over });
  const offer = (over: object = {}) => ({ product: 'fresh', kg: 100, quality: 80, moisture: 78, price: 90000, buyer: null, at: serverTimestamp(), ...over });

  it('lets codes be looked up but never listed or taken over', async () => {
    await setDoc(doc(ada, 'codes/ABC234'), { uid: 'ada' });
    expect((await getDoc(doc(bola, 'codes/ABC234'))).data()).toEqual({ uid: 'ada' });
    await denied(getDocs(collection(bola, 'codes')));
    await denied(setDoc(doc(bola, 'codes/ABC234'), { uid: 'bola' }));
    await denied(setDoc(doc(bola, 'codes/XYZ567'), { uid: 'ada' }));
    await denied(deleteDoc(doc(bola, 'codes/ABC234')));
    await denied(getDoc(doc(guest, 'codes/ABC234')));
  });
  it('opens a card to friends only, once the one who was asked says yes', async () => {
    await setDoc(doc(ada, 'players/ada'), card());
    await setDoc(doc(bola, 'players/bola'), card({ name: 'Bola' }));
    await denied(setDoc(doc(bola, 'players/ada'), card()));
    await denied(setDoc(doc(ada, 'players/ada'), card({ snapshot: 'x'.repeat(20_001) })));
    await denied(getDoc(doc(bola, 'players/ada')));
    await denied(setDoc(doc(ada, 'friends/ada_bola'), pair('bola')));
    await denied(setDoc(doc(ada, 'friends/ada_bola'), pair('ada', { ok: true })));
    await denied(setDoc(doc(chidi, 'friends/ada_bola'), pair('chidi')));
    await setDoc(doc(ada, 'friends/ada_bola'), pair('ada'));
    // Bola can see who is asking. Ada can't see Bola yet, nor answer for them.
    expect((await getDoc(doc(bola, 'players/ada'))).data()?.name).toBe('Ada');
    await denied(getDoc(doc(ada, 'players/bola')));
    await denied(updateDoc(doc(ada, 'friends/ada_bola'), { ok: true }));
    await denied(setDoc(doc(bola, 'players/ada/gifts', `${today}_gift_bola`), gift('bola')));
    await updateDoc(doc(bola, 'friends/ada_bola'), { ok: true });
    expect((await getDoc(doc(ada, 'players/bola'))).exists()).toBe(true);
    await denied(getDoc(doc(chidi, 'players/ada')));
    expect((await getDocs(query(collection(ada, 'friends'), where('members', 'array-contains', 'ada')))).size).toBe(1);
    await denied(getDocs(query(collection(chidi, 'friends'), where('members', 'array-contains', 'ada'))));
    await denied(getDocs(collection(chidi, 'friends')));
  });
  it('allows one present a day from a friend, opened once', async () => {
    const at = (db: typeof ada, id: string) => doc(db, 'players/ada/gifts', id), id = `${today}_gift_bola`;
    await setDoc(at(bola, id), gift('bola'));
    await denied(setDoc(at(bola, id), gift('bola', { item: 'meal' })));
    await denied(setDoc(at(bola, `${today}_gift_ada`), gift('ada')));
    await denied(setDoc(at(bola, `${today - 1}_gift_bola`), gift('bola', { day: today - 1 })));
    await denied(setDoc(at(bola, `${today}_help_bola`), gift('bola', { kind: 'help', item: 'gold' })));
    await setDoc(at(bola, `${today}_help_bola`), gift('bola', { kind: 'help', item: 'help' }));
    await denied(setDoc(at(chidi, `${today}_gift_chidi`), gift('chidi')));
    await denied(getDocs(collection(bola, 'players/ada/gifts')));
    expect((await getDocs(collection(ada, 'players/ada/gifts'))).size).toBe(2);
    await denied(updateDoc(at(ada, id), { item: 'meal' }));
    await updateDoc(at(ada, id), { open: true });
    await denied(updateDoc(at(ada, id), { open: false }));
    await denied(deleteDoc(at(ada, id)));
  });
  it('sells a batch to one friend only', async () => {
    const at = (db: typeof ada) => doc(db, 'players/ada/offers/o1');
    await denied(setDoc(at(bola), offer()));
    await denied(setDoc(at(ada), offer({ price: -5 })));
    await setDoc(at(ada), offer());
    expect((await getDocs(collection(bola, 'players/ada/offers'))).size).toBe(1);
    await denied(getDocs(collection(chidi, 'players/ada/offers')));
    await denied(updateDoc(at(bola), { price: 1 }));
    await denied(updateDoc(at(bola), { buyer: 'chidi' }));
    await denied(updateDoc(at(chidi), { buyer: 'chidi' }));
    await denied(updateDoc(at(ada), { buyer: 'bola' }));
    await updateDoc(at(bola), { buyer: 'bola' });
    await denied(updateDoc(at(bola), { buyer: 'bola' }));
    await denied(deleteDoc(at(bola)));
    await deleteDoc(at(ada));
  });
  it('ranks this week only, in short lists, for signed-in players', async () => {
    const row = (over: object = {}) => ({ week, sales: 5000, level: 3, avatar: 'male-b', skin: 0, ...over }), top = (db: typeof ada, n: number) => getDocs(query(collection(db, 'ranks'), where('week', '==', week), orderBy('sales', 'desc'), limit(n)));
    await setDoc(doc(ada, 'ranks/ada'), row());
    await denied(setDoc(doc(bola, 'ranks/bola'), row({ week: week - 1 })));
    await denied(setDoc(doc(bola, 'ranks/bola'), row({ name: 'anything rude' })));
    await denied(setDoc(doc(bola, 'ranks/ada'), row()));
    await setDoc(doc(bola, 'ranks/bola'), row({ sales: 9000 }));
    expect((await top(chidi, 50)).docs.map(d => d.id)).toEqual(['bola', 'ada']);
    await denied(top(chidi, 51));
    await denied(getDocs(collection(chidi, 'ranks')));
    await denied(top(guest, 10));
  });
  it('can all be erased in one go', async () => {
    const gifts = await getDocs(collection(ada, 'players/ada/gifts')), batch = writeBatch(ada);
    gifts.docs.forEach(g => batch.delete(g.ref));
    ['friends/ada_bola', 'players/ada', 'codes/ABC234', 'ranks/ada'].forEach(p => batch.delete(doc(ada, p)));
    await batch.commit();
    expect((await getDoc(doc(ada, 'players/ada'))).exists()).toBe(false);
    await denied(getDoc(doc(ada, 'players/bola')));
  });
});
