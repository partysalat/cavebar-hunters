// PROTOTYPE - throwaway (JK-21). Draws Dino frames away from the main thread, so the first attack does not stutter.
import { dinos, type Look } from './dinos.ts';
import { dinoFrame, dinoNormals, drawDino, type DinoAnim } from './dinoanims.ts';
import { HERO_IDS, heroes3d } from './heroes3d.ts';
import { dinoFrame2, drawDino2 } from './dinos2d.ts';
import type { Frame } from './rig.ts';
import { drawMotion, motionNormals, type MotionJob } from './motiondraw.ts';

export interface Job {
  key: string;
  is2d: boolean;
  turned: boolean; // 2D drawings in 8 real directions
  look: Look;
  boss: number;
  id: string;
  weapon: string; // Heroes only
  name: DinoAnim;
  t: number;
  yaw: number;
  res: number;
  motion?: MotionJob; // JK-25: draw this, and ignore the rest
}
const flip = (d: Uint8ClampedArray, w: number, h: number) => {
  const o = new Uint8Array(d.length);
  for (let y = 0; y < h; y++) o.set(d.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4);
  return o;
};
const sizes = new Map<string, Frame>();
onmessage = (e: MessageEvent<Job>) => {
  const j = e.data;
  const t0 = performance.now();
  if (j.motion) {
    const r = drawMotion(j.motion);
    const p = { key: j.key, frame: r.frame, w: r.w, h: r.h, color: flip(r.color, r.w, r.h), normal: flip(motionNormals(r, j.motion), r.w, r.h), ms: performance.now() - t0 };
    return (postMessage as (m: unknown, t: Transferable[]) => void)(p, [p.color.buffer, p.normal.buffer]);
  }
  const d = (HERO_IDS.includes(j.id) ? heroes3d({ [j.id]: j.weapon }) : dinos(j.look, j.boss)).find((x) => x.id === j.id)!;
  const size = `${j.is2d}|${j.turned}|${j.id}|${j.weapon}|${j.look}|${j.boss}`;
  if (!sizes.has(size)) sizes.set(size, j.is2d ? dinoFrame2(d, j.turned) : dinoFrame(d));
  const r = j.is2d ? drawDino2(d, sizes.get(size)!, j.name, j.t, j.yaw, j.res, j.turned) : drawDino(d, sizes.get(size)!, j.name, j.t, j.yaw, j.res);
  const p = { key: j.key, frame: sizes.get(size)!, w: r.w, h: r.h, color: flip(r.color, r.w, r.h), normal: flip(dinoNormals(r, j.res), r.w, r.h), ms: performance.now() - t0 };
  (postMessage as (m: unknown, t: Transferable[]) => void)(p, [p.color.buffer, p.normal.buffer]);
};
