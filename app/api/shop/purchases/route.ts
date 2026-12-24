import { accountFrom, answer, paymentsOf } from '../../../../lib/server/payments';

/** What the signed-in player has paid for. */
export function GET(request: Request) {
  return answer(async () => ({ purchases: (await paymentsOf(await accountFrom(request))).map(({ ref, product, season }) => ({ ref, product, season })) }));
}
