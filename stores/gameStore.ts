'use client';
import { create } from 'zustand';
import { restoreGame, type SaveFile, type SaveMeta } from '../game/save';
import * as sim from '../game/simulation';
import { TUTORIAL, TUTORIAL_START, currentLessons, signalsBetween, skipStep, stepTutorial, type TutorialProgress } from '../game/tutorial';
import type { AutomationSettings, CompoundSiteId, CropType, FerryChoice, GameState, Haulage, Packaging, PrepChoices, PrepMethod, SeedTier } from '../game/types';
import { playAction, playReward, speak } from '../lib/audio';

export type Panel = 'farm' | 'storage' | 'market' | 'trade' | 'business' | 'explore' | 'estate' | 'life' | 'friends' | 'shop' | 'village' | 'journal';
export type StationId = 'tank' | 'shed' | 'warehouse' | 'office' | 'truck' | 'signboard' | 'home' | 'bus' | 'portBus' | 'portOffice';
/** Which 3D scene the player is standing in: any farm, or the harbour in Lagos. */
export type Place = 'farm' | 'port';
/** Something in the world the player can walk up to and use. */
export type Target = { kind: 'plot'; id: number } | { kind: 'station'; id: StationId } | { kind: 'npc'; id: sim.PersonId };
/** A short-lived visual cue for the 3D scene (splash, pump jet, harvest...). */
export interface Fx { kind: 'water' | 'fertilize' | 'treat' | 'harvest' | 'pump' | 'prepare' | 'plant' | 'inspect' | 'process' | 'grind' | 'press' | 'distil' | 'ship' | 'crew'; plot?: number; /** Beds the crew was sent to. */ plots?: number[]; at: number }

interface UiState {
  selectedPlot: number | null;
  /** Day number of the morning report the player has dismissed. */
  reportSeenDay: number;
  panel: Panel;
  /** Which part of the open section to show first. */
  tab: string | null;
  nearby: Target | null;
  talkingTo: sim.PersonId | null;
  tankOpen: boolean;
  fx: Fx | null;
  /** Saved with the game (see game/save.ts) so an unfinished tutorial resumes after a reload. */
  tutorial: TutorialProgress;
  customizingProfile: boolean;
  /** Which farm the player is standing on: undefined = the home farm. Not saved; a reload starts at home. */
  site: CompoundSiteId | undefined;
  /** Not saved: a reload always starts on the farm. */
  place: Place;
  riding: boolean;
  craneGame: boolean;
  /** The question the player has put off, by the day it was asked. */
  putOffDay: number;
  /** The same for a question from the story, by its step. */
  putOffStep: number;
  playing: Playing | null;
  /** Set while the scene shows a friend's farm: who they are, and how the visitor looks. Nothing done there is kept. */
  visiting: Visit | null;
}
export interface Visit { friend: sim.FriendCard; me: { profile: sim.PlayerProfile; hat: string | null; ride: string | null; tag: string | null } }

interface Actions {
  select: (id: number | null) => void;
  prepare: (id: number, method: PrepMethod) => void;
  plant: (id: number, seed?: SeedTier, crop?: CropType) => void;
  applyCompost: (id: number) => void;
  greenManure: (id: number) => void;
  irrigate: (id: number) => void;
  fertilize: (id: number) => void;
  inspect: (id: number) => void;
  treat: (id: number) => void;
  gapFill: (id: number) => void;
  harvest: (id: number) => void;
  /** Have workers (and day labourers, if needed) lift these ready beds now. */
  sendCrew: (ids: number[]) => void;
  advance: () => void;
  /** End days until something needs the player. */
  rest: () => void;
  sell: (batchId: number, buyerId: string) => void;
  process: (batchId: number, choices: PrepChoices) => void;
  cover: (jobId: number) => void;
  bag: (jobId: number, packaging: Packaging) => void;
  grind: (batchId: number, packaging: Packaging) => void;
  runRecipe: (batchId: number, recipe: sim.RecipeId) => void;
  accept: (contractId: number) => void;
  decline: (contractId: number) => void;
  dispatch: (contractId: number, haulage: Haulage, insured: boolean) => void;
  /** Decide how a truck gets past the Lokoja river crossing. */
  chooseFerry: (shipmentId: number, choice: FerryChoice) => void;
  borrow: (index: number) => void;
  repay: (loanId: number) => void;
  financeUpgrade: (id: sim.UpgradeId) => void;
  dismissLevelUp: () => void;
  dismissStory: () => void;
  inspectBatch: (batchId: number) => void;
  pump: () => void;
  hire: () => void;
  hireCandidate: (candidateId: number) => void;
  dismiss: () => void;
  dismissWorkerById: (workerId: number) => void;
  hireManager: (id: sim.ManagerId) => void;
  dismissManager: () => void;
  configureManager: (patch: Partial<Omit<sim.ManagerState, 'id' | 'sinceDay'>>) => void;
  upgrade: (id: sim.UpgradeId, n?: number) => void;
  toggleInsurance: () => void;
  configureAutomation: (patch: Partial<AutomationSettings>) => void;
  repairIrrigation: () => void;
  dismissReport: () => void;
  clearInspection: () => void;
  clearToast: () => void;
  /** Replaces the whole game with a fresh season on a new random seed. */
  reset: () => void;
  /** Resumes a saved game. */
  loadGame: (save: SaveFile) => void;
  skipTutorial: () => void;
  skipTutorialStep: () => void;
  replayTutorial: () => void;
  openPanel: (panel: Panel, tab?: string) => void;
  setNearby: (t: Target | null) => void;
  /** Use whatever the target is: open the plot panel, a building's panel, or talk to an NPC. */
  interact: (t: Target) => void;
  closeOverlays: () => void;
  openProfile: () => void;
  closeProfile: () => void;
  updateProfile: (patch: Partial<sim.PlayerProfile>) => void;
  buyInput: (item: sim.InputItem, quantity: number) => void;
  executeBulk: (kind: sim.BulkActionKind, options?: sim.BulkOptions, allowPartial?: boolean) => void;
  reserveContract: (contractId: number) => void;
  releaseReservation: (contractId: number, batchId?: number) => void;
  enterSandbox: () => void;
  respondCoop: (eventId: string, choice: 'accept' | 'decline') => void;
  buyCompound: (site: CompoundSiteId) => void;
  leaseCompound: (site: CompoundSiteId, n?: number) => void;
  /** Repack what's needed and load the truck for a contract in one click. */
  quickShip: (contractId: number) => void;
  chat: (id: sim.PersonId, reply: number) => void;
  gift: (id: sim.PersonId) => void;
  startExpedition: (id: string) => void;
  chooseExpedition: (choice: number) => void;
  finishExpedition: () => void;
  collectRelic: (id: string) => void;
  finishRace: (seconds: number) => void;
  finishCrane: (score: number) => void;
  setCraneGame: (open: boolean) => void;
  buyEstate: (id: sim.EstateId) => void;
  /** Money between the farm and its owners. */
  shareProfit: (amount: number) => void;
  setOwnerPay: (pay: number) => void;
  setShareOut: (part: number) => void;
  putMoneyIn: (amount: number) => void;
  acceptInvestor: (id: sim.InvestorId) => void;
  buyBackShares: (id: sim.InvestorId) => void;
  /** The farmer's own life, paid for from their own purse. */
  setJob: (id: sim.JobId | null) => void;
  buyOwnThing: (id: sim.OwnThingId) => void;
  setLiving: (id: sim.LivingId) => void;
  giveTreat: (id: sim.TreatId) => void;
  /** Wear a look, put up a decoration, or take it off again. */
  wear: (id: string) => void;
  collectReward: (step: number, track: sim.Track) => void;
  /** Bring the season and the ranking week up to the real date. */
  checkCalendar: () => void;
  /** Give an answer to whoever is asking, put them off for now, or bring them back. */
  answer: (option: number) => void;
  /** The story's own questions. */
  sagaChoose: (option: number) => void;
  sagaLater: () => void;
  /** Something the farmer does in person, on a screen of its own. */
  play: (what: Playing | null) => void;
  eat: (id: sim.MealId) => void;
  sitDown: (batchId: number) => void;
  bargain: (move: sim.Move) => void;
  endHaggle: () => void;
  finishDrive: (score: number) => void;
  harvestByHand: (plot: number, score: number) => void;
  putOff: () => void;
  hearOut: () => void;
  readNews: () => void;
  planFestival: (id: sim.FestivalId, plan: number) => void;
  enterShow: (batchId: number) => void;
  settleRival: (deal: 'partner' | 'bought') => void;
  /** Run a change that comes from the online side: gifts, trades and purchases. */
  online: (fn: (s: GameState) => GameState) => void;
  toggleRide: () => void;
  /** Ride the bus between Kafanchan Junction and Lagos port. */
  goTo: (place: Place) => void;
  /** Go to another farm you own (undefined = home). */
  travel: (site: CompoundSiteId | undefined) => void;
}

export type Playing = { kind: 'drive' } | { kind: 'pull'; plot: number };
export type Store = GameState & UiState & Actions;

/** The simulation's own fields: everything a save restores. */
export const GAME_KEYS = Object.keys(sim.initialState()) as (keyof GameState)[];
export const gameOf = (s: Store): GameState => Object.fromEntries(GAME_KEYS.map(k => [k, s[k]])) as unknown as GameState;
export const metaOf = (s: Store): SaveMeta => ({ reportSeenDay: s.reportSeenDay, tutorial: s.tutorial });

/** UI state for a game that is just starting or resuming: nothing open, nothing selected. */
const freshUi = () => ({ selectedPlot: null, panel: 'farm' as Panel, tab: null, nearby: null, talkingTo: null, tankOpen: false, fx: null, customizingProfile: false, site: undefined, place: 'farm' as Place, riding: false, craneGame: false, putOffDay: 0, putOffStep: -1, playing: null, visiting: null });

const sameTarget = (a: Target | null, b: Target | null) => a?.kind === b?.kind && a?.id === b?.id;

export const useGameStore = create<Store>((set, get) => {
  // Every action is followed by a campaign check, so missions react to whatever the player just did.
  const apply = (fn: (s: GameState) => GameState) => set(s => sim.checkCampaign(fn(s)));
  /** Applies an action and emits an fx cue only if it actually did something (energy or cash changed). */
  const act = (kind: Exclude<Fx['kind'], 'crew'>, fn: (s: GameState) => GameState, plot?: number) => set(s => {
    const next = sim.checkCampaign(fn(s));
    const changed = next.energy !== s.energy || next.cash !== s.cash || next.water !== s.water;
    if (changed) playAction(kind);
    return changed ? { ...next, fx: { kind, plot, at: performance.now() } } : next;
  });
  return {
    ...sim.initialState(),
    ...freshUi(),
    reportSeenDay: 1,
    tutorial: TUTORIAL_START,
    select: id => set({ selectedPlot: id, talkingTo: null, tankOpen: false }),
    prepare: (id, method) => act('prepare', s => sim.preparePlot(s, id, method), id),
    plant: (id, seed, crop) => act('plant', s => sim.plantPlot(s, id, seed, crop), id),
    applyCompost: id => act('fertilize', s => sim.applyCompost(s, id), id),
    greenManure: id => act('harvest', s => sim.greenManurePlot(s, id), id),
    irrigate: id => act('water', s => sim.waterPlot(s, id), id),
    fertilize: id => act('fertilize', s => sim.fertilizePlot(s, id), id),
    inspect: id => act('inspect', s => sim.inspectPlot(s, id), id),
    treat: id => act('treat', s => sim.treatPlot(s, id), id),
    gapFill: id => act('plant', s => sim.gapFillPlot(s, id), id),
    sendCrew: ids => set(s => {
      const plan = sim.planHarvest(s, ids), next = sim.checkCampaign(sim.sendHarvestCrew(s, ids));
      if (next.plots === s.plots) return next;
      playAction('harvest');
      return { ...next, fx: { kind: 'crew', plots: plan.ids, at: performance.now() } };
    }),
    harvest: id => act('harvest', s => sim.harvestPlot(s, id), id),
    advance: () => apply(s => sim.advanceDay(sim.tickCalendar(s, Date.now()))),
    rest: () => apply(s => sim.restUntilNeeded(sim.tickCalendar(s, Date.now()))),
    sell: (batchId, buyerId) => apply(s => sim.sellBatch(s, batchId, buyerId)),
    process: (batchId, choices) => act('process', s => sim.startProcessing(s, batchId, choices)),
    cover: jobId => apply(s => sim.toggleCover(s, jobId)),
    bag: (jobId, packaging) => apply(s => sim.finishDrying(s, jobId, packaging)),
    runRecipe: (batchId, recipe) => act(({ mill: 'grind', oilPress: 'press', still: 'distil' } as const)[sim.RECIPES[recipe].needs], s => sim.runRecipe(s, batchId, recipe)),
    grind: (batchId, packaging) => act('grind', s => sim.grindBatch(s, batchId, packaging)),
    accept: id => apply(s => sim.acceptContract(s, id)),
    decline: id => apply(s => sim.declineContract(s, id)),
    chooseFerry: (shipmentId, choice) => apply(s => sim.chooseFerry(s, shipmentId, choice)),
    dispatch: (id, haulage, insured) => act('ship', s => sim.dispatchContract(s, id, haulage, insured)),
    borrow: index => apply(s => sim.takeLoan(s, index)),
    repay: id => apply(s => sim.repayLoan(s, id)),
    financeUpgrade: id => apply(s => sim.financeUpgrade(s, id)),
    dismissLevelUp: () => set({ levelUp: null }),
    dismissStory: () => set({ story: null }),
    inspectBatch: batchId => apply(s => ({ ...sim.inspectBatch(s, batchId), toast: '' })),
    pump: () => act('pump', sim.pumpWater),
    hire: () => apply(sim.hireWorker),
    hireCandidate: candidateId => apply(s => sim.hireCandidate(s, candidateId)),
    dismiss: () => apply(sim.dismissWorker),
    dismissWorkerById: workerId => apply(s => sim.dismissWorkerById(s, workerId)),
    hireManager: id => apply(s => sim.hireManager(s, id)),
    dismissManager: () => apply(sim.dismissManager),
    configureManager: patch => apply(s => sim.configureManager(s, patch)),
    upgrade: (id, n = 1) => apply(s => sim.buyUpgrades(s, id, n)),
    toggleInsurance: () => apply(sim.toggleInsurance),
    configureAutomation: patch => set(s => ({ automation: { ...s.automation, ...patch } })),
    repairIrrigation: () => apply(sim.repairIrrigation),
    dismissReport: () => set(s => ({ reportSeenDay: s.day })),
    clearInspection: () => set({ lastInspection: null }),
    clearToast: () => set({ toast: '' }),
    reset: () => set(s => ({ ...sim.tickCalendar(sim.carryOver(s, sim.newSeason(Date.now() >>> 0)), Date.now()), ...freshUi(), reportSeenDay: 1, tutorial: { ...TUTORIAL_START } })),
    loadGame: save => set({ ...sim.tickCalendar(restoreGame(save), Date.now()), ...freshUi(), ...save.meta, tutorial: currentLessons(save.meta.tutorial), toast: `Welcome back. Day ${save.game.day}.` }),
    skipTutorial: () => set(s => (s.tutorial.status === 'active' ? { tutorial: { ...s.tutorial, status: 'skipped' } } : {})),
    skipTutorialStep: () => set(s => ({ tutorial: skipStep(s.tutorial, s) })),
    replayTutorial: () => set(s => ({ tutorial: stepTutorial({ ...TUTORIAL_START }, [], s), panel: 'farm' })),
    openPanel: (panel, tab) => set({ panel, tab: tab ?? null }),
    openProfile: () => set({ customizingProfile: true }),
    closeProfile: () => set({ customizingProfile: false }),
    updateProfile: patch => apply(s => sim.updateProfile(s, patch)),
    buyInput: (item, quantity) => apply(s => sim.buyInputStock(s, item, quantity)),
    executeBulk: (kind, options, allowPartial) => apply(s => sim.executeBulk(s, kind, options, allowPartial, s.opSeq)),
    reserveContract: contractId => apply(s => sim.reserveStock(s, contractId)),
    releaseReservation: (contractId, batchId) => apply(s => sim.releaseReservation(s, contractId, batchId)),
    enterSandbox: () => apply(sim.enterSandboxMode),
    respondCoop: (eventId, choice) => apply(s => sim.respondToCooperativeEvent(s, eventId, choice)),
    buyCompound: site => apply(s => sim.buyCompound(s, site)),
    leaseCompound: (site, n = 1) => apply(s => sim.leaseCompoundLand(s, site, n)),
    quickShip: contractId => act('ship', s => sim.quickShip(s, contractId)),
    chat: (id, reply) => apply(s => sim.chatWith(s, id, reply)),
    gift: id => apply(s => sim.giveGift(s, id)),
    startExpedition: id => apply(s => sim.startExpedition(s, id)),
    chooseExpedition: choice => apply(s => sim.chooseExpedition(s, choice)),
    finishExpedition: () => apply(sim.finishExpedition),
    collectRelic: id => { playReward(); apply(s => sim.collectRelic(s, id)); },
    finishRace: seconds => { playReward(); apply(s => sim.finishRace(s, seconds)); },
    finishCrane: score => apply(s => sim.finishCrane(s, score)),
    setCraneGame: craneGame => set({ craneGame }),
    buyEstate: id => { const before = get().estate; apply(s => sim.buyEstate(s, id)); if (get().estate !== before) playReward(); },
    shareProfit: amount => { const before = get().owner; apply(s => sim.shareProfit(s, amount)); if (get().owner !== before) playReward(); },
    setOwnerPay: pay => apply(s => sim.setOwnerPay(s, pay)),
    setShareOut: part => apply(s => sim.setShareOut(s, part)),
    putMoneyIn: amount => apply(s => sim.putMoneyIn(s, amount)),
    acceptInvestor: id => { const before = get().owner; apply(s => sim.acceptInvestor(s, id)); if (get().owner !== before) playReward(); },
    buyBackShares: id => apply(s => sim.buyBackShares(s, id)),
    setJob: id => apply(s => sim.setJob(s, id)),
    buyOwnThing: id => { const before = get().owner; apply(s => sim.buyOwnThing(s, id)); if (get().owner !== before) playReward(); },
    setLiving: id => apply(s => sim.setLiving(s, id)),
    giveTreat: id => { const before = get().owner; apply(s => sim.giveTreat(s, id)); if (get().owner !== before) playReward(); },
    wear: id => apply(s => sim.wear(s, id)),
    collectReward: (step, track) => { const before = get().season; apply(s => sim.collectReward(s, step, track)); if (get().season !== before) playReward(); },
    answer: option => apply(s => sim.answerChoice(s, option)),
    sagaChoose: option => apply(s => sim.sagaChoose(s, option)),
    sagaLater: () => set(s => ({ putOffStep: s.village.saga.step })),
    play: playing => set(playing ? { playing, panel: 'farm', talkingTo: null, tankOpen: false } : { playing }),
    eat: id => apply(s => sim.eat(s, id)),
    sitDown: id => apply(s => sim.sitDown(s, id)),
    bargain: move => apply(s => sim.bargain(s, move)),
    endHaggle: () => set(s => sim.endHaggle(s)),
    finishDrive: score => apply(s => sim.finishDrive(s, score)),
    harvestByHand: (id, score) => act('harvest', s => sim.harvestByHand(s, id, score), id),
    putOff: () => set(s => ({ putOffDay: s.village.choice?.day ?? 0 })),
    hearOut: () => set({ putOffDay: 0, putOffStep: -1, panel: 'farm', selectedPlot: null, talkingTo: null, tankOpen: false }),
    readNews: () => set(s => sim.readNews(s)),
    planFestival: (id, plan) => { const before = get().village; apply(s => sim.planFestival(s, id, plan)); if (get().village !== before) playReward(); },
    enterShow: id => apply(s => sim.enterShow(s, id)),
    settleRival: deal => { const before = get().village; apply(s => sim.settleRival(s, deal)); if (get().village !== before) playReward(); },
    checkCalendar: () => { const s = get(), next = sim.tickCalendar(s, Date.now()); if (next !== s) set(next); },
    online: fn => apply(fn),
    toggleRide: () => set(s => (!s.estate.owned.includes('okada') ? { toast: 'Buy an okada in the Estate tab to ride.' } : s.place === 'port' ? { toast: 'No okadas on the quay.' } : { riding: !s.riding })),
    goTo: place => set({ place, site: undefined, riding: false, selectedPlot: null, talkingTo: null, tankOpen: false, nearby: null, panel: 'farm', toast: place === 'port' ? 'Welcome to Apapa Port, Lagos.' : 'Back at Kafanchan Junction.' }),
    travel: site => set(s => {
      if (site && !(s.compounds ?? []).some(c => c.site === site)) return {};
      const name = site ? sim.compoundSite(site).name : s.profile.farmName;
      return { site, place: 'farm', riding: false, selectedPlot: null, talkingTo: null, tankOpen: false, nearby: null, panel: 'farm', toast: `Arrived at ${name}.` };
    }),
    // Called every frame by the player: only touch the store when the target actually changes,
    // otherwise every subscriber (the whole HUD) would re-render at 60 fps.
    setNearby: t => { if (get().visiting) return; if (!sameTarget(get().nearby, t)) set({ nearby: t }); },
    interact: t => set(s0 => {
      if (s0.visiting) return {}; // looking, not touching
      if (t.kind === 'npc' && s0.talkingTo !== t.id) speak(t.id, sim.isNpc(t.id) ? sim.NPC_QUIPS[t.id] : sim.person(t.id).quip);
      const closed = { selectedPlot: null, talkingTo: null, tankOpen: false, customizingProfile: false };
      if (t.kind === 'plot') return { ...closed, selectedPlot: t.id };
      // Whoever the story has been waiting for tells it; there is no small talk on top.
      if (t.kind === 'npc' && sim.sagaPerson(s0) === t.id) return { ...sim.sagaMeet(s0, t.id), ...closed, panel: 'farm' };
      if (t.kind === 'npc') return { ...(sim.isNpc(t.id) ? sim.talkTo(get(), t.id) : {}), ...closed, talkingTo: t.id };
      if (t.id === 'tank') return { ...closed, tankOpen: true };
      if (t.id === 'signboard') return { ...closed, customizingProfile: true };
      if (t.id === 'bus' || t.id === 'portBus') {
        const place: Place = t.id === 'bus' ? 'port' : 'farm';
        queueMicrotask(() => get().goTo(place));
        return closed;
      }
      const panel: Record<Exclude<StationId, 'tank' | 'signboard' | 'bus' | 'portBus'>, Panel> = { shed: 'storage', warehouse: 'storage', office: 'business', truck: 'trade', home: 'life', portOffice: 'trade' };
      return { ...closed, panel: panel[t.id] };
    }),
    closeOverlays: () => set({ selectedPlot: null, talkingTo: null, tankOpen: false, panel: 'farm', lastInspection: null, story: null, customizingProfile: false, craneGame: false, playing: null }),
  };
});

// The tutorial watches real store transitions (successful actions, day ticks, panels) and advances itself.
useGameStore.subscribe((s, prev) => {
  // Loading, resetting or replaying replaces the tutorial object: that jump (e.g. day 1 → day 30) isn't a player action.
  if (s.tutorial.status !== 'active' || s.tutorial !== prev.tutorial) return;
  const next = stepTutorial(s.tutorial, signalsBetween(prev, s), s);
  if (next === s.tutorial) return;
  // When a lesson ends, whatever it had open is put away unless the next one uses it, so the next instruction is in view.
  const target = next.status === 'active' ? TUTORIAL[next.step]?.world?.(s.plots) : null, bed = target?.kind === 'plot' ? target.id : null;
  const tidy = next.step > s.tutorial.step ? { panel: 'farm' as const, selectedPlot: s.selectedPlot === bed ? bed : null } : {};
  useGameStore.setState(next.status === 'done' ? { ...tidy, tutorial: next, toast: 'You have been once round the farm. Baba Musa is waiting by the office.' } : { ...tidy, tutorial: next });
});

// Dev-only handle for debugging and scripted playtests in the browser console.
if (process.env.NODE_ENV !== 'production' && typeof window !== 'undefined') (window as unknown as { __h2h: typeof useGameStore }).__h2h = useGameStore;
