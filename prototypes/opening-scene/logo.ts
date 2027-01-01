// PROTOTYPE - throwaway (JK-40). A first draft of the logo: letters of bone on a slab of stone, with the club of the hunt and the ladle of the kitchen behind it.
import { draw, ell, frameOf, hash, rad, sh, WEAPONS, type Placed, type Ramps, type V } from '../../src/draw/index.ts';

type Line = { pts: V[]; round?: true };
const S = (...pts: V[]): Line => ({ pts }), O = (...pts: V[]): Line => ({ pts, round: true });
// Each letter in a box of 1 x 1, y goes up
const LETTERS: Record<string, Line[]> = {
  A: [S([0, 0], [0.5, 1], [1, 0]), S([0.22, 0.34], [0.78, 0.34])],
  B: [O([0, 1], [0.55, 1], [0.85, 0.78], [0.55, 0.54], [0, 0.54]), O([0, 0.54], [0.6, 0.54], [1, 0.27], [0.6, 0], [0, 0]), S([0, 0], [0, 1])],
  C: [O([0.95, 0.8], [0.55, 1], [0.1, 0.8], [0, 0.5], [0.1, 0.2], [0.55, 0], [0.95, 0.2])],
  E: [S([0.85, 1], [0, 1], [0, 0], [0.85, 0]), S([0, 0.5], [0.68, 0.5])],
  H: [S([0, 0], [0, 1]), S([1, 0], [1, 1]), S([0, 0.5], [1, 0.5])],
  N: [S([0, 0], [0, 1], [1, 0], [1, 1])],
  R: [O([0, 1], [0.6, 1], [0.95, 0.76], [0.6, 0.5], [0, 0.5]), S([0.4, 0.5], [1, 0]), S([0, 0], [0, 1])],
  S: [O([0.95, 0.84], [0.5, 1], [0.08, 0.8], [0.25, 0.56], [0.75, 0.44], [0.94, 0.2], [0.5, 0], [0.03, 0.16])],
  T: [S([0, 1], [1, 1]), S([0.5, 1], [0.5, 0])],
  U: [O([0, 1], [0, 0.35], [0.18, 0.06], [0.5, 0], [0.82, 0.06], [1, 0.35], [1, 1])],
  V: [S([0, 1], [0.5, 0], [1, 1])],
};
const RAMPS: Ramps = {
  ink: ['#1c100c'],
  bone: ['#7a5a38', '#b89468', '#e6cfa0', '#f8ecc8', '#fffaec'],
  ember: ['#8a2c10', '#c2481a', '#ee7a22', '#ffae3c', '#ffe08a'],
  rock: ['#2a1c18', '#4a342a', '#64483a', '#7c5c4a', '#967462'],
  wood: ['#3a2010', '#5c3418', '#7e4c24', '#a06a36', '#c08a50'],
  white: ['#7a5a38', '#b89468', '#e6cfa0', '#f8ecc8', '#fffaec'],
};
function word(text: string, x0: number, y0: number, w: number, h: number, gap: number, r: number, mat: string): Placed[] {
  const all = (w + gap) * text.length - gap;
  return [...text].flatMap((ch, i) => {
    // By hand: each letter a bit turned, and not exactly on the line
    const bone = { x: x0 - all / 2 + i * (w + gap) + w / 2, y: y0 + (hash(i, text.length) - 0.5) * h * 0.1, rot: rad((hash(i, 5) - 0.5) * 9) };
    return LETTERS[ch].flatMap(({ pts, round }, j): Placed[] => {
      const line = pts.map(([x, y]): V => [(x - 0.5) * w, y * h]), o = { hard: !round };
      return [{ shape: sh('ink', line, { ...o, r: r * 1.5, tone: 0 }), bone, z: 5 }, { shape: sh(mat, line, { ...o, r, line: false }), bone, z: 6 + j * 0.01 }];
    });
  });
}
let made: HTMLCanvasElement | undefined;
function picture() {
  if (made) return made;
  const edge: V[] = Array.from({ length: 30 }, (_, i) => { // a rough slab
    const a = (i / 30) * 2 * Math.PI, far = (v: number) => Math.sign(v) * Math.abs(v) ** 0.42, k = 0.95 + hash(i, 9) * 0.09;
    return [far(Math.cos(a)) * 140 * k, 39 + far(Math.sin(a)) * 43 * k];
  });
  const flat = { x: 0, y: 0, rot: 0 };
  const tool = (shapes: typeof WEAPONS.club.shapes, x: number, y: number, turn: number, big: number): Placed[] =>
    shapes.map((s, i) => ({ shape: { ...s, mat: RAMPS[s.mat] ? s.mat : 'wood', pts: s.pts.map(([a, b]): V => [a * big, b * big]), r: typeof s.r === 'number' ? s.r * big : s.r && [s.r[0] * big, s.r[1] * big] }, bone: { x, y, rot: rad(turn) }, z: 1 + i * 0.01 }));
  const items: Placed[] = [
    ...tool(WEAPONS.club.shapes, 78, 32, 58, 2.4),
    { shape: sh('wood', [[-96, -3], [-158, -22]], { r: 5, hard: true }), bone: flat, z: 1 }, // the handle of the club
    { shape: sh('wood', [[158, -22], [-150, 78]], { r: 4.6, hard: true }), bone: flat, z: 1.1 }, // the ladle, with a hollow bowl
    { shape: sh('wood', ell(-160, 82, 21, 18), { bevel: 7 }), bone: flat, z: 1.2 },
    { shape: sh('wood', ell(-161, 85, 14, 10), { tone: 0 }), bone: flat, z: 1.3 },
    { shape: sh('ember', ell(-161, 82, 11, 6), { bevel: 4 }), bone: flat, z: 1.4 },
    { shape: sh('rock', edge, { hard: true, bevel: 9, tex: 'grain' }), bone: flat, z: 3 },
    ...word('CAVEBAR', 0, 36, 25, 33, 11, 4.3, 'bone'),
    ...word('HUNTERS', 0, 7, 16, 18, 10, 2.9, 'ember'),
  ];
  const { w, h, color } = draw(items, RAMPS, 150, frameOf(items));
  const c = (made = Object.assign(document.createElement('canvas'), { width: w, height: h }));
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(color), w, h), 0, 0);
  return c;
}
/** `u` = 0..1 of the flight. It hits the picture, waits, and then the camera flies through it. */
export const [LOGO_IN, LOGO_OUT, LOGO_END] = [0.1, 0.66, 0.8];
export function logo(c: CanvasRenderingContext2D, u: number) {
  const img = picture(), { width: W, height: H } = c.canvas;
  if (u < LOGO_IN || u > LOGO_END) return;
  const hit = Math.min(1, (u - LOGO_IN) / 0.02), out = Math.max(0, (u - LOGO_OUT) / (LOGO_END - LOGO_OUT));
  const s = Math.max(1, Math.round((W * 0.46) / img.width)) * (1 + 0.8 * (1 - hit) ** 2) * (1 + 5 * out ** 2.2);
  const shake = Math.max(0, 1 - (u - LOGO_IN - 0.02) / 0.03) * (hit === 1 ? 1 : 0) * H * 0.006;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.imageSmoothingEnabled = false;
  c.globalAlpha = hit * Math.max(0, 1 - out * 1.25);
  const [w, h] = [img.width * s, img.height * s];
  c.drawImage(img, Math.round(W / 2 - w / 2), Math.round(H * 0.28 - h / 2 + Math.sin(u * 900) * shake), Math.round(w), Math.round(h));
  c.globalAlpha = 1;
}
