// PROTOTYPE - throwaway (JK-21). Dino animations as short lists of key poses, one set per skeleton, not per Dino.
import type { Attack, Body, Dino } from './dinos.ts';
import { ARROW } from './heroes3d.ts';
import { extent, pt, raster3, solve3, type Camera3, type Part3, type Pose } from './dinorig.ts';
import { normals, type Frame, type Raster } from './rig.ts';

export type DinoAnim = 'idle' | 'walk' | 'attack';
type Key = Pose & { t: number; fast?: number };
export interface Anim3 {
  dur: number;
  loop: boolean;
  keys: Key[];
  warn?: number; // the warning starts
  strike?: number; // the hit lands: the moment to Dodge
}

const idle: Record<Body, Anim3> = {
  two: {
    dur: 2,
    loop: true,
    keys: [
      { t: 0, 'tail1.w': -6, 'tail2.w': -8, 'tail3.w': -8 },
      { t: 0.5, 'hips.y': -1.4, 'neck.p': -4, 'head.p': 3, 'jaw.p': -5, 'belly.s': 0.05, 'tail1.w': 6, 'tail2.w': 8, 'tail3.w': 8 },
      { t: 1, 'tail1.w': -6, 'tail2.w': -8, 'tail3.w': -8 },
    ],
  },
  four: {
    dur: 2,
    loop: true,
    keys: [
      { t: 0, 'tail1.w': -8, 'tail2.w': -8, 'tail3.w': -6 },
      { t: 0.5, 'hips.y': -1.4, 'neck.p': -9, 'head.p': 5, 'jaw.p': -7, 'tail1.w': 8, 'tail2.w': 8, 'tail3.w': 6 },
      { t: 1, 'tail1.w': -8, 'tail2.w': -8, 'tail3.w': -6 },
    ],
  },
  hero: {
    dur: 1.8,
    loop: true,
    keys: [{ t: 0 }, { t: 0.5, 'hips.y': -1.6, 'chest.p': -2, 'head.p': 1.5, 'cape.p': -2 }, { t: 1 }],
  },
};

const step = (a: string, b: string, k: number): Pose[] => [
  { [a + '.x']: 11 * k, [b + '.x']: -11 * k },
  { [a + '.x']: 0, [b + '.x']: 1, [b + '.y']: 8 * k },
  { [a + '.x']: -11 * k, [b + '.x']: 11 * k },
  { [a + '.x']: 1, [b + '.x']: 0, [a + '.y']: 8 * k },
  { [a + '.x']: 11 * k, [b + '.x']: -11 * k },
];
const walk: Record<Body, Anim3> = {
  two: {
    dur: 0.8,
    loop: true,
    keys: step('L', 'R', 1).map((p, i) => ({ ...p, t: i / 4, 'hips.y': i % 2 ? 1.5 : -2.5, 'hips.q': [4, 0, -4, 0, 4][i], 'neck.p': i % 2 ? 5 : -5, 'head.p': i % 2 ? -5 : 4, 'tail1.w': [9, 0, -9, 0, 9][i], 'tail2.w': [4, 9, -4, -9, 4][i], 'tail3.w': [-4, 9, 4, -9, -4][i], 'belly.s': i % 2 ? 0 : 0.05 })),
  },
  four: {
    dur: 1,
    loop: true,
    keys: step('BL', 'BR', 0.8).map((p, i) => ({ ...p, ...step('FR', 'FL', 0.8)[i], t: i / 4, 'hips.y': i % 2 ? 1 : -1.5, 'hips.q': [3, 0, -3, 0, 3][i], 'neck.p': i % 2 ? 3 : -5, 'head.w': [-5, 0, 5, 0, -5][i], 'tail1.w': [8, 0, -8, 0, 8][i], 'tail2.w': [4, 8, -4, -8, 4][i] })),
  },
  hero: {
    dur: 0.72,
    loop: true,
    // The arms swing from their rest place: "+" adds to the rest value.
    keys: step('L', 'R', 1.15).map((p, i) => ({ ...p, t: i / 4, 'hips.y': i % 2 ? 1.8 : -2, 'chest.p': -5, 'chest.w': [-9, 0, 9, 0, -9][i], 'head.w': [6, 0, -6, 0, 6][i], 'cape.p': i % 2 ? -12 : -7, '+M.x': [7, 0, -7, 0, 7][i], '+O.x': [-7, 0, 7, 0, -7][i] })),
  },
};

// Every big attack has the same three beats: pull back, hold, strike. The hold is the warning.
const attack: Record<Attack, Anim3> = {
  // Heroes: one attack per hold, shared by all four.
  one: {
    dur: 0.95,
    loop: false,
    keys: [
      { t: 0 },
      { t: 0.32, 'hips.x': -4, 'chest.w': 34, 'chest.p': 6, 'head.w': -26, 'M.x': -10, 'M.y': 15, 'M.z': 8, 'M.p': 52, 'O.x': 14, 'O.y': -8, 'O.z': 2, 'R.x': -6, 'cape.p': 4 },
      { t: 0.44, fast: 1, 'hips.x': 7, 'hips.y': -3, 'chest.w': -32, 'chest.p': -14, 'head.w': 22, 'M.x': 26, 'M.y': 0, 'M.z': -8, 'M.p': -78, 'O.x': -8, 'O.y': -14, 'O.z': 10, 'L.x': 9, 'R.x': -7, 'cape.p': -20 },
      { t: 0.68, 'hips.x': 7, 'hips.y': -4, 'chest.w': -36, 'chest.p': -16, 'head.w': 24, 'M.x': 20, 'M.y': -14, 'M.z': -12, 'M.p': -112, 'O.x': -8, 'O.y': -14, 'O.z': 10, 'L.x': 9, 'R.x': -7, 'cape.p': -10 },
      { t: 1 },
    ],
  },
  two: {
    dur: 1.1,
    loop: false,
    keys: [
      { t: 0 },
      { t: 0.32, grip: 1, 'hips.x': -4, 'hips.y': 1, 'chest.p': 10, 'head.p': -6, 'M.x': 4, 'M.y': 18, 'M.z': -8, 'M.p': 48, 'R.x': -6, 'cape.p': 5 },
      { t: 0.44, fast: 1, grip: 1, 'hips.x': 7, 'hips.y': -3, 'chest.w': -14, 'chest.p': -16, 'head.w': 8, 'M.x': 25, 'M.y': -4, 'M.z': -10, 'M.p': -72, 'L.x': 9, 'R.x': -7, 'cape.p': -20 },
      { t: 0.7, grip: 1, 'hips.x': 7, 'hips.y': -4, 'chest.w': -14, 'chest.p': -18, 'head.w': 8, 'M.x': 23, 'M.y': -10, 'M.z': -10, 'M.p': -88, 'L.x': 9, 'R.x': -7, 'cape.p': -10 },
      { t: 1 },
    ],
  },
  bow: {
    dur: 1.2,
    loop: false,
    keys: [
      { t: 0 },
      { t: 0.25, 'chest.w': 40, 'head.w': -34, 'O.x': 22, 'O.y': 4, 'O.z': -8, 'M.x': 26, 'M.y': 2, 'M.z': -16, draw: 0.1, 'L.x': 8, 'R.x': -7 },
      { t: 0.5, 'hips.x': -2, 'chest.w': 50, 'chest.p': 3, 'head.w': -44, 'O.x': 26, 'O.y': 4, 'O.z': -10, 'M.x': 4, 'M.y': 3, 'M.z': -8, draw: 1, 'L.x': 8, 'R.x': -7 },
      { t: 0.62, 'hips.x': -2, 'chest.w': 50, 'chest.p': 3, 'head.w': -44, 'O.x': 26, 'O.y': 4, 'O.z': -10, 'M.x': 3, 'M.y': 3, 'M.z': -8, draw: 1, 'L.x': 8, 'R.x': -7 },
      { t: 0.67, fast: 1, 'chest.w': 50, 'head.w': -44, 'O.x': 27, 'O.y': 4, 'O.z': -10, 'M.x': -10, 'M.y': 4, 'M.z': 4, 'L.x': 8, 'R.x': -7 },
      { t: 0.82, 'chest.w': 44, 'head.w': -38, 'O.x': 26, 'O.y': 2, 'O.z': -8, 'M.x': -8, 'M.y': 0, 'M.z': 5, 'L.x': 8, 'R.x': -7 },
      { t: 1 },
    ],
  },
  bite: {
    dur: 1.9,
    loop: false,
    warn: 0.12,
    strike: 0.6,
    keys: [
      { t: 0 },
      { t: 0.24, 'hips.x': -6, 'hips.y': -6, 'hips.p': 12, 'neck.p': 20, 'head.p': -8, 'jaw.p': -14, 'tail1.p': 10, 'tail2.p': 8 },
      { t: 0.53, 'hips.x': -8, 'hips.y': -8, 'hips.p': 15, 'neck.p': 28, 'head.p': -10, 'jaw.p': -42, 'tail1.p': 12, 'tail2.p': 10, 'belly.s': 0.08 },
      { t: 0.6, fast: 1, move: 34, 'hips.x': 8, 'hips.y': -5, 'hips.p': -12, 'neck.p': -34, 'head.p': 24, 'jaw.p': -40, 'tail1.p': -14, 'tail2.p': -10, 'L.x': -14, 'R.x': 10 },
      { t: 0.64, move: 36, 'hips.x': 9, 'hips.y': -6, 'hips.p': -14, 'neck.p': -38, 'head.p': 20, 'jaw.p': 3, 'tail1.p': -16, 'tail2.p': -12, 'L.x': -14, 'R.x': 10 },
      { t: 0.8, move: 36, 'hips.x': 7, 'hips.y': -5, 'hips.p': -10, 'neck.p': -30, 'head.p': 18, 'jaw.p': 2, 'tail1.p': -8, 'L.x': -14, 'R.x': 10 },
      { t: 1 },
    ],
  },
  ram: {
    dur: 2,
    loop: false,
    warn: 0.15,
    strike: 0.64,
    keys: [
      { t: 0 },
      { t: 0.18, 'hips.x': -5, 'hips.p': 14, 'neck.p': 14, 'tail1.p': 8, 'jaw.p': -16 },
      { t: 0.32, 'hips.x': -8, 'hips.y': -7, 'hips.p': -4, 'neck.p': -48, 'head.p': -16, 'tail1.p': -14, 'R.x': 8, 'R.y': 6 },
      { t: 0.4, 'hips.x': -8, 'hips.y': -8, 'hips.p': -4, 'neck.p': -50, 'head.p': -16, 'tail1.p': -14, 'R.x': -10 },
      { t: 0.47, 'hips.x': -9, 'hips.y': -8, 'hips.p': -4, 'neck.p': -48, 'head.p': -16, 'tail1.p': -16, 'R.x': 8, 'R.y': 6 },
      { t: 0.55, 'hips.x': -11, 'hips.y': -9, 'hips.p': -4, 'neck.p': -50, 'head.p': -16, 'tail1.p': -18, 'R.x': -10 },
      { t: 0.64, fast: 1, move: 80, 'hips.x': 8, 'hips.y': -4, 'hips.p': -8, 'neck.p': -44, 'head.p': -18, 'tail1.p': -10, 'L.x': -16, 'R.x': 14 },
      { t: 0.7, move: 74, 'hips.x': -4, 'hips.y': -3, 'hips.p': 8, 'neck.p': -10, 'head.p': 12, 'jaw.p': -12, 'L.x': -6, 'R.x': 8 },
      { t: 0.84, move: 70, 'hips.y': -2, 'neck.p': -8, 'head.w': 14 },
      { t: 1 },
    ],
  },
  tail: {
    dur: 1.9,
    loop: false,
    warn: 0.12,
    strike: 0.62,
    keys: [
      { t: 0 },
      { t: 0.26, turn: 105, 'hips.y': -3, 'neck.w': -32, 'head.w': -28, 'tail1.w': -14, 'tail1.p': -14, 'tail2.p': -14, 'FR.y': 5 },
      { t: 0.54, turn: 95, 'hips.y': -5, 'neck.w': -36, 'head.w': -30, 'tail1.w': -32, 'tail2.w': -26, 'tail3.w': -18, 'tail1.p': -20, 'tail2.p': -16 },
      { t: 0.62, fast: 1, turn: 185, 'hips.y': -3, 'neck.w': 10, 'tail1.w': 6, 'tail2.w': -10, 'tail3.w': -16, 'FL.y': 4, 'BR.y': 4 },
      { t: 0.68, turn: 215, 'hips.y': -3, 'neck.w': 14, 'tail1.w': 34, 'tail2.w': 26, 'tail3.w': 16 },
      { t: 0.8, turn: 215, 'hips.y': -2, 'neck.w': 10, 'tail1.w': 24, 'tail2.w': 14 },
      { t: 1, turn: 360 },
    ],
  },
};

export const anim3 = (d: Dino, a: DinoAnim): Anim3 => {
  const an = a === 'attack' ? attack[d.attack] : a === 'walk' ? walk[d.body] : idle[d.body];
  return { ...an, dur: an.dur * d.tempo };
};

export function pose3(an: Anim3, t: number, rest: Pose = {}): Pose {
  let i = 0;
  while (i < an.keys.length - 2 && t >= an.keys[i + 1].t) i++;
  const full = (k: Key): Key => {
    const o: Key = { ...rest, ...k };
    for (const n of Object.keys(k)) if (n[0] === '+') o[n.slice(1)] = (rest[n.slice(1)] ?? 0) + k[n];
    return o;
  };
  const [a, b] = [full(an.keys[i]), full(an.keys[i + 1])];
  let u = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
  u = b.fast ? u * u * u : u * u * (3 - 2 * u);
  const out: Pose = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (k !== 't' && k !== 'fast') out[k] = (a[k] ?? 0) + ((b[k] ?? 0) - (a[k] ?? 0)) * u;
  return out;
}

// Bees fly in a small loop around the nest. The loop closes, so the frames can be cached.
const bees = (d: Dino, t: number): Part3[] =>
  Array.from({ length: d.bees ?? 0 }, (_, i) => {
    const a = (t + i / d.bees!) * 2 * Math.PI;
    const at: [number, number, number] = [Math.cos(a) * 24, 20 + Math.sin(a * 2 + i) * 7, Math.sin(a) * 22];
    const oval = (rx: number, ry: number, x = 0, y = 0) => Array.from({ length: 6 }, (_, j): [number, number] => [x + rx * Math.cos(j * 1.047), y + ry * Math.sin(j * 1.047)]);
    return [
      { t: 'card', mat: 'white', bone: 'nest', at, pts: oval(1.6, 1.9, 0, 2.4), tone: 1 },
      { t: 'card', mat: 'honey', bone: 'nest', at, pts: oval(2.7, 1.9), tone: 2, bias: 0.5 },
      { t: 'card', mat: 'dark', bone: 'nest', at, pts: oval(0.7, 1.9), tone: 0, bias: 1 },
    ] as Part3[];
  }).flat();

export const FPS = 12;
export const steps = (an: Anim3) => Math.round(an.dur * FPS);

export function setup(d: Dino, name: DinoAnim, t: number, yaw: number) {
  const pose = pose3(anim3(d, name), t, d.rest);
  const cam: Camera3 = { yaw: yaw + (pose.turn ?? 0), scale: d.scale };
  const parts = d.bees ? [...d.parts, ...bees(d, t)] : pose.draw > 0.1 ? [...d.parts, ...ARROW] : d.parts;
  const bones = solve3(d.skeleton, pose);
  if (d.attack === 'bow') {
    // The string runs through the nock point: at rest on the bow, or pulled to the main hand.
    const bow = bones['O.hand'];
    const rest = pt(bow, [-9, 0, 0]);
    const k = pose.draw ?? 0;
    bones.nock = { ...bow, o: rest.map((v, i) => v + (bones['M.hand'].o[i] - v) * k) as [number, number, number] };
  }
  return { pose, cam, parts, bones };
}

// One frame size per Dino that holds every pose in every direction. Whole pixels at 64, 96 and 128 px.
export function dinoFrame(d: Dino): Frame {
  const e = [0, 0, 0, 0];
  for (const name of ['idle', 'walk', 'attack'] as DinoAnim[]) {
    const n = steps(anim3(d, name));
    for (let i = 0; i < n; i++)
      for (let yaw = 0; yaw < 360; yaw += 45) {
        const s = setup(d, name, i / n, yaw);
        const x = extent(s.parts, s.bones, s.cam);
        for (const j of [0, 1]) e[j] = Math.min(e[j], x[j]);
        for (const j of [2, 3]) e[j] = Math.max(e[j], x[j]);
      }
  }
  const up = (v: number) => Math.ceil((v + 4) / 12.5) * 12.5;
  const side = up(Math.max(-e[0], e[2])); // the same on both sides, for the mirrored views
  return { x0: side, y0: up(-e[1]), w: side * 2, h: up(-e[1]) + up(e[3]) };
}

export function drawDino(d: Dino, fr: Frame, name: DinoAnim, t: number, yaw: number, res: number): Raster {
  const s = setup(d, name, t, yaw);
  return raster3(s.parts, s.bones, s.cam, d.ramps, res, fr);
}
export const dinoNormals = (r: Raster, res: number) => normals(r, 1.5 + res / 40);
