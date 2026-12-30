// PROTOTYPE - throwaway. PNG contact sheet: node tools/dinosheet.ts out.png <scale> <cols> <look> <boss> <spec...>
// spec = dino:anim:t:yaw   (dino "hero" = Borr with a club)
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dinos, type Look } from '../src/dinos.ts';
import { dinoFrame, drawDino, type DinoAnim } from '../src/dinoanims.ts';
import { dinoFrame2, drawDino2 } from '../src/dinos2d.ts';
import { heroes3d } from '../src/heroes3d.ts';
import { FRAME8, placeTurned, type Face } from '../src/heroes8.ts';
import { heroes, WEAPONS } from '../src/heroes.ts';
import { guests, NONE } from '../src/guests.ts';
import { animFor, place } from '../src/anims.ts';
import { HERO_FRAME, raster, type Raster } from '../src/rig.ts';

const [out, scaleS, colsS, look, boss, ...specs] = process.argv.slice(2);
const [scale, cols] = [+scaleS, +colsS];
const all = [...dinos(look as Look, +boss), ...heroes3d(Object.fromEntries((process.env.W ?? '').split(',').map((x) => x.split('='))))];
// CROP=48 keeps only 48 pixels on each side of a 2D Hero.
const crop = (r: Raster): Raster => {
  const half = +(process.env.CROP ?? 0);
  if (!half) return r;
  const [x0, w] = [Math.round(FRAME8.x0 * 0.96) - half, half * 2];
  const color = new Uint8ClampedArray(w * r.h * 4);
  for (let y = 0; y < r.h; y++) color.set(r.color.subarray((y * r.w + x0) * 4, (y * r.w + x0 + w) * 4), y * w * 4);
  return { ...r, w, color };
};
const cells = specs.map((s): { r: Raster; ground: number } => {
  const [id, a, t, yaw] = s.split(':');
  if (id === 'hero') return { r: raster(place(heroes('strong')[0], WEAPONS[0], +yaw === 270 ? 'back' : 'front', animFor(a as DinoAnim, WEAPONS[0].hold), +t, false), heroes('strong')[0].ramps, 96), ground: HERO_FRAME.y0 };
  if (id.startsWith('8')) {
    // 8borr-club:walk:0.25:45 = a 2D Hero that turns in 3D
    const [h, w] = id.slice(1).split('-');
    const [hero, weapon] = [[...heroes('strong'), ...guests()].find((x) => x.id === h)!, WEAPONS.find((x) => x.id === w) ?? NONE];
    return { r: crop(raster(placeTurned(hero, weapon, +yaw, animFor(a as DinoAnim, weapon.hold), +t, (process.env.FACE as Face) ?? 'cheat'), hero.ramps, 96, FRAME8)), ground: FRAME8.y0 };
  }
  const d = all.find((x) => x.id === id)!;
  const flat = !!process.env.FLAT;
  const turned = process.env.FLAT === '8';
  const fr = flat ? dinoFrame2(d, turned) : dinoFrame(d);
  const t0 = performance.now();
  const r = flat ? drawDino2(d, fr, a as DinoAnim, +t, +yaw, 96, turned) : drawDino(d, fr, a as DinoAnim, +t, +yaw, 96);
  console.log(s, `${r.w}x${r.h}`, (performance.now() - t0).toFixed(0) + ' ms');
  return { r, ground: fr.y0 };
});
const rows = Array.from({ length: Math.ceil(cells.length / cols) }, (_, i) => cells.slice(i * cols, (i + 1) * cols));
const rowH = rows.map((r) => Math.max(...r.map((c) => c.r.h)));
const W = Math.max(...rows.map((r) => r.reduce((s, c) => s + c.r.w, 0)));
const H = rowH.reduce((a, b) => a + b, 0);
const img = new Uint8Array(W * H * 3).fill(110);
let y0 = 0;
rows.forEach((row, i) => {
  const base = Math.max(...row.map((c) => Math.round(c.ground * 0.96)));
  let x0 = 0;
  for (const c of row) {
    const dy = Math.min(rowH[i] - c.r.h, rowH[i] - c.r.h - (base - Math.round(c.ground * 0.96)));
    for (let y = 0; y < c.r.h; y++)
      for (let x = 0; x < c.r.w; x++) {
        const j = (y * c.r.w + x) * 4;
        const yy = y0 + dy + y;
        if (c.r.color[j + 3] && yy >= 0) img.set(c.r.color.subarray(j, j + 3), (yy * W + x0 + x) * 3);
      }
    x0 += c.r.w;
  }
  y0 += rowH[i];
});
const raw = Buffer.alloc(H * scale * (W * scale * 3 + 1));
for (let y = 0; y < H * scale; y++)
  for (let x = 0; x < W * scale; x++) {
    const j = (Math.floor(y / scale) * W + Math.floor(x / scale)) * 3;
    raw.set(img.subarray(j, j + 3), y * (W * scale * 3 + 1) + 1 + x * 3);
  }
const crcT = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const chunk = (type: string, d: Buffer) => {
  const b = Buffer.alloc(12 + d.length);
  b.writeUInt32BE(d.length);
  b.write(type, 4, 'latin1');
  d.copy(b, 8);
  let c = 0xffffffff;
  for (const x of b.subarray(4, 8 + d.length)) c = (crcT[(c ^ x) & 255] ^ (c >>> 8)) >>> 0;
  b.writeUInt32BE(~c >>> 0, 8 + d.length);
  return b;
};
const hd = Buffer.alloc(13);
hd.writeUInt32BE(W * scale);
hd.writeUInt32BE(H * scale, 4);
hd[8] = 8;
hd[9] = 2;
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
