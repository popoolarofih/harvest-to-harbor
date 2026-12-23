import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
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
const ada = client('ada'), bola = client('bola'), guest = client();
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
