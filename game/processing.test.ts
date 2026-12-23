import { describe, expect, it } from 'vitest';
import { advanceDay, applyUpgrade, BASE_PRICES, BUYERS, canSupply, checkSale, createRng, initialState, runRecipe, sellBatch, tickContracts, TRADE_BUYERS, eligibleKg, campaignContract, type Batch, type GameState, type Product } from './simulation';
import { parseSave, serializeSave } from './save';

const stock = (product: Product, kg: number, extra: Partial<Batch> = {}): GameState => {
  const s = initialState(7);
  return { ...s, cash: 2_000_000, level: 12, batches: [{ id: s.nextId, product, kg, quality: 90, moisture: 11, createdDay: 1, ...extra }], nextId: s.nextId + 1 };
};
const kgOf = (s: GameState, p: Product) => s.batches.filter(b => b.product === p).reduce((n, b) => n + b.kg, 0);

describe('soya processing', () => {
  it('needs the right machine', () => {
    const s = stock('soybean', 200);
    expect(runRecipe(s, s.batches[0].id, 'soyOil').batches).toEqual(s.batches);
  });
  it('presses beans into oil and cake, and mills them into flour', () => {
    const s = applyUpgrade(applyUpgrade(stock('soybean', 200), 'oilPress'), 'mill'), id = s.batches[0].id;
    const oil = runRecipe(s, id, 'soyOil');
    expect(kgOf(oil, 'soybean')).toBe(0);
    expect(kgOf(oil, 'soyOil')).toBeCloseTo(34);
    expect(kgOf(oil, 'soyCake')).toBeCloseTo(152);
    expect(new Set(oil.batches.map(b => b.id)).size).toBe(2);
    expect(oil.nextId).toBeGreaterThan(Math.max(...oil.batches.map(b => b.id)));
    expect(oil.cash).toBeLessThan(s.cash);
    expect(kgOf(runRecipe(s, id, 'soyFlour'), 'soyFlour')).toBeCloseTo(180);
  });
  it('refuses the wrong stock', () => {
    const s = applyUpgrade(stock('dried', 100), 'oilPress');
    expect(runRecipe(s, s.batches[0].id, 'soyOil').batches).toEqual(s.batches);
  });
});

describe('ginger oil', () => {
  it('is distilled from dried ginger, and damp ginger makes poorer oil', () => {
    const dry = applyUpgrade(stock('dried', 500, { moisture: 10 }), 'still'), damp = applyUpgrade(stock('dried', 500, { moisture: 16 }), 'still');
    const a = runRecipe(dry, dry.batches[0].id, 'gingerOil').batches[0], b = runRecipe(damp, damp.batches[0].id, 'gingerOil').batches[0];
    expect(a.kg).toBeCloseTo(11);
    expect(b.quality).toBeLessThan(a.quality);
  });
  it('is not accepted for the first ginger export order, and neither is soya', () => {
    for (const p of ['gingerOil', 'soyFlour', 'soybean'] as const) {
      const s = stock(p, 900, { packaging: 'sealed' });
      expect(eligibleKg(s, campaignContract(s))).toBe(0);
    }
  });
});

describe('markets', () => {
  it('every product has a local buyer who takes any grade, and pays', () => {
    for (const p of Object.keys(BASE_PRICES) as Product[]) {
      const buyer = BUYERS.find(b => b.product === p && b.minGrade === 'C' && b.minKg === 0)!;
      const s = stock(p, 30, { quality: 40 });
      expect(checkSale(s, s.batches[0], buyer).ok, p).toBe(true);
      expect(sellBatch(s, s.batches[0].id, buyer.id).cash).toBeGreaterThan(s.cash);
    }
  });
  it('processing is worth more than selling raw, without being a money printer', () => {
    const net = (raw: number, out: number, cost: number) => (out - cost) / raw;
    const flour = net(750, 0.9 * BASE_PRICES.soyFlour, 90 + 20), oil = net(750, 0.17 * BASE_PRICES.soyOil + 0.76 * BASE_PRICES.soyCake, 110 + 35);
    const ginger = net(4_500, 0.022 * BASE_PRICES.gingerOil, 350 + 130);
    for (const x of [flour, oil, ginger]) { expect(x).toBeGreaterThan(1.2); expect(x).toBeLessThan(2); }
  });
  it('contracts only ask for goods the farm can make', () => {
    const offers = (s0: GameState) => {
      let s = s0; const rng = createRng(3); const seen = new Set<Product>();
      for (let d = 0; d < 600; d++) { s = tickContracts({ ...s, day: d + 1, contracts: [] }, rng, []); s.contracts.forEach(c => { seen.add(c.product); expect(c.kg).toBeGreaterThan(0); }); }
      return seen;
    };
    const base = { ...initialState(7), level: 30 };
    expect([...offers(base)].every(p => p === 'dried' || p === 'powder')).toBe(true);
    const full = offers(applyUpgrade(applyUpgrade(applyUpgrade(base, 'oilPress'), 'still'), 'mill'));
    for (const p of ['gingerOil', 'soyOil', 'soyCake', 'soyFlour'] as const) expect(full.has(p), p).toBe(true);
    expect(canSupply(base, 'gingerOil')).toBe(false);
    expect(TRADE_BUYERS.every(b => b.products.length > 0)).toBe(true);
  });
  it('prices move each day, and older saves gain the new markets', () => {
    const s = advanceDay(initialState(7));
    expect(s.priceHistory.at(-1)!.gingerOil).toBeGreaterThan(0);
    const old = JSON.parse(serializeSave(s, { reportSeenDay: 0, tutorial: { status: 'skipped', step: 0 } } as never));
    old.version = 5;
    for (const row of [old.game.market, ...old.game.priceHistory]) for (const p of ['gingerOil', 'soyFlour', 'soyOil', 'soyCake']) delete row[p];
    delete old.game.upgrades.oilPress; delete old.game.upgrades.still;
    const back = parseSave(JSON.stringify(old));
    expect(back.kind).toBe('ok');
    if (back.kind === 'ok') { expect(back.save.game.market.soyOil).toBe(BASE_PRICES.soyOil); expect(back.save.game.priceHistory[0].soyCake).toBe(BASE_PRICES.soyCake); }
  });
});
