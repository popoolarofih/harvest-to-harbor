import { shopIsTest, shopOpen } from '../../../lib/server/payments';

// Read at request time: the key can be added without the page changing.
export const dynamic = 'force-dynamic';

/** Whether real payments are switched on for this site. */
export function GET() {
  return Response.json({ open: shopOpen(), test: shopIsTest() }, { headers: { 'cache-control': 'no-store' } });
}
