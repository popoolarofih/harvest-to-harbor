import { expect, test, type Page } from '@playwright/test';
import { busyFarm } from '../game/fixtures';
import { serializeSave } from '../game/save';
import { BASE_ENERGY, advanceDay, initialState } from '../game/simulation';

// Critical journeys through the real UI of the production build. Each test gets a fresh browser
// context, so localStorage starts empty unless the test seeds it.

const SAVE_KEY = 'h2h.save';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const tutorialCard = (page: Page) => page.getByTestId('tutorial-card');
const savedGame = (page: Page) => page.evaluate(k => { const raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : null; }, SAVE_KEY);

/** Title → New Season → welcome card → the farm, with or without the lessons. */
async function startSeason(page: Page, tutorial: boolean) {
  await page.goto('/');
  await button(page, /Start New Season/).click();
  await expect(page.getByRole('dialog', { name: 'Welcome to your farm' })).toBeVisible();
  await button(page, tutorial ? 'Start farming' : /Skip the lessons/).click();
}

/** Opens a section from the dock; the less used ones are under More. */
async function openSection(page: Page, name: string) {
  const dock = page.getByRole('navigation', { name: 'Sections' });
  if (['Storage', 'Market', 'Trade'].includes(name)) return dock.getByRole('button', { name }).click();
  await dock.getByRole('button', { name: 'More' }).click();
  await page.getByRole('dialog', { name: 'More sections' }).getByRole('button', { name }).click();
}

async function endDay(page: Page) {
  const day = Number(await page.locator('.stat', { hasText: 'Day' }).locator('b').innerText());
  await page.locator('[data-tut=end-day]').click();
  await expect(page.locator('.stat', { hasText: 'Day' }).locator('b')).toHaveText(String(day + 1));
  const report = button(page, 'Start the day');
  if (await report.isVisible()) await report.click();
}

test('first-time player: title, welcome, the whole first day, autosave', async ({ page }) => {
  test.setTimeout(180_000); // a full day of play, on machines that draw 3D without a graphics card
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Nigeria' })).toBeVisible();
  await expect(page.getByText('Start with two hectares of ginger farmland.')).toBeVisible();
  await expect(button(page, /Continue Farming/)).toHaveCount(0);

  await button(page, /Start New Season/).click();
  await button(page, 'Start farming').click();
  await expect(tutorialCard(page)).toContainText('1 of 6');
  await expect(page.getByTestId('save-status')).toHaveText(/Saved/);
  expect((await savedGame(page)).game.day).toBe(1);

  // Dig, sell, prepare, plant, water, sleep: each lesson moves on only when the thing is really done.
  await button(page, 'Take me there').click();
  await button(page, /^Harvest 4 energy/).click();
  await expect(tutorialCard(page)).toContainText('Sell your ginger');
  await button(page, 'Open Storage').click();
  await expect(tutorialCard(page)).toContainText('Sell your ginger'); // looking is not selling
  await button(page, 'Sell now').click();
  await expect(tutorialCard(page)).toContainText('Prepare a new bed');
  await expect(page.getByRole('dialog', { name: 'Storage & processing' })).toHaveCount(0);
  await button(page, 'Take me there').click();
  await button(page, /Raised ridges/).click();
  await button(page, /Improved variety/).click();
  await button(page, /Water 400 L/).click();
  await expect(tutorialCard(page)).toContainText('End the day');
  await expect(page.locator('[data-tut=end-day]')).toHaveCSS('box-shadow', /22, 163, 74/);
  await endDay(page);
  await expect(tutorialCard(page)).toHaveCount(0);
  await expect(page.locator('.mission.campaign')).toContainText('The land');
  await expect.poll(async () => (await savedGame(page)).game.cash).toBeGreaterThan(500_000);
});

test('an unfinished tutorial resumes after a reload, and can be replayed from the Journal', async ({ page }) => {
  await startSeason(page, true);
  // Nothing has been dug, so skipping that lesson passes over selling it too.
  await button(page, 'Skip step').click();
  await expect(tutorialCard(page)).toContainText('3 of 6');
  await expect(page.getByTestId('save-status')).toHaveText(/Saved/);

  await page.reload();
  await button(page, /Continue Farming/).click();
  await expect(tutorialCard(page)).toContainText('3 of 6');
  await expect(tutorialCard(page)).toContainText('Prepare a new bed');

  await button(page, 'End lessons').click();
  await expect(tutorialCard(page)).toHaveCount(0);
  await openSection(page, 'Journal');
  await button(page, /Replay tutorial/).click();
  await expect(tutorialCard(page)).toContainText('1 of 6');
});

test('skipping the tutorial leaves the full game available', async ({ page }) => {
  await startSeason(page, false);
  await expect(tutorialCard(page)).toHaveCount(0);
  await expect(page.locator('.mission.campaign')).toContainText('The land');
});

// Several tests, because a machine without a graphics card needs several seconds per section.
for (const sections of [['Storage', 'Market', 'Trade'], ['Business', 'My life', 'Estate'], ['Explore', 'Journal'], ['Friends', 'Shop', 'Village']]) {
  test(`every section opens and closes: ${sections.join(', ')}`, async ({ page }) => {
    await continueReadyFarm(page);
    for (const section of sections) {
      await openSection(page, section);
      await expect(page.locator('.panel-modal .sheet-head h2')).toBeVisible();
      await button(page, 'Close panel').click();
      await expect(page.locator('.panel-modal')).toHaveCount(0);
    }
  });
}

test('someone with a question waits until they get an answer', async ({ page }) => {
  const s = busyFarm();
  const asked = { ...s, story: null, cash: 900_000, village: { ...s.village, news: [], choice: { id: 'wedding', day: s.day, until: s.day + 3, facts: { sum: 50_000 } } } };
  const raw = serializeSave(asked, { reportSeenDay: s.day, tutorial: { status: 'done', step: 0 } }, 1);
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [SAVE_KEY, raw] as const);
  await page.goto('/');
  await button(page, /Continue Farming/).click();
  await expect(page.getByRole('heading', { name: 'A wedding on Saturday' })).toBeVisible();
  await button(page, 'Decide later').click();
  await button(page, /Baba Musa is waiting/).click();
  await button(page, /Send the cow/).click();
  await expect(page.getByText(/You sat with the family/)).toBeVisible();
  await button(page, 'Carry on').click();
  await expect(page.locator('.notice.ask')).toHaveCount(0);
  await expect.poll(async () => (await savedGame(page)).game.cash).toBe(850_000);
});

/** A farm whose first container has sailed, opened from the title screen. */
async function openStoryFarm(page: Page, change: (s: ReturnType<typeof busyFarm>) => object = () => ({})) {
  const farm = busyFarm(), s = { ...farm, story: null, cash: 9_000_000, missions: farm.missions.map(m => ({ ...m, progress: m.target, complete: true })) };
  const raw = serializeSave({ ...s, ...change(s) } as typeof farm, { reportSeenDay: s.day, tutorial: { status: 'done', step: 0 } }, 1);
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [SAVE_KEY, raw] as const);
  await page.goto('/');
  await button(page, /Continue Farming/).click();
}

test('the story goes on after the first container: a question, an answer and what comes next', async ({ page }) => {
  await openStoryFarm(page, s => ({ village: { ...s.village, news: [], choice: null, saga: { ...s.village.saga, step: 3, started: true } } }));
  await expect(page.getByRole('heading', { name: 'Two bags of guinea corn' })).toBeVisible();
  await button(page, 'Decide later').click();
  await button(page, /Baba Musa is waiting/).click();
  await button(page, /Take Bulus the paper/).click();
  await expect.poll(async () => (await savedGame(page)).game.village.saga.step).toBe(4);
  await button(page, 'Carry on').click();
  await openSection(page, 'Journal');
  await expect(page.locator('.campaign-row.now')).toContainText('5');
});

test('bargaining at the market: one trader, one batch, once a day', async ({ page }) => {
  await openStoryFarm(page, s => ({ village: { ...s.village, news: [], choice: null } }));
  const before = (await savedGame(page)).game.cash;
  await openSection(page, 'Market');
  await button(page, 'Sit down').first().click();
  await button(page, /Ask for a little more/).click();
  await button(page, /^Shake hands on/).click();
  await expect(page.getByText('The market packs up. You can bargain again tomorrow.')).toBeVisible();
  await button(page, 'Done').click();
  await expect(page.getByText(/You have bargained today/)).toBeVisible();
  await expect(button(page, 'Sit down')).toHaveCount(0);
  await expect.poll(async () => (await savedGame(page)).game.cash).toBeGreaterThan(before);
});

test('the drive to Lagos runs to the end, pays once and lets you down at the port', async ({ page }) => {
  test.setTimeout(150_000);
  await openStoryFarm(page, s => ({ village: { ...s.village, news: [], choice: null } }));
  await openSection(page, 'Explore');
  await button(page, 'Drive').click();
  await button(page, 'Start the engine').click();
  await page.keyboard.press('ArrowLeft');
  await expect(button(page, 'Get down at the port')).toBeVisible({ timeout: 100_000 });
  await expect.poll(async () => (await savedGame(page)).game.village.hands.driveDay).toBe(busyFarm().day);
  await button(page, 'Get down at the port').click();
  await expect(page.getByText('Welcome to Apapa Port, Lagos.')).toBeVisible();
});

test('a perfect bed can be lifted by hand, clump by clump', async ({ page }) => {
  test.setTimeout(120_000);
  await startSeason(page, true);
  await button(page, 'Take me there').click();
  await button(page, /Lift it by hand/).click();
  for (let i = 1; i <= 5; i++) {
    await expect(page.getByRole('heading', { name: `Clump ${i} of 5` })).toBeVisible();
    await page.keyboard.down('Space');
    await page.waitForTimeout(700);
    await page.keyboard.up('Space');
  }
  await button(page, /^Lift the whole of/).click();
  await expect(tutorialCard(page)).toContainText('Sell your ginger');
  await expect.poll(async () => (await savedGame(page)).game.stats.harvestedKg).toBeGreaterThan(0);
});

test('returning player continues exactly where they left off; reloading advances nothing', async ({ page }) => {
  await startSeason(page, false);
  await endDay(page);
  await endDay(page);
  await expect(page.getByTestId('save-status')).toHaveText(/Saved/);
  const before = await savedGame(page);
  expect(before.game.day).toBe(3);

  for (let i = 0; i < 2; i++) {
    await page.reload();
    const cont = button(page, /Continue Farming/);
    await expect(cont).toContainText('Day 3');
    await cont.click();
    await expect(page.locator('.stat', { hasText: 'Day' }).locator('b')).toHaveText('3');
  }
  const after = await savedGame(page);
  expect(after.game.day).toBe(3);
  expect(after.game.cash).toBe(before.game.cash);
  expect(after.game.finance).toEqual(before.game.finance);
  expect(after.game.rng).toBe(before.game.rng);

  // Save & main menu goes back to the title with Continue available.
  await button(page, 'Menu').click();
  await button(page, /Save & main menu/).click();
  await expect(button(page, /Continue Farming/)).toContainText('Day 3');
});

test('starting a new season over a save asks first, and cancelling keeps the farm', async ({ page }) => {
  await startSeason(page, false);
  await endDay(page);
  await expect(page.getByTestId('save-status')).toHaveText(/Saved/);
  await page.reload();

  await button(page, /Start New Season/).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Start a new season?');
  await expect(dialog).toContainText('day 2');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(button(page, /Continue Farming/)).toContainText('Day 2');
  expect((await savedGame(page)).game.day).toBe(2);

  await button(page, /Start New Season/).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Start new season' }).click();
  await expect(page.getByRole('dialog', { name: 'Welcome to your farm' })).toBeVisible();
  expect((await savedGame(page)).game.day).toBe(1);
});

test('reset save from Settings deletes the farm after confirmation', async ({ page }) => {
  await startSeason(page, false);
  await expect(page.getByTestId('save-status')).toHaveText(/Saved/);
  await page.reload();
  await button(page, 'Settings').click();
  await button(page, /Reset save/).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete save' }).click();
  await expect(button(page, /Continue Farming/)).toHaveCount(0);
  expect(await savedGame(page)).toBeNull();
});

test('a corrupted save is preserved and the player is offered a safe way forward', async ({ page }) => {
  await page.addInitScript(k => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(k, '{"version":1,"game":{"day":'); sessionStorage.setItem('seeded', '1'); } }, SAVE_KEY);
  await page.goto('/');
  await expect(page.getByRole('alert').filter({ hasText: "couldn't be loaded" })).toBeVisible();
  await expect(button(page, /Continue Farming/)).toHaveCount(0);
  await expect(button(page, 'Download the save file')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('h2h.save.unreadable'))).toBe('{"version":1,"game":{"day":');
  expect(await page.evaluate(k => localStorage.getItem(k), SAVE_KEY)).toBe('{"version":1,"game":{"day":');

  await button(page, /Start New Season/).click();
  await expect(page.getByRole('alertdialog')).toContainText('backed up');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Start new season' }).click();
  expect((await savedGame(page)).game.day).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem('h2h.save.unreadable'))).toBe('{"version":1,"game":{"day":');
});

test('reloading mid-contract, mid-shipment, mid-drying and mid-loan restores everything once, and the next day matches the simulation', async ({ page }) => {
  const farm = busyFarm();
  const raw = serializeSave(farm, { reportSeenDay: farm.day, tutorial: { status: 'skipped', step: 0 } });
  await page.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, [SAVE_KEY, raw]);
  await page.goto('/');
  await expect(button(page, /Continue Farming/)).toContainText(`Day ${farm.day}`);

  for (let i = 0; i < 3; i++) {
    if (i > 0) await page.reload();
    await button(page, /Continue Farming/).click();
    await expect(page.locator('.stat', { hasText: 'Day' }).locator('b')).toHaveText(String(farm.day));
    // The saved farm still has Baba's unread mission card: it is restored too, until dismissed.
    if (i === 0) await button(page, 'Got it').click();
  }
  // Three reloads later, nothing was charged, paid, shipped or dried twice.
  await button(page, 'Menu').click();
  await button(page, /Save & main menu/).click();
  const reloaded = (await savedGame(page)).game;
  for (const k of ['day', 'cash', 'finance', 'loans', 'shipments', 'contracts', 'dryingJobs', 'batches', 'missions', 'rng'] as const) expect(reloaded[k], k).toEqual(farm[k]);

  // The browser's next day is exactly the simulation's next day.
  await button(page, /Continue Farming/).click();
  await openSection(page, 'Trade');
  await expect(page.locator('.modal')).toContainText(/Lagos|London|road|port|sea/i);
  await page.getByRole('button', { name: 'Close' }).click();
  await endDay(page);
  await expect(page.getByTestId('save-status')).toHaveText(/Saved/);
  const next = advanceDay(farm);
  const played = (await savedGame(page)).game;
  for (const k of ['day', 'cash', 'finance', 'loans', 'shipments', 'contracts', 'dryingJobs', 'weather', 'rng'] as const) expect(played[k], k).toEqual(next[k]);
});

/** A farm with three beds ready and no staff, so day labourers have to come. */
async function continueReadyFarm(page: Page, over: Partial<ReturnType<typeof initialState>> = {}) {
  const s = initialState(5);
  const farm = { ...s, story: null, cash: 400_000, plots: s.plots.map(p => (p.id < 3 ? { ...p, status: 'ready' as const, seed: 'improved' as const, crop: 'ginger' as const, growth: 100, germinated: true, stand: 0.9, health: 95 } : p)), ...over };
  const raw = serializeSave(farm, { reportSeenDay: farm.day, tutorial: { status: 'skipped', step: 0 } });
  await page.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, [SAVE_KEY, raw]);
  await page.goto('/');
  await button(page, /Continue Farming/).click();
}

test('workers can be sent to harvest every ready bed, for a price shown first', async ({ page }) => {
  await continueReadyFarm(page);
  const send = button(page, /^Send workers \(3\)/);
  await expect(send).toContainText('₦4,500');
  await send.click();
  await expect(send).toHaveCount(0);
  await expect.poll(async () => (await savedGame(page)).game.cash).toBe(395_500);
  const { game } = await savedGame(page);
  expect(game.plots.filter((p: { status: string }) => p.status === 'ready')).toHaveLength(0);
  expect(game.batches.length).toBeGreaterThan(0);
  expect(game.energy).toBe(BASE_ENERGY);
});

test('soya has its own place in Storage: buy the press there, process the beans, find the buyers', async ({ page }) => {
  const s = initialState(5);
  const beans = { id: 900, product: 'soybean' as const, kg: 200, quality: 85, moisture: 11, createdDay: 1, soiled: false };
  const raw = serializeSave({ ...s, story: null, level: 12, cash: 900_000, batches: [beans], nextId: 901 }, { reportSeenDay: s.day, tutorial: { status: 'skipped', step: 0 } });
  await page.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, [SAVE_KEY, raw]);
  await page.goto('/');
  await button(page, /Continue Farming/).click();
  await openSection(page, 'Storage');
  await button(page, /Soya$/).click();
  await button(page, /Buy oil press/).click();
  await button(page, /Process 200 kg of soybeans/).click();
  // The inspection report opens on the new oil.
  await expect.poll(async () => (await savedGame(page)).game.batches.map((b: { product: string }) => b.product)).toEqual(['soyOil', 'soyCake']);
  await expect(page.locator('.panel-modal')).toContainText('Jos poultry feed mill');
});

test('factory hands work on a signed contract, and a hired manager runs the round', async ({ page }) => {
  const s = busyFarm();
  const raw = serializeSave({ ...s, story: null, level: 12, cash: 5_000_000 }, { reportSeenDay: s.day, tutorial: { status: 'skipped', step: 0 } });
  await page.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, [SAVE_KEY, raw]);
  await page.goto('/');
  await button(page, /Continue Farming/).click();
  await openSection(page, 'Business');
  await button(page, /^Hire for .* a day$/).first().click();
  await expect(page.locator('.lead-card')).toContainText('Always leave me');
  await button(page, '₦250,000').click();
  await expect.poll(async () => (await savedGame(page)).game.manager?.keepCash).toBe(250_000);
  const crew = page.locator('.person-card').getByRole('button', { name: /^Hire for/ });
  await crew.first().click();
  await crew.first().click();
  await expect(page.locator('.staff article')).toHaveCount(2);
  await button(page, 'Close panel').click();
  await endDay(page);
  // The morning news is a card in the corner: the farm stays usable behind it, and the detail is one tap away.
  await expect(page.locator('.notice.morning')).toBeVisible();
  const more = button(page, 'See everything from last night');
  await more.focus(); // the card stays while it is being read
  await more.click();
  await expect(page.locator('.last-night .said')).toContainText('in the factory today');
});

test('an estate purchase says what it does for the farm', async ({ page }) => {
  await continueReadyFarm(page);
  await openSection(page, 'Estate');
  const hens = page.locator('.tile', { hasText: 'Layer hen house' });
  await expect(hens).toContainText('free bag of fertilizer');
  await hens.getByRole('button', { name: /^Buy/ }).click();
  await expect(hens).toContainText('Level 1');
  await expect.poll(async () => (await savedGame(page)).game.estate.owned).toContain('hens');
});

test('there is always more land to lease, several hectares at a time, and an estate to keep improving', async ({ page }) => {
  await continueReadyFarm(page, { level: 30, cash: 200_000_000 });
  const before = (await savedGame(page)).game.plots.length;
  await openSection(page, 'Business');
  await page.getByRole('dialog').getByRole('button', { name: 'Farms', exact: true }).click();
  await button(page, 'Buy 10').click();
  await button(page, /^Lease \+80 beds/).first().click();
  await button(page, /^Lease \+80 beds/).first().click();
  await expect.poll(async () => (await savedGame(page)).game.plots.length).toBe(before + 160);
  await button(page, 'Close panel').click();
  await openSection(page, 'Estate');
  const hens = page.locator('.tile', { hasText: 'Layer hen house' });
  await hens.getByRole('button', { name: /^Buy/ }).click();
  await hens.getByRole('button', { name: /to level 2/ }).click();
  await expect(hens).toContainText('Level 2');
  await expect(page.locator('.tile', { hasText: 'Town stadium' })).toContainText('140,000,000');
  await page.reload();
  await button(page, /Continue Farming/).click();
  expect((await savedGame(page)).game.estate.levels.hens).toBe(1);
});

test('an investor buys in, the farm pays its farmer, and an evening job adds to their own purse', async ({ page }) => {
  await continueReadyFarm(page, { level: 3 });
  await openSection(page, 'Business');
  await button(page, 'Owners').click();
  await expect(page.locator('.panel-modal')).toContainText('You own 100%');
  await page.locator('.person-card', { hasText: 'Alhaji Garba Danjuma' }).getByRole('button', { name: /^Take ₦/ }).click();
  await expect(page.locator('.panel-modal')).toContainText('You own 90%');
  await page.getByRole('group', { name: 'Pay me a wage each night' }).getByRole('button', { name: '₦15k' }).click();
  await button(page, 'Close panel').click();
  await openSection(page, 'My life');
  await button(page, 'Start evening classes').click();
  await expect(button(page, 'Stop')).toBeVisible();
  await button(page, 'Close panel').click();
  await endDay(page);
  // 15,000 to start with, the wage less a tenth in tax, and one evening of teaching.
  await expect.poll(async () => (await savedGame(page)).game.owner.purse).toBe(15_000 + 13_500 + 4_500);
});

test('the map shows the whole world, and a pin walks the farmer there', async ({ page }) => {
  await continueReadyFarm(page);
  await button(page, 'Map').click();
  await expect(button(page, 'End day')).toHaveCount(0);
  await button(page, 'Places').click();
  await expect(page.locator('.pin.person')).toHaveCount(0);
  await button(page, 'People').click();
  // Pins glide while the camera settles, so press them without waiting for a standstill.
  await button(page, 'Hauwa').dispatchEvent('click');
  const sheet = page.getByRole('region', { name: 'Hauwa' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: /^Walk there/ }).click();
  await expect(sheet).toHaveCount(0);
  await expect(button(page, 'End day')).toBeVisible();
  // Arriving opens the conversation, as if the player had walked up and pressed E.
  await expect(page.locator('.side-card')).toContainText('Hauwa', { timeout: 60_000 });
});

for (const [name, width, height] of [['small phone', 360, 640], ['phone on its side', 844, 390], ['tablet', 820, 1180]] as const) {
  test(`every control stays on screen: ${name}`, async ({ browser }) => {
    test.setTimeout(150_000); // seven sections and the map, drawn without a graphics card
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await continueReadyFarm(page);
    const offScreen = () => page.locator('.hud :is(.status, .objective, .here, .dock, .cam, .panel-modal, .pop, .place-sheet, .notice)').evaluateAll(els => els.flatMap(e => {
      const r = e.getBoundingClientRect();
      return r.width && (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) ? [`${e.className} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`] : [];
    }));
    await expect(button(page, 'End day')).toBeVisible();
    expect(await offScreen()).toEqual([]);
    for (const section of ['Storage', 'Business', 'My life', 'Trade', 'Estate', 'Friends', 'Shop']) {
      await openSection(page, section);
      await expect(page.locator('.panel-modal')).toBeVisible();
      await expect.poll(offScreen).toEqual([]);
      await button(page, 'Close panel').tap();
    }
    await button(page, 'Map').tap();
    await button(page, 'Warehouse').dispatchEvent('click');
    await expect(page.locator('.place-sheet')).toBeVisible();
    await expect.poll(offScreen).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await context.close();
  });
}

test('phone: nothing covers what you are doing', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const s = initialState(5);
  const rack = { ...busyFarm().dryingJobs[0], id: s.nextId, moisture: 9, soiled: false, quality: 95 };
  const raw = serializeSave({ ...s, story: null, cash: 900_000, dryingJobs: [rack], nextId: s.nextId + 1 }, { reportSeenDay: s.day, tutorial: { status: 'skipped', step: 0 } });
  await page.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, [SAVE_KEY, raw]);
  await page.goto('/');
  await button(page, /Continue Farming/).click();
  // Bagging a good rack says so once, briefly: no card over the list.
  await openSection(page, 'Storage');
  await button(page, /QC & bag: Lined/).click();
  await expect(page.locator('.toast')).toContainText('Bagged');
  await expect(page.locator('.notice')).toHaveCount(0);
  // More takes the place of the open section instead of lying on top of it.
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'More' }).click();
  await expect(page.locator('.panel-modal')).toBeHidden();
  await page.getByRole('dialog', { name: 'More sections' }).getByRole('button', { name: 'Explore' }).click();
  // Both answers in a story can be tapped: the dock is out of the way.
  await button(page, 'Set off').first().click();
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeHidden();
  const choices = page.locator('.expedition .choices button');
  await expect(choices).toHaveCount(2);
  await choices.last().click({ trial: true });
  expect(await choices.last().evaluate(e => { const r = e.getBoundingClientRect(); return r.bottom <= innerHeight && e.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 6)); })).toBe(true);
  await context.close();
});

test('mobile: touch hints, tutorial and HUD fit a phone screen', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await startSeason(page, true);
  // On a phone the card starts as a small pill; tap it to read the step, and again to put it away.
  await expect(tutorialCard(page)).toBeVisible();
  await tutorialCard(page).tap();
  await expect(tutorialCard(page).locator('.hint-touch')).toBeVisible();
  await expect(tutorialCard(page).locator('.hint-mouse')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await button(page, 'Collapse panel').tap();
  await page.locator('[data-tut=end-day]').tap();
  await expect(page.locator('.stat', { hasText: 'Day' }).locator('b')).toHaveText('2');
  await context.close();
});

test('share my farm: a picture of this farm, handed to the phone or saved', async ({ page }) => {
  // Stand in for a phone's share sheet and keep what it was given.
  await page.addInitScript(() => {
    const got: { type: string; size: number; text: string }[] = [];
    Object.assign(window, { shared: got });
    Object.assign(navigator, {
      canShare: (d: ShareData) => !!d.files?.length,
      share: async (d: ShareData) => { got.push({ type: d.files![0].type, size: d.files![0].size, text: d.text! }); },
    });
  });
  await startSeason(page, false);
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'More' }).click();
  await button(page, /Share my farm/).click();
  const sheet = page.getByRole('dialog', { name: 'Share my farm' });
  await expect(sheet.locator('.share-picture img')).toHaveAttribute('alt', /Kafanchan Green Acres, day 1/);
  await sheet.getByRole('button', { name: 'Share picture' }).click();
  const [sent] = await page.evaluate(() => (window as unknown as { shared: { type: string; size: number; text: string }[] }).shared);
  expect(sent.type).toBe('image/jpeg');
  expect(sent.size).toBeGreaterThan(60_000); // a real picture, not a blank card
  expect(sent.text).toContain('https://harvest-to-harbor-oumv.vercel.app');
  await expect(sheet.getByRole('link', { name: 'Save picture' })).toHaveAttribute('download', 'my-ginger-farm.jpg');
  await expect(sheet.getByRole('link', { name: 'Send link on WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=Kafanchan/);
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
});

test('a shared link shows a picture and says what the game is', async ({ page, request }) => {
  await page.goto('/');
  const meta = (p: string) => page.locator(`meta[property="${p}"]`).first().getAttribute('content');
  expect(await meta('og:title')).toContain('Nigerian ginger farm');
  expect(await meta('og:description')).toContain('no account needed');
  const image = new URL((await meta('og:image'))!);
  expect(image.protocol).toBe('https:');
  const res = await request.get(image.pathname + image.search);
  expect(res.headers()['content-type']).toBe('image/jpeg');
  expect((await res.body()).length).toBeLessThan(300_000); // WhatsApp ignores heavy previews
  await page.goto('/privacy');
  await expect(page.getByRole('link', { name: /@/ })).toHaveAttribute('href', /^mailto:/);
});

test('equipment has no top level: more racks, and better machines every time', async ({ page }) => {
  await continueReadyFarm(page, { cash: 50_000_000, level: 40 });
  await openSection(page, 'Business');
  await page.getByRole('button', { name: 'Equipment', exact: true }).click();
  const racks = page.locator('.row', { hasText: 'More drying racks' }).getByRole('button', { name: /Buy/ });
  for (let i = 0; i < 4; i++) await racks.click();
  await page.locator('.row', { hasText: 'Hammer mill' }).getByRole('button', { name: /Buy/ }).click();
  const mill = page.locator('.row.machine', { hasText: 'Hammer mill' });
  for (let level = 1; level < 4; level++) {
    await expect(mill).toContainText(`Level ${level}`);
    await mill.getByRole('button', { name: /Improve/ }).click();
  }
  await expect(mill.locator('.level')).toHaveText('Level 4');
  await expect.poll(async () => { const { upgrades } = (await savedGame(page)).game; return [upgrades.rackLevel, upgrades.marks]; }).toEqual([4, { mill: 3 }]);
  await button(page, 'Close panel').click();
  await openSection(page, 'Storage');
  await expect(page.getByText(/\/ 5,500 kg/)).toBeVisible();
});
