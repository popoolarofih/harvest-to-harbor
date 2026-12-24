import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Privacy policy · Harvest to Harbor',
  description: 'How Harvest to Harbor, an educational farming and export game, handles your information.',
};

const EFFECTIVE = '24 December 2026';
// Where players, parents and schools can write to.
const CONTACT = 'popoolarofih@gmail.com';

/** Plain-language privacy policy. Kept short and readable on purpose: many players are students. */
export default function PrivacyPage() {
  return (
    <main className="legal-page">
      <article className="legal-card">
        <div className="eyebrow">Harvest to Harbor · Nigeria</div>
        <h1>Privacy policy</h1>
        <p className="legal-meta">Effective {EFFECTIVE}</p>

        <section className="legal-summary">
          <h2>The short version</h2>
          <ul>
            <li>You can play the whole farm <b>without an account</b>. Friends, rankings and the shop need a Google sign-in.</li>
            <li>Your farm is saved <b>in your own browser</b>. We receive a copy only if you choose to sign in and turn on cloud save.</li>
            <li><b>Friends see your farm only if you both agree.</b> Everyone else sees an invented farm name in the weekly ranking, never yours.</li>
            <li>The shop is optional. Payments are handled by <b>Paystack</b>, and we never see your card or bank details.</li>
            <li>There are <b>no ads, no analytics and no tracking cookies</b>.</li>
            <li>The game loads its typefaces from Google Fonts, which means Google sees your IP address when the page loads.</li>
          </ul>
        </section>

        <section>
          <h2>1. Who we are and what this game is</h2>
          <p>
            Harvest to Harbor is an educational simulation about growing, processing and exporting ginger from Southern Kaduna, Nigeria.
            It teaches farming, food processing, trade and money management through play. Prices, yields and events in the game are simplified
            for learning. They are not live market data, financial advice or agronomic advice.
          </p>
        </section>

        <section>
          <h2>2. Information stored on your device</h2>
          <p>To let you continue where you left off, the game uses your browser&apos;s <i>local storage</i>. This stays on your device unless you turn on cloud save (section 3):</p>
          <table className="legal-table">
            <thead><tr><th>Stored item</th><th>What it holds</th><th>Why</th></tr></thead>
            <tbody>
              <tr><td><code>h2h.save</code></td><td>Your farm: day, money, crops, stock, contracts, workers, level, and the names you typed for your farmer, farm and export brand.</td><td>So you can press <i>Continue Farming</i>.</td></tr>
              <tr><td><code>h2h.save.unreadable</code></td><td>A backup copy of a save that could not be opened (only if that ever happens).</td><td>So a damaged save is never lost; you can download it from the title screen.</td></tr>
              <tr><td><code>h2h.cloud</code></td><td>Your account ID and the time of the last shared save (only if you turn on cloud save).</td><td>So the game knows which copy of your farm is newer.</td></tr>
              <tr><td><code>h2h.settings</code></td><td>Sound, music volume, graphics, reduced motion and screen orientation choices.</td><td>So your settings stick between visits.</td></tr>
            </tbody>
          </table>
          <p>
            The names in your farm profile are whatever you choose to type. We suggest players, especially children, use a made-up name rather
            than their real one. If you export your ledger as a CSV file, the file is created in your browser and saved straight to your device.
          </p>
          <p>
            <b>Sharing your farm.</b> &ldquo;Share my farm&rdquo; makes a picture in your browser with the farm and farmer names you chose. We never
            receive it: it goes only where you save or send it. The WhatsApp button opens WhatsApp with a message for you to check before sending.
          </p>
        </section>

        <section>
          <h2>3. Information we collect</h2>
          <p>
            If you play without signing in, we do not collect personal information through the game.
          </p>
          <p>
            <b>Cloud save (optional).</b> If you sign in with Google, we store your account ID, email address, and the name and profile picture address
            that Google shares when you sign in, together with a copy of your farm save. We use them only to give your farm back to you on your other
            devices. Other players cannot see your email address, your Google name or picture, or your save. You can delete it at any time (section 6).
          </p>
          <p>
            <b>Friends (optional).</b> If you choose <i>Get my friend code</i>, we store a card for you: your code, the farmer and farm names you typed, how your
            farmer looks, your level, day and farm value, and a drawing of your farm. Only players who have your code and whom you have accepted, or whom you
            asked yourself, can see it. We also store who your friends are, the presents and help you send, and goods you put up for sale to friends.
            There is no chat: players cannot send each other messages.
          </p>
          <p>
            <b>Weekly ranking.</b> When you use Friends, we also store your sales for the week, your level and how your farmer looks. Every signed-in player can see these,
            under an invented farm name. Your friends see your farm&apos;s own name.
          </p>
          <p>
            <b>Buying something.</b> When you buy from the shop, we send Paystack your email address, your account ID and what you are buying. You type your
            payment details on Paystack&apos;s page, not in the game. To hand over what you bought, the game asks Paystack which payments your account has completed.
          </p>
          <p>
            We do not run analytics, advertising, fingerprinting or tracking cookies,
            and the game does not ask for your location, camera, microphone or contacts.
          </p>
        </section>

        <section>
          <h2>4. Third-party services</h2>
          <p>
            <b>Google Fonts.</b> The game&apos;s typefaces are loaded from Google Fonts (<code>fonts.googleapis.com</code> and <code>fonts.gstatic.com</code>).
            When your browser downloads them, Google receives your IP address and basic browser information, as with any website request. Google&apos;s
            handling of that data is described in the{' '}
            <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google Privacy Policy</a>.
          </p>
          <p>
            <b>Google Firebase.</b> Cloud save uses Firebase Authentication and Cloud Firestore, run by Google, to sign you in and store your farm.
            The same database holds what is described above for friends and the ranking. Firebase is contacted only once you open an option that needs a sign-in.
          </p>
          <p>
            <b>Paystack.</b> Paystack Payments Limited takes payments for the shop and keeps its own record of them, as the law requires of it. Its handling of your
            data is described in the{' '}
            <a href="https://paystack.com/privacy/merchant" target="_blank" rel="noopener noreferrer">Paystack privacy policy</a>. If you never buy anything, Paystack is never contacted about you.
          </p>
          <p>
            <b>Hosting.</b> The company that hosts this website may keep standard server logs (such as IP address, time and page requested) for a short
            period to keep the service secure and working. These logs are not used to identify players.
          </p>
        </section>

        <section>
          <h2>5. Children and schools</h2>
          <p>
            Harvest to Harbor is suitable for students and is designed so that no personal information is needed to play. Cloud save is optional and
            is meant for players old enough to manage their own Google account, or with a parent&apos;s or school&apos;s permission. The same goes for Friends. Purchases must be made by an adult, or with the agreement of the adult who is paying. Teachers and parents who have questions can contact us using the details below.
          </p>
        </section>

        <section>
          <h2>6. Your choices: viewing and deleting your data</h2>
          <ul>
            <li><b>Start over:</b> choose <i>Start New Season</i> to replace your saved farm.</li>
            <li><b>Delete everything:</b> clear this site&apos;s data in your browser settings (often under <i>Privacy</i> → <i>Site data</i> or <i>Cookies and site data</i>). This removes the save and settings permanently.</li>
            <li><b>Delete your cloud save:</b> open <i>Settings</i> → <i>Cloud save</i> → <i>Delete my cloud save and account</i>. This removes the online farm, your friends, presents, goods for sale and ranking, and your sign-in record. Paystack keeps its own record of any payments.</li>
            <li><b>Leave friends and rankings only:</b> open <i>Friends</i> and choose <i>Leave friends and rankings</i>. Your farm and cloud save stay.</li>
            <li><b>Play without saving:</b> in a private or incognito window, nothing is kept after you close it.</li>
          </ul>
        </section>

        <section>
          <h2>7. Security</h2>
          <p>
            The save in your browser is only as private as the device itself. A cloud save can be read only by the account that made it. On a shared or school computer, anyone using the same
            browser profile can continue your farm. Clear the site data when you finish if that matters to you.
          </p>
        </section>

        <section>
          <h2>8. Changes to this policy</h2>
          <p>
            If the game ever starts collecting anything else, we will update this page and the effective
            date before that change goes live, and explain it in plain language.
          </p>
        </section>

        <section>
          <h2>9. Contact</h2>
          <p>Questions about this policy can be sent to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p>
        </section>

        <p className="legal-back"><Link href="/terms">Buying and refunds</Link></p>
        <p className="legal-back"><Link href="/">← Back to the game</Link></p>
      </article>
    </main>
  );
}
