// Effects: a second picture in front of a character, with the same origin. So the animation has no effects in it.
import { ROOT, type Placed, type Ramp, type Ramps, type Shape, type V } from '../shapes.ts';

export const FX_RAMPS: Ramps = {
  dust: ['#3c2c1e', '#54402c', '#6e563c', '#8a6f50', '#a58a68'],
  spark: ['#d8541c', '#ff9a30', '#ffd860', '#fff6c8', '#ffffff'],
};
export const GHOST: Ramp = ['#0b4a48', '#1f9c8c', '#52e0b8', '#b6ffe2', '#ffffff'];
export const SHOT_RAMPS: Ramps = { ghost: GHOST, dark: ['#04201f', '#04201f', '#04201f', '#04201f', '#04201f'], wood: ['#2a1a0e', '#4a3018', '#7a5430', '#a07a48', '#c8a468'], steel: ['#2a3038', '#5a6470', '#8a96a4', '#c0ccd8', '#ffffff'], white: ['#8a8078', '#d8d0c8', '#ffffff', '#ffffff', '#ffffff'] };
export const FX_DRAWINGS = 6;
export interface FxSpot {
  hit: V; // in the picture of the attacker
  feet: V[];
}
const poly = (mat: string, pts: V[], tone: number, o: Partial<Shape> = {}): Shape => ({ mat, pts, tone, ...o });
const circle = (x: number, y: number, r: number): V[] => Array.from({ length: 9 }, (_, i) => [x + r * Math.cos((i * 2 * Math.PI) / 9), y + r * Math.sin((i * 2 * Math.PI) / 9)]);
const rnd = (i: number, s: number) => Math.abs(Math.sin(i * 12.9 + s * 78.2) * 43758.5) % 1;
/** Drawing `k` of an effect. `size`: 0.6 = small, 1 = big. Multiply it by the size of the attacker. */
export function fxItems(kind: 'stomp' | 'hit', k: number, size: number, spot: FxSpot, flatHit: boolean): Placed[] {
  const out: Placed[] = [];
  const add = (z: number, shape: Shape) => out.push({ shape, bone: ROOT, z });
  // Dust: on both sides of the feet, puffs run outward, grow, rise, and then break up.
  const [left, right] = [Math.min(...spot.feet.map((f) => f[0])), Math.max(...spot.feet.map((f) => f[0]))];
  const low = Math.min(...spot.feet.map((f) => f[1]));
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const n = i + (side + 1) * 5;
      const x = (side < 0 ? left : right) + side * size * (6 + i * 4.5 * (1 - 0.6 ** (k + 1)) + 5 * rnd(n, 1));
      const r = size * (5.4 - i * 0.7 + 1.6 * rnd(n, 4)) * [0.8, 1.15, 1.15, 0.9, 0.6, 0.3][k];
      const y = low + r * 0.5 + size * k * (0.4 + rnd(n, 9) * 1.5);
      add(1 + rnd(n, 6) * 0.1, { mat: 'dust', pts: circle(x, y, r), bevel: r * 1.2, line: false });
    }
  if (kind === 'hit' && k < 5) {
    const [x, y] = spot.hit;
    const star = (r: number, inner: number, n: number, turn: number): V[] => Array.from({ length: n * 2 }, (_, i): V => {
      const a = turn + (i * Math.PI) / n;
      const l = i % 2 ? inner : r * (0.72 + 0.28 * rnd(i, 2) + (i % 4 ? 0 : 0.2));
      return [x + Math.cos(a) * l, y + Math.sin(a) * l * (flatHit ? 0.75 : 1)];
    });
    if (k < 2) {
      add(5, poly('spark', star([13, 19][k] * size, [6, 6][k] * size, 8, 0.2), 1, { hard: true }));
      add(6, poly('spark', star([10, 14][k] * size, [4.6, 3.6][k] * size, 8, 0.2), k ? 2 : 4, { hard: true }));
    }
    // Splinters
    for (let i = 0; i < 9 && k; i++) {
      const a = (i / 9) * 2 * Math.PI + rnd(i, 3) * 0.5;
      const [l0, len] = [size * (10 + k * 7 + rnd(i, 5) * 5), size * [0, 9, 7, 4, 2][k]];
      add(7, poly('spark', [[x + Math.cos(a) * l0, y + Math.sin(a) * l0], [x + Math.cos(a) * (l0 + len), y + Math.sin(a) * (l0 + len)]], [4, 3, 2, 1, 1][k], { r: [size * 1.5, size * 0.5] }));
    }
  }
  return out;
}

/** The light of the spirit around the point `c`. `size` 0..1, `k` = which of the drawings. */
export function glowItems(c: V, size: number, k: number): Placed[] {
  if (size < 0.05) return [];
  const flame = (r: number, tone: number, z: number, n: number): Placed => ({
    // Tongues go up, like a fire
    shape: { mat: 'ghost', tone, line: false, pts: Array.from({ length: n * 2 }, (_, i): V => {
      const a = (i * Math.PI) / n + k * 0.7;
      const up = Math.max(0, Math.sin(a));
      const l = r * (i % 2 ? 0.72 : 1 + up * 0.9 * rnd(i, k + 1));
      return [c[0] + Math.cos(a) * l, c[1] + Math.sin(a) * l];
    }) },
    bone: ROOT,
    z,
  });
  const sparks = Array.from({ length: 5 }, (_, i): Placed => ({ shape: { mat: 'ghost', tone: 3, line: false, pts: circle(c[0] + (rnd(i, k) - 0.5) * 60 * size, c[1] + (rnd(i, k + 5) - 0.2) * 56 * size, 1.6) }, bone: ROOT, z: 30 }));
  return [flame(24 * size, 1, 0.1, 8), flame(18 * size, 2, 0.2, 7), ...sparks];
}
/** The shot in the air: at the height `up`, and `a` = where it flies on the screen, in radians. */
export function shotItems(kind: 'bow' | 'staff', k: number, up: number, a: number): Placed[] {
  const bone = { x: 0, y: up, rot: Math.PI / 2 - a }; // y of the shapes = forward
  const add = (z: number, shape: Shape): Placed => ({ shape, bone, z });
  if (kind === 'bow')
    return [
      add(1, { mat: 'white', pts: [[0, -110 - 14 * (k % 2)], [1.6, -30], [-1.6, -30]], hard: true, line: false, tone: 1 }),
      add(3, { mat: 'wood', pts: [[0, -34], [0, 28]], r: 1.2, tone: 3 }),
      add(4, { mat: 'steel', pts: [[-3.6, 26], [0, 37], [3.6, 26]], hard: true, bevel: 2 }),
      add(4, { mat: 'white', pts: [[0, -34], [0, -24]], r: [3, 1.4] }),
    ];
  const wave = (y: number, w: number): V => [Math.sin(y * 0.09 + k * 2.1) * (-y * 0.09), y + w];
  const tail = (w: number, long: number): V[] => [[-w, 0], ...[-24, -44].map((y): V => [wave(y, 0)[0] - w * (1 + y / long), y]), wave(-long, 0), ...[-44, -24].map((y): V => [wave(y, 0)[0] + w * (1 + y / long), y]), [w, 0], [w * 0.7, w * 0.8], [0, w * 1.15], [-w * 0.7, w * 0.8]];
  // The skull stands upright, and looks at the target
  const [cx, cy, side] = [0, up, Math.cos(a) < -0.3 ? -1 : Math.cos(a) > 0.3 ? 1 : 0];
  const face = (z: number, shape: Shape): Placed => ({ shape, bone: { x: cx, y: cy, rot: 0 }, z });
  return [
    add(1, { mat: 'ghost', pts: tail(17, 86), tone: 1, line: false }),
    add(2, { mat: 'ghost', pts: tail(12, 62), tone: 2, line: false }),
    face(3, { mat: 'ghost', pts: circle(0, 2, 11), tone: 4, line: false }),
    face(3, { mat: 'ghost', pts: [[-6, -4], [6, -4], [5, -12 - (k % 2) * 3], [-5, -12 - (k % 2) * 3]], tone: 3, line: false }), // the jaw claps
    ...[-4.4, 4.4].map((x) => face(4, { mat: 'dark', pts: circle(x + side * 3, 2, 3), tone: 0, line: false })),
    face(4, { mat: 'dark', pts: [[-4, -6.4], [4, -6.4]], r: 0.8, tone: 0 }),
  ];
}
