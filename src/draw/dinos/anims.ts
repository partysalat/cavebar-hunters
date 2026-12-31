// The animations outside an attack: one set for each number of legs, not for each Dino.
import type { Body } from './look.ts';
import type { Pose } from './skeleton.ts';

type Key = Pose & { t: number };
interface Anim {
  dur: number; // seconds. A slow Dino needs longer.
  keys: Key[]; // t = 0..1. The last key is the first one again.
}

const IDLE: Record<Body, Anim> = {
  two: {
    dur: 2,
    keys: [
      { t: 0, 'tail1.w': -6, 'tail2.w': -8, 'tail3.w': -8 },
      { t: 0.5, 'hips.y': -1.4, 'neck.p': -4, 'head.p': 3, 'jaw.p': -5, 'belly.s': 0.05, 'tail1.w': 6, 'tail2.w': 8, 'tail3.w': 8 },
      { t: 1, 'tail1.w': -6, 'tail2.w': -8, 'tail3.w': -8 },
    ],
  },
  four: {
    dur: 2,
    keys: [
      { t: 0, 'tail1.w': -8, 'tail2.w': -8, 'tail3.w': -6 },
      { t: 0.5, 'hips.y': -1.4, 'neck.p': -9, 'head.p': 5, 'jaw.p': -7, 'tail1.w': 8, 'tail2.w': 8, 'tail3.w': 6 },
      { t: 1, 'tail1.w': -8, 'tail2.w': -8, 'tail3.w': -6 },
    ],
  },
};

const step = (a: string, b: string, k: number): Pose[] => [
  { [a + '.x']: 11 * k, [b + '.x']: -11 * k },
  { [a + '.x']: 0, [b + '.x']: 1, [b + '.y']: 8 * k },
  { [a + '.x']: -11 * k, [b + '.x']: 11 * k },
  { [a + '.x']: 1, [b + '.x']: 0, [a + '.y']: 8 * k },
  { [a + '.x']: 11 * k, [b + '.x']: -11 * k },
];
const WALK: Record<Body, Anim> = {
  two: {
    dur: 0.8,
    keys: step('L', 'R', 1).map((p, i) => ({ ...p, t: i / 4, 'hips.y': i % 2 ? 1.5 : -2.5, 'hips.q': [4, 0, -4, 0, 4][i], 'neck.p': i % 2 ? 5 : -5, 'head.p': i % 2 ? -5 : 4, 'tail1.w': [9, 0, -9, 0, 9][i], 'tail2.w': [4, 9, -4, -9, 4][i], 'tail3.w': [-4, 9, 4, -9, -4][i], 'belly.s': i % 2 ? 0 : 0.05 })),
  },
  four: {
    dur: 1,
    keys: step('BL', 'BR', 0.8).map((p, i) => ({ ...p, ...step('FR', 'FL', 0.8)[i], t: i / 4, 'hips.y': i % 2 ? 1 : -1.5, 'hips.q': [3, 0, -3, 0, 3][i], 'neck.p': i % 2 ? 3 : -5, 'head.w': [-5, 0, 5, 0, -5][i], 'tail1.w': [8, 0, -8, 0, 8][i], 'tail2.w': [4, 8, -4, -8, 4][i] })),
  },
};

export const DINO_ANIMS = { idle: IDLE, walk: WALK };

/** `t` = 0..1 of the animation */
export function dinoPoseAt(anim: Anim, t: number): Pose {
  let i = 0;
  while (i < anim.keys.length - 2 && t >= anim.keys[i + 1].t) i++;
  const [a, b] = [anim.keys[i], anim.keys[i + 1]];
  const v = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
  const u = v * v * (3 - 2 * v);
  const out: Pose = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (k !== 't') out[k] = (a[k] ?? 0) + ((b[k] ?? 0) - (a[k] ?? 0)) * u;
  return out;
}
