import type { Metadata } from 'next';
import Link from 'next/link';
import { MONTHLY_LIMIT } from '../../game/shopData';

export const metadata: Metadata = {
  title: 'Buying and refunds · Harvest to Harbor',
  description: 'What you get when you buy something in Harvest to Harbor, how refunds work, and the rules for playing with others.',
};

const CONTACT = 'popoolarofih@gmail.com';

/** What players agree to when they buy something or play with others. Plain words, like the privacy page. */
export default function TermsPage() {
  return (
    <main className="legal-page">
      <article className="legal-card">
        <h1>Buying and refunds</h1>
        <p className="legal-meta">Effective 24 December 2026</p>

        <section className="legal-summary">
          <h2>The short version</h2>
          <ul>
            <li>The game is <b>free to play from start to finish</b>. Nothing in the shop is needed to finish it.</li>
            <li>Shop prices are <b>real naira</b>. The money your farm earns is <b>game money</b> and can never be turned into real money.</li>
            <li>Every purchase is <b>paid once</b>. Nothing renews by itself, including the season pass.</li>
            <li>If you did not get what you paid for, or paid by mistake, <b>write to us within 14 days</b>.</li>
          </ul>
        </section>

        <section>
          <h2>1. What you are buying</h2>
          <ul>
            <li><b>Looks</b> (hats, paint, decorations, the supporter pack) change how your farmer or farm appears. They stay with your account.</li>
            <li><b>The season pass</b> opens the second row of rewards for the season running when you pay. A season is one calendar month. Rewards you have collected are yours to keep; ones you have not reached or collected by the end of the month are gone.</li>
            <li><b>Boosts</b> (supplies, game money, faster growth) are used up on the farm you are playing. A farm that uses one is left out of that week&apos;s ranking.</li>
          </ul>
          <p>You are buying the use of these things inside this game. They cannot be sold, moved to another account or exchanged for money.</p>
        </section>

        <section>
          <h2>2. Paying</h2>
          <p>
            Payments are taken by Paystack on its own secure page. You need to be signed in, so that what you buy belongs to your account. One account can spend up
            to ₦{MONTHLY_LIMIT.toLocaleString('en-NG')} in a calendar month. You must be 18 or older, or have the agreement of the adult who is paying.
          </p>
        </section>

        <section>
          <h2>3. If something goes wrong</h2>
          <ul>
            <li><b>You paid and nothing arrived:</b> open <i>Shop</i> and choose <i>Check my purchases</i>. Bank transfers can take a few minutes. If it is still missing, write to us with the Paystack receipt.</li>
            <li><b>You want your money back:</b> write to us within 14 days of paying. We refund purchases that did not work, were made twice, or were made by a child without permission. For anything else, we refund it if you have not used it. Money goes back the way it was paid.</li>
          </ul>
          <p>None of this takes away rights you have under Nigerian consumer law.</p>
        </section>

        <section>
          <h2>4. Playing with others</h2>
          <p>
            Choose farmer and farm names you would be happy for anyone to read, and do not use somebody&apos;s real name without asking. Changing the game to fake sales
            or payments can lead to an account being taken out of the ranking or losing access to Friends. If a friend&apos;s name upsets you, open their row and
            choose <i>Stop being friends</i>, and write to us if it needs our attention.
          </p>
        </section>

        <section>
          <h2>5. If the game changes or closes</h2>
          <p>We may add, change or retire things in the game. If we ever close the shop or the game, we will say so on the title screen at least 30 days before, and stop taking payments at once.</p>
        </section>

        <section>
          <h2>6. Contact</h2>
          <p>Write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. See also the <Link href="/privacy">privacy policy</Link>.</p>
        </section>

        <p className="legal-back"><Link href="/">← Back to the game</Link></p>
      </article>
    </main>
  );
}
