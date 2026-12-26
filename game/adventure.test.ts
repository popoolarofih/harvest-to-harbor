import { describe, expect, it } from 'vitest';
import { CHATS, ESTATE_ITEMS, EXPEDITIONS, GIFT_COST, PEOPLE, RACE_PRIZES, RELICS, FULL_COLLECTION_REWARD, UPGRADES,
  advanceDay, buyCompound, buyEstate, buyUpgrade, chatWith, chooseExpedition, collectRelic, cranePay, estateIncome, finishCrane, finishExpedition, finishRace, giveGift,
  heartsOf, initialState, leaseCompoundLand, maxEnergy, plotName, plotsAt, startExpedition, upgradeCost } from './simulation';
import { MIGRATIONS, parseSave, serializeSave } from './save';
import type { GameState } from './types';

const rich = (patch: Partial<GameState> = {}): GameState => ({ ...initialState(7), cash: 500_000_000, level: 50, energy: 200, ...patch });
const meta = { reportSeenDay: 1, tutorial: { status: 'skipped' as const, step: 0 } };

describe('friendship', () => {
  it('allows one conversation a day per person and rewards understanding', () => {
    const s = chatWith(rich(), 'zara', 0);
    expect(s.adventure.bonds.zara).toBeGreaterThan(0);
    expect(chatWith(s, 'zara', 0).adventure.bonds).toEqual(s.adventure.bonds);
    expect(chatWith({ ...s, day: s.day + 1 }, 'zara', 0).adventure.bonds.zara).toBeGreaterThan(s.adventure.bonds.zara!);
  });
  it('charges for gifts and pays each heart milestone exactly once', () => {
    let s = rich();
    const before = s.cash;
    s = giveGift(s, 'tunde');
    expect(s.cash).toBe(before - GIFT_COST);
    s = giveGift({ ...s, day: 2, adventure: { ...s.adventure, bonds: { tunde: 58 } } }, 'tunde');
    expect(heartsOf(s, 'tunde')).toBe(3);
    expect(s.adventure.milestones).toEqual(['tunde:3']);
    expect(giveGift({ ...s, day: 3 }, 'tunde').adventure.milestones).toEqual(['tunde:3']);
  });
  it('gives everybody something to say', () => {
    for (const id of PEOPLE) expect(CHATS[id].every(c => c.replies.length === 3)).toBe(true);
  });
});

describe('expeditions', () => {
  it('plays through scene by scene, pays out, and is limited to one a day', () => {
    for (const e of EXPEDITIONS) {
      let s = rich({ adventure: { ...initialState().adventure, bonds: { [e.guide]: 60 } } });
      const cash = s.cash;
      s = startExpedition(s, e.id);
      expect(s.cash).toBe(cash - e.cost);
      expect(finishExpedition(s)).toBe(s);
      for (let i = 0; i < e.scenes.length; i++) s = chooseExpedition(s, 0);
      expect(s.adventure.expedition!.story).toHaveLength(e.scenes.length);
      s = finishExpedition(s);
      expect(s.adventure.expedition).toBeNull();
      expect(s.cash).toBeGreaterThanOrEqual(cash - e.cost + e.reward);
      expect(startExpedition(s, e.id).adventure.expedition).toBeNull();
    }
  });
  it('is deterministic for a seed and refuses the unready', () => {
    const run = () => chooseExpedition(startExpedition(rich(), 'nok'), 0).adventure.expedition;
    expect(run()).toEqual(run());
    expect(startExpedition(rich({ level: 1 }), 'wreck').adventure.expedition).toBeNull();
    expect(startExpedition(rich({ cash: 0 }), 'nok').adventure.expedition).toBeNull();
  });
  it('only awards relics that exist', () => {
    const ids = new Set(RELICS.map(r => r.id));
    const awarded = EXPEDITIONS.flatMap(e => e.scenes.flatMap(x => x.choices.flatMap(c => [c.win.relic, c.lose.relic]))).filter(Boolean);
    expect(awarded.every(r => ids.has(r!))).toBe(true);
  });
});

it('relics count once and the full set pays the museum reward', () => {
  let s = rich();
  s = collectRelic(collectRelic(s, 'cowrie'), 'cowrie');
  expect(s.adventure.relics).toEqual(['cowrie']);
  const before = s.cash;
  for (const r of RELICS) s = collectRelic(s, r.id);
  expect(s.cash - before).toBeGreaterThan(FULL_COLLECTION_REWARD);
});

it('mini-games pay one prize a day and always keep the best result', () => {
  const s0 = rich();
  let s = finishRace(s0, 14);
  expect(s.cash - s0.cash).toBe(RACE_PRIZES.gold);
  s = finishRace(s, 13);
  expect(s.cash - s0.cash).toBe(RACE_PRIZES.gold);
  expect(s.adventure.bestRace).toBe(13);
  expect(finishRace(s0, NaN)).toBe(s0);
  const c = finishCrane(finishCrane(s0, 90), 100);
  expect(c.cash - s0.cash).toBe(cranePay(90));
  expect(c.adventure.bestCrane).toBe(100);
});

describe('estate', () => {
  it('can buy everything once, respecting levels and prerequisites', () => {
    expect(buyEstate(rich({ level: 1 }), 'villa').estate.owned).toEqual([]);
    expect(buyEstate(rich(), 'fountain').estate.owned).toEqual([]);
    let s = rich();
    for (const i of ESTATE_ITEMS) s = buyEstate(s, i.id);
    expect(s.estate.owned).toHaveLength(ESTATE_ITEMS.length);
    expect(maxEnergy(s)).toBeGreaterThan(maxEnergy(rich()));
  });
  it('pays income overnight and books it', () => {
    const base = rich(), farm = buyEstate(base, 'hens');
    const a = advanceDay({ ...base, cash: farm.cash }), b = advanceDay(farm);
    expect(b.cash - a.cash).toBe(estateIncome({ owned: ['hens'] }));
    expect(b.ledger.some(l => l.description.includes('Livestock'))).toBe(true);
  });
});

const LEASES = 60;
describe('bigger land', () => {
  it('never runs out of home hectares, each dearer than the last, with unique beds', () => {
    let s = { ...rich(), cash: 1e10 }, last = 0;
    for (let i = 0; i < LEASES; i++) {
      const price = upgradeCost(s, 'land'), cash = s.cash;
      expect(price).toBeGreaterThan(last); last = price;
      s = buyUpgrade(s, 'land');
      expect(cash - s.cash).toBe(price);
      if (i === 0) expect(price).toBe(UPGRADES.land.cost);
    }
    expect(s.plots).toHaveLength(16 + 8 * LEASES);
    expect(new Set(s.plots.map(p => `${p.x},${p.z}`)).size).toBe(s.plots.length);
    expect(s.plots.every(p => p.fertility > 0 && p.organicMatter < 70)).toBe(true);
    expect(new Set(s.plots.map(plotName)).size).toBe(s.plots.length);
    expect(s.plots.every((p, i) => p.id === i)).toBe(true);
    expect(parseSave(serializeSave(advanceDay(s), meta)).kind).toBe('ok');
  });
  it('fills a compound with unique beds', () => {
    let s = buyCompound({ ...rich(), cash: 1e10 }, 'mambilla');
    for (let i = 0; i < LEASES; i++) s = leaseCompoundLand(s, 'mambilla');
    const beds = plotsAt(s.plots, 'mambilla');
    expect(beds).toHaveLength(16 + 8 * LEASES);
    expect(new Set(beds.map(plotName)).size).toBe(beds.length);
  });
});

it('a v5 save gains adventure and estate, and a mid-expedition save round-trips', () => {
  const v5 = JSON.parse(serializeSave(initialState(), meta));
  delete v5.game.adventure; delete v5.game.estate; v5.version = 5;
  expect(Object.keys(MIGRATIONS)).toContain('5');
  const r = parseSave(JSON.stringify(v5));
  expect(r.kind === 'ok' && r.save.game.estate).toEqual({ owned: [] });
  const mid = chooseExpedition(startExpedition(rich(), 'nok'), 1);
  const back = parseSave(serializeSave(mid, meta));
  expect(back.kind === 'ok' && back.save.game.adventure).toEqual(mid.adventure);
});
