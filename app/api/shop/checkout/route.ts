import { SITE_URL } from '../../../../lib/site';
import { accountFrom, answer, startCheckout } from '../../../../lib/server/payments';

/** Where Paystack sends the player afterwards: this site, or the address it is being tested on. */
const home = (request: Request) => (process.env.NODE_ENV === 'production' && process.env.VERCEL_ENV === 'production' ? SITE_URL : new URL(request.url).origin);

export function POST(request: Request) {
  return answer(async () => {
    const account = await accountFrom(request), body = await request.json().catch(() => null) as { product?: unknown } | null;
    return { url: await startCheckout(account, body?.product, home(request)) };
  });
}
