// PROTOTYPE - throwaway (JK-41). Writes a contact sheet as PNG: node prototypes/guests-look/sheet.ts <out.png> <zoom> <anim> <yaws> <name...>
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { SPRITE_RES } from '../../src/draw/index.ts';
import { CAST, motionOf, pictureAt } from './cast.ts';

const [out, zoomS, anim, yawS, ...names] = process.argv.slice(2);
const zoom = +zoomS, yaws = yawS.split(',').map(Number), who = names.length ? names : Object.keys(CAST).filter((k) => CAST[k].set === 'new');
const k = SPRITE_RES / 100, cw = Math.round(140 * k), chh = Math.round(150 * k);
const [W, H] = [cw * yaws.length * (yaws.length > 1 ? 1 : who.length), chh * (yaws.length > 1 ? who.length : 1)];
const img = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) img.set([104, 92, 78], i * 3);
who.forEach((n, r) => yaws.forEach((yaw, c) => {
  const p = pictureAt(n, motionOf(n, anim), yaw, +(process.env.T ?? 0));
  const [ox, oy] = yaws.length > 1 ? [c * cw, r * chh] : [r * cw, 0];
  const sx = Math.round(p.w / 2 - cw / 2), sy = p.h - chh;
  for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) {
    const j = ((y + sy) * p.w + x + sx) * 4;
    if (p.color[j + 3]) img.set(p.color.subarray(j, j + 3), ((y + oy) * W + x + ox) * 3);
  }
}));
const raw = Buffer.alloc((W * zoom * 3 + 1) * H * zoom);
for (let y = 0; y < H * zoom; y++) for (let x = 0; x < W * zoom; x++) {
  const j = (Math.floor(y / zoom) * W + Math.floor(x / zoom)) * 3;
  raw.set(img.subarray(j, j + 3), y * (W * zoom * 3 + 1) + 1 + x * 3);
}
const crcT = Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b: Buffer) => { let c = ~0 >>> 0; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (t: string, d: Buffer) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, d.length + 8)), d.length + 8); return b; };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W * zoom); ihdr.writeUInt32BE(H * zoom, 4); ihdr.set([8, 2], 8);
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
