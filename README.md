# Harvest to Harbor: Nigeria - MVP v0.5

A browser-based agricultural simulation built with Next.js, React, TypeScript, React Three Fiber and Zustand.

## Current playable loop

Pick a plot (upland or stream-bottom) → clear or ridge the soil → choose seed quality → water, fertilize, inspect and treat through the season while reading a 5-day forecast → decide when to harvest (early, on time, or wait for more yield at rising risk) → **sell fresh, dry, or make powder** → process → inspect the quality → sell locally or ship an export lot to London via Lagos → manage wages, insurance, equipment and cash flow.

Every action trades off cash, energy (labour) and risk. Problems such as pests, leaf spot and soft rot start hidden and only show up through inspection or once the damage is visible.

### Processing chain

FRESH → WASH → SORT → SLICE → DRY → GRIND → QC → PACK. Each stage is a choice that affects cost, kilos and grade:

- **Wash**: quick rinse (free, but soil left behind caps the grade at B) or thorough wash (uses tank water)
- **Sort**: none / standard / strict (fewer kilos, higher quality)
- **Slice**: split unpeeled (cheap, slow to dry) or peeled slices (dries faster, better grade)
- **Dry**: open racks (cover them before rain) or a solar tunnel dryer upgrade
- **Grind**: hammer mill upgrade; grinding above 10% moisture cakes the powder
- **Pack**: jute sacks (cheap, pick up moisture) or sealed bags (needed for Premium grade and export)

**Ginger oil**: a steam distillery turns dried ginger into essential oil. A tonne makes about 22 kg, sold to soap makers, cosmetics houses and, by contract, perfumers in Lagos and Grasse.

**Soya**: sell soybeans as grain, mill them into flour (hammer mill), or press them into cooking oil and feed cake (oil press). Bakers, school kitchens, a noodle factory and feed mills buy them, and contracts appear once you own the machine. Recipes and prices are in `RECIPES`, `PRODUCTS` and `BUYERS` in `game/config.ts`.

Grades: C, B, A, and **Premium** (excellent processing *and* sealed packaging). Every fresh batch shows a sell-fresh / dry / powder comparison with cost, projected revenue and risk.

### Farm to Fortune campaign

### Contracts, logistics and money

- **Trade board**: buyers post offers with volume, minimum grade, deadline, late penalty and payment terms (30% advance / on delivery / 30 days after delivery). Export contracts are priced in US dollars, so the naira exchange rate moves your revenue. Overdue contracts are cancelled (advance refunded, reputation lost).
- **Export journey**: dispatch loads the truck, which drives Kafanchan → Lagos (breakdowns, checkpoints), clears Apapa port (congestion, daily storage fees), then sails to the buyer's port (possible cargo damage). Choose standard haulage or Chinedu's fleet and optional cargo insurance. Follow it on the journey map.
- **Money**: bank loans and equipment financing with interest and due dates; defaults add a penalty and freeze credit. Daily wages, maintenance and premiums. A 30-day cash-flow forecast warns when you will run out of cash before a payment lands.

### People who run the farm with you

- **Farm manager** (`game/manager.ts`): four to choose from under Business → Team. A manager posts the crew each morning, replants, calls in day labourers and sends finished orders, and never spends below the cash you tell them to keep.
- **Staff** (`game/roster.ts`): thirty-odd named farm hands from across Nigeria and beyond, each with a home, a story and a portrait.
- **Factory hands** (`game/factory.ts`): each morning they make what signed contracts still need, nearest deadline first. Trade shows what is ready, drying and still to make for every order.

### Career levels

Level 1 Smallholder → 5 Commercial Farmer → 10 Agricultural Processor → 20 Agribusiness Owner → 30 Exporter → 50 International Agricultural Supplier. Each level unlocks something concrete (certified seed, forward contracts, solar dryer, land lease +8 plots, bank loans, hammer mill, Processing Factory, equipment financing, premium haulage, cargo insurance, European/Gulf/American buyers, your own brand) and raises the staff limit. See `game/levels.ts`.

### Farm to Fortune campaign

Ten story missions given in person by Baba Musa, Amaka and Chinedu (a gold **!** marks who has your next mission): meet Baba Musa → plant → a scheduled storm you must prepare for → first harvest → the first offer (sell or process) → the drying lesson → build a processing facility → an international buyer → build a 400 kg export lot → ship your first container. Progress is measured from game state (`game/campaign.ts`), so missions react to whatever you actually do.

### Beyond the farm gate

- **People**: twelve characters with a hearts friendship meter. Each has a question a day with replies to choose from, takes gifts, and rewards friendship (`game/people.ts`).
- **Expeditions**: five three-scene stories with risky and safe choices, led by the adventurers you befriend (`game/expeditions.ts`).
- **Challenges**: Tunde's okada lap around the farm, and a crane shift at the port. One prize a day each.
- **Relics**: thirteen to collect, eight of them lying somewhere in the world.
- **Places**: Kafanchan Junction, a dig site, a hunter's camp, an abandoned railway, Matsirga Falls, and Apapa port in Lagos (by bus, west of the highway).
- **Estate**: eighteen purchases from an okada to a school (`game/estateData.ts`). Each is built in the world, some earn every night, and most change how the farm runs (`perk` in the data, `estatePerk` where the rule applies).
- **Land**: lease more beds on the home field, then the South Field, then whole compounds elsewhere.

## Playing

You are a farmer on the land, not a dashboard. Walk with **WASD / arrow keys** (hold **Shift** to run), or click/tap the ground. Click a plot, building or person to walk there and use it, or press **E** when you're next to it. **Esc** closes panels; the mouse wheel zooms; **Q / R**, right-mouse drag or two-finger twist rotate the camera around your farmer (or use the on-screen **⟲ ⟳** and compass needle buttons). Drag up or down to tilt. **F** gets on and off your okada once you own one. Switch interface orientation between auto, landscape, and portrait from the in-game menu or Settings.

- **Farm signboard** (entrance gate): customize your farm name, emblem, farmer outfit & skin tone, and export brand (also from the portrait in the top bar, or the menu)
- **Plots**: prepare, plant, water, fertilize, inspect, treat, harvest
- **Water tank & borehole** (east of the field): pump water with diesel; drip lines appear once irrigation is bought
- **Processing shed**: drying racks show the ginger slices and the tarpaulin when covered; the hammer mill runs while racks are full
- **Store**: sacks of fresh (brown) and dried (white) ginger pile up out front
- **Farm office**: business, workers, insurance, upgrades
- **Truck**: buyers and market
- **Map** (dock): the whole world from above. Filter the pins, then walk, ride or take the bus to one, or send workers to a field
- **Send workers**: harvests every ready bed at once. Your own free field workers go first; day labourers do the rest for ₦1,500 a bed
- **Baba Musa, Amaka, Chinedu**: context-aware advice (Baba can spot problems you haven't inspected yet)

Weather is visible in the world: rain and storm intensity, drifting clouds, lightning, crops swaying harder in wind. Hired workers walk the beds.

## Architecture

- `game/` is the simulation engine: plain TypeScript, no React or Three.js. All randomness flows through a seeded RNG stored in `GameState.rng`, so a season replays exactly from the same seed.
  - `config.ts`: tunable numbers (costs, seeds, buyers, weather effects)
  - `state.ts`: initial state and shared helpers
  - `farm.ts`: plot actions (prepare, plant, water, fertilize, inspect, treat, gap-fill, harvest)
  - `economy.ts`: selling, drying, workers, upgrades, insurance, borehole
  - `day.ts`: the daily tick (weather, events, market, growth, disease, storage, drying, payroll)
  - `quality.ts`: grading, inspection reports, sale checks, sell-vs-process projections
  - `weather.ts`: weather chain and forecast
  - `simulation.ts`: public barrel used by the UI
- `stores/gameStore.ts` wraps engine functions as Zustand actions and holds UI-only state (selected plot, dismissed report).
  - `advice.ts`: what the NPCs say, derived from game state
  - `contracts.ts`: offers, signing, dispatch and the daily shipment journey with its risks and payment
  - `machines.ts`: equipment levels, which have no top: what each level costs and does
  - `finance.ts`: loans, equipment financing, maintenance and the cash-flow forecast
  - `levels.ts`: XP curve, titles and unlocks
  - `missions.ts` / `campaign.ts`: the campaign's mission data, and the logic that measures progress, starts missions (e.g. schedules the storm) and pays rewards. The store runs `checkCampaign` after every action; `advanceDay` runs it at the end of each day.
- `stores/gameStore.ts` also holds world-interaction state: nearby target, open panel, NPC conversation, and short-lived `fx` cues the scene animates.
- `components/` renders: `FarmScene.tsx` composes `world/` (layout, models, buildings, nature, field, actors, weather) and `hud/` panels. The R3F canvas is client-only via `next/dynamic` with `ssr: false`.
  - Per-frame player movement lives in `world/playerState.ts`, outside React, so walking doesn't re-render the tree.
  - In development, `window.__h2h` (store), `window.__player`, `window.__gl`, `window.__scene` and `window.__camera` are exposed for debugging.
- `public/models/`: CC0 low-poly models by [Kenney](https://kenney.nl) (Car Kit, Survival Kit, City Kit Industrial, Food Kit, Nature Kit). The people are rounded, jointed bodies built in code (`world/body.ts`). The okada and the Nigerian-style block buildings with zinc roofs are built from primitives.

### Interface

- `app/globals.css` holds the base, `app/hud.css` the in-game layout, `app/ui.css` the finished look (loaded last). Type is Archivo (SIL Open Font License, `public/fonts`).
- `hud/Section.tsx` is the shell every section shares: photo header with live figures, tabs, steppers, switches. `hud/icons.tsx` draws all icons and portraits.
- `hud/Notices.tsx`: news (inspection, story, level, morning) arrives one at a time in the corner and never blocks the farm. The full nightly report is under the day in the top bar.
- Pictures in `public/sections`, `public/estate` and `public/people` are taken inside the game.

### Graphics

Everything outdoors is lit by one painted sky (`world/Weather.tsx`); textures are generated in code (`world/textures.ts`), and fonts and textures are served from this site, so the scene needs no third-party CDN. Settings has Auto, High and Low. High adds ambient occlusion, bloom and denser grass; Auto falls back to Low if the frame rate sags (`world/quality.ts`).

## Cloud saves (Firebase, optional)

Without configuration the game saves to the browser only. With a Firebase project, players can sign in with Google and carry their farm between devices. The browser save stays the one being played; Cloud Firestore keeps a copy at `saves/{uid}` that only its owner can read (`firestore.rules`). If two devices both moved on, the player chooses which farm to keep (`stores/cloud.ts`).

1. In the [Firebase console](https://console.firebase.google.com) create a project, add a **Web app**, create a **Firestore database** (production mode), and enable **Google** under Authentication > Sign-in method.
2. Copy `.env.example` to `.env.local` and fill in the four values from the web app's config. Set the same variables wherever the site is hosted, then rebuild.
3. Under Authentication > Settings > Authorized domains, add the site's domain.
4. Publish the security rules: `npx firebase-tools login`, then `npx firebase-tools deploy --only firestore --project <project-id>`. **Until this is done, cloud saves are refused.**

`npm run test:rules` checks the rules against the local Firestore emulator (needs Java 25 or newer).

## Friends and rankings

Needs the Firebase setup above, with `firestore.rules` and `firestore.indexes.json` published. Players join by asking for a code (`stores/friends.ts`); friends can walk round each other's farms, carry water, send one present a day, and trade batches. The ranking counts each farm's sales for the real week, shown to strangers under an invented name. There is no chat and nobody needs to be online at the same time. `game/friends.ts` rebuilds everything that arrives from another player before it touches the farm. Scores come from the player's device, so the rules limit what can be written but cannot prove a score.

## Shop and season (Paystack, optional)

Season points come from a day's experience, at night, and turn into rewards on a free row and a pass row (`game/shopData.ts` has every look, price, season and reward). The shop opens once `PAYSTACK_SECRET_KEY` is set on the server; until then prices show with buying switched off.

- `app/api/shop/*` checks the player's sign-in with Google, sets the price from the game's own list, and sends them to Paystack's page. Paystack is the only record of purchases: the game asks it what this account has paid for and hands over anything missing (`applyPurchases`). There is no webhook to set up.
- To refund, refund the payment in the Paystack dashboard. The look stays on a farm that already has it, but no longer comes back on a new one.
- Try it with a `sk_test_` key first. The shop then says it is in test mode.
- One account can spend at most `MONTHLY_LIMIT` a month. Farms that use a paid boost are not ranked that week.
- Vercel's free Hobby plan does not allow sites that make money, so move to a paid plan before using a live key.

## Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Test

```bash
npm test
```

`game/balance.test.ts` plays scripted seasons across several seeds and checks that attentive farming clearly beats neglect. Rerun it after changing numbers in `config.ts`.

## Build

```bash
npm run build
```

The market and agricultural values are game simulations, not live prices or agronomic guidance.
