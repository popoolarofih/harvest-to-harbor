import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seasonIdAt } from '../../game/shopData';
import { accountFrom, answer, paymentsOf, readPayment, startCheckout } from './payments';

const NOW = Date.parse('2026-12-24T10:00:00Z'), ada = { uid: 'ada', email: 'ada@example.com' };
const paid = (over: object = {}, meta: object = {}) => ({ reference: 'r1', status: 'success', amount: 250_000, currency: 'NGN', paid_at: '2026-12-20T10:00:00Z', metadata: { uid: 'ada', product: 'supporter', season: seasonIdAt(NOW), ...meta }, ...over });
let history: unknown[], sent: { url: string; init?: RequestInit }[];
beforeEach(() => {
  history = []; sent = [];
  vi.stubEnv('PAYSTACK_SECRET_KEY', 'sk_test_x'); vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'k');
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    sent.push({ url, init });
    if (url.includes('accounts:lookup')) return JSON.parse(String(init?.body)).idToken === 'good' ? Response.json({ users: [{ localId: 'ada', email: ada.email }] }) : Response.json({}, { status: 400 });
    if (url.includes('/customer/')) return history.length ? Response.json({ data: { id: 7 } }) : Response.json({}, { status: 404 });
    if (url.includes('/transaction?')) return Response.json({ data: history });
    return Response.json({ data: { authorization_url: 'https://checkout.paystack.com/abc' } });
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('payments', () => {
  it('counts only completed naira payments by this account at the full price', () => {
    expect(readPayment(paid(), 'ada')).toMatchObject({ ref: 'r1', product: 'supporter', amount: 2500 });
    expect(readPayment(paid({ metadata: JSON.stringify(paid().metadata) }), 'ada')).not.toBeNull();
    for (const t of [paid({ status: 'reversed' }), paid({ status: 'failed' }), paid({ amount: 100 }), paid({ currency: 'USD' }), paid({ metadata: null }), paid({}, { uid: 'bola' }), paid({}, { product: 'all' })]) expect(readPayment(t, 'ada')).toBeNull();
  });
  it('knows a sign-in token from a made-up one', async () => {
    const ask = (h: HeadersInit) => accountFrom(new Request('http://x', { headers: h }));
    await expect(ask({ authorization: 'Bearer good' })).resolves.toEqual(ada);
    await expect(ask({ authorization: 'Bearer bad' })).rejects.toMatchObject({ status: 401 });
    await expect(ask({})).rejects.toMatchObject({ status: 401 });
  });
  it('sets the price itself, in kobo', async () => {
    expect(await startCheckout(ada, 'hat-crown', 'https://game', NOW)).toBe('https://checkout.paystack.com/abc');
    const body = JSON.parse(String(sent.at(-1)!.init!.body));
    expect(body).toMatchObject({ email: ada.email, amount: 70_000, currency: 'NGN', callback_url: 'https://game/?shop=back', metadata: { uid: 'ada', product: 'hat-crown', season: '2026-12' } });
  });
  it('will not sell the same look or pass twice, but will sell another boost', async () => {
    history = [paid(), paid({ reference: 'r2', amount: 150_000 }, { product: 'pass' }), paid({ reference: 'r3', amount: 70_000 }, { product: 'boost-cash' })];
    expect(await paymentsOf(ada)).toHaveLength(3);
    await expect(startCheckout(ada, 'supporter', 'h', NOW)).rejects.toMatchObject({ status: 409 });
    await expect(startCheckout(ada, 'pass', 'h', NOW)).rejects.toMatchObject({ status: 409 });
    await expect(startCheckout(ada, 'pass', 'h', NOW + 20 * 86_400_000)).resolves.toMatch(/^https/);
    await expect(startCheckout(ada, 'boost-cash', 'h', NOW)).resolves.toMatch(/^https/);
    await expect(startCheckout(ada, 'nothing', 'h', NOW)).rejects.toMatchObject({ status: 400 });
  });
  it('stops at the monthly limit, and starts again the next month', async () => {
    history = Array.from({ length: 14 }, (_, i) => paid({ reference: `b${i}`, amount: 70_000 }, { product: 'boost-cash' }));
    await expect(startCheckout(ada, 'boost-cash', 'h', NOW)).rejects.toMatchObject({ status: 403 });
    await expect(startCheckout(ada, 'boost-cash', 'h', NOW + 20 * 86_400_000)).resolves.toMatch(/^https/);
  });
  it('stays shut without a key, and never tells the browser what broke', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = await answer(async () => { throw new Error('sk_test_x leaked'); });
    expect(broken.status).toBe(500);
    expect(await broken.text()).not.toContain('sk_test');
    vi.stubEnv('PAYSTACK_SECRET_KEY', '');
    expect((await answer(async () => ({}))).status).toBe(503);
  });
});
