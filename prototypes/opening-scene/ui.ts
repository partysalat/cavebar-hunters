// PROTOTYPE - throwaway (JK-40). Everything on the sharp layer above the scene: the bubble of JK-23 and three Hero cards.
import { draw, frameOf, HEROES, heroPoseAt, HERO_ANIMS, placeHero, SPRITE_PIXELS, SPRITE_RES, UNITS, type Drawn } from '../../src/draw/index.ts';
import { WEAPON } from './cast.ts';
import { FREEZE, LEAVE, SIDE, type Who } from './script.ts';

// ---------- The pixel font and the bubble, from the prototype of JK-23 ----------
const FONT =
  '0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649562050 0000070000 001C224100 0041221C00 2A1C7F1C2A 08083E0808 0080700000 0808080808 0000606000 2010080402 ' +
  '3E5149453E 00427F4000 6251494946 2241494936 1814127F10 2745454539 3C4A494930 0171090503 3649494936 064949291E 0036360000 0080760000 0814224100 1414141414 0041221408 0201510906 ' +
  '3E415D594E 7E1111117E 7F49494936 3E41414122 7F4141413E 7F49494941 7F09090901 3E4149497A 7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F020C027F 7F0408107F 3E4141413E ' +
  '7F09090906 3E4151215E 7F09192946 4649494931 01017F0101 3F4040403F 1F2040201F 3F4038403F 6314081463 0708700807 6151494543 007F414100 0204081020 0041417F00 0402010204 4040404040 ' +
  '0001020400 2054545478 7F48444438 3844444428 384444487F 3854545418 00087E0902 18A4A4A47C 7F08040478 00447D4000 0080847D00 7F10284400 00417F4000 7C04180478 7C08040478 3844444438 ' +
  'FC24242418 18242424FC 7C08040408 4854545424 00043F4424 3C4040207C 1C2040201C 3C4030403C 4428102844 1CA0A0A07C 4464544C44 0008364100 00007F0000 0041360800 0808101008';
const GLYPHS = FONT.split(' ').map((g) => {
  const cols = g.match(/../g)!.map((c) => parseInt(c, 16));
  const used = cols.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
  return used.length ? cols.slice(used[0], used.at(-1)! + 1) : [0, 0]; // the narrow letters take less room
});
export const glyph = (ch: string): number[] | undefined => GLYPHS[ch.charCodeAt(0) - 32];
type Pen = CanvasRenderingContext2D;
const measure = (text: string) => [...text].reduce((s, ch) => s + (glyph(ch)?.length ?? 5) + 1, 0);
function write(c: Pen, text: string, x: number, y: number, color: string, size = 1) {
  c.fillStyle = color;
  for (const ch of text) {
    const g = glyph(ch);
    g?.forEach((col, i) => { for (let r = 0; r < 8; r++) if ((col >> r) & 1) c.fillRect(x + i * size, y + r * size, size, size); });
    x += ((g?.length ?? 5) + 1) * size;
  }
}
function wrap(text: string, max: number): [number, number][] {
  const rows: [number, number][] = [];
  let [from, to] = [0, 0];
  for (const w of text.matchAll(/\S+/g)) {
    const end = w.index + w[0].length;
    if (to > from && measure(text.slice(from, end)) > max) { rows.push([from, to]); from = w.index; }
    to = end;
  }
  return [...rows, [from, to]];
}
const PAPER = '#f2e4c4';
const INK = '#2c1a10';
const TAIL = 9;
const PAD = 16; // the tail can lean out of the bubble
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(Math.max(a, b), v));
const rounded = (x: number, y: number, w: number, h: number, r = 5) => {
  if (x < 0 || y < 0 || x >= w || y >= h) return false;
  const [dx, dy] = [Math.max(r - x - 0.5, x + 0.5 - (w - r), 0), Math.max(r - y - 0.5, y + 0.5 - (h - r), 0)];
  return dx * dx + dy * dy <= r * r;
};
const LINE = 11;
const tail = (x: number, y: number, h: number, base: number, tip: number) => {
  const u = (y - h + 2) / (TAIL + 1);
  return u >= 0 && u <= 1 && Math.abs(x - (base + (tip - base) * u)) <= (1 - u) * 5;
};
export interface Anchor { x: number; top: number; feet: number } // pixels of the canvas
export interface Box { x: number; y: number; w: number; h: number }
/** Returns its place in pixels of the canvas, so a card can keep away from it. */
export function bubble(c: Pen, k: number, p: Anchor, name: string, text: string, letters: number, more: boolean, edge: number): Box {
  const [W, H] = [c.canvas.width / k, c.canvas.height / k];
  const rows = wrap(text, 168);
  const w = Math.max(...rows.map(([a, b]) => measure(text.slice(a, b)))) + 16, h = rows.length * LINE + 11;
  const px = p.x / k, lo = edge / k + 12;
  const x = Math.round(clamp(px - w / 2, 4, W - w - 4));
  let y = Math.round(p.top / k) - h - TAIL - 1;
  const under = y < lo;
  if (under) y = Math.round(clamp(p.feet / k + TAIL + 1, lo, H - lo - h));
  const tip = Math.round(clamp(px - x, -14, w + 14));
  c.setTransform(k, 0, 0, k, 0, 0);
  const img = blob(`b${w}|${h}|${tip}`, w + 2 * PAD, h + TAIL + 1, (i, j) => rounded(i - PAD, j, w, h) || tail(i - PAD, j, h, clamp(tip, 10, w - 10), tip), PAPER, INK);
  if (under) {
    c.save(); c.translate(0, y + h); c.scale(1, -1); c.drawImage(img, x - PAD, 0); c.restore();
  } else c.drawImage(img, x - PAD, y);
  const tw = measure(name) + 9, ty = under ? y + h - 4 : y - 8;
  c.drawImage(blob(`t${tw}`, tw, 13, (i, j) => rounded(i, j, tw, 13, 3), INK, INK), x + 5, ty);
  write(c, name, x + 10, ty + 3, '#ffd99a');
  rows.forEach(([a, b], i) => write(c, text.slice(a, Math.max(a, Math.min(b, letters))), x + 8, y + 6 + i * LINE, INK));
  if (more) {
    c.fillStyle = '#b5541c';
    const up = Math.floor(performance.now() / 300) % 2;
    for (let i = 0; i <= 3; i++) c.fillRect(x + w - 12 + i, y + h - 4 + i - up, (3 - i) * 2 + 1, 1);
  }
  return { x: x * k, y: y * k, w: w * k, h: h * k };
}

// ---------- The cards ----------
type Hero = Exclude<Who, 'ash'>;
const FACTS: Record<Hero, { name: string; by: string; role: string; job: string }> = {
  borr: { name: 'Borr', by: 'Second-Helping', role: 'Brute', job: 'Cook' },
  ulf: { name: 'Ulf', by: 'Never-Missed', role: 'Archer', job: 'Brewer' },
  tikk: { name: 'Tikk', by: 'Nine-Knots', role: 'Trapper', job: 'Snack maker' },
  orm: { name: 'Orm', by: 'Old-Smoke', role: 'Shaman', job: 'Distiller' },
};
export type CardId = 'A' | 'B' | 'C' | 'D';
export const CARDS: Record<CardId, string> = { A: 'Plate at the lower left', B: 'Board on ropes', C: 'Cave painting next to the Hero', D: 'Freeze after the line' };
const SEC = 2.6; // with the way in and out. It is fully visible for about two seconds.
const figures = new Map<string, HTMLCanvasElement>();
/** The standing figure with his weapon. `paint` = one color, as on a cave wall. */
export function figure(id: Hero, paint = false): HTMLCanvasElement {
  const key = id + paint;
  let img = figures.get(key);
  if (img) return img;
  const { items } = placeHero(HEROES[id], WEAPON[id], 90, heroPoseAt(HERO_ANIMS.idle, WEAPON[id].hold, 0), { expr: 'calm' });
  const { w, h, color } = draw(items, HEROES[id].ramps, SPRITE_RES, frameOf(items));
  let [x0, x1, y0, y1] = [w, 0, h, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (color[(y * w + x) * 4 + 3]) [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  const data = new ImageData(new Uint8ClampedArray(color), w, h);
  if (paint) for (let i = 0; i < data.data.length; i += 4) {
    const light = data.data[i] + data.data[i + 1] + data.data[i + 2];
    data.data.set(light > 470 ? [214, 150, 96] : light > 250 ? [150, 62, 30] : [84, 28, 18], i);
  }
  const all = Object.assign(document.createElement('canvas'), { width: w, height: h });
  all.getContext('2d')!.putImageData(data, 0, 0);
  img = Object.assign(document.createElement('canvas'), { width: x1 - x0 + 1, height: y1 - y0 + 1 });
  img.getContext('2d')!.drawImage(all, -x0, -y0);
  figures.set(key, img);
  return img;
}
const soft = (u: number) => 1 - (1 - clamp(u, 0, 1)) ** 3;
const grain = (x: number, y: number) => ((Math.imul(x * 374761 + y * 668265, 1274126177) >>> 16) & 255) / 255;
/** One figure pixel is 2 screen pixels at 1080p, as in the game from far. A text pixel is 3. */
export function card(c: Pen, k: number, id: Exclude<CardId, 'D'>, who: Hero, sec: number, p: Anchor, talk: Box | null, edge: number) {
  if (sec < 0) return;
  const [W, H] = [c.canvas.width / k, c.canvas.height / k];
  const go = Math.min(soft(sec / 0.3), soft((SEC - sec) / 0.25)); // 0 = away, 1 = there
  const f = FACTS[who], sig = HEROES[who].ramps.sig, art = figure(who, id === 'C');
  const s = Math.max(1, Math.round((k * 2) / 3)) / k, [fw, fh] = [art.width * s, art.height * s];
  c.setTransform(k, 0, 0, k, 0, 0);
  c.imageSmoothingEnabled = false;
  if (id === 'A') {
    const [w, h] = [fw + 20 + Math.max(measure(f.name) * 2, measure(f.by), 46 + measure(f.job)), 62];
    const x = Math.round(10 - (w + 20) * (1 - go)), y = Math.round(H - edge / k - h - 8);
    c.fillStyle = INK; c.fillRect(x, y, w, h);
    c.fillStyle = sig[1]; c.fillRect(x + 1, y + 1, w - 2, h - 2);
    c.fillStyle = sig[2]; c.fillRect(x + 1, y + 1, fw + 6, h - 2);
    c.fillStyle = sig[3]; c.fillRect(x + 1, y + h - 4, w - 2, 3);
    c.drawImage(art, x + 4, y + h - 3 - fh, fw, fh); // the head is higher than the plate
    const tx = x + fw + 12;
    write(c, f.name, tx, y + 6, '#fff3d8', 2);
    write(c, f.by, tx, y + 24, '#ffd99a');
    write(c, 'Role', tx, y + 37, sig[4]); write(c, f.role, tx + 46, y + 37, '#fff3d8');
    write(c, 'Bar Job', tx, y + 48, sig[4]); write(c, f.job, tx + 46, y + 48, '#fff3d8');
  } else if (id === 'B') {
    const [w, h] = [Math.max(fw + 14, 92), fh + 66];
    const x = Math.round(p.x < c.canvas.width / 2 ? W - w - 26 : 26); // on the other side of the screen
    const rest = edge / k + 26, y = Math.round(rest - (h + rest + 10) * (1 - go));
    const swing = Math.sin(sec * 7) * 0.05 * Math.exp(-sec * 1.6);
    c.translate(x + w / 2, 0); c.rotate(swing); c.translate(-x - w / 2, 0);
    c.fillStyle = '#8a6a3c';
    for (const rx of [x + 12, x + w - 14]) for (let i = -2; i < y + 4; i += 4) c.fillRect(rx + ((i / 4) % 2 ? 1 : 0), i, 2, 4);
    c.drawImage(blob(`w${w}|${h}`, w, h, (i, j) => rounded(i, j, w, h, 4), '#6f4326', INK), x, y);
    c.fillStyle = '#5d371f'; for (let j = 14; j < h - 4; j += 13) c.fillRect(x + 2, y + j, w - 4, 1);
    c.fillStyle = sig[1]; c.fillRect(x + 5, y + 6, w - 10, fh + 4);
    c.fillStyle = sig[2]; c.fillRect(x + 5, y + 6 + fh - 8, w - 10, 12);
    c.drawImage(art, x + (w - fw) / 2, y + 7, fw, fh);
    const mid = (t: string, ty: number, color: string, z = 1) => write(c, t, Math.round(x + (w - measure(t) * z) / 2), ty, color, z);
    mid(f.name, y + fh + 14, '#fff3d8', 2);
    mid(f.by, y + fh + 31, '#ffd99a');
    mid(f.role, y + fh + 43, '#f0e4c4');
    mid(f.job, y + fh + 54, '#f0e4c4');
  } else {
    const [w, h] = [fw + 20 + Math.max(measure(f.name) * 2, measure(f.by)), Math.max(fh + 12, 66)];
    const hero = { half: ((p.feet - p.top) * 0.36) / k };
    const right = p.x / k + hero.half + w + 8 < W;
    const x = Math.round(right ? p.x / k + hero.half : p.x / k - hero.half - w);
    let y = (p.top * 0.35 + p.feet * 0.65) / k - h / 2;
    if (talk && talk.y / k + talk.h / k > y && talk.y / k < y + h) y = talk.y > p.top ? talk.y / k - h - 6 : (talk.y + talk.h) / k + 12;
    y = Math.round(clamp(y, edge / k + 4, H - edge / k - h - 4));
    // The stone is there first. Then the paint spreads from the side of the Hero.
    c.globalAlpha = go;
    c.drawImage(blob(`c${who}${w}|${h}`, w, h, (i, j) => rounded(i, j, w, h, 9) && !(Math.min(i, j, w - 1 - i, h - 1 - j) < 2 && grain(i >> 2, j >> 2) > 0.55), '#c9b08c', '#4c3a2a'), x, y);
    const paint = soft((sec - 0.1) / 0.55) * (w + 8);
    c.save(); c.beginPath(); c.rect(right ? x : x + w - paint, y - 4, paint, h + 8); c.clip();
    c.drawImage(art, x + 7, y + h - 6 - fh, fw, fh);
    const tx = Math.round(x + fw + 13);
    write(c, f.name, tx, y + 9, '#54180f', 2);
    write(c, f.by, tx, y + 27, '#7a2c16');
    write(c, f.role, tx, y + 41, '#54180f');
    write(c, f.job, tx, y + 52, '#54180f');
    c.restore();
    c.globalAlpha = 1;
  }
}
// ---------- Card D: the time stops ----------
interface Sticker { img: HTMLCanvasElement; x: number; y: number } // x, y = the feet, in pixels of the picture
const stickers = new Map<string, Sticker>();
const RIM = 3;
/** The Hero as a cut-out with a rim of paper */
export function sticker(key: string, d: Drawn): Sticker {
  let s = stickers.get(key);
  if (s) return s;
  const f = frameOf(d.items), { w, h, color } = draw(d.items, d.ramps, SPRITE_RES, f);
  const body = Object.assign(document.createElement('canvas'), { width: w, height: h });
  body.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(color), w, h), 0, 0);
  const img = Object.assign(document.createElement('canvas'), { width: w + 2 * RIM, height: h + 2 * RIM });
  const c = img.getContext('2d')!;
  for (let y = -RIM; y <= RIM; y++) for (let x = -RIM; x <= RIM; x++) if (x * x + y * y <= RIM * RIM + 1) c.drawImage(body, RIM + x, RIM + y);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = '#fff3d8';
  c.fillRect(0, 0, img.width, img.height);
  c.globalCompositeOperation = 'source-over';
  c.drawImage(body, RIM, RIM);
  stickers.set(key, (s = { img, x: RIM + (f.x0 / UNITS) * SPRITE_PIXELS, y: RIM + h - (f.y0 / UNITS) * SPRITE_PIXELS }));
  return s;
}
/** `feet` and `meter` are in pixels of the canvas */
export function freeze(c: Pen, k: number, who: Hero, sec: number, cut: Sticker, feet: [number, number], meter: number) {
  const [W, H] = [c.canvas.width / k, c.canvas.height / k];
  const f = FACTS[who], sig = HEROES[who].ramps.sig, side = SIDE[who];
  const out = clamp((sec - FREEZE) / LEAVE, 0, 1), there = Math.min(1, sec / 0.12) * (1 - out);
  c.setTransform(k, 0, 0, k, 0, 0);
  c.imageSmoothingEnabled = false;
  c.globalAlpha = 0.5 * there;
  c.fillStyle = sig[1];
  c.fillRect(0, 0, W, H);
  c.globalAlpha = 1;
  // A band in the color of the Hero, behind him and the name
  const grow = soft((sec - 0.1) / 0.16) * (1 - out), y0 = Math.round(H * 0.4), high = 66;
  c.fillStyle = INK; slab(c, W, y0 - 3, high + 6, grow, side);
  c.fillStyle = sig[2]; slab(c, W, y0, high, grow, side);
  if (!out) {
    const z = meter / SPRITE_PIXELS;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(cut.img, Math.round(feet[0] - cut.x * z), Math.round(feet[1] - cut.y * z), cut.img.width * z, cut.img.height * z);
    c.setTransform(k, 0, 0, k, 0, 0);
  }
  // Each line hits the picture on its own beat, and then all drift slowly
  const mid = W / 2 - side * W * 0.22, drift = -side * (sec - FREEZE / 2) * 5 - side * out * out * W;
  const hit = (from: number, text: string, y: number, size: number, color: string, strip = false) => {
    const u = (sec - from) / 0.1;
    if (u < 0) return;
    const big = 1 + 0.9 * (1 - Math.min(1, u)), w = (measure(text) - 1) * size;
    c.setTransform(k * big, 0, 0, k * big, Math.round((mid + drift) * k), Math.round((y + 3.5 * size) * k));
    const [x, top] = [Math.round(-w / 2), Math.round(-3.5 * size)]; // whole pixels, or the letters get seams
    if (strip) { c.fillStyle = INK; c.fillRect(x - 6, top - 5, w + 12, 7 * size + 10); }
    else write(c, text, x + 4, top + 4, INK, size);
    write(c, text, x, top, color, size);
  };
  hit(0.16, f.name.toUpperCase(), y0 + 9, 7, '#fff3d8');
  hit(0.5, f.by, y0 + high + 6, 3, '#ffd99a', true);
  hit(0.84, `${f.role}  /  ${f.job}`, y0 + high + 42, 2, '#fff3d8', true);
  c.setTransform(1, 0, 0, 1, 0, 0);
  const flash = 0.55 * (1 - sec / 0.14);
  if (flash > 0) { c.globalAlpha = flash; c.fillStyle = '#fff3d8'; c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.globalAlpha = 1; }
}
/** A band over the full width. It grows from the side of the name. */
function slab(c: Pen, W: number, y: number, h: number, grow: number, side: number) {
  if (grow <= 0) return;
  const w = (W + 60) * grow, x = side > 0 ? -30 : W + 30 - w;
  c.beginPath(); c.moveTo(x, y + 10); c.lineTo(x + w, y - 10); c.lineTo(x + w, y + h - 10); c.lineTo(x, y + h + 10); c.fill();
}
// Any shape, drawn once on the pixel grid with an outline of one pixel.
const blobs = new Map<string, HTMLCanvasElement>();
function blob(key: string, w: number, h: number, inside: (x: number, y: number) => boolean, fill: string, line: string): HTMLCanvasElement {
  let img = blobs.get(key);
  if (img) return img;
  img = document.createElement('canvas');
  [img.width, img.height] = [w, h];
  const c = img.getContext('2d')!;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      c.fillStyle = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => inside(x + a, y + b)) ? fill : line;
      c.fillRect(x, y, 1, 1);
    }
  if (blobs.size > 400) blobs.clear();
  blobs.set(key, img);
  return img;
}
