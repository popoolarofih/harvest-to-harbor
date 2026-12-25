'use client';
import { create } from 'zustand';
import { parseSave, type SaveFile } from '../game/save';
import { cloudConfigured, loadFirebase, type Firebase } from '../lib/firebase';
import { pack, unpack } from '../lib/pack';
import { eraseFriends } from './friends';
import { readRawSave, useSaveStatus } from './persistence';
import { adoptSave, useSession } from './session';

// The browser save stays the one the game plays from; Firestore holds a copy at saves/{uid}.
// A save is identified by its savedAt stamp. Each device remembers the last stamp it shared with the cloud,
// which is enough to tell "only this side changed" from "both changed", and in the second case the player decides.

const LINK_KEY = 'h2h.cloud';
/** A change is copied up straight away; during constant play, no more often than this. */
export const PUSH_GAP_MS = 5_000;
/** How soon to try again after a copy fails, doubling each time up to five minutes. */
export const RETRY_MS = 15_000;

export type CloudState = 'signed-out' | 'loading' | 'syncing' | 'synced' | 'conflict' | 'error';
export interface CloudCopy { raw: string; save: SaveFile }
interface Cloud { state: CloudState; user: { uid: string; email: string | null } | null; syncedAt: number | null; error: string | null; conflict: CloudCopy | null }
export const useCloud = create<Cloud>(() => ({ state: 'signed-out', user: null, syncedAt: null, error: null, conflict: null }));

export type SyncStep = 'nothing' | 'push' | 'pull' | 'ask';
/** What to do given the stamps of the local save, the cloud copy, and the last one both sides shared. */
export function syncStep(local: number | null, cloud: number | null, shared: number | null): SyncStep {
  if (cloud === null) return local === null ? 'nothing' : 'push';
  if (local === null) return 'pull';
  if (local === cloud) return 'nothing';
  if (cloud === shared) return 'push';
  if (local === shared) return 'pull';
  return 'ask';
}

interface Link { uid: string; shared: number | null }
function readLink(): Link | null { try { return JSON.parse(window.localStorage.getItem(LINK_KEY) ?? 'null'); } catch { return null; } }
function writeLink(link: Link | null) {
  try { if (link) window.localStorage.setItem(LINK_KEY, JSON.stringify(link)); else window.localStorage.removeItem(LINK_KEY); } catch { /* worst case the player is asked which farm to keep */ }
}
const sharedStamp = (uid: string) => { const l = readLink(); return l?.uid === uid ? l.shared : null; };

function describe(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  if (code.includes('popup-blocked')) return 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.';
  if (code.includes('unauthorized-domain') || code.includes('operation-not-allowed')) return 'Google sign-in is not switched on for this site yet.';
  if (code.includes('permission-denied')) return 'The cloud refused this save. Your farm is still saved in this browser.';
  if (code.includes('unavailable') || code.includes('network') || code.includes('deadline')) return 'You seem to be offline. Your farm is saved in this browser and will be copied up when you reconnect.';
  if (code.includes('resource-exhausted')) return 'The cloud is full for today. Your farm is saved in this browser and will be copied up later.';
  return `The cloud copy did not go through${code ? ` (${code})` : ''}. Your farm is saved in this browser, and the game will keep trying.`;
}
const fail = (e: unknown) => { console.error('Cloud save', e); useCloud.setState({ state: 'error', error: describe(e) }); };

function localCopy(): CloudCopy | null {
  const raw = readRawSave(), parsed = parseSave(raw);
  return raw && parsed.kind === 'ok' ? { raw, save: parsed.save } : null;
}
const saveDoc = (fb: Firebase, uid: string) => fb.dbSdk.doc(fb.db, 'saves', uid);

let running: Promise<void> | null = null, again = false;
/** Brings both sides level, or raises a conflict. Calls made while one is running are folded into one more pass. */
export function sync(): Promise<void> {
  if (running) { again = true; return running; }
  running = pass().catch(fail).finally(() => { running = null; if (again) { again = false; void sync(); } });
  return running;
}

/** `overwrite` is set once the player has chosen this device's farm: the cloud stamp they were shown may be replaced. */
async function pass(overwrite: number | null = null) {
  const user = useCloud.getState().user;
  if (!user || (useCloud.getState().conflict && overwrite === null)) return;
  useCloud.setState({ state: 'syncing', error: null });
  const fb = await loadFirebase(), ref = saveDoc(fb, user.uid);
  // A transaction, so two devices saving at the same moment can't overwrite each other unseen.
  const result = await fb.dbSdk.runTransaction(fb.db, async tx => {
    const snap = await tx.get(ref), local = localCopy(), cloud = snap.exists() ? snap.data() as { data: string; savedAt: number } : null;
    const step = syncStep(local?.save.savedAt ?? null, cloud?.savedAt ?? null, overwrite ?? sharedStamp(user.uid));
    if (step === 'push' && local) {
      const g = local.save.game;
      tx.set(ref, { data: pack(local.raw), savedAt: local.save.savedAt, version: local.save.version, day: g.day, level: g.level, updatedAt: fb.dbSdk.serverTimestamp() });
    }
    return { step, local, cloud };
  });
  if (useCloud.getState().user?.uid !== user.uid) return; // signed out meanwhile
  const done = (stamp: number | null) => { writeLink({ uid: user.uid, shared: stamp }); useCloud.setState({ state: 'synced', syncedAt: Date.now(), conflict: null }); };
  if (result.step === 'push' || result.step === 'nothing') return done(result.local?.save.savedAt ?? null);
  const raw = unpack(result.cloud!.data), parsed = parseSave(raw);
  if (parsed.kind !== 'ok') { useCloud.setState({ state: 'error', error: 'The farm in the cloud was saved by a newer version of the game. Reload this page to update, then try again.' }); return; }
  const copy = { raw, save: parsed.save };
  // Never swap the farm out from under someone who is playing it.
  if (result.step === 'pull' && useSession.getState().phase === 'title' && adoptSave(copy.raw)) return done(copy.save.savedAt);
  useCloud.setState({ state: 'conflict', conflict: copy });
}

/** The player's answer to "which farm do you want to keep?". */
export async function resolveConflict(keep: 'cloud' | 'device') {
  const { conflict, user } = useCloud.getState();
  if (!conflict || !user) return;
  if (keep === 'device') { await pass(conflict.save.savedAt).catch(fail); return; }
  if (!adoptSave(conflict.raw)) { useCloud.setState({ state: 'error', error: 'This browser refused to store the cloud farm.' }); return; }
  writeLink({ uid: user.uid, shared: conflict.save.savedAt });
  useCloud.setState({ state: 'synced', syncedAt: Date.now(), conflict: null });
  void sync(); // the other device may have saved again while the question was open
}

let watching: Promise<void> | null = null;
/** Downloads the SDK and follows the sign-in state. Safe to call repeatedly. */
export function connectCloud(): Promise<void> {
  if (!cloudConfigured) return Promise.resolve();
  watching ??= loadFirebase().then(({ auth, authSdk }) => {
    authSdk.onAuthStateChanged(auth, u => {
      if (!u) { useCloud.setState({ state: 'signed-out', user: null, conflict: null, error: null }); return; }
      useCloud.setState({ user: { uid: u.uid, email: u.email }, conflict: null });
      if (readLink()?.uid !== u.uid) writeLink({ uid: u.uid, shared: null });
      void sync();
    });
  }).catch(e => { watching = null; fail(e); });
  return watching;
}

/** Must be called straight from a click, after connectCloud() has finished, or browsers block the window. */
export async function signIn() {
  try {
    const { auth, authSdk } = await loadFirebase();
    await authSdk.signInWithPopup(auth, new authSdk.GoogleAuthProvider());
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (!code.includes('popup-closed') && !code.includes('cancelled-popup')) fail(e);
  }
}

export async function signOutCloud() {
  await sync();
  const { auth, authSdk } = await loadFirebase();
  await authSdk.signOut(auth);
  writeLink(null);
}

/** Deleting the farm on purpose deletes both copies; otherwise the cloud would hand it straight back. */
export async function clearCloudCopy() {
  const user = useCloud.getState().user;
  if (!user) return;
  try {
    await running;
    const fb = await loadFirebase();
    await fb.dbSdk.deleteDoc(saveDoc(fb, user.uid));
    writeLink({ uid: user.uid, shared: null });
    useCloud.setState({ state: 'synced', syncedAt: null, conflict: null, error: null });
  } catch (e) { fail(e); }
}

/** Removes the cloud copy and the account. The farm in this browser stays. */
export async function deleteCloudData(): Promise<boolean> {
  try {
    const fb = await loadFirebase(), user = fb.auth.currentUser;
    if (!user) return false;
    useCloud.setState({ state: 'loading', error: null });
    await running;
    // Google wants a recent sign-in before an account can be deleted, so ask first: a refusal then leaves everything intact.
    if (Date.now() - Date.parse(user.metadata.lastSignInTime ?? '') > 4 * 60_000) await fb.authSdk.reauthenticateWithPopup(user, new fb.authSdk.GoogleAuthProvider());
    await eraseFriends(); // the card friends see, presents, goods for sale and the ranking
    await fb.dbSdk.deleteDoc(saveDoc(fb, user.uid));
    useCloud.setState({ user: null }); // stop autosave from copying it straight back
    await fb.authSdk.deleteUser(user);
    writeLink(null);
    return true;
  } catch (e) { fail(e); return false; }
}

let installed = false;
/** Once per page: reconnect players who were signed in, and copy saves up as they happen. */
export function installCloud() {
  if (installed || !cloudConfigured || typeof window === 'undefined') return;
  installed = true;
  if (readLink()) { useCloud.setState({ state: 'loading' }); void connectCloud(); }
  let timer: ReturnType<typeof setTimeout> | null = null, last = 0, wait = RETRY_MS;
  const now = () => { if (timer) { clearTimeout(timer); timer = null; } if (useCloud.getState().user) { last = Date.now(); void sync(); } };
  const soon = (ms: number) => { if (document.visibilityState === 'hidden') now(); else timer ??= setTimeout(now, Math.max(0, ms)); };
  useSaveStatus.subscribe((s, prev) => { if (s.savedAt !== prev.savedAt && s.state === 'saved' && useCloud.getState().user) soon(last + (wait > RETRY_MS ? wait : PUSH_GAP_MS) - Date.now()); });
  useCloud.subscribe((s, prev) => {
    if (s.state === prev.state) return;
    if (s.state === 'synced') wait = RETRY_MS;
    else if (s.state === 'error' && s.user) { timer ??= setTimeout(now, wait); wait = Math.min(wait * 2, 300_000); }
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) now(); });
  window.addEventListener('online', now);
  // Leaving to the menu is a natural end of a sitting.
  useSession.subscribe((s, prev) => { if (s.phase === 'title' && prev.phase === 'playing') now(); });
}
