import { NPCS } from './advice';
import type { NpcId, PersonId } from './types';

export interface Person { name: string; role: string; greeting: string; quip: string; where: 'farm' | 'world' | 'port' }

/** The wider cast: explorers, racers and harbour folk found beyond the farm gate. */
export const FOLK: Record<Exclude<PersonId, NpcId>, Person> = {
  zara: { name: 'Zara Bello', role: 'Relic hunter', where: 'world', greeting: 'Careful where you step! Two thousand years ago the Nok people made faces out of this very clay.', quip: 'Do you hear that? The ground is humming.' },
  danladi: { name: 'Danladi', role: 'Tracker of the Kagoro hills', where: 'world', greeting: 'I heard your footsteps from the road. The hills hear everything, my friend.', quip: 'Walk softly. The baboons are watching.' },
  ngozi: { name: 'Ngozi Okafor', role: 'Waterfall photographer', where: 'world', greeting: 'Hold still! The light on Matsirga Falls lasts eleven minutes a day and this is one of them.', quip: 'Smile! You are standing in my best shot.' },
  tunde: { name: 'Tunde "Lightning"', role: 'Okada racing champion', where: 'world', greeting: 'You see this bike? Nobody from Kafanchan to Jos has seen its front. Only the back!', quip: 'Vroom! You think say you fit catch me?' },
  titi: { name: 'Mama Titi', role: 'Queen of Kafanchan Junction', where: 'world', greeting: 'Come, come, eat something first. Business is for people with full stomachs.', quip: 'My customer! You have lost weight. Sit down.' },
  folake: { name: 'Captain Folake', role: 'Lagos harbour pilot', where: 'port', greeting: 'Welcome to Apapa. Every ship you see came in with my hand on the wheel.', quip: 'Mind the ropes! The tide does not wait.' },
  emeka: { name: 'Emeka', role: 'Gantry crane operator', where: 'port', greeting: 'From up there the containers look like sugar cubes. Want to try the controls?', quip: 'Forty tonnes, one finger. Come and see.' },
  bulus: { name: 'Bulus Kantiok', role: 'Kantiok Farms, your rival', where: 'world', greeting: 'Ah, my small neighbour! Have you come to see how it is done?', quip: 'Mind the fence. It is a very expensive fence.' },
  ibrahim: { name: 'Inspector Ibrahim', role: 'Phytosanitary officer', where: 'port', greeting: 'Moisture meter, sieve, magnifying glass. Your ginger has nowhere to hide from me.', quip: 'Papers, please. And the ginger.' },
};
const QUIPS: Record<NpcId, string> = { baba: 'Sannu da aiki!', amaka: 'Well done!', chinedu: 'We move!', hauwa: 'Watch that moisture.' };

export type FolkId = keyof typeof FOLK;
export const isNpc = (id: PersonId): id is NpcId => id in NPCS;
export const person = (id: PersonId): Person => (isNpc(id) ? { ...NPCS[id], quip: QUIPS[id], where: 'farm' } : FOLK[id]);
export const PEOPLE = [...Object.keys(NPCS), ...Object.keys(FOLK)] as PersonId[];

export interface ChatReply { text: string; bond: number; answer: string }
export interface Chat { ask: string; replies: ChatReply[] }
const chat = (ask: string, ...replies: [string, number, string][]): Chat => ({ ask, replies: replies.map(([text, bond, answer]) => ({ text, bond, answer })) });

/** One conversation a day per person. There is no wrong answer, but people warm to being understood. */
export const CHATS: Record<PersonId, Chat[]> = {
  baba: [
    chat('Tell me, why did you really come back to the land?', ['To build something that lasts', 9, 'Ah. Then plant trees as well as ginger.'], ['For the money', 5, 'Honest! The land pays, but slowly.'], ['My uncle insisted', 3, 'Ha! Uncles are usually right by accident.']),
    chat('My knees say rain. The radio says sun. Who do you trust?', ['Your knees', 9, 'You will go far in this business.'], ['The radio', 4, 'The radio has never dug a drain.'], ['I look at the sky', 7, 'Good. Use your own eyes.']),
  ],
  amaka: [
    chat('A buyer offers you 20% more, but wants a cheaper grade labelled Premium. Well?', ['Refuse politely', 9, 'Exactly. A reputation takes years and one container.'], ['Negotiate the label', 4, 'Careful. Customs reads labels too.'], ['Take the money', 1, 'I will pretend I did not hear that.']),
    chat('If you could put our ginger on any shelf in the world, where?', ['Tokyo', 7, 'Precise, demanding, loyal. I like it.'], ['Every shelf in Nigeria first', 9, 'Yes! We import tea with our own ginger in it.'], ['London', 5, 'A classic. Let us finish that order.']),
  ],
  chinedu: [
    chat('You know what kills a truck? Guess.', ['Overloading', 9, 'Finally, somebody who listens!'], ['Bad roads', 6, 'Bad roads, yes, but greed kills faster.'], ['The driver', 3, 'Heh. My cousin would agree.']),
    chat('Long road to Lagos. What music do I put on?', ['Highlife', 8, 'Osadebe until Lokoja. Correct.'], ['Afrobeats', 7, 'Loud! The checkpoint people dance too.'], ['Silence', 3, 'Eighteen hours? You are a dangerous person.']),
  ],
  hauwa: [
    chat('What do you smell on this rack?', ['Sunshine and pepper', 9, 'That is a clean batch. You have the nose.'], ['Just ginger', 5, 'Smell again. There is a story in it.'], ['Trouble', 6, 'Suspicion is a good quality controller.']),
    chat('I want to train two girls from the village as graders. Good idea?', ['Brilliant, start tomorrow', 9, 'Tomorrow! I will tell their mothers tonight.'], ['If they are quick', 5, 'They are quicker than you.'], ['Maybe next season', 2, 'Next season is a long word.']),
  ],
  zara: [
    chat('If you found a priceless statue in your ginger bed, what would you do?', ['Call you at once', 9, 'I knew I liked you.'], ['Give it to the museum', 8, 'Jos Museum would weep with joy.'], ['Put it on my gate', 2, 'I am going to forget you said that.']),
    chat('Caves or cliffs?', ['Caves', 8, 'Dark, cramped, full of history. Perfect.'], ['Cliffs', 6, 'Good. You carry the rope.'], ['A chair, please', 3, 'Every expedition needs somebody to guard the lunch.']),
  ],
  danladi: [
    chat('A leopard print and a goat print, side by side. What happened?', ['Look for more tracks', 9, 'Patience. You think like a hunter.'], ['The goat lost', 5, 'Usually. But not that day!'], ['I am leaving', 4, 'Also wisdom.']),
    chat('The hills give, but you must give back. What do you give?', ['I plant trees', 9, 'Then the hills will know your name.'], ['Respect', 7, 'That is the beginning.'], ['Ginger tea', 6, 'I will accept on their behalf.']),
  ],
  ngozi: [
    chat('Describe your farm in one photograph.', ['Hands full of fresh ginger', 9, 'Oh, that is the cover shot!'], ['Sunrise over the ridges', 7, 'Beautiful. I am waking up early.'], ['The bank balance', 3, 'Bold. Very honest.']),
    chat('I dropped a lens cap down the falls. Do I climb down?', ['I will help you', 9, 'Friends climb down together.'], ['Leave it', 5, 'The river can have that one.'], ['Take a photo of it falling', 7, 'You are an artist and a menace.']),
  ],
  tunde: [
    chat('What matters most in a corner?', ['Brake before, power after', 9, 'Who taught you? That is a champion secret!'], ['Lean and pray', 6, 'It has worked for me also.'], ['Going slowly', 2, 'Please get off my road.']),
    chat('I want to paint flames on the bike. Red or green?', ['Green, for Nigeria', 9, 'GREEN FLAMES. Nobody has done it!'], ['Red', 6, 'Classic. Fast.'], ['No flames', 1, 'I am going to pretend you sneezed.']),
  ],
  titi: [
    chat('Whose jollof is best? Think well before you answer.', ['Yours, Mama', 9, 'Ha! Extra meat for this one.'], ['My mother\'s', 7, 'Good child. She raised you well.'], ['Ghana\'s', 0, 'GET OUT OF MY SHOP. ...Sit. I am joking. Mostly.']),
    chat('A trader wants to pay me next week. Do I trust him?', ['Ask who vouches for him', 9, 'You have a market head.'], ['Yes', 4, 'Sweet child. No.'], ['Cash only', 7, 'The sign on my wall says the same.']),
  ],
  folake: [
    chat('Fog, a tanker ahead, and the radio is dead. Orders?', ['Slow ahead, sound the horn', 9, 'You can stand on my bridge any day.'], ['Drop anchor', 7, 'Safe. Slow, but safe.'], ['Full speed', 1, 'And that is why they invented lifeboats.']),
    chat('Do you know why I love this harbour?', ['It connects us to everyone', 9, 'Yes. Your farm and the whole world, one rope apart.'], ['The sunsets', 6, 'Those too.'], ['The money', 4, 'Ha! Have you seen a pilot\'s salary?']),
  ],
  emeka: [
    chat('Forty tonnes swinging in the wind. What do you do?', ['Wait for the swing to settle', 9, 'Patience. You could do my job.'], ['Follow the swing', 7, 'Advanced! Dangerous, but advanced.'], ['Scream', 4, 'I did, on my first day.']),
    chat('My daughter wants to be a crane operator. Or a dentist.', ['Crane operator!', 8, 'I will tell her you said so.'], ['Whatever makes her happy', 9, 'You will make a good uncle.'], ['Dentist', 5, 'That is what my wife says.']),
  ],
  bulus: [
    chat('Tell me the truth. My ginger or yours?', ['Let the judges decide', 9, 'Ha! See you at the show, then. Bring a handkerchief.'], ['Mine', 6, 'At least you lie with confidence.'], ['Yours', 3, 'I don’t trust people who agree with me.']),
    chat('My father and your uncle did not speak for eleven years. Do you know why?', ['A goat', 9, 'So he told you! It was MY father’s goat.'], ['Land', 6, 'Everybody says land. It was a goat.'], ['Pride', 7, 'Also a goat.']),
    chat('I am thinking of a bigger signboard. Too much?', ['You can’t read it from Jos yet', 9, 'You understand me. This worries me.'], ['Put your ginger on it', 6, 'Hm. That is not a bad idea. I had it first.'], ['Yes, too much', 4, 'Jealousy. I will order two.']),
  ],
  ibrahim: [
    chat('What is the most important number in export ginger?', ['Moisture: 12%', 9, 'Marry my cousin.'], ['The price', 3, 'That is the second-to-last number.'], ['The weight', 5, 'Water also has weight, my friend.']),
    chat('People say I am too strict. Am I?', ['You protect every farmer\'s name', 9, 'Nobody has ever said that to me. One moment.'], ['A little', 5, 'Only a little? I must try harder.'], ['Yes', 3, 'Noted. In triplicate.']),
  ],
};

/** Thank-you gifts when a friendship reaches three and five hearts. */
export const BOND_GIFTS: Record<3 | 5, { cash: number; xp: number; reputation: number }> = {
  3: { cash: 40_000, xp: 60, reputation: 2 },
  5: { cash: 150_000, xp: 200, reputation: 5 },
};
