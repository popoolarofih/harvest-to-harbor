// The farm manager: hired once, runs the daily round. manageMorning() decides; automation.ts does the work.
import { factoryPace } from './machines';
import { FACTORY_KG_PER_WORKER, HARVEST_BEDS_PER_WORKER, PLOTS_PER_FIELD_WORKER } from './config';
import { recordLedgerEntry } from './ledger';
import { availableWorkers, blocked, fail, log, money, spend } from './state';
import type { GameState, ManagerId, ManagerState } from './types';

export type ManagerStrength = 'field' | 'factory' | 'training' | 'savings';
export interface ManagerProfile {
  id: ManagerId; name: string; home: string; strength: ManagerStrength; perk: string; bio: string; hello: string;
  fee: number; wage: number; minLevel: number; look: { variant: string; tone: number; hat?: 'hijab' | 'fila' | 'brimTan' | 'scarf'; hatColor?: string };
}
export const MANAGERS: ManagerProfile[] = [
  { id: 'rakiya', name: 'Hajiya Rakiya Lawal', home: 'Zaria, Kaduna', strength: 'field', perk: 'Field crews harvest and plant 25% more beds a day.', fee: 60_000, wage: 6_000, minLevel: 2, hello: 'Sannu! Show me the beds first, the office can wait.', bio: 'Ran forty people on a tomato scheme and never once raised her voice.', look: { variant: 'female-e', tone: 0, hat: 'hijab', hatColor: '#1f6f8b' } },
  { id: 'terkimbi', name: 'Terkimbi Agba', home: 'Makurdi, Benue', strength: 'factory', perk: 'Factory hands turn out 25% more goods a day.', fee: 90_000, wage: 8_000, minLevel: 3, hello: 'Msugh! Which order is due first?', bio: 'Former plant supervisor. Keeps every deadline on one wall, in chalk.', look: { variant: 'male-d', tone: 3 } },
  { id: 'comfort', name: 'Comfort Asante', home: 'Tema, Ghana', strength: 'training', perk: 'Your staff gain experience twice as fast.', fee: 90_000, wage: 7_500, minLevel: 4, hello: 'Akwaaba! Now, who here wants to learn?', bio: 'A retired headteacher who treats the farm as her best classroom yet.', look: { variant: 'female-d', tone: 1, hat: 'scarf', hatColor: '#c98d2f' } },
  { id: 'dele', name: 'Dele Ogunbanjo', home: 'Abeokuta, Ogun', strength: 'savings', perk: 'Haggles over everything: day labour and pump fuel at half price.', fee: 120_000, wage: 9_000, minLevel: 6, hello: 'Ẹ káàárọ̀! I have already found three things we overpay for.', bio: 'Bookkeeper, wheelchair basketball captain, and the toughest haggler in Ogun State.', look: { variant: 'male-b', tone: 1, hat: 'fila', hatColor: '#2f5d86' } },
];
export const KEEP_CASH_CHOICES = [0, 50_000, 100_000, 250_000, 1_000_000];
export const managerById = (id: unknown): ManagerProfile | undefined => MANAGERS.find(m => m.id === id);
export const managerOf = (s: Pick<GameState, 'manager'>) => (s.manager ? managerById(s.manager.id) : undefined);
export const managerWage = (s: Pick<GameState, 'manager'>) => managerOf(s)?.wage ?? 0;

export function hireManager(s: GameState, id: ManagerId): GameState {
  const m = managerById(id);
  if (!m) return fail(s, 'That manager is not available.');
  if (s.manager?.id === id) return fail(s, `${m.name} already runs your farm.`);
  if (s.level < m.minLevel) return fail(s, `${m.name} works for farms at Level ${m.minLevel} and above.`);
  const why = blocked(s, { cash: m.fee });
  if (why) return fail(s, why);
  const kept: Omit<ManagerState, 'id' | 'sinceDay'> = s.manager ?? { keepCash: 100_000, plant: true, dayLabour: true, ship: true };
  const next = recordLedgerEntry({ ...spend(s, m.fee), manager: { ...kept, id, sinceDay: s.day } }, {
    id: `manager-${id}-${s.day}`, day: s.day, category: 'wages', amount: m.fee, description: `Hiring fee: ${m.name}, farm manager`,
  });
  return { ...log(next, { text: `${m.name} is your farm manager (${money(m.wage)} a day).`, severity: 'good' }), toast: `${m.name}: "${m.hello}"` };
}
export function dismissManager(s: GameState): GameState {
  const m = managerOf(s);
  return m ? { ...s, manager: null, toast: `${m.name} has handed back the keys. The daily round is yours again.` } : s;
}
export const configureManager = (s: GameState, patch: Partial<Omit<ManagerState, 'id' | 'sinceDay'>>): GameState => (s.manager ? { ...s, manager: { ...s.manager, ...patch } } : s);

/** Splits the crew between field and factory by what is actually waiting. `factoryKg` is the goods still to be made for orders. */
export function postStaff(s: GameState, factoryKg: number): { field: number; factory: number } {
  const all = Math.min(s.workers, Math.max(1, availableWorkers(s)));
  if (!s.workers) return { field: 0, factory: 0 };
  const count = (status: string) => s.plots.filter(p => p.status === status).length;
  const beds = s.plots.length - (s.manager?.plant ? 0 : count('empty'));
  const field = beds ? Math.max(1, Math.ceil(count('ready') / HARVEST_BEDS_PER_WORKER), s.manager?.plant ? Math.ceil(count('empty') / PLOTS_PER_FIELD_WORKER) : 0) : 0;
  const factory = factoryKg > 0 ? Math.ceil(factoryKg / (FACTORY_KG_PER_WORKER * factoryPace(s))) : s.dryingJobs.length ? 1 : 0;
  if (all === 1) {
    // One pair of hands: ripe beds spoil, so they come first; then orders.
    const toFactory = factory > 0 && !count('ready');
    return { field: toFactory ? 0 : 1, factory: toFactory ? 1 : 0 };
  }
  const inFactory = Math.min(factory, all - Math.min(1, field));
  // Anyone unposted (away on a neighbour's farm, or spare) stands with the field crew.
  return { field: s.workers - inFactory, factory: inFactory };
}

/** Today's orders to the crew. The player's own switches are put back afterwards. */
export function manageMorning(s: GameState, factoryKg: number): GameState {
  if (!s.manager) return s;
  const { field, factory } = postStaff(s, factoryKg);
  return { ...s, automation: {
    ...s.automation, fieldWorkers: field, processingWorkers: factory,
    autoHarvest: true, autoMaintain: true, autoWater: true, autoTreat: true, autoGapFill: true, autoFertilize: true, autoPlant: s.manager.plant,
    autoOpenRacks: true, autoCoverRacks: true, autoBagRacks: true, workContracts: true, autoReserve: true,
  } };
}
