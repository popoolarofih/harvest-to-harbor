import { expect, test, type Page } from '@playwright/test';
import { busyFarm } from '../game/fixtures';
import { serializeSave } from '../game/save';
import { advanceDay, initialState } from '../game/simulation';

// Critical journeys through the real UI of the production build. Each test gets a fresh browser
// context, so localStorage starts empty unless the test seeds it.

const SAVE_KEY = 'h2h.save';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const tutorialCard = (page: Page) => page.getByTestId('tutorial-card');
const savedGame = (page: Page) => page.evaluate(k => { const raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : null; }, SAVE_KEY);

/** Title → New Season → intro → tutorial choice → dismiss Baba's opening story. */
async function startSeason(page: Page, tutorial: boolean) {
  await page.goto('/');
  await button(page, /Start New Season/).click();
  await expect(page.getByRole('dialog', { name: 'Story introduction' })).toBeVisible();
  await button(page, 'Skip intro').click();
  await button(page, tutorial ? /Start with a short tutorial/ : /Skip the tutorial/).click();
  await button(page, 'Got it').click();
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

test('first-time player: title, story intro, tutorial, autosave', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Nigeria' })).toBeVisible();
  await expect(page.getByText('Start with two hectares of ginger farmland.')).toBeVisible();
  await expect(button(page, /Continue Farming/)).toHaveCount(0);

  await button(page, /Start New Season/).click();
  // Short story cards, one at a time.
  await expect(page.getByRole('heading', { name: 'Two hectares of your own' })).toBeVisible();
  await button(page, 'Next').click();
  await expect(page.getByRole('heading', { name: /₦500,000/ })).toBeVisible();
  await button(page, 'Next').click();
  await expect(page.getByText('Baba Musa', { exact: true })).toBeVisible();
  await button(page, 'Skip intro').click();
  await button(page, /Start with a short tutorial/).click();
  await button(page, 'Got it').click();

  await expect(tutorialCard(page)).toContainText('1 of 9');
  await expect(tutorialCard(page)).toContainText('Meet Baba Musa');
  await expect(page.getByTestId('save-status')).toHaveText(/Saved/);
  expect((await savedGame(page)).game.day).toBe(1);

  // Experienced players can skip ahead; a step only advances when its real action succeeds.
  // Nothing is planted, so after skipping "Plant ginger" the inspect and water steps don't apply and are passed over.
  for (let i = 0; i < 4; i++) await button(page, 'Skip step').click();
  await expect(tutorialCard(page)).toContainText('End the day');
  await expect(page.locator('[data-tut=end-day]')).toHaveCSS('box-shadow', /22, 163, 74/);
  await openSection(page, 'Storage'); // not the requested action
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(tutorialCard(page)).toContainText('End the day');
  await endDay(page);
  await expect(tutorialCard(page)).toContainText('Harvest when ready');
});

test('an unfinished tutorial resumes after a reload, and can be replayed from the Journal', async ({ page }) => {
  await startSeason(page, true);
  await button(page, 'Skip step').click();
  await button(page, 'Skip step').click();
  await expect(tutorialCard(page)).toContainText('3 of 9');
  await expect(page.getByTestId('save-status')).toHaveText(/Saved/);

  await page.reload();
  await button(page, /Continue Farming/).click();
  await expect(tutorialCard(page)).toContainText('3 of 9');
  await expect(tutorialCard(page)).toContainText('Prepare a plot');

  await button(page, 'End tutorial').click();
  await expect(tutorialCard(page)).toHaveCount(0);
  await openSection(page, 'Journal');
  await button(page, /Replay tutorial/).click();
  await expect(tutorialCard(page)).toContainText('1 of 9');
});

test('skipping the tutorial leaves the full game available', async ({ page }) => {
  await startSeason(page, false);
  await expect(tutorialCard(page)).toHaveCount(0);
  await expect(page.locator('.mission.campaign')).toContainText('The land');
});

// Two tests, because a machine without a graphics card needs several seconds per section.
for (const sections of [['Storage', 'Market', 'Trade'], ['Business', 'Estate', 'Explore', 'Journal']]) {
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
  await expect(page.getByRole('dialog', { name: 'Story introduction' })).toBeVisible();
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
async function continueReadyFarm(page: Page) {
  const s = initialState(5);
  const farm = { ...s, story: null, cash: 400_000, plots: s.plots.map(p => (p.id < 3 ? { ...p, status: 'ready' as const, seed: 'improved' as const, crop: 'ginger' as const, growth: 100, germinated: true, stand: 0.9, health: 95 } : p)) };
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
  expect(game.energy).toBe(100);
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
  await button(page, 'See everything from last night').click();
  await expect(page.locator('.last-night .said')).toContainText('in the factory today');
});

test('an estate purchase says what it does for the farm', async ({ page }) => {
  await continueReadyFarm(page);
  await openSection(page, 'Estate');
  const hens = page.locator('.tile', { hasText: 'Layer hen house' });
  await expect(hens).toContainText('free bag of fertilizer');
  await hens.getByRole('button', { name: /^Buy/ }).click();
  await expect(hens).toContainText('Yours');
  await expect.poll(async () => (await savedGame(page)).game.estate.owned).toContain('hens');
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
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await continueReadyFarm(page);
    const offScreen = () => page.locator('.hud :is(.status, .objective, .here, .dock, .cam, .panel-modal, .pop, .place-sheet, .notice)').evaluateAll(els => els.flatMap(e => {
      const r = e.getBoundingClientRect();
      return r.width && (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) ? [`${e.className} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`] : [];
    }));
    await expect(button(page, 'End day')).toBeVisible();
    expect(await offScreen()).toEqual([]);
    for (const section of ['Storage', 'Business', 'Trade', 'Estate']) {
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
