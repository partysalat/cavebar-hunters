// PROTOTYPE - throwaway (JK-22). PNG sheet of all expressions and speech mouths, without a browser.
// node tools/facesheet.ts out.png <scale> <style A-D> <yaw> [expr|mouth]: one row per character, one column per expression
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { animFor } from '../src/anims.ts';
import { EXPRS, type FaceState, type Style } from '../src/faces.ts';
import { guests, NONE } from '../src/guests.ts';
import { heroes, WEAPONS } from '../src/heroes.ts';
import { FRAME8, placeTurned } from '../src/heroes8.ts';
import { raster } from '../src/rig.ts';

const [out, scaleS, style, yaw, what = 'expr'] = process.argv.slice(2);
const scale = +scaleS;
const HOLDS: Record<string, string> = { borr: 'club', ulf: 'bow', tikk: 'hammer', orm: 'staff' };
const looks: FaceState[] =
  what === 'expr' ? EXPRS.map((expr) => ({ expr, style: style as Style })) : [...(['closed', 'small', 'wide', 'round', 'open'] as const).map((mouth) => ({ expr: 'calm' as const, style: style as Style, mouth })), { expr: 'calm', style: style as Style, blink: true }];
const cast = [...heroes('strong'), ...guests()];
const [cw, ch, x0, y0] = [84, 80, 90, 32]; // the upper half of each character
const [W, H] = [looks.length * cw, cast.length * ch];
const img = new Uint8Array(W * H * 3).fill(110);
cast.forEach((h, row) =>
  looks.forEach((look, col) => {
    const w = WEAPONS.find((x) => x.id === HOLDS[h.id]) ?? NONE;
    const r = raster(placeTurned(h, w, +yaw, animFor('idle', w.hold), 0, 'cheat', look), h.ramps, 96, FRAME8);
    const top = h.id === 'child' ? y0 + 30 : y0;
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++) {
        const j = ((y + top) * r.w + x + x0) * 4;
        if (r.color[j + 3]) img.set(r.color.subarray(j, j + 3), ((row * ch + y) * W + col * cw + x) * 3);
      }
  }),
);
const raw = Buffer.alloc(H * scale * (W * scale * 3 + 1));
for (let y = 0; y < H * scale; y++)
  for (let x = 0; x < W * scale; x++) raw.set(img.subarray((Math.floor(y / scale) * W + Math.floor(x / scale)) * 3).subarray(0, 3), y * (W * scale * 3 + 1) + 1 + x * 3);
const chunk = (type: string, d: Buffer) => {
  const b = Buffer.alloc(12 + d.length);
  b.writeUInt32BE(d.length);
  b.write(type, 4, 'latin1');
  d.copy(b, 8);
  b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length);
  return b;
};
const hd = Buffer.alloc(13);
hd.writeUInt32BE(W * scale);
hd.writeUInt32BE(H * scale, 4);
hd[8] = 8;
hd[9] = 2;
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
