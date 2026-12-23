import type { PersonId } from './types';

export interface Outcome { text: string; loot?: number; xp?: number; relic?: string }
export interface ExpeditionChoice { label: string; chance: number; win: Outcome; lose: Outcome }
export interface ExpeditionScene { text: string; choices: ExpeditionChoice[] }
export interface Expedition {
  id: string; guide: PersonId; title: string; icon: string; blurb: string;
  cost: number; energy: number; minLevel: number; minHearts: number;
  /** Paid on return, on top of whatever is found on the way. */
  reward: number; xp: number;
  scenes: ExpeditionScene[];
}

const c = (label: string, chance: number, win: Outcome, lose: Outcome): ExpeditionChoice => ({ label, chance, win, lose });

export const EXPEDITIONS: Expedition[] = [
  {
    id: 'nok', guide: 'zara', title: 'The Clay Faces of Nok', icon: '🏺', cost: 20_000, energy: 12, minLevel: 1, minHearts: 0, reward: 25_000, xp: 60,
    blurb: 'Follow Zara into a collapsed tin mine where workers once saw a face in the wall.',
    scenes: [
      { text: 'The mine mouth is choked with vines. Bats pour out as Zara lights a lamp. Two tunnels: one breathes cold air, the other is dry and narrow.', choices: [
        c('Follow the cold air', 0.7, { text: 'The draught leads to a wide gallery with old tin still in the walls.', loot: 18_000 }, { text: 'It is a flooded shaft. You lose a lamp and some dignity.', loot: -6_000 }),
        c('Squeeze through the dry tunnel', 0.55, { text: 'Behind the squeeze: charcoal and pottery, two thousand years old.', loot: 30_000, xp: 20 }, { text: 'You get stuck. Zara takes a photo before helping.', loot: -4_000 }),
      ] },
      { text: 'A clay eye stares at you from the wall. The roof timbers groan when Zara touches the soil around it.', choices: [
        c('Prop the roof first', 0.85, { text: 'Slow, careful work. The timbers hold.', loot: 12_000 }, { text: 'One prop snaps, but nobody is hurt.', loot: -3_000 }),
        c('Brush fast and run', 0.45, { text: 'Zara whoops. You are out with armfuls of shards as the dust falls!', loot: 45_000 }, { text: 'Rubble covers half the finds.', loot: -8_000 }),
      ] },
      { text: 'One piece left: a whole head, eyes like triangles, smiling at you.', choices: [
        c('Lift it together, inch by inch', 0.75, { text: 'It comes free, perfect. Zara is crying. So are you.', loot: 20_000, relic: 'nokHead' }, { text: 'A hairline crack. It must stay for the museum team, who send their thanks.', loot: 10_000 }),
        c('Cut out the whole block', 0.5, { text: 'Heavy, but brilliant: the head and its necklace, still in place.', loot: 40_000, relic: 'nokHead' }, { text: 'The block splits. You save the soil samples.', loot: 5_000 }),
      ] },
    ],
  },
  {
    id: 'falls', guide: 'ngozi', title: 'Behind Matsirga Falls', icon: '🌈', cost: 15_000, energy: 14, minLevel: 2, minHearts: 0, reward: 22_000, xp: 55,
    blurb: 'Ngozi swears there is a chamber behind the curtain of water. She needs somebody to hold the rope.',
    scenes: [
      { text: 'Mist everywhere. The rocks are green glass. The falls roar so loudly that Ngozi is using hand signals you do not understand.', choices: [
        c('Climb down the left, by the roots', 0.75, { text: 'The roots hold like a ladder.', loot: 10_000 }, { text: 'A root gives way. You arrive quickly, and wet.', loot: -5_000 }),
        c('Wade across the pool', 0.55, { text: 'Waist deep, but your foot finds something: a trader\'s copper bangles!', loot: 35_000 }, { text: 'The current takes your lunch.', loot: -5_000 }),
      ] },
      { text: 'Behind the water it is suddenly quiet. A ledge, a swarm of swallows, and a low crack in the rock.', choices: [
        c('Wait for the swallows to settle', 0.8, { text: 'They settle on Ngozi. It is the photo of her life.', loot: 25_000, xp: 20 }, { text: 'They do not settle. You wait an hour.' }),
        c('Crawl into the crack', 0.55, { text: 'Rock paintings! Cattle, hunters, a rain dance.', loot: 32_000, xp: 25 }, { text: 'A very surprised porcupine.', loot: -7_000 }),
      ] },
      { text: 'The sun drops into line with the falls and the whole chamber turns gold. Something glitters in the back.', choices: [
        c('Reach for the glitter', 0.65, { text: 'A river-smoothed crystal the size of your fist.', loot: 15_000, relic: 'rainCrystal' }, { text: 'It was the lens cap. Ngozi is thrilled, though.', loot: 10_000 }),
        c('Take the picture first', 0.85, { text: 'The picture sells to a magazine in Lagos.', loot: 38_000 }, { text: 'The lens fogs at the worst moment.', loot: 4_000 }),
      ] },
    ],
  },
  {
    id: 'kagoro', guide: 'danladi', title: 'Night on the Kagoro Hills', icon: '🐆', cost: 35_000, energy: 18, minLevel: 5, minHearts: 1, reward: 45_000, xp: 100,
    blurb: 'Poachers have been seen on the ridge. Danladi wants the camp found before the leopards are.',
    scenes: [
      { text: 'Dusk. Danladi kneels: boot prints, fresh. The ridge path is quick but bare; the gully is hidden and full of thorns.', choices: [
        c('Take the gully', 0.75, { text: 'Thorns, but nobody sees you.', loot: 15_000 }, { text: 'You are now mostly thorns.', loot: -8_000 }),
        c('Run the ridge', 0.5, { text: 'You arrive an hour early, with the whole camp below you.', loot: 38_000 }, { text: 'A dog barks. You lie flat for a very long time.', loot: -6_000 }),
      ] },
      { text: 'Three tents, a cooking fire, a cage with something breathing in it.', choices: [
        c('Free the cage quietly', 0.6, { text: 'A pangolin blinks at you and trundles into the dark. Danladi salutes it.', loot: 30_000, xp: 40 }, { text: 'The latch squeals. You sprint!', loot: -10_000 }),
        c('Imitate a leopard', 0.65, { text: 'Danladi\'s roar is horribly good. The poachers leave without their boots.', loot: 45_000 }, { text: 'They laugh at your roar. Then a real one answers.', loot: 5_000 }),
      ] },
      { text: 'First light. On the highest rock sits a leopard, watching you, entirely unafraid.', choices: [
        c('Stay perfectly still', 0.8, { text: 'She walks past close enough to touch, and is gone. Danladi gives you his grandfather\'s hunting horn.', relic: 'huntingHorn', loot: 20_000 }, { text: 'You sneeze. She sighs, and leaves.', loot: 10_000 }),
        c('Bow, as Danladi does', 0.7, { text: '"The hill has seen you," he says, and hands you a carved horn.', relic: 'huntingHorn', loot: 30_000 }, { text: 'She is not impressed, but she lets you pass.', loot: 12_000 }),
      ] },
    ],
  },
  {
    id: 'convoy', guide: 'titi', title: 'The Midnight Market Run', icon: '🚚', cost: 60_000, energy: 15, minLevel: 8, minHearts: 1, reward: 90_000, xp: 120,
    blurb: 'A festival in Jos, forty baskets of food, one old lorry and Mama Titi navigating from memory.',
    scenes: [
      { text: 'The bridge at Hawan Kibo is out. Mama Titi says there is a short cut. The driver starts praying.', choices: [
        c('Trust Mama', 0.65, { text: 'It is, in fact, a short cut. And her cousin sells diesel on it.', loot: 40_000 }, { text: 'Her cousin moved. So did the road.', loot: -15_000 }),
        c('Go the long way', 0.85, { text: 'Slow and safe, and you sell zobo at every stop.', loot: 22_000 }, { text: 'A puncture in the rain.', loot: -8_000 }),
      ] },
      { text: 'Jos at 2 a.m. Every stall space is taken and the drums have already started.', choices: [
        c('Sell from the back of the lorry', 0.75, { text: 'A queue forms before the tailgate is down.', loot: 45_000 }, { text: 'A city officer would like to see a permit.', loot: -12_000 }),
        c('Share a stall with a rival', 0.6, { text: 'Two cooks, one crowd: you sell out twice.', loot: 65_000 }, { text: 'They argue about jollof until dawn.', loot: 5_000 }),
      ] },
      { text: 'Sunrise. One basket left, and an old chief asks the price.', choices: [
        c('Give it to him', 0.8, { text: 'He laughs, and pulls a bronze bell from his robe. "For the road."', relic: 'bronzeBell', loot: 25_000 }, { text: 'He eats it all on the spot and blesses your lorry.', loot: 15_000 }),
        c('Name a high price', 0.55, { text: 'He pays it, and buys the lorry a drum kit.', loot: 80_000 }, { text: 'He walks away. The crowd tuts.', loot: 0 }),
      ] },
    ],
  },
  {
    id: 'wreck', guide: 'folake', title: 'The Wreck off Tarkwa Bay', icon: '⚓', cost: 150_000, energy: 20, minLevel: 12, minHearts: 2, reward: 220_000, xp: 220,
    blurb: 'Captain Folake\'s sonar has found a palm-oil trader that sank in 1887. The tide gives you one hour.',
    scenes: [
      { text: 'The launch bucks over the bar. Below you is a long dark shape. Folake checks her watch.', choices: [
        c('Dive at the bow', 0.65, { text: 'The anchor, and a chain of brass portholes!', loot: 110_000 }, { text: 'Nets everywhere. You cut yourself free.', loot: -30_000 }),
        c('Send the camera first', 0.85, { text: 'You find the safest way in.', loot: 45_000, xp: 30 }, { text: 'An octopus is now the owner of a camera.', loot: -20_000 }),
      ] },
      { text: 'Inside the hold: barrels, fish like silver coins, and a door that has not been opened in 140 years.', choices: [
        c('Force the door', 0.5, { text: 'The captain\'s cabin! A chest of trade beads.', loot: 190_000 }, { text: 'Silt. You cannot see your own hands.', loot: -25_000 }),
        c('Raise the barrels', 0.75, { text: 'Four come up whole. A collector is already calling.', loot: 95_000 }, { text: 'One barrel up, and it is full of mud.', loot: 10_000 }),
      ] },
      { text: 'Ten minutes of air. The tide is turning. Something brass gleams in the wheelhouse.', choices: [
        c('Go for it', 0.6, { text: 'The ship\'s own compass, still pointing north. Folake has no words, for once.', relic: 'brassCompass', loot: 90_000 }, { text: 'The tide wins. You surface with a wonderful story.', loot: 20_000 }),
        c('Surface, come back tomorrow', 0.75, { text: 'Next slack tide it is waiting for you.', relic: 'brassCompass', loot: 50_000 }, { text: 'The sand has shifted. The sea keeps it.', loot: 30_000 }),
      ] },
    ],
  },
];
export const expedition = (id: string) => EXPEDITIONS.find(e => e.id === id);

export interface Relic { id: string; name: string; icon: string; hint: string }
/** Eight lie hidden around the open world; five come home from expeditions. */
export const RELICS: Relic[] = [
  { id: 'cowrie', name: 'Cowrie string', icon: '🐚', hint: 'By the footbridge, where traders once rested.' },
  { id: 'ironHoe', name: 'Iron-age hoe', icon: '⛏️', hint: 'Older than any fence, far corner of the south bank.' },
  { id: 'talkingDrum', name: 'Talking drum', icon: '🪘', hint: 'Under the great baobab at the junction.' },
  { id: 'indigoCloth', name: 'Indigo cloth', icon: '🧵', hint: 'Behind the village houses.' },
  { id: 'claybird', name: 'Clay bird whistle', icon: '🐦', hint: 'Where the homestead meets the east road.' },
  { id: 'tinMask', name: 'Tin miner\'s mask', icon: '🎭', hint: 'Among the boulders near Zara\'s dig.' },
  { id: 'stoneAxe', name: 'Polished stone axe', icon: '🪓', hint: 'At the foot of the waterfall.' },
  { id: 'lanternGlass', name: 'Railway lantern', icon: '🏮', hint: 'North-west, where the old line to Jos once ran.' },
  { id: 'nokHead', name: 'Nok terracotta head', icon: '🗿', hint: 'Expedition with Zara.' },
  { id: 'rainCrystal', name: 'Rain crystal', icon: '💎', hint: 'Expedition with Ngozi.' },
  { id: 'huntingHorn', name: 'Hunting horn', icon: '📯', hint: 'Expedition with Danladi.' },
  { id: 'bronzeBell', name: 'Bronze bell', icon: '🔔', hint: 'Expedition with Mama Titi.' },
  { id: 'brassCompass', name: 'Brass compass', icon: '🧭', hint: 'Expedition with Captain Folake.' },
];
