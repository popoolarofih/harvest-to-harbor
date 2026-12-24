import type { FarmCard } from '../game/farmCard';
import { SITE_NAME } from './site';

/** 4:5, the tallest shape WhatsApp, Instagram and Facebook all show without cropping. */
export const CARD_W = 1080, CARD_H = 1350, PHOTO_H = 800;
const INK = '#17264a', SOFT = '#56627a', GOLD = '#e3b04b', PAPER = '#ffffff';
const font = (weight: number, px: number) => `${weight} ${px}px Archivo, system-ui, sans-serif`;

const picture = (src: string) => new Promise<HTMLImageElement | null>(done => {
  const img = new Image();
  img.onload = () => done(img);
  img.onerror = () => done(null);
  img.src = src;
});

/** Writes text as large as fits, down from `px`. */
function fit(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, weight: number, px: number) {
  let size = px;
  ctx.font = font(weight, size);
  while (size > 24 && ctx.measureText(text).width > max) ctx.font = font(weight, size -= 2);
  ctx.fillText(text, x, y, max);
}

function cover(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number) {
  const k = Math.max(w / img.width, h / img.height), sw = w / k, sh = h / k;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

/** Everything happens on the player's device: nothing is uploaded. */
export async function drawFarmCard(card: FarmCard, photo: HTMLCanvasElement | null): Promise<Blob> {
  // Canvas text doesn't trigger web fonts by itself. If they can't load, the system font is used.
  await Promise.all([font(800, 80), font(600, 40)].map(f => document.fonts.load(f, 'Aa₦').catch(() => [])));
  const [portrait, spare] = await Promise.all([picture(card.portrait), photo ? null : picture('/sections/estate.webp')]);
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W; canvas.height = CARD_H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  const scene = photo ?? spare;
  if (scene) cover(ctx, scene, 0, 0, CARD_W, PHOTO_H);
  else { ctx.fillStyle = '#e9eef6'; ctx.fillRect(0, 0, CARD_W, PHOTO_H); }

  // The farmer stands on the edge between the picture and the name.
  const left = 64, face = 208, faceY = PHOTO_H - 92;
  ctx.fillStyle = PAPER;
  ctx.beginPath(); ctx.roundRect(left - 10, faceY - 10, face + 20, face + 20, 40); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(left, faceY, face, face, 32); ctx.clip();
  ctx.fillStyle = '#e9eef6'; ctx.fillRect(left, faceY, face, face);
  if (portrait) cover(ctx, portrait, left, faceY, face, face);
  ctx.restore();

  const beside = left + face + 36;
  ctx.fillStyle = INK;
  fit(ctx, card.farm, beside, PHOTO_H + 82, CARD_W - beside - left, 800, 66);
  ctx.fillStyle = SOFT;
  fit(ctx, `${card.farmer}, day ${card.day}`, beside, PHOTO_H + 132, CARD_W - beside - left, 600, 34);

  const column = (CARD_W - left * 2) / 3;
  card.figures.forEach((f, i) => {
    const x = left + column * i;
    ctx.fillStyle = INK;
    fit(ctx, f.value, x, PHOTO_H + 258, column - 28, 800, 60);
    ctx.fillStyle = SOFT;
    fit(ctx, f.label, x, PHOTO_H + 306, column - 28, 600, 32);
  });

  const strip = 172;
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, CARD_H - strip, CARD_W, strip);
  ctx.fillStyle = INK;
  fit(ctx, 'Can you grow a bigger ginger farm?', left, CARD_H - strip + 76, CARD_W - left * 2, 800, 48);
  fit(ctx, `Play free: ${SITE_NAME}`, left, CARD_H - strip + 128, CARD_W - left * 2, 600, 34);

  return new Promise((done, fail) => canvas.toBlob(b => (b ? done(b) : fail(new Error('The picture could not be made.'))), 'image/jpeg', 0.9));
}
