// PROTOTYPE - throwaway (JK-20). Turns a pose into color + normal pixels, in three ways:
//   A "Re-drawn rig":  the rig moves the shapes, then every frame is drawn fresh on the pixel grid. 12 fps.
//   B "Smooth puppet": each body part is drawn once, then moved and rotated as an image. Full frame rate.
//   C "Key poses":     like A, but only the key poses exist. No in-between frames.
import { animFor, place, type AnimName } from './anims.ts';
import type { Hero, Weapon } from './heroes.ts';
import { HERO_FRAME, normals, raster, type Frame, type Placed, type View } from './rig.ts';

export type VariantKey = 'A' | 'B' | 'C';
export interface Pixels {
  key: string;
  w: number;
  h: number;
  color: Uint8Array; // rows bottom-up, as three.js wants them
  normal: Uint8Array;
}
export const FPS = 12;

export const flip = (d: Uint8ClampedArray, w: number, h: number) => {
  const o = new Uint8Array(d.length);
  for (let y = 0; y < h; y++) o.set(d.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4);
  return o;
};
const depth = (res: number) => 1.5 + res / 40; // more pixels = flatter steps, so scale the relief

const frames = new Map<string, Pixels>();
export const cachedFrames = () => frames.size;
export let lastMs = 0;

export function draw(v: VariantKey, hero: Hero, weapon: Weapon, view: View, name: AnimName, sec: number, res: number): Pixels {
  const anim = animFor(name, weapon.hold);
  const time = v === 'B' ? sec : Math.floor(sec * FPS) / FPS;
  const t = anim.loop ? (time / anim.dur) % 1 : Math.min(0.9999, time / anim.dur);
  if (v === 'B') return puppet(place(hero, weapon, view, anim, t, false), hero, `${hero.id}|${hero.build}|${weapon.id}|${view}|${res}`, res);
  const key = `${v}|${hero.id}|${hero.build}|${weapon.id}|${view}|${name}|${t.toFixed(3)}|${res}`;
  let p = frames.get(key);
  if (!p) {
    const t0 = performance.now();
    const r = raster(place(hero, weapon, view, anim, t, v === 'C'), hero.ramps, res);
    p = { key, w: r.w, h: r.h, color: flip(r.color, r.w, r.h), normal: flip(normals(r, depth(res)), r.w, r.h) };
    frames.set(key, p);
    lastMs = performance.now() - t0;
  }
  return p;
}

// ---------- Variant B: image parts with free rotation ----------

const PART: Frame = { x0: 70, y0: 70, w: 140, h: 140 };
const OVER = 3; // output pixels per sprite pixel, so that rotation looks smooth
type Img = { color: OffscreenCanvas; normal: OffscreenCanvas };
const parts = new Map<string, Img>();
const toCanvas = (d: Uint8ClampedArray, w: number, h: number) => {
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(d), w, h), 0, 0);
  return c;
};
function image(items: Placed[], hero: Hero, res: number, fr: Frame): Img {
  const r = raster(items, hero.ramps, res, fr);
  const n = normals(r, depth(res));
  for (let i = 3; i < n.length; i += 4) n[i] = r.color[i];
  return { color: toCanvas(r.color, r.w, r.h), normal: toCanvas(n, r.w, r.h) };
}

let work: [OffscreenCanvas, OffscreenCanvas] | undefined;
let tick = 0;
function puppet(all: Placed[], hero: Hero, id: string, res: number): Pixels {
  const k = res / 100;
  const w = Math.round(HERO_FRAME.w * k) * OVER;
  const h = Math.round(HERO_FRAME.h * k) * OVER;
  if (!work || work[0].width !== w) work = [new OffscreenCanvas(w, h), new OffscreenCanvas(w, h)];
  const ctx = work.map((c) => c.getContext('2d', { willReadFrequently: true })!);
  for (const c of ctx) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.imageSmoothingEnabled = false;
  }
  // Group shapes that sit on the same bone and layer: one group = one image.
  const items = all.filter((i) => i.shape.mat !== 'smear').map((it, i) => ({ it, i })).sort((a, b) => a.it.z - b.it.z || a.i - b.i);
  const groups: Placed[][] = [];
  for (const { it } of items) {
    const g = groups[groups.length - 1];
    if (g && g[0].bone === it.bone && g[0].z === it.z) g.push(it);
    else groups.push([it]);
  }
  groups.forEach((g, gi) => {
    const moving = g[0].live;
    const b = g[0].bone;
    let img: Img;
    if (moving) img = image(g, hero, res, HERO_FRAME); // bow string and arrow change shape
    else {
      const key = `${id}|${gi}|${groups.length}`;
      img = parts.get(key) ?? image(g.map((x) => ({ ...x, bone: { x: 0, y: 0, rot: 0 } })), hero, res, PART);
      parts.set(key, img);
    }
    ([img.color, img.normal] as const).forEach((src, n) => {
      const c = ctx[n];
      if (moving) c.setTransform(OVER, 0, 0, OVER, 0, 0);
      else {
        const s = k * OVER;
        c.setTransform(1, 0, 0, 1, (b.x + HERO_FRAME.x0) * s, h - (b.y + HERO_FRAME.y0) * s);
        c.rotate(b.rot);
        c.scale(OVER, OVER);
        c.translate(-PART.x0 * k, -(PART.h - PART.y0) * k);
      }
      c.drawImage(src, 0, 0);
    });
  });
  const [color, normal] = ctx.map((c) => flip(c.getImageData(0, 0, w, h).data as Uint8ClampedArray, w, h));
  return { key: 'B' + tick++, w, h, color, normal };
}
