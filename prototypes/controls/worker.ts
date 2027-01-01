// PROTOTYPE - throwaway (JK-35). Draws pictures away from the main thread, so an attack does not stop the game.
import { draw, frameOf, SPRITE_RES, UNITS, type Drawn } from '../../src/draw/index.ts';

const flip = (d: Uint8ClampedArray, w: number, h: number) => {
  const out = new Uint8Array(d.length);
  for (let y = 0; y < h; y++) out.set(d.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4);
  return out;
};
export interface Done { key: string; color: Uint8Array; normal: Uint8Array; pw: number; ph: number; x: number; y: number; w: number; h: number }
onmessage = ({ data: { key, items, ramps } }: MessageEvent<Drawn & { key: string }>) => {
  const f = frameOf(items), { w, h, color, normal } = draw(items, ramps, SPRITE_RES, f);
  postMessage({ key, color: flip(color, w, h), normal: flip(normal, w, h), pw: w, ph: h, x: -f.x0 / UNITS, y: -f.y0 / UNITS, w: f.w / UNITS, h: f.h / UNITS } satisfies Done);
};
