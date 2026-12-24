'use client';
import { create } from 'zustand';
import { applyPurchases, type Purchase } from '../game/simulation';
import { cloudConfigured, loadFirebase } from '../lib/firebase';
import { useCloud } from './cloud';
import { useGameStore } from './gameStore';
import { flushSave } from './persistence';
import { useSession } from './session';

// Payments happen on Paystack's own page. This side asks the server for that page's address, and afterwards asks
// the server what has really been paid for. It never decides for itself that something was bought.

interface Shop { open: boolean; test: boolean; loaded: boolean; busy: string | null; note: string | null; error: string | null }
export const useShop = create<Shop>(() => ({ open: false, test: false, loaded: false, busy: null, note: null, error: null }));

async function ask<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { auth } = await loadFirebase(), token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Sign in first.');
  const res = await fetch(path, { ...init, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } });
  const body = await res.json().catch(() => ({})) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? 'The shop is not answering. Try again in a minute.');
  return body;
}
const words = (e: unknown) => (e instanceof TypeError ? 'You seem to be offline. Try again when you are connected.' : e instanceof Error ? e.message : 'The shop is not answering. Try again in a minute.');

/** Whether this site takes payments yet. */
export async function loadShop() {
  if (useShop.getState().loaded || !cloudConfigured) return;
  try {
    const res = await fetch('/api/shop');
    if (res.ok) { const { open, test } = await res.json() as { open: boolean; test: boolean }; useShop.setState({ open, test, loaded: true }); }
  } catch { /* stays closed; opening the section again retries */ }
}

export async function buy(product: string) {
  if (useShop.getState().busy) return;
  useShop.setState({ busy: product, error: null, note: null });
  try {
    const { url } = await ask<{ url: string }>('/api/shop/checkout', { method: 'POST', body: JSON.stringify({ product }) });
    flushSave();
    window.location.assign(url);
  } catch (e) { useShop.setState({ busy: null, error: words(e) }); }
}

/** Hands over anything paid for that this farm doesn't have yet. */
export async function checkPurchases(quiet = false) {
  if (!useCloud.getState().user || useSession.getState().phase !== 'playing' || useShop.getState().busy) return;
  useShop.setState({ busy: 'check', error: null, note: null });
  try {
    const { purchases } = await ask<{ purchases: Purchase[] }>('/api/shop/purchases');
    if (useSession.getState().phase !== 'playing') return;
    const before = useGameStore.getState().shop, pass = useGameStore.getState().season.pass;
    useGameStore.getState().online(s => applyPurchases(s, purchases));
    const s = useGameStore.getState(), changed = s.shop !== before || s.season.pass !== pass;
    if (!quiet) useShop.setState({ note: changed ? 'Your purchase is here. Thank you.' : purchases.length ? 'Everything you have paid for is already on your farm.' : 'No payments found for this account yet. A bank transfer can take a few minutes.' });
  } catch (e) { if (!quiet) useShop.setState({ error: words(e) }); }
  finally { useShop.setState({ busy: null }); }
}

let installed = false;
/** Once per page: when a signed-in player starts playing, see whether a payment has come through. */
export function installShop() {
  if (installed || !cloudConfigured || typeof window === 'undefined') return;
  installed = true;
  const url = new URL(window.location.href), back = url.searchParams.get('shop');
  if (back) { ['shop', 'trxref', 'reference'].forEach(k => url.searchParams.delete(k)); window.history.replaceState(null, '', url); }
  let asked: string | null = null;
  const look = async () => {
    const uid = useCloud.getState().user?.uid;
    if (!uid || asked === uid || useSession.getState().phase !== 'playing') return;
    asked = uid;
    if (back === 'back') useGameStore.getState().openPanel('shop');
    await loadShop();
    if (useShop.getState().open) await checkPurchases(back !== 'back');
  };
  useCloud.subscribe(() => void look());
  useSession.subscribe(() => void look());
}
