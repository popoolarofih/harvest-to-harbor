export type PlotStatus = 'empty' | 'prepared' | 'growing' | 'ready';
export type QualityGrade = 'Premium' | 'A' | 'B' | 'C';
export type Weather = 'sunny' | 'cloudy' | 'rain' | 'heavyRain' | 'storm' | 'heatwave';
export type Product = 'fresh' | 'dried' | 'powder' | 'gingerOil' | 'soybean' | 'soyFlour' | 'soyOil' | 'soyCake';
export type Packaging = 'bulk' | 'sealed';
export type WashMethod = 'rinse' | 'thorough';
export type SortLevel = 'none' | 'standard' | 'strict';
export type CutStyle = 'split' | 'sliced';
export type NpcId = 'baba' | 'amaka' | 'chinedu' | 'hauwa';
/** Everyone you can talk to: the farm's own four, plus adventurers, villagers and harbour folk. */
export type PersonId = NpcId | 'zara' | 'danladi' | 'ngozi' | 'tunde' | 'titi' | 'folake' | 'emeka' | 'ibrahim' | 'bulus';
export type SeedTier = 'local' | 'improved' | 'certified';
export type CropType = 'ginger' | 'soybean';
export type PrepMethod = 'clear' | 'ridge';
export type IssueKind = 'pest' | 'leafSpot' | 'rot';
export type EventKind = 'priceCrash' | 'fuelSpike' | 'workerShortage';
export type Severity = 'info' | 'good' | 'warning' | 'danger';
/** Purchasable farm inputs held in the warehouse. */
export type InputItem = SeedTier | 'soybean' | 'fertilizer' | 'compost';
export type Stock = Record<InputItem, number>;

export interface CropIssue { kind: IssueKind; severity: number; detected: boolean; }

export interface CropHistoryEntry {
  crop: CropType;
  season: number;
  harvestDay: number;
  yieldKg?: number;
  grade?: QualityGrade;
  fertilityChange: number;
  organicMatterChange: number;
  diseaseExperienced?: IssueKind[];
  greenManured?: boolean;
}

export interface Plot {
  id: number; x: number; z: number;
  status: PlotStatus;
  /** 0-1: how fast excess water leaves the soil. Fixed by terrain, improved by ridging. */
  drainage: number;
  fertility: number;
  moisture: number;
  health: number;
  growth: number;
  ridged: boolean;
  seed: SeedTier | null;
  /** Fraction of planted setts that germinated; decided once growth passes 15%. */
  stand: number;
  germinated: boolean;
  daysReady: number;
  issue: CropIssue | null;
  /** Active crop planted on this bed. Defaults to 'ginger' when seed is set. */
  crop?: CropType;
  /** Soil organic matter % (0-100%). Buffers drought and improves nutrient retention. */
  organicMatter: number;
  /** Subsoil compaction % (0-100%). Hardpan impedes drainage and roots; broken by ridges/taproots. */
  compaction: number;
  /** Soilborne pathogen reservoir (0-100% per disease). Breaks down with crop rotation. */
  diseasePressure: Record<IssueKind, number>;
  /** Historical record of the last crops grown on this bed. */
  cropHistory: CropHistoryEntry[];
  /** Which bought farm compound the bed belongs to. Missing = the home farm at Kafanchan. */
  compound?: CompoundSiteId;
}

export type CompoundSiteId = 'kachia' | 'zonkwa' | 'jos' | 'saminaka' | 'makurdi' | 'mambilla';

/** A second (or third...) farm bought away from the home farm. Its beds live in `GameState.plots`. */
export interface Compound {
  site: CompoundSiteId;
  boughtDay: number;
  /** Extra hectares leased next to this compound. */
  leases: number;
}

export interface Batch {
  id: number; product: Product;
  kg: number;
  /** 0-100 overall condition. Drives grade. */
  quality: number;
  /** % water content. Fresh ginger is ~80%; dried ginger should be <= 12%. */
  moisture: number;
  createdDay: number;
  /** How processed stock was bagged. Fresh ginger is never packaged. */
  packaging?: Packaging;
  /** Soil left on poorly washed ginger: a foreign-matter defect that caps the grade at B. */
  soiled?: boolean;
  /** Contract id this stock is set aside for. Reserved stock can't be sold, milled or shipped elsewhere. */
  reservedFor?: number | null;
}

/** Choices made at the washing, sorting and slicing stations before ginger goes on the racks. */
export interface PrepChoices { wash: WashMethod; sort: SortLevel; cut: CutStyle; }

export interface DryingJob {
  id: number;
  freshKg: number;
  dryMatterKg: number;
  moisture: number;
  quality: number;
  days: number;
  covered: boolean;
  /** Drying speed multiplier from the cut style (peeled slices dry faster than split rhizomes). */
  rate: number;
  soiled: boolean;
}

export interface ForecastDay { day: number; weather: Weather; confidence: number; }
export interface ActiveEvent { kind: EventKind; daysLeft: number; magnitude: number; }
export interface LogLine { text: string; severity: Severity; }
export interface LogEntry extends LogLine { day: number; }

export interface DayReport {
  day: number; weather: Weather;
  lines: LogLine[];
  wages: number; insurance: number; payouts: number;
  automation: AutomationSummary;
  /** Set when several days were rested through; wages and insurance then cover all of them. */
  nights?: number;
}

export interface AutomationSettings {
  irrigationThreshold: number;
  irrigationDailyLimit: number;
  autoPump: boolean;
  autoFertilize: boolean;
  fertilizerDailyLimit: number;
  autoCoverRacks: boolean;
  fieldWorkers: number;
  autoPlant: boolean;
  prepMethod: PrepMethod;
  plantSeed: SeedTier;
  autoMaintain: boolean;
  autoWater: boolean;
  autoTreat: boolean;
  autoGapFill: boolean;
  autoHarvest: boolean;
  processingWorkers: number;
  autoOpenRacks: boolean;
  autoBagRacks: boolean;
  /** Packaging the processing crew uses when it bags a finished rack. */
  bagPackaging: Packaging;
  /** Factory: mill eligible dried stock into powder each morning. */
  autoMill: boolean;
  millPackaging: Packaging;
  /** Set eligible stock aside for active contracts each morning. */
  autoReserve: boolean;
  /** Factory hands make what signed contracts still need, nearest deadline first. */
  workContracts: boolean;
  /** Export office: load the truck as soon as an open contract has enough qualifying stock. */
  autoShip?: boolean;
}

export interface AutomationSummary {
  irrigatedPlots: number;
  irrigationLitres: number;
  pumpedLitres: number;
  pumpingCost: number;
  fertilizedPlots: number;
  fertilizerCost: number;
  coveredRacks: number;
  irrigationNeedsRepair: boolean;
  plantedPlots?: number;
  plantedCost?: number;
  wateredPlots?: number;
  treatedPlots?: number;
  treatmentCost?: number;
  gapFilledPlots?: number;
  harvestedPlots?: number;
  harvestedKg?: number;
  openedRacks?: number;
  baggedRacks?: number;
  milledBatches?: number;
  milledKg?: number;
  reservedKg?: number;
  /** Contracts the export office dispatched this morning. */
  shippedContracts?: number;
  /** What the factory hands made for each signed contract. */
  contractWork?: string[];
  /** The farm manager's summary of the morning. */
  managerNote?: string;
  /** Plain-language reasons automated jobs could not run this morning. */
  blocked?: string[];
}

export interface InspectionReport {
  title: string;
  grade: QualityGrade;
  stats: { label: string; value: string; ok: boolean }[];
  warnings: string[];
  consequences: string[];
}

export interface Upgrades {
  irrigation: boolean; warehouseLevel: number; tankLevel: number; insurance: boolean; mill: boolean; solarDryer: boolean; factory: boolean; landLeased: number;
  /** Solar borehole pump: filling the tank costs no diesel. */
  /** Soybean oil press, and the steam still for ginger oil. */
  oilPress?: boolean;
  still?: boolean;
  solarPump?: boolean;
  /** Tractor: crews prepare and plant twice as many beds, and ridging costs less. */
  tractor?: boolean;
  /** Mechanical ginger digger: fewer broken rhizomes and faster harvests. */
  digger?: boolean;
  /** Company truck: cheaper, more reliable haulage. */
  companyTruck?: boolean;
  /** Export office & freight forwarder: half the export paperwork fees and automatic shipping. */
  exportOffice?: boolean;
  /** Extra sets of drying racks. */
  rackLevel?: number;
  /** Levels added to a machine after it was first bought. */
  marks?: Partial<Record<string, number>>;
}

export interface Finance { revenue: number; expenses: number; wages: number; insurancePremiums: number; insurancePayouts: number; interest: number; maintenance: number; logistics: number; }

export interface Mission {
  id: string; title: string; description: string; target: number; progress: number; reward: number; complete: boolean;
  /** Who gives the mission in the story. */
  npc: NpcId | null;
  /** What that character says when the mission starts. */
  intro: string;
  /** Short "what to do next" hint shown in the HUD. */
  hint: string;
}

/** Running totals the campaign measures progress against. */
export interface Stats { harvestedKg: number; freshSoldKg: number; processedKg: number; safeDriedKg: number; powderKg: number; exportedKg: number; }

export interface CampaignFlags {
  talked: Record<NpcId, number>;
  /** Day the campaign storm is due, while mission 3 is active. */
  stormDay: number | null;
  stormOutcome: 'protected' | 'exposed' | null;
  exportUnlocked: boolean;
  shipments: number;
}

export type ContractStatus = 'offered' | 'active' | 'shipping' | 'delivered' | 'paid' | 'failed';
export type PaymentTerms = 'advance' | 'onDelivery' | 'net30';

/** A buyer's order: deliver `kg` of `product` at `minGrade` or better by `deadlineDay`. */
export interface Contract {
  id: number;
  buyerId: string;
  product: Exclude<Product, 'fresh'>;
  minGrade: QualityGrade;
  kg: number;
  /** Export contracts are priced in US dollars per kg; domestic ones in naira. */
  currency: 'USD' | 'NGN';
  pricePerKg: number;
  deadlineDay: number;
  /** Fraction of the contract value deducted if delivered after the deadline. */
  latePenalty: number;
  terms: PaymentTerms;
  status: ContractStatus;
  offerExpiresDay: number;
  /** Advance already received (₦), refunded if the contract fails. */
  advancePaid: number;
  campaign?: boolean;
}

export type ShipmentStage = 'road' | 'port' | 'sea' | 'delivered' | 'paid' | 'lost';
export type Haulage = 'standard' | 'fleet';

export interface ShipmentEvent { day: number; text: string; severity: Severity; }

export interface Shipment {
  id: number;
  contractId: number;
  kg: number;
  grade: QualityGrade;
  stage: ShipmentStage;
  /** Days left in the current stage. */
  daysLeft: number;
  /** Days the current stage was planned to take (for map progress). */
  stageDays: number;
  haulage: Haulage;
  insured: boolean;
  /** Fraction of the cargo value lost to damage (insured or not). */
  damage: number;
  dispatchedDay: number;
  arrivedDay: number | null;
  payDay: number | null;
  /** Final payment in naira once it is known. */
  payout: number | null;
  events: ShipmentEvent[];
  /**
   * The Lokoja crossing on the road to Lagos: pay the ferry toll or risk the bush bypass.
   * `choice` is null until the player (or, by default, the driver) decides; `resolved` once the truck is past.
   */
  ferry?: { choice: FerryChoice | null; resolved: boolean };
}

export type FerryChoice = 'toll' | 'bypass';

export interface Loan {
  id: number;
  kind: 'bank' | 'equipment';
  label: string;
  principal: number;
  balance: number;
  /** Interest added to the balance each day. */
  dailyRate: number;
  dueDay: number;
  defaulted: boolean;
}

export interface LevelUp { level: number; title: string | null; unlocks: string[]; }

/** A line of story dialogue the HUD shows as a card until dismissed. */
export interface Story { speaker: NpcId | null; title: string; text: string; }

export type ThemeId = 'emerald' | 'gold' | 'terracotta' | 'indigo' | 'palm';

export interface PlayerProfile {
  farmerName: string;
  farmName: string;
  exportBrand: string;
  avatar: string;
  skinTone: number;
  emblem: string;
  theme: ThemeId;
}

export type WorkerRole = 'general' | 'agronomist' | 'tillageSpecialist' | 'masterProcessor' | 'logisticsCaptain';
export type WorkerLevel = 'rookie' | 'experienced' | 'master';
export type WorkerTrait = 'rainReader' | 'carefulHandler' | 'mechanic' | 'stamina';

export interface WorkerProfile {
  id: number;
  name: string;
  role: WorkerRole;
  level: WorkerLevel;
  xp: number;
  dailyWage: number;
  daysEmployed: number;
  trait: WorkerTrait;
  morale: number;
}

export interface WorkerCandidate {
  id: number;
  name: string;
  role: WorkerRole;
  level: WorkerLevel;
  dailyWage: number;
  hireCost: number;
  trait: WorkerTrait;
  bio: string;
}

export type LedgerCategory =
  | 'domesticSales'
  | 'exportSales'
  | 'processingRevenue'
  | 'inputCost'
  | 'fuelUtilities'
  | 'wages'
  | 'equipmentMaintenance'
  | 'processingPackaging'
  | 'logistics'
  | 'insurancePremium'
  | 'insurancePayout'
  | 'loanInterest'
  | 'loanPenalty'
  | 'capitalExpenditure'
  | 'loanProceeds'
  | 'loanRepayment'
  /** The farmer's regular wage: a running cost. */
  | 'ownerPay'
  /** Profit taken home by the farmer, and money they put in. */
  | 'ownerDrawings'
  | 'ownerCapital'
  /** Money from selling part of the farm, profit paid to those investors, and buying their part back. */
  | 'investorCapital'
  | 'dividends'
  | 'shareBuyback';

export type InvestorId = 'danjuma' | 'nkechi' | 'effiong' | 'priya' | 'aicha';
export type JobId = 'classes' | 'rides' | 'radio' | 'adviser' | 'lecturer' | 'board';
export type OwnThingId = 'pos' | 'keke' | 'shop' | 'flats' | 'minibus';
export type LivingId = 'simple' | 'comfortable' | 'well';
export type TreatId = 'jollof' | 'wrapper' | 'fees' | 'trip';
export interface HeldShare { id: InvestorId; /** Percent of the farm. */ stake: number; paid: number; sinceDay: number; lastPaidDay: number; received: number; /** Fed up of waiting for profit: no help until paid. */ waiting: boolean }
/** The farmer's own money and life, kept apart from the farm's cash. */
export interface OwnerState {
  purse: number;
  /** What the farm pays the farmer each night, before tax. */
  pay: number;
  /** Part of the profit shared out every two weeks without asking, 0 to 0.75. */
  sharePct: number; lastShareDay: number;
  /** Profit shared out so far, before tax. */
  shared: number;
  /** Money put in by the farmer and by today's investors. */
  capital: number;
  /** Wages and profit received from the farm so far, after tax. */
  received: number;
  investors: HeldShare[];
  job: JobId | null; jobSince: number;
  things: OwnThingId[];
  living: LivingId;
  /** How things are at home, 0 to 100. */
  mood: number; lastTreatDay: number;
}

export type LedgerEntryType = 'revenue' | 'cogs' | 'opex' | 'financing' | 'capex';

export interface LedgerEntry {
  id: string;
  day: number;
  category: LedgerCategory;
  type: LedgerEntryType;
  amount: number;
  direction: 'inflow' | 'outflow';
  referenceId?: string;
  description: string;
  finalized: boolean;
}

export type PrestigeCategory = 'export' | 'quality' | 'finance' | 'agronomy' | 'community';

export interface PrestigeRecord {
  id: string;
  title: string;
  category: PrestigeCategory;
  description: string;
  unlockedDay: number;
  badge: string;
}

export interface RecurringGoal {
  id: string;
  season: number;
  title: string;
  description: string;
  targetKg: number;
  product: Product;
  minQuality: number;
  buyer: string;
  deadlineDay: number;
  rewardMoney: number;
  rewardReputation: number;
  progressKg: number;
  completed: boolean;
}

export interface CooperativeEvent {
  id: string;
  type: 'water_sharing' | 'road_repair';
  title: string;
  description: string;
  costLabel: string;
  benefitLabel: string;
  waterCost?: number;
  cashCost?: number;
  expiresDay: number;
  status: 'pending' | 'accepted' | 'declined';
}

export interface ActiveExpedition {
  id: string; step: number; loot: number; relic: string | null;
  story: { choice: string; text: string; won: boolean }[];
}
/** Friendships, expeditions, relics and mini-game records. Keyed records start empty; days start at 0 = never. */
export interface AdventureState {
  bonds: Partial<Record<PersonId, number>>;
  lastChat: Partial<Record<PersonId, number>>;
  lastGift: Partial<Record<PersonId, number>>;
  milestones: string[];
  relics: string[];
  expedition: ActiveExpedition | null;
  lastExpeditionDay: number;
  completed: Record<string, number>;
  lastRaceDay: number; bestRace: number | null;
  lastCraneDay: number; bestCrane: number;
}
export type ManagerId = 'rakiya' | 'terkimbi' | 'comfort' | 'dele';
export interface ManagerState {
  id: ManagerId; sinceDay: number;
  /** Naira the manager must leave untouched when spending on the farm. */
  keepCash: number;
  /** Replant empty beds, call in day labourers, and send filled orders. */
  plant: boolean; dayLabour: boolean; ship: boolean;
}
/** What has been built, and how many levels have been added to each since. */
export interface EstateState { owned: string[]; levels?: Partial<Record<string, number>> }

/** Looks the player has, what they are wearing, and paid help already given to this farm. */
export interface ShopState {
  looks: string[];
  hat: string | null; ride: string | null; tag: string | null;
  /** Decorations standing on the farm. */
  decor: string[];
  /** Payment references whose supplies have already been handed over, so they are only given once. */
  claimed: string[];
  /** Nights of faster growth left. */
  growthNights: number;
  /** The week paid help was last used: that farm is left out of the week's ranking. */
  boostedWeek: number;
}
export interface SeasonState {
  /** The real month it runs in, such as 2026-12. Empty until the calendar has been looked at. */
  id: string;
  points: number;
  /** XP already turned into points. */
  xp: number;
  /** Rewards collected: f1 to f10 for everyone, p1 to p10 with the pass. */
  got: string[];
  pass: boolean;
}
/** A person or a business that brings news or a question: the picture file in public/people, and who they are. */
export interface Caller { face: string; name: string; role: string }
/** Figures a question was asked with, kept so that the answer means what it said on the card. */
export type ChoiceFacts = Record<string, number | string>;
/** Something the player has to decide. After `until` the last option happens by itself. */
export interface OpenChoice { id: string; day: number; until: number; facts: ChoiceFacts }
export interface VillageNews { day: number; from: Caller | null; title: string; text: string; good: boolean; /** The judges' table at the ginger show. */ board?: { name: string; score: number; you?: boolean }[] }
/** The farmer across the road. */
export interface RivalState {
  worth: number;
  /** Whether their farm was worth more than yours last night, and when they last had something to say about it. */
  ahead: boolean; lastWord: number;
  /** Times you got the better of each other: orders, workers and shows. */
  yours: number; theirs: number;
  /** Set once the two of you have settled it. */
  deal: 'partner' | 'bought' | null;
}
export type FestivalId = 'yam' | 'show' | 'christmas';
export interface FestivalState {
  /** What has been arranged for a festival, by its id and year, like "yam:2". */
  plans: Record<string, number>;
  /** Ginger put in for the next show. */
  entry: { year: number; label: string; quality: number } | null;
  trophies: number; best: number;
}
/** The story after the first container: where it has got to, and what was decided on the way. */
export interface SagaState {
  step: number; started: boolean;
  /** The person the step is about has been spoken to. */
  met: boolean;
  /** The figure being counted when the step began, and how much more it asks for. */
  base: number; goal: number;
  picks: Record<string, number>; brand: string | null; shop: { city: string; income: number } | null;
}
/** The week's challenge. `base` is the running total when it began; `best` the best single result; `got` the medals already paid. */
export interface ContestState { week: number; base: number; best: number; got: number; last: { week: number; score: number } | null; /** The last week compared with friends, and how many were won. */ settled: number; won: number }
/** A bargain in progress. Prices are shares of the usual one, `fair`. */
export interface HaggleState { batchId: number; who: number; kg: number; fair: number; offer: number; limit: number; patience: number; used: string[]; line: string; over: 'sold' | 'gone' | null }
/** Work done in person, once a day for money. */
export interface HandsState { haggleDay: number; bestHaggle: number; haggle: HaggleState | null; driveDay: number; bestDrive: number; mealDay: number; meals: number }
/** What goes on around the farm: the neighbour, the calendar and the questions people bring. */
export interface VillageState {
  rival: RivalState; fair: FestivalState; saga: SagaState; contest: ContestState; hands: HandsState;
  choice: OpenChoice | null; news: VillageNews[];
  /** Answers that come back later. */
  later: { id: string; day: number; facts: ChoiceFacts }[];
  /** The day each question was last asked. */
  asked: Record<string, number>; nextChoice: number;
}

/** Sales in the current real week, for the ranking. */
export interface WeekState { id: number; base: number; best: number }

export interface GameState {
  adventure: AdventureState;
  estate: EstateState;
  /** Runs the farm each morning, if you have hired one. */
  manager: ManagerState | null;
  owner: OwnerState;
  shop: ShopState;
  season: SeasonState;
  week: WeekState;
  village: VillageState;
  day: number; cash: number; energy: number; xp: number; reputation: number; level: number;
  /** Seeded RNG state. All randomness flows through it so a run is reproducible. */
  rng: number;
  plots: Plot[];
  batches: Batch[];
  dryingJobs: DryingJob[];
  nextId: number;
  /** Litres in the farm water tank. */
  water: number;
  /** 0-100. Dirty emitters eventually stop the automatic drip lines until repaired. */
  irrigationCondition: number;
  automation: AutomationSettings;
  /** Seed and fertilizer bought ahead and held in the warehouse. */
  stock: Stock;
  /** Increments on every bulk operation so a stale or double-clicked preview can't run twice. */
  opSeq: number;
  /** Beds the hired crew has already lifted on `day`. */
  crewShift: { day: number; beds: number };
  workers: number;
  crew: WorkerProfile[];
  candidates: WorkerCandidate[];
  ledger: LedgerEntry[];
  prestige?: PrestigeRecord[];
  recurringGoals?: RecurringGoal[];
  cooperativeEvents?: CooperativeEvent[];
  coopRoadBenefitDays?: number;
  sandboxMode?: boolean;
  difficulty?: 'normal' | 'entrepreneur' | 'hardcore';
  upgrades: Upgrades;
  weather: Weather;
  /** The real upcoming weather. Hidden from the player; they only see `forecast`. */
  weatherQueue: Weather[];
  forecast: ForecastDay[];
  /** ₦ per kg. */
  market: Record<Product, number>;
  /** Naira per US dollar. Export contracts are paid in dollars, so this moves your revenue. */
  fxRate: number;
  priceHistory: ({ day: number } & Record<Product, number>)[];
  events: ActiveEvent[];
  log: LogEntry[];
  lastReport: DayReport | null;
  lastInspection: InspectionReport | null;
  finance: Finance;
  missions: Mission[];
  stats: Stats;
  flags: CampaignFlags;
  /** Value of the tracked stat when the current mission started, so progress counts from then. */
  missionBase: number;
  story: Story | null;
  contracts: Contract[];
  shipments: Shipment[];
  loans: Loan[];
  /** Farms bought beyond the home farm. */
  compounds: Compound[];
  /** Set after a loan default; lenders refuse new credit until it's repaid. */
  creditBlocked: boolean;
  levelUp: LevelUp | null;
  toast: string;
  profile: PlayerProfile;
}
