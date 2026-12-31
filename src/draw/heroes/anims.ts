// The animations outside an attack, as key poses.
import { clamp } from '../shapes.ts';
import { HOLD, REST, type Hold, type Pose } from './skeleton.ts';

type Key = Partial<Pose> & { t: number };
interface Anim {
  dur: number; // seconds
  keys: Key[]; // t = 0..1. The last key is the first one again.
}

export type AnimName = 'idle' | 'walk';
export const HERO_ANIMS: Record<AnimName, Anim> = {
  idle: {
    dur: 1.8,
    keys: [{ t: 0 }, { t: 0.5, squash: 0.955, head: 1.2, cape: 0.8 }, { t: 1 }],
  },
  walk: {
    dur: 0.72,
    keys: [
      // The sprite shows the Hero half from above, so a step forward is mostly a step down on the screen.
      { t: 0, hip: [0, -1.5], footM: [4, -2], footO: [-4, 3], torso: 3, cape: 3 },
      { t: 0.25, hip: [0, 2], footM: [1, 0], footO: [0, 7], torso: 4, head: -2, cape: 6 },
      { t: 0.5, hip: [0, -1.5], footM: [-4, 3], footO: [4, -2], torso: 3, cape: 3 },
      { t: 0.75, hip: [0, 2], footM: [0, 7], footO: [-1, 0], torso: 4, head: 2, cape: 6 },
      { t: 1, hip: [0, -1.5], footM: [4, -2], footO: [-4, 3], torso: 3, cape: 3 },
      ],
  },
};

const mix = (a: number | number[], b: number | number[], t: number) =>
  Array.isArray(a) ? a.map((v, i) => v + ((b as number[])[i] - v) * t) : a + ((b as number) - a) * t;

/** `t` = 0..1 of the animation */
export function heroPoseAt(anim: Anim, hold: Hold, t: number): Pose {
  let i = 0;
  while (i < anim.keys.length - 2 && t >= anim.keys[i + 1].t) i++;
  const [a, b] = [anim.keys[i], anim.keys[i + 1]];
  const u = clamp((t - a.t) / (b.t - a.t), 0, 1);
  const [pa, pb] = [a, b].map((k): Pose => ({ ...REST, ...HOLD[hold], ...k }));
  return Object.fromEntries((Object.keys(REST) as (keyof Pose)[]).map((k) => [k, mix(pa[k], pb[k], u * u * (3 - 2 * u))])) as unknown as Pose;
}
