// PROTOTYPE - throwaway (JK-25). PNG sheet of an attack, one drawing after the other, without a browser.
// node tools/motionsheet.ts out.png <scale> <cols> <club|bow|staff|ram|tail|bite|nip> <now|A|B|C> <yaw> [json with changes to the feel] [leap | shove | tumble = the target, cinema = the attack as a scene, far = the scene of a natural 20, miss = the attacker after a miss]
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { drawMotion, type MotionJob } from '../src/motiondraw.ts';
import { FEEL, type Version } from '../src/motion.ts';

const [out, scaleS, colsS, subject, version, yaw, more = '{}', what] = process.argv.slice(2);
const [scale, cols] = [+scaleS, +colsS];
const job = { subject, feel: version === 'now' ? null : { ...FEEL[version as Version], hits: true, ...JSON.parse(more) }, yaw: +yaw, res: 96, ...(what === 'cinema' ? { cinema: true } : what === 'far' ? { cinema: true, far: true } : what === 'miss' ? { cinema: true, miss: true } : what && { react: what }) } as Omit<MotionJob, 'i'>;
const n = drawMotion({ ...job, i: 0 }).count;
const from = +(process.env.FROM ?? 0); // first drawing
const cells = Array.from({ length: n - from }, (_, i) => drawMotion({ ...job, i: i + from }));
const [cw, ch] = [Math.max(...cells.map((c) => c.w)), Math.round(Math.max(...cells.map((c) => c.frame.y0)) * 0.96) + Math.max(...cells.map((c) => c.h - Math.round(c.frame.y0 * 0.96)))];
const [W, H] = [cw * cols, ch * Math.ceil(cells.length / cols)];
const img = new Uint8Array(W * H * 3).fill(110);
cells.forEach((c, i) => {
  const [x0, y0] = [(i % cols) * cw, Math.floor(i / cols) * ch];
  // Pictures of different sizes: the origin of each is in the same place
  const [dx, dy] = [(cw - c.w) >> 1, ch - c.h - Math.round((Math.max(...cells.map((o) => o.frame.y0)) - c.frame.y0) * 0.96)];
  for (let y = 0; y < ch; y++)
    for (let x = 0; x < cw; x++) {
      const inside = x >= dx && x < dx + c.w && y >= dy && y < dy + c.h;
      const j = ((y - dy) * c.w + x - dx) * 4;
      if (inside && c.color[j + 3]) img.set(c.color.subarray(j, j + 3), ((y0 + y) * W + x0 + x) * 3);
      else if (x === 0 || y === 0) img.set([90, 90, 90], ((y0 + y) * W + x0 + x) * 3);
    }
});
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
console.log(`${n} drawings, ${cw}x${ch}`);
