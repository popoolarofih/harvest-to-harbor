import { MONTHLY_LIMIT, seasonIdAt, shopItem } from '../../game/shopData';
import type { Purchase } from '../../game/shop';

// Runs only on the server. Paystack is the record of who has bought what: nothing about payments is stored here,
// and the game only ever believes what Paystack confirms for the signed-in account.

const secret = () => process.env.PAYSTACK_SECRET_KEY ?? '';
export const shopOpen = () => Boolean(secret() && process.env.NEXT_PUBLIC_FIREBASE_API_KEY);
/** Paystack's test keys take pretend cards only. The shop says so, so nobody thinks they have paid. */
export const shopIsTest = () => secret().startsWith('sk_test_');

const PAYSTACK = () => process.env.PAYSTACK_URL ?? 'https://api.paystack.co';
const IDENTITY = () => (process.env.NEXT_PUBLIC_FIREBASE_EMULATOR === '1' ? 'http://127.0.0.1:9099/identitytoolkit.googleapis.com' : 'https://identitytoolkit.googleapis.com');

/** Something to tell the player, with the status to send it under. */
export class ShopError extends Error { constructor(public status: number, message: string) { super(message); } }

export interface Account { uid: string; email: string }
/** Asks Google who this sign-in token belongs to. A made-up or expired token belongs to nobody. */
export async function accountFrom(request: Request): Promise<Account> {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) throw new ShopError(401, 'Sign in first.');
  const res = await fetch(`${IDENTITY()}/v1/accounts:lookup?key=${process.env.NEXT_PUBLIC_FIREBASE_API_KEY}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: token }), cache: 'no-store' });
  if (res.status >= 500) throw new ShopError(502, 'Google sign-in is not answering. Try again in a minute.');
  const user = res.ok ? (await res.json() as { users?: { localId?: string; email?: string }[] }).users?.[0] : undefined;
  if (!user?.localId || !user.email) throw new ShopError(401, 'Your sign-in has run out. Sign in again.');
  return { uid: user.localId, email: user.email };
}

async function paystack(path: string, init?: RequestInit) {
  const res = await fetch(`${PAYSTACK()}${path}`, { ...init, headers: { authorization: `Bearer ${secret()}`, 'content-type': 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  if (res.status === 404) return null;
  if (!res.ok) { console.error('Paystack', path.split('?')[0].split('/')[1], res.status); throw new ShopError(502, 'The payment service is not answering. Try again in a minute.'); }
  return (await res.json() as { data: unknown }).data;
}

interface Transaction { reference: string; status: string; amount: number; currency: string; paid_at?: string | null; metadata?: unknown }
export interface Paid extends Purchase { amount: number; paidAt: number }
/** Reads one Paystack payment. Null unless it was completed in naira, for this account, at no less than the asking price. */
export function readPayment(t: Transaction, uid: string): Paid | null {
  let m = t.metadata;
  if (typeof m === 'string') { try { m = JSON.parse(m); } catch { return null; } }
  if (!m || typeof m !== 'object') return null;
  const { uid: who, product, season } = m as Record<string, unknown>, item = shopItem(product);
  if (t.status !== 'success' || t.currency !== 'NGN' || who !== uid || !item || t.amount < (item.floor ?? item.price) * 100) return null;
  return { ref: t.reference, product: item.id, season: typeof season === 'string' ? season : '', amount: t.amount / 100, paidAt: Date.parse(t.paid_at ?? '') || 0 };
}

/** Every completed payment this account has made, newest first. Refunded ones drop out by themselves. */
export async function paymentsOf(a: Account): Promise<Paid[]> {
  const customer = await paystack(`/customer/${encodeURIComponent(a.email)}`) as { id?: number } | null;
  if (!customer?.id) return [];
  const paid: Paid[] = [];
  for (let page = 1; page <= 10; page++) {
    const list = (await paystack(`/transaction?customer=${customer.id}&status=success&perPage=100&page=${page}`) ?? []) as Transaction[];
    for (const t of list) { const p = readPayment(t, a.uid); if (p) paid.push(p); }
    if (list.length < 100) break;
  }
  return paid;
}

/** Starts a payment and returns the address of Paystack's own payment page. The price comes from the game's list, never from the browser. */
export async function startCheckout(a: Account, product: unknown, home: string, now = Date.now()): Promise<string> {
  const item = shopItem(product), season = seasonIdAt(now);
  if (!item) throw new ShopError(400, 'That is not in the shop.');
  const paid = await paymentsOf(a);
  if (item.kind !== 'boost' && paid.some(p => p.product === item.id && (item.kind !== 'pass' || p.season === season))) throw new ShopError(409, 'You already have this. Choose “Check my purchases” if it is missing.');
  const spent = paid.filter(p => seasonIdAt(p.paidAt) === season).reduce((t, p) => t + p.amount, 0);
  if (spent + item.price > MONTHLY_LIMIT) throw new ShopError(403, `That would go over the ₦${MONTHLY_LIMIT.toLocaleString('en-NG')} monthly limit for one account.`);
  const started = await paystack('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email: a.email, amount: item.price * 100, currency: 'NGN', callback_url: `${home}/?shop=back`,
      metadata: { uid: a.uid, product: item.id, season, cancel_action: `${home}/?shop=cancelled`, custom_fields: [{ display_name: 'Item', variable_name: 'item', value: `Harvest to Harbor: ${item.label}` }] },
    }),
  }) as { authorization_url?: string } | null;
  if (!started?.authorization_url) throw new ShopError(502, 'The payment page did not open. Try again in a minute.');
  return started.authorization_url;
}

/** Runs a shop request, turning problems into a sentence the player can read. */
export async function answer(run: () => Promise<unknown>): Promise<Response> {
  const headers = { 'cache-control': 'no-store' };
  try {
    if (!shopOpen()) throw new ShopError(503, 'The shop is not open yet.');
    return Response.json(await run(), { headers });
  } catch (e) {
    if (e instanceof ShopError) return Response.json({ error: e.message }, { status: e.status, headers });
    console.error('Shop', e instanceof Error ? e.name : 'unknown');
    return Response.json({ error: 'Something went wrong. You have not been charged by this step. Try again in a minute.' }, { status: 500, headers });
  }
}
