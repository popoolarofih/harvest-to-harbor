import type { WorkerProfile, WorkerRole } from './types';

export type Hat = 'brimTan' | 'brimGreen' | 'cap' | 'fila' | 'hijab' | 'scarf' | 'hardhat' | 'malafa';
export interface FarmHand {
  name: string; role: WorkerRole;
  home: string;
  /** Hello, as they would say it at home. */
  hello: string;
  bio: string;
  look: { variant: string; tone: number; hat?: Hat; hatColor?: string };
}

/** Everyone who might come looking for work. Each is one person with one story, wherever you meet them. */
export const FARM_HANDS: FarmHand[] = [
  { name: 'Blessing Bitrus', role: 'general', home: 'Zonkwa, Kaduna', hello: 'Sannu!', bio: 'Grew up on a ginger ridge and can plant a bed faster than most people can walk it.', look: { variant: 'female-c', tone: 3, hat: 'scarf', hatColor: '#d9762b' } },
  { name: 'Terver Iorfa', role: 'general', home: 'Gboko, Benue', hello: 'Msugh!', bio: 'Came north with one bag and his grandfather\'s hoe. Sings while he digs, and the whole row keeps his time.', look: { variant: 'male-c', tone: 1, hat: 'brimTan' } },
  { name: 'Ngozi Eze', role: 'general', home: 'Nsukka, Enugu', hello: 'Nnọọ!', bio: 'Saving for a nursing course. Two seasons in and already the one people ask first.', look: { variant: 'female-f', tone: 4, hat: 'cap', hatColor: '#c9347a' } },
  { name: 'Baba Sule Garba', role: 'general', home: 'Daura, Katsina', hello: 'Sannu da aiki!', bio: 'Sixty-three, and has forgotten more about soil than the rest of the crew will learn.', look: { variant: 'male-f', tone: 3, hat: 'malafa' } },
  { name: 'Kwame Boateng', role: 'general', home: 'Kumasi, Ghana', hello: 'Akwaaba!', bio: 'Worked cocoa before ginger. Insists Ghana jollof is better, every lunch, without fail.', look: { variant: 'male-a', tone: 1, hat: 'brimGreen' } },
  { name: 'Precious Dung', role: 'general', home: 'Jos, Plateau', hello: 'Good morning o!', bio: 'Deaf since birth. The crew learnt to sign with her, and now they talk right across the field.', look: { variant: 'female-a', tone: 0, hat: 'brimTan' } },

  { name: 'Dr Zainab Bello', role: 'agronomist', home: 'Zaria, Kaduna', hello: 'Sannu!', bio: 'Left a university lab because the interesting fungi were all out here. Knows soft rot by smell.', look: { variant: 'female-b', tone: 0, hat: 'hijab', hatColor: '#2f6f8f' } },
  { name: 'Ifeanyi Okafor', role: 'agronomist', home: 'Awka, Anambra', hello: 'Kedu!', bio: 'Carries a hand lens on a string and has named three of the leaf spots.', look: { variant: 'male-d', tone: 4 } },
  { name: 'Mairama Ardo', role: 'agronomist', home: 'Mambilla, Taraba', hello: 'Jam na!', bio: 'Raised with cattle on the plateau. Reads grass, clouds and leaves the way others read a phone.', look: { variant: 'female-d', tone: 2, hat: 'scarf', hatColor: '#7b3fa0' } },
  { name: 'Osaze Igbinedion', role: 'agronomist', home: 'Benin City, Edo', hello: 'Kóyo!', bio: 'Ex-extension officer. Believes every problem on a farm starts with drainage, and is usually right.', look: { variant: 'male-b', tone: 3, hat: 'cap', hatColor: '#8a2f2a' } },

  { name: 'Yakubu Audu', role: 'tillageSpecialist', home: 'Lokoja, Kogi', hello: 'Sannu!', bio: 'Drives a tractor as straight as a ruler and sleeps with the engine manual by the bed.', look: { variant: 'male-e', tone: 1, hat: 'cap', hatColor: '#2f5d86' } },
  { name: 'Halima Mohammed', role: 'tillageSpecialist', home: 'Maiduguri, Borno', hello: 'Sannu!', bio: 'Rebuilt a farm from bare sand once. Your clay does not frighten her.', look: { variant: 'female-e', tone: 3, hat: 'hijab', hatColor: '#3f7a4a' } },
  { name: 'Moussa Diallo', role: 'tillageSpecialist', home: 'Maradi, Niger', hello: 'Bonjour!', bio: 'Follows the rains south each year. Digs half-moon ridges that hold water in the driest week.', look: { variant: 'male-f', tone: 3, hat: 'malafa' } },
  { name: 'Grace Tarfa', role: 'tillageSpecialist', home: 'Mubi, Adamawa', hello: 'Good morning!', bio: 'Lost her left leg at nineteen and taught herself to drive every machine on the farm.', look: { variant: 'female-c', tone: 1, hat: 'hardhat', hatColor: '#f2b01e' } },

  { name: 'Folake Adeleke', role: 'masterProcessor', home: 'Ibadan, Oyo', hello: 'Ẹ káàárọ̀!', bio: 'Ran a drying yard for ten years. Slices by eye, to the millimetre.', look: { variant: 'female-d', tone: 1, hat: 'scarf', hatColor: '#256a9c' } },
  { name: 'Emmanuel Eze', role: 'masterProcessor', home: 'Aba, Abia', hello: 'Nnọọ!', bio: 'Can fix a hammer mill with a spanner and strong language.', look: { variant: 'male-c', tone: 3, hat: 'hardhat', hatColor: '#e8e4d8' } },
  { name: 'Ebiere Dokubo', role: 'masterProcessor', home: 'Yenagoa, Bayelsa', hello: 'How far!', bio: 'Smoked fish for the Lagos hotels before ginger. Damp is a personal enemy.', look: { variant: 'female-f', tone: 3, hat: 'cap', hatColor: '#1f8a8a' } },
  { name: 'Amina Garba', role: 'masterProcessor', home: 'Kachia, Kaduna', hello: 'Sannu!', bio: 'Third generation in dried ginger. Her grandmother\'s racks still stand in Kachia.', look: { variant: 'female-e', tone: 0, hat: 'hijab', hatColor: '#b5542f' } },

  { name: 'Musa Sani', role: 'logisticsCaptain', home: 'Kano, Kano', hello: 'Sannu!', bio: 'Twenty years on the Kaduna to Lagos road. Every checkpoint knows his horn.', look: { variant: 'male-f', tone: 0, hat: 'fila', hatColor: '#f2efe4' } },
  { name: 'Chantal Mbarga', role: 'logisticsCaptain', home: 'Douala, Cameroon', hello: 'Bonjour!', bio: 'Cleared containers at Douala port. Speaks five languages and is stern in all of them.', look: { variant: 'female-b', tone: 3 } },
  { name: 'Victor Yohanna', role: 'logisticsCaptain', home: 'Kafanchan, Kaduna', hello: 'Sannu!', bio: 'Began as an okada rider, now plans routes. Knows which bridge floods before it does.', look: { variant: 'male-a', tone: 4, hat: 'cap', hatColor: '#1f6b3f' } },
  { name: 'Emem Udoh', role: 'logisticsCaptain', home: 'Uyo, Akwa Ibom', hello: 'Emesiere!', bio: 'First woman in her haulage union. Her lorry is cleaner than most kitchens.', look: { variant: 'female-a', tone: 4, hat: 'cap', hatColor: '#d98a2b' } },
];

const byName = new Map(FARM_HANDS.map(p => [p.name, p]));
/** Who someone on the payroll is. Staff hired before the roster existed keep their name and borrow a steady look. */
export function farmHand(name: string): FarmHand {
  const known = byName.get(name);
  if (known) return known;
  const n = [...name].reduce((t, c) => (t * 31 + c.charCodeAt(0)) >>> 0, 7), like = FARM_HANDS[n % FARM_HANDS.length];
  return { ...like, name, home: 'Southern Kaduna', bio: 'Has been with the farm since the early days.', hello: 'Sannu!' };
}

/** Someone for the job who isn't already around. `roll` is 0 to 1, so the choice stays reproducible. */
export function findHand(role: WorkerRole, roll: number, taken: readonly string[]): FarmHand {
  const free = FARM_HANDS.filter(p => !taken.includes(p.name)), right = free.filter(p => p.role === role);
  const pool = right.length ? right : free.length ? free : FARM_HANDS;
  return pool[Math.floor(roll * pool.length)];
}

/** Factory posts go to trained processors first. The order everyone stands in, factory hands leading. */
export const crewByPost = (crew: readonly WorkerProfile[]): WorkerProfile[] =>
  [...crew].sort((a, b) => Number(b.role === 'masterProcessor') - Number(a.role === 'masterProcessor'));
