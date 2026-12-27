'use client';
import dynamic from 'next/dynamic';
import { BookOpen, Building2, ChevronDown, Compass, Ellipsis, Eye, EyeOff, Fuel, Tent, Home, LayoutGrid, Map as MapIcon, Menu, Minus, Moon, Package, Plus, RotateCw, Share2, Ship, ShoppingBag, Users, Sprout, Telescope, Tractor, TrendingUp, Bus, Bike, Hourglass, Zap, Droplet, type LucideIcon, UserRound } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { WEATHER_INFO, calendar, compoundSite, dailyFixedCosts, MEALS, maxEnergy, mealCost, mealEnergy, mealsLeft, money, planHarvest, plotName, plural, tankCapacity } from '../game/simulation';
import { currentStep } from '../game/tutorial';
import { useGameStore, type Panel } from '../stores/gameStore';
import { boot, setMusic, startNewSeason, useScreenTurn, useSession } from '../stores/session';
import TitleScreen from './TitleScreen';
import { installCloud } from '../stores/cloud';
import { installFriends } from '../stores/friends';
import { installShop } from '../stores/shop';
import { CloudConflict } from './hud/CloudSave';
import { CraneGame, ExpeditionModal, RaceHud } from './hud/Adventures';
import BusinessPanel from './hud/BusinessPanel';
import { CampaignJournal, MissionCard } from './hud/Campaign';
import { CareerLadder, XpBar } from './hud/Career';
import EstatePanel from './hud/EstatePanel';
import LifePanel from './hud/LifePanel';
import ExplorePanel from './hud/ExplorePanel';
import MapOverview, { openMap } from './hud/MapOverview';
import FriendsPanel from './hud/FriendsPanel';
import Hands from './hud/Hands';
import VillagePanel from './hud/VillagePanel';
import ShopPanel from './hud/ShopPanel';
import VisitHud from './hud/VisitHud';
import MarketPanel from './hud/MarketPanel';
import { ConfirmDialog, GameMenu, SaveErrorBanner, SaveIndicator, Tip } from './hud/Menus';
import { Welcome, TutorialCard } from './hud/Onboarding';
import PlotPanel from './hud/PlotPanel';
import Notices, { Asking, LastNight } from './hud/Notices';
import { SectionHead, Tabs, sectionNote } from './hud/Section';
import { ShareFarm, openShareFarm } from './hud/ShareFarm';
import StoragePanel from './hud/StoragePanel';
import TradePanel from './hud/TradePanel';
import ProfileModal from './hud/ProfileModal';
import BulkActionsModal from './hud/BulkActionsModal';
import { NpcCard, TankCard } from './hud/WorldCards';
import { endDayWithTransition } from './world/timeOfDay';
import { faceNorth, rotateStep, setCameraMode, toggleCameraMode, useCameraMode, view, zoomBy } from './world/playerState';
import { useRace } from './world/race';
import { enableAudio, playClick, setAudioPreferences } from '../lib/audio';
import { useSettings } from '../stores/session';
import { Face, Glyph, plain } from './hud/icons';

const FarmScene = dynamic(() => import('./FarmScene'), { ssr: false, loading: () => <div className="scene-loading">Preparing your farm...</div> });
const SECTIONS: Record<Exclude<Panel, 'farm'>, { label: string; title: string; icon: LucideIcon }> = {
  storage: { label: 'Storage', title: 'Storage & processing', icon: Package },
  market: { label: 'Market', title: 'Market & prices', icon: TrendingUp },
  trade: { label: 'Trade', title: 'Trade & shipping', icon: Ship },
  business: { label: 'Business', title: 'Run the business', icon: Building2 },
  estate: { label: 'Estate', title: 'Your estate', icon: Home },
  life: { label: 'My life', title: 'Life outside the farm', icon: UserRound },
  friends: { label: 'Friends', title: 'Friends & rankings', icon: Users },
  shop: { label: 'Shop', title: 'Shop & season', icon: ShoppingBag },
  village: { label: 'Village', title: 'Kafanchan village', icon: Tent },
  explore: { label: 'Explore', title: 'People & adventures', icon: Compass },
  journal: { label: 'Journal', title: 'Farmer’s journal', icon: BookOpen },
};
const DOCK = ['storage', 'market', 'trade'] as const, MORE = ['business', 'friends', 'shop', 'life', 'estate', 'village', 'explore', 'journal'] as const;
const EVENT_LABEL = { priceCrash: 'Price crash', fuelSpike: 'Fuel spike', workerShortage: 'Worker shortage' } as const;

const TIPS = {
  cash: 'Cash on hand. Seed, fertiliser, diesel and fees come out of it, and wages and upkeep are paid every night.',
  purse: 'Yours, not the farm’s. Wages and profit you take home land here, with anything you earn outside the farm. See More, My life.',
  day: 'Days only pass when you press End day. Each night runs the weather, crop growth, wages and market prices.',
  weather: 'Rain fills the tank and waters crops but washes fertiliser away. Storms flood flat beds in the low field. The 5-day outlook is just below.',
  energy: 'Every action uses energy. It refills when you end the day, and each worker you hire adds 40 more. Running low? Tap the energy number in the top bar and eat something.',
  tank: 'Water for irrigation and washing. Each bed takes 400 L. Rain refills it for free; the borehole pump burns diesel.',
  level: 'Earn XP from missions, harvests and sales. Levels unlock better seed, equipment, buyers and loans.',
};

/** Phases: title (and boot, before storage is read) → intro → playing. The farm renders behind all of them. */
export default function Game() {
  const phase = useSession(s => s.phase);
  const theme = useGameStore(s => s.profile.theme);
  const music = useSettings(s => s.music), effects = useSettings(s => s.effects);
  const ambience = useSettings(s => s.ambience), voices = useSettings(s => s.voices);
  const musicVolume = useSettings(s => s.musicVolume), effectsVolume = useSettings(s => s.effectsVolume);
  // When the orientation setting disagrees with how the device is held, the whole game is turned with CSS.
  const turn = useScreenTurn(s => s.turn);
  // Storage is only read on the client, after hydration, so the server and first client render match.
  useEffect(() => { boot(); installCloud(); installFriends(); installShop(); }, []);
  useEffect(() => {
    setAudioPreferences(music, effects, musicVolume, effectsVolume, ambience, voices);
  }, [music, effects, musicVolume, effectsVolume, ambience, voices]);
  useEffect(() => {
    const onPointerDown = () => enableAudio();
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('button:not(:disabled)')) playClick();
    };
    window.addEventListener('pointerdown', onPointerDown, { once: true });
    window.addEventListener('click', onClick);
    const onKey = (event: KeyboardEvent) => { if (event.key.toLowerCase() === 'm' && !event.metaKey && !event.ctrlKey && !event.altKey) setMusic(!useSettings.getState().music); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('pointerdown', onPointerDown); window.removeEventListener('click', onClick); window.removeEventListener('keydown', onKey); };
  }, []);
  // Highlight the HUD control the current tutorial step is about (see `data-tut` attributes).
  const control = useGameStore(s => (s.story ? null : currentStep(s.tutorial)?.control ?? null));
  const turnClass = turn === 90 ? 'turn-cw' : turn === -90 ? 'turn-ccw' : '';
  return (
    <div className={`game-shell ${turnClass} ${phase === 'playing' && control ? `tut-${control}` : ''}`} data-theme={theme}>
      <div className="canvas-wrap"><FarmScene /></div>
      {phase === 'playing' && <Hud />}
      {phase === 'visiting' && <VisitHud />}
      {(phase === 'boot' || phase === 'title') && <TitleScreen />}
      <CloudConflict />
      {phase === 'intro' && <Welcome />}
    </div>
  );
}

/** Zoom, turn, look around and north-up. The compass needle is moved every frame without React renders. */
function CameraControls() {
  const needle = useRef<HTMLSpanElement>(null);
  const mode = useCameraMode(c => c.mode);
  useEffect(() => {
    let raf = 0, last = NaN;
    const tick = () => {
      // The needle points to north on screen: it turns opposite to the world.
      if (needle.current && view.yawNow !== last) { last = view.yawNow; needle.current.style.transform = `rotate(${-last}rad)`; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <>
      <div className="cam" role="group" aria-label="Camera">
        <button id="cam-zoom-in" onClick={() => zoomBy(1 / 1.2)} aria-label="Zoom in" title="Zoom in (+)"><Plus size={18} aria-hidden /></button>
        <button id="cam-zoom-out" onClick={() => zoomBy(1.2)} aria-label="Zoom out" title="Zoom out (−)"><Minus size={18} aria-hidden /></button>
        <button id="cam-rotate" onClick={() => rotateStep(1)} aria-label="Turn camera" title="Turn (Q and R)"><RotateCw size={17} aria-hidden /></button>
        {mode !== 'map' && <button id="cam-inspect" className={mode === 'inspect' ? 'on' : ''} aria-pressed={mode === 'inspect'} onClick={toggleCameraMode} aria-label="Look around freely" title="Look around freely (C)"><Telescope size={17} aria-hidden /></button>}
        <button id="cam-north" className="compass" onClick={faceNorth} aria-label="Face north" title="North up"><span ref={needle} className="needle" aria-hidden><i>N</i></span></button>
      </div>
      {mode === 'inspect' && (
        <div className="look-banner">
          <span className="hint-mouse">Looking around: WASD to move, drag to turn, scroll to zoom</span><span className="hint-touch">Looking around: two fingers turn and zoom</span>
          <button onClick={() => setCameraMode('follow')}>Done</button>
        </div>
      )}
    </>
  );
}

type Pop = 'details' | 'meals' | 'actions' | 'more' | null;

/** A small card that opens from a pill. Clicking anywhere else, or Escape, puts it away. */
function Popover({ className, label, onClose, children }: { className: string; label: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);
  return <><div className="pop-shade" onClick={onClose} /><div className={`pop ${className}`} role="dialog" aria-label={label}>{children}</div></>;
}

/** Everything that used to sit on screen all the time: one tap away on the top pill. */
function FarmDetails() {
  const s = useGameStore();
  const weather = WEATHER_INFO[s.weather], coming = calendar(s.day)[0];
  const kg = (product: string) => Math.round(s.batches.filter(b => b.product === product).reduce((a, b) => a + b.kg, 0)).toLocaleString();
  const rows: [string, string, string?][] = [
    ['Cash', money(s.cash), TIPS.cash], ['Your own money', money(s.owner.purse), TIPS.purse], ['Energy', `${s.energy} of ${maxEnergy(s)}`, TIPS.energy], ['Water tank', `${s.water.toLocaleString()} L`, TIPS.tank],
    ['Paid every night', money(dailyFixedCosts(s)), TIPS.day], ['Beds planted', `${s.plots.filter(p => p.status === 'growing' || p.status === 'ready').length} of ${s.plots.length}`],
    ['Workers', String(s.workers)], ['Ginger in store', `${kg('fresh')} kg fresh, ${kg('dried')} kg dried`], ['Racks drying', String(s.dryingJobs.length)],
    ['Fresh ginger price', `${money(s.market.fresh)}/kg`], ['Dried ginger price', `${money(s.market.dried)}/kg`],
  ];
  return <>
    <XpBar />
    <h4><Glyph e={weather.icon} /> {weather.label} today <Tip text={TIPS.weather} align="left" /></h4>
    <div className="outlook">{s.forecast.map(f => (
      <div key={f.day} title={`${WEATHER_INFO[f.weather].label}, ${Math.round(f.confidence * 100)}% sure`}><small>Day {f.day}</small><b><Glyph e={WEATHER_INFO[f.weather].icon} /></b><small>{Math.round(f.confidence * 100)}%</small></div>
    ))}</div>
    {(s.events.length > 0 || coming.inDays <= coming.festival.ahead) && <div className="event-chips">{s.events.map(e => <span key={e.kind}>{EVENT_LABEL[e.kind]}, {plural(e.daysLeft, 'day')} left</span>)}
      {coming.inDays <= coming.festival.ahead && <button onClick={() => s.openPanel('village')}>{coming.festival.name} {coming.on ? 'is on' : coming.inDays === 1 ? 'tomorrow' : `in ${coming.inDays} days`}</button>}</div>}
    <LastNight />
    <h4>The farm today</h4>
    <dl>{rows.map(([k, v, tip]) => <div key={k}><dt>{k}{tip && <> <Tip text={tip} align="left" /></>}</dt><dd>{v}</dd></div>)}</dl>
  </>;
}

/** Something to eat when the day's strength runs out. */
function Meals() {
  const s = useGameStore(), full = maxEnergy(s), left = mealsLeft(s);
  return <>
    <h4>Energy: {s.energy} of {full}</h4>
    <div className="progress"><i style={{ width: `${Math.min(100, (s.energy / full) * 100)}%` }} /></div>
    <p className="muted">{left ? `Eat to keep working. ${plural(left, 'meal')} left today.` : 'You have had three meals today. Sleep fills you up again.'}</p>
    <div className="rows">{MEALS.map(m => <div key={m.id} className="row"><Glyph e={m.icon} size={20} tile /><div><b>{m.label}</b><small>+{mealEnergy(s, m)} energy</small></div><button className="buy" onClick={() => s.eat(m.id)} disabled={!left || s.cash < mealCost(s, m)}>{money(mealCost(s, m))}</button></div>)}</div>
    <p className="muted">More energy every morning: hire workers, make the homestead nicer and keep your family happy.</p>
  </>;
}

function Hud() {
  const s = useGameStore();
  const panel = s.panel, setPanel = s.openPanel;
  const mode = useCameraMode(c => c.mode), racing = useRace(r => r.phase !== 'idle');
  const tutorialOn = s.tutorial.status === 'active';
  const [folded, setFolded] = useState(true);
  const [pop, setPop] = useState<Pop>(null);
  const [menu, setMenu] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const [bulkModal, setBulkModal] = useState(false);
  const [clean, setClean] = useState(false);

  // Lessons open by themselves where there is room to read them; missions stay a one-line pill until asked.
  useEffect(() => { setFolded(!tutorialOn || window.innerWidth <= 768); }, [tutorialOn]);
  useEffect(() => { if (!s.toast) return; const t = setTimeout(s.clearToast, 3600); return () => clearTimeout(t); }, [s.toast, s.clearToast]);
  const ready = s.place === 'port' ? [] : s.plots.filter(p => p.status === 'ready' && p.compound === s.site);
  const readyElsewhere = s.plots.filter(p => p.status === 'ready' && p.compound !== s.site).length;
  const crew = planHarvest(s, ready.map(p => p.id));
  const weather = WEATHER_INFO[s.weather], nightly = dailyFixedCosts(s);
  const map = mode === 'map', card = s.selectedPlot !== null || s.tankOpen || s.talkingTo !== null;
  const here = s.place === 'port' ? 'Apapa Port' : s.site ? compoundSite(s.site).name : s.profile.farmName;
  const status = s.place === 'port' ? 'Lagos' : ready.length ? `${plural(ready.length, 'bed')} ready` : readyElsewhere ? `${plural(readyElsewhere, 'bed')} ready on another farm` : s.site ? compoundSite(s.site).place : 'Kafanchan';
  const closePop = () => setPop(null), toggle = (p: Pop) => setPop(pop === p ? null : p);
  const goFarm = () => { closePop(); setPanel('farm'); if (mode === 'map') setCameraMode('follow'); };
  const goPanel = (p: Panel) => { closePop(); setPanel(p); };
  const run = (fn: () => void) => () => { closePop(); fn(); };

  if (clean) return (
    <div className="hud">
      <button className="show-hud" onClick={() => setClean(false)}><Eye size={16} aria-hidden />Show controls</button>
      {s.toast && <div className="toast" role="status">{plain(s.toast)}</div>}
    </div>
  );
  return (
    <div className={`hud ${map ? 'mapping' : ''} ${card ? 'has-card' : ''}`}>
      <header className="status">
        <button className="avatar" onClick={s.openProfile} aria-label="Personalize your farm and farmer" title={`${s.profile.farmName} · Level ${s.level}`}><Face name={`look-${s.profile.avatar}-${s.profile.skinTone}`} size={38} /><i>{s.level}</i></button>
        <button className={`energy ${s.energy < maxEnergy(s) * 0.12 ? 'low' : ''}`} onClick={() => toggle('meals')} aria-expanded={pop === 'meals'} aria-label={`Energy ${s.energy} of ${maxEnergy(s)}. Eat something`} title={`Energy ${s.energy} of ${maxEnergy(s)}`}><Zap size={15} aria-hidden /><b>{s.energy}</b></button>
        <button className="facts" onClick={() => toggle('details')} aria-expanded={pop === 'details'} title="Farm details">
          <span className="stat"><span>Day</span> <b>{s.day}</b></span>
          <span className="stat"><span aria-hidden><Glyph e={weather.icon} /></span><b className="wide-only">{weather.label}</b></span>
          <span className="stat wide-only" title="Water tank"><span aria-label="Water tank"><Droplet size={15} aria-hidden /></span><b>{s.water.toLocaleString()} L</b></span>
          <span className="stat cash"><b>{money(s.cash)}</b></span>
          <ChevronDown size={15} aria-hidden />
        </button>
        <SaveIndicator />
        <button className="round-btn wide-only" onClick={() => setClean(true)} aria-label="Clean screen" title="Clean screen"><EyeOff size={17} aria-hidden /></button>
        <button className="round-btn" onClick={() => setMenu(true)} aria-label="Menu" title="Menu"><Menu size={18} aria-hidden /></button>
      </header>
      {pop === 'details' && <Popover className="details" label="Farm details" onClose={closePop}><FarmDetails /></Popover>}
      {pop === 'meals' && <Popover className="details meals" label="Energy" onClose={closePop}><Meals /></Popover>}
      <SaveErrorBanner />

      {!map && !racing && (
        <section className={`objective ${folded ? 'folded' : ''}`} onClick={folded ? () => setFolded(false) : undefined}>
          {tutorialOn ? <TutorialCard /> : <MissionCard />}
          <button className="fold" onClick={e => { e.stopPropagation(); setFolded(!folded); }} aria-expanded={!folded} aria-label={folded ? 'Expand panel' : 'Collapse panel'}><ChevronDown size={17} aria-hidden /></button>
        </section>
      )}

      {!map && !racing && !card && folded && <Asking />}
      {card && <aside className="side-card">{s.selectedPlot !== null ? <PlotPanel key={`${s.selectedPlot}-${s.plots[s.selectedPlot]?.status}`} /> : s.tankOpen ? <TankCard /> : <NpcCard />}</aside>}
      {map && <MapOverview />}
      <CameraControls />

      <div className="dock-area">
        {!map && !racing && (
          <div className="here">
            <div className="here-name"><b>{here}</b><small className={ready.length ? 'good' : ''} title={ready.map(plotName).join(', ')}>{status}</small></div>
            {ready.length > 0 && <button className="btn" onClick={() => s.sendCrew(crew.ids)} disabled={s.cash < crew.cost} title={crew.cost ? `${plural(crew.casual, 'bed')} need day labourers` : 'Your workers do this for their daily wage'}>Send workers{ready.length > 1 && ` (${ready.length})`}<small>{crew.cost ? money(crew.cost) : 'No fee'}</small></button>}
            <button className="btn primary" data-tut="end-day" onClick={() => endDayWithTransition(s.advance)} title={nightly > 0 ? `${money(nightly)} nightly costs` : undefined}><Moon size={16} aria-hidden />End day</button>
            <button className="round-btn" onClick={() => toggle('actions')} aria-expanded={pop === 'actions'} aria-label="More actions"><Ellipsis size={19} aria-hidden /></button>
          </div>
        )}
        <nav className="dock" aria-label="Sections">
          <DockButton icon={Sprout} label="Farm" on={panel === 'farm' && !map && pop !== 'more'} onClick={goFarm} />
          <DockButton icon={MapIcon} label="Map" on={panel === 'farm' && map} onClick={() => { closePop(); if (racing) return; if (map) setPanel('farm'); else openMap(); }} />
          {DOCK.map(id => <DockButton key={id} icon={SECTIONS[id].icon} label={SECTIONS[id].label} on={panel === id && pop !== 'more'} tut={id === 'storage' ? 'storage-tab' : undefined} onClick={() => goPanel(id)} />)}
          <DockButton icon={LayoutGrid} label="More" on={pop === 'more' || (MORE as readonly Panel[]).includes(panel)} open={pop === 'more'} onClick={() => toggle('more')} />
        </nav>
      </div>
      {pop === 'actions' && (
        <Popover className="action-list" label="More actions" onClose={closePop}>
          <ActionRow icon={Hourglass} label="Rest" note="Ends days until something needs you" onClick={run(() => endDayWithTransition(s.rest))} />
          <ActionRow icon={Tractor} label="Bulk operations" note={s.compounds.length ? 'Plant, water or feed all your farms' : 'Plant, water or feed many beds at once'} onClick={run(() => setBulkModal(true))} />
          <ActionRow icon={Fuel} label="Pump borehole" note={s.water >= tankCapacity(s) ? 'The tank is full' : `Fill the tank to ${tankCapacity(s).toLocaleString()} L`} disabled={s.water >= tankCapacity(s)} onClick={run(s.pump)} />
          {s.estate.owned.includes('okada') && s.place === 'farm' && <ActionRow icon={Bike} label={s.riding ? 'Get off the okada' : 'Ride okada'} note="Get around faster" onClick={run(s.toggleRide)} />}
          {s.place === 'port' && <ActionRow icon={Bus} label="Bus home" note="Back to Kafanchan" onClick={run(() => s.goTo('farm'))} />}
          <ActionRow icon={EyeOff} label="Clean screen" note="Hide everything but the farm" onClick={run(() => setClean(true))} />
        </Popover>
      )}
      {pop === 'more' && (
        <Popover className="more-grid" label="More sections" onClose={closePop}>
          {MORE.map(id => (
            <button key={id} className={panel === id ? 'on' : ''} onClick={() => goPanel(id)} aria-label={SECTIONS[id].label} aria-describedby={`note-${id}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/sections/${id}.webp`} alt="" width={320} height={140} /><b>{SECTIONS[id].label}</b><small id={`note-${id}`}>{sectionNote(s, id)}</small>
            </button>
          ))}
          <button className="share-row" onClick={run(openShareFarm)}><Share2 size={19} aria-hidden /><span><b>Share my farm</b><small>Make a picture of it to send or post</small></span></button>
        </Popover>
      )}

      {s.toast && !(s.toast.startsWith('Day ') && s.lastReport && s.reportSeenDay < s.lastReport.day) && <div className="toast" role="status">{plain(s.toast)}</div>}

      {panel !== 'farm' && (
        <div className="modal-backdrop sheet-shade" onClick={() => setPanel('farm')}>
          <div className="modal panel-modal" role="dialog" aria-label={SECTIONS[panel].title} onClick={e => e.stopPropagation()}>
            <SectionHead id={panel} title={SECTIONS[panel].title} onClose={() => setPanel('farm')} />
            <div className="sheet-body" key={panel}>
              {panel === 'storage' && <StoragePanel />}
              {panel === 'market' && <MarketPanel />}
              {panel === 'trade' && <TradePanel />}
              {panel === 'business' && <BusinessPanel />}
              {panel === 'estate' && <EstatePanel />}
              {panel === 'life' && <LifePanel />}
              {panel === 'friends' && <FriendsPanel />}
              {panel === 'shop' && <ShopPanel />}
              {panel === 'village' && <VillagePanel />}
              {panel === 'explore' && <ExplorePanel />}
              {panel === 'journal' && <JournalPanel onNewSeason={() => setConfirmNew(true)} />}
            </div>
          </div>
        </div>
      )}
      <RaceHud />
      <ExpeditionModal />
      <CraneGame />
      <Hands />
      {!s.adventure.expedition && !s.craneGame && !s.playing && !s.village.hands.haggle && <Notices onDetails={() => setPop('details')} />}
      <ShareFarm />
      {bulkModal && <BulkActionsModal onClose={() => setBulkModal(false)} />}
      {menu && <GameMenu onClose={() => setMenu(false)} onOpenProfile={s.openProfile} />}
      {s.customizingProfile && <ProfileModal onClose={s.closeProfile} />}
      {confirmNew && (
        <ConfirmDialog title="Start a new season?" confirm="Start new season" danger onCancel={() => setConfirmNew(false)} onConfirm={() => { setConfirmNew(false); startNewSeason(); }}>
          <p>Your current farm (day {s.day}, {money(s.cash)}, level {s.level}) will be replaced. This can&apos;t be undone.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

function JournalPanel({ onNewSeason }: { onNewSeason: () => void }) {
  const s = useGameStore(), [view, setView] = useState<'story' | 'career' | 'diary'>('story');
  return <>
    <Tabs label="Parts of the journal" value={view} onChange={setView} options={[['story', 'Missions'], ['career', 'Career'], ['diary', 'Diary']]} />
    {view === 'story' && <><CampaignJournal /><div className="journal-actions">
      <button className="buy quiet" onClick={s.replayTutorial} disabled={s.tutorial.status === 'active'}>Replay tutorial</button>
      <button className="buy quiet" onClick={onNewSeason}>Start a new season</button>
    </div></>}
    {view === 'career' && <CareerLadder />}
    {view === 'diary' && <div className="diary">{s.log.map((l, i) => <div key={i} className={l.severity}><small>Day {l.day}</small><p>{plain(l.text)}</p></div>)}</div>}
  </>;
}

function DockButton({ icon: Icon, label, on, open, tut, onClick }: { icon: LucideIcon; label: string; on: boolean; open?: boolean; tut?: string; onClick: () => void }) {
  return <button className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} aria-expanded={open} data-tut={tut} onClick={onClick}><Icon size={20} aria-hidden /><span>{label}</span></button>;
}

function ActionRow({ icon: Icon, label, note, disabled, onClick }: { icon: LucideIcon; label: string; note: string; disabled?: boolean; onClick: () => void }) {
  return <button onClick={onClick} disabled={disabled}><Icon size={19} aria-hidden /><span><b>{label}</b><small>{note}</small></span></button>;
}
