// PROTOTYPE - throwaway. Writes a PNG contact sheet: node tools/sheet.ts out.png <res> <scale> <spec...>
// spec = hero:weapon:view:anim:t[:build]
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { heroes, WEAPONS, type BuildKey } from '../src/heroes.ts';
import { animFor, place, type AnimName } from '../src/anims.ts';
import { raster, type View } from '../src/rig.ts';

const [out, resS, scaleS, colsS, ...specs] = process.argv.slice(2);
const res = +resS;
const scale = +scaleS;
const cols = +colsS;
const frames = specs.map((s) => {
  const [h, w, v, a, t, b = 'strong'] = s.split(':');
  const hero = heroes(b as BuildKey).find((x) => x.id === h)!;
  const weapon = WEAPONS.find((x) => x.id === w)!;
  const t0 = performance.now();
  const r = raster(place(hero, weapon, v as View, animFor(a as AnimName, weapon.hold), +t, false), hero.ramps, res);
  return { r, ms: performance.now() - t0 };
});
console.log('ms per frame', frames.map((f) => f.ms.toFixed(0)).join(' '));
const { w, h } = frames[0].r;
const W = w * scale * cols;
const H = h * scale * Math.ceil(frames.length / cols);
const raw = Buffer.alloc(H * (W * 3 + 1));
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const f = frames[Math.floor(y / (h * scale)) * cols + Math.floor(x / (w * scale))];
    const j = (Math.floor((y % (h * scale)) / scale) * w + Math.floor((x % (w * scale)) / scale)) * 4;
    const c = f && f.r.color[j + 3] ? f.r.color.subarray(j, j + 3) : [122, 132, 122];
    raw.set(c, y * (W * 3 + 1) + 1 + x * 3);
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
hd.writeUInt32BE(W);
hd.writeUInt32BE(H, 4);
hd[8] = 8;
hd[9] = 2;
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
