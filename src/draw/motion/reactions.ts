// What a target does: it jumps clear, it is pushed back, or it flies away. The strike of the attack is at f = 0.
// move = units on the ground, rise = units above the ground.
import type { V } from '../shapes.ts';
import type { Pose } from '../heroes/skeleton.ts';
import type { DinoMove, HeroKey, HeroMove } from './clip.ts';

/** The same move, but shorter or further */
export const times = <M extends HeroMove | DinoMove>(m: M, k: number): M => {
  const far = (keys: M['start']) => keys.map((x) => ({ ...x, ...(x.move && { move: (x.move as number) * k }), ...(x.rise && { rise: (x.rise as number) * Math.min(1, k) }) }));
  return { ...m, start: far(m.start), strike: far(m.strike), recover: far(m.recover) };
};

// ---------- Heroes ----------

// Jumps aside, so the face shows.
export const LEAP: HeroMove = {
  start: [
    { f: 0, face: 'worried' },
    // A deep crouch, with the arms back
    { f: 3, ease: 'out', stomp: true, hip: [-3, -11], torso: 20, head: -12, main: [-8, -12, 12], off: [-12, -8, 12], weapon: [-24, 16], footM: [-4, 0], footO: [5, 0], squash: 0.95, sx: 1.06, sy: 0.9 },
  ],
  strike: [
    // One long line from the back foot to the hands
    { f: 1, ease: 'in', aside: 1, face: 'surprised', move: 44, rise: 24, hip: [6, 4], torso: 20, head: -14, main: [10, 12, 14], off: [13, 15, 12], weapon: [22, 26], footM: [-13, 4], footO: [-5, 0], sx: 0.94, sy: 1.1 },
    { f: 0, ease: 'out', aside: 2, move: 92, rise: 52, hip: [-2, 3], torso: 4, head: -10, main: [8, 15, 15], off: [10, 17, 13], weapon: [10, 34], footM: [0, 11], footO: [12, 17], sx: 1.02, sy: 1.02 },
  ],
  recover: [
    // Knees and arms go forward, for the landing
    { f: 2, ease: 'out', aside: 2, move: 122, rise: 60, hip: [-6, 2], torso: 24, head: -14, main: [14, 9, 15], off: [16, 12, 13], weapon: [30, 30], footM: [9, 14], footO: [14, 18] },
    { f: 4, ease: 'in', aside: 2, move: 138, rise: 16, hip: [-4, 3], torso: 12, head: -6, main: [9, 14, 15], off: [10, 16, 13], weapon: [14, 28], footM: [5, 2], footO: [12, 6], sx: 0.95, sy: 1.08 },
    { f: 5, ease: 'in', aside: 2, stomp: true, move: 142, face: 'hurt', hip: [-2, -12], torso: 28, head: -10, main: [7, -15, 14], off: [-10, -9, 14], weapon: [30, 22], footM: [-10, 0], footO: [10, 0], squash: 0.94, sx: 1.08, sy: 0.87 },
    { f: 7, ease: 'drift', aside: 2, move: 142, hip: [-2, -10], torso: 24, head: -10, main: [6, -14, 13], off: [-7, -12, 13], weapon: [24, 20], footM: [-10, 0], footO: [10, 0], squash: 0.95, sx: 1.03, sy: 0.95 },
    // Stands up and grins
    { f: 9, aside: 2, move: 142, face: 'happy', hip: [1, 1], torso: -6, head: 4, main: [1, -8, 11], off: [2, -17, 7], footM: [-3, 0], footO: [4, 0], squash: 1.02 },
    { f: 12, ease: 'out', aside: 2, move: 142 },
  ],
};

// Up: over the tail. Same crouch and landing as the leap, but on the spot.
export const HOP: HeroMove = {
  start: LEAP.start,
  strike: [
    { f: 1, ease: 'in', aside: 1, face: 'surprised', rise: 44, hip: [2, 5], torso: -4, head: -4, main: [8, 18, 13], off: [6, 19, 12], weapon: [-20, 30], footM: [-3, 0], footO: [3, 2], sx: 0.92, sy: 1.12 },
    // Knees up to the beard
    { f: 0, ease: 'out', aside: 1, rise: 88, hip: [-4, 0], torso: 22, head: -16, main: [10, 16, 16], off: [9, 17, 15], weapon: [10, 44], footM: [8, 21], footO: [11, 24], sx: 1.03, sy: 0.98 },
  ],
  recover: [
    { f: 2, ease: 'out', aside: 1, rise: 98, hip: [-3, 0], torso: 18, head: -16, main: [11, 14, 16], off: [10, 16, 15], weapon: [16, 44], footM: [8, 20], footO: [11, 22] },
    { f: 4, ease: 'in', aside: 1, rise: 30, hip: [0, 4], torso: 4, head: -8, main: [7, 18, 15], off: [6, 19, 14], weapon: [0, 36], footM: [-2, 0], footO: [4, 2], sx: 0.94, sy: 1.09 },
    { f: 5, ease: 'in', aside: 1, stomp: true, face: 'hurt', hip: [-2, -13], torso: 26, head: -8, main: [9, -13, 14], off: [-8, -10, 14], weapon: [30, 24], footM: [-8, 0], footO: [8, 0], squash: 0.94, sx: 1.09, sy: 0.86 },
    { f: 7, ease: 'drift', aside: 1, hip: [-1, -10], torso: 22, head: -8, main: [8, -13, 13], off: [-6, -12, 13], weapon: [26, 22], footM: [-8, 0], footO: [8, 0], squash: 0.95, sx: 1.03, sy: 0.95 },
    { f: 9, aside: 1, face: 'happy', hip: [1, 1], torso: -6, head: 4, main: [1, -8, 11], off: [2, -17, 7], footM: [-3, 0], footO: [4, 0], squash: 1.02 },
    { f: 12, ease: 'out', aside: 1 },
  ],
};

export const BRACES: HeroKey[] = [
  { f: 0, face: 'worried' },
  { f: 4, ease: 'out', face: 'surprised', hip: [-6, -6], torso: -14, head: 8, main: [10, 6, 12], off: [13, 8, 10], weapon: [-20, 30], footM: [-9, 0], footO: [5, 0], sx: 0.97, sy: 1.02 },
];
export const BITTEN: HeroKey[] = [{ f: 0, ease: 'in', face: 'hurt', hip: [-9, -5], torso: 26, head: -14, main: [17, 4, 12], off: [18, 6, 10], weapon: [40, 30], footM: [2, 0], footO: [9, 3], sx: 1.08, sy: 0.9 }];
export const STAGGER: HeroMove = {
  start: BRACES,
  strike: BITTEN,
  recover: [
    // The snout pushes it off the ground. Then it goes back with big steps, and the arms look for balance.
    { f: 1, ease: 'out', aside: 1, move: -34, rise: 14, hip: [-10, 0], torso: 30, head: -16, main: [19, 6, 12], off: [20, 8, 10], weapon: [46, 34], footM: [13, 7], footO: [17, 10], sx: 0.95, sy: 1.06 },
    { f: 3, aside: 1, ease: 'drift', stomp: true, move: -70, hip: [-3, -9], torso: -20, head: 14, main: [-12, 14, 15], off: [11, 18, 13], weapon: [-30, 40], footM: [-11, 0], footO: [9, 0], sx: 1.04, sy: 0.93 },
    { f: 5, aside: 1, move: -88, hip: [-3, -4], torso: -24, head: 16, main: [11, 18, 15], off: [-12, 13, 13], weapon: [30, 40], footM: [6, 9], footO: [-4, 0] },
    { f: 7, aside: 1, ease: 'out', stomp: true, move: -100, hip: [0, -10], torso: 18, head: 10, main: [8, -14, 12], off: [9, -14, 11], weapon: [30, 14], footM: [-9, 0], footO: [9, 0], sx: 1.05, sy: 0.92 },
    { f: 9, aside: 1, move: -100, hip: [0, -10], torso: 22, head: -8, main: [8, -15, 12], off: [9, -14, 11], weapon: [30, 14], footM: [-9, 0], footO: [9, 0] },
    { f: 11, aside: 1, move: -100, face: 'fierce', hip: [0, -5], torso: 8, head: 4, footM: [-6, 0], footO: [6, 0] },
    { f: 13, aside: 1, ease: 'out', move: -100 },
  ],
};
/** `from` = where the flight starts, on the ground and above it. */
export function flung(from: { move: number; rise: number }, RELEASE: number, FAR: number, AIR: number, high: number, turns = 0): HeroMove {
  // RELEASE, AIR = frames. FAR, high = units. turns = more turns in the air
  const star = (i: number) => (i % 2 ? { main: [13, 15, 15], off: [-10, 16, 15], footM: [13, 10], footO: [-11, 7] } : { main: [-9, 16, 15], off: [14, 13, 15], footM: [-10, 8], footO: [14, 11] }) as Partial<Pose>;
  const flat2 = { sink: -19, weapon: [70, 40] as V, flip: -270 }; // on the back
  return {
    start: BRACES,
    strike: BITTEN,
    recover: [
      ...(RELEASE > 1 ? [{ f: 1, ease: 'out' as const, ...from }] : []),
      { f: RELEASE, ease: 'drift', aside: 2, face: 'shout', ...from, flip: 110 + 360 * turns, ...star(0), torso: -10 },
      ...Array.from({ length: AIR - 1 }, (_, k): HeroKey => {
        const u = (k + 1) / AIR;
        return { f: RELEASE + k + 1, aside: 2, ease: 'drift', move: from.move - FAR * u, rise: from.rise * (1 - u) + 4 * high * u * (1 - u), flip: 110 + 360 * turns - (380 + 360 * turns) * u, ...star(k >> 1), torso: -12, head: 8, weapon: [k * 40, 30], sy: 1.05, sx: 0.97 };
      }),
      // Falls on the back, bounces once and slides
      { f: RELEASE + AIR, aside: 2, ease: 'drift', stomp: true, face: 'hurt', move: from.move - FAR, main: [10, 14, 16], off: [12, 12, 16], footM: [14, 14], footO: [16, 18], ...flat2, sx: 1.05, sy: 0.88 },
      { f: RELEASE + AIR + 2, aside: 2, ease: 'out', move: from.move - FAR - 24, rise: 24, main: [12, 12, 14], off: [13, 10, 14], footM: [12, 10], footO: [13, 14], ...flat2, flip: -254 },
      { f: RELEASE + AIR + 4, aside: 2, ease: 'in', stomp: true, move: from.move - FAR - 44, main: [-4, 14, 17], off: [4, 16, 17], footM: [10, 12], footO: [12, 16], ...flat2, sx: 1.03, sy: 0.92 },
      { f: RELEASE + AIR + 7, aside: 2, ease: 'out', face: 'out', move: from.move - FAR - 58, main: [-3, 12, 18], off: [3, 14, 18], footM: [3, 0], footO: [4, 2], ...flat2 },
      // Sits up and shakes the head
      { f: RELEASE + AIR + 9, aside: 2, face: 'hurt', move: from.move - FAR - 58, flip: -352, sink: 0, hip: [0, -19], torso: 10, head: 14, main: [-7, -14, 14], off: [-6, -15, 12], footM: [15, 0], footO: [16, 3] },
      { f: RELEASE + AIR + 11, aside: 2, move: from.move - FAR - 58, flip: 360, hip: [0, -19], torso: 14, head: -14, main: [-7, -14, 14], off: [-6, -15, 12], footM: [15, 0], footO: [16, 1] },
      { f: RELEASE + AIR + 13, aside: 2, move: from.move - FAR - 58, flip: 360, hip: [0, -19], torso: 12, head: 8, main: [-7, -14, 14], off: [-6, -15, 12], footM: [15, 0], footO: [16, 1] },
    ],
  };
}

// ---------- Dinos on two legs ----------

// Hops back and keeps its eyes on the attacker.
export const LEAP3: DinoMove = {
  start: [
    { f: 0 },
    { f: 3, ease: 'out', stomp: true, 'hips.x': -5, 'hips.y': -13, 'hips.p': 6, 'neck.p': -16, 'head.p': 10, 'jaw.p': -4, 'tail1.p': 8, 'armL.p': 24, 'armR.p': 24, sx: 1.05, sy: 0.93 },
  ],
  strike: [
    { f: 1, ease: 'in', move: -22, rise: 30, 'hips.y': 4, 'hips.p': 24, 'neck.p': 14, 'head.p': -16, 'jaw.p': -26, 'tail1.p': 6, 'L.x': 14, 'R.x': 9, 'armL.p': -24, 'armR.p': -24, sx: 0.95, sy: 1.07 },
    { f: 0, ease: 'out', move: -39, rise: 72, 'hips.p': 12, 'neck.p': 6, 'head.p': -18, 'jaw.p': -36, 'tail1.p': -8, 'L.x': 14, 'L.y': 13, 'R.x': 7, 'R.y': 17, 'armL.p': -40, 'armR.p': -40, sx: 1.02, sy: 1 },
  ],
  recover: [
    { f: 2, ease: 'out', move: -48, rise: 86, 'hips.p': 5, 'neck.p': -4, 'head.p': -14, 'jaw.p': -30, 'tail1.p': -14, 'L.x': 11, 'L.y': 14, 'R.x': 4, 'R.y': 17, 'armL.p': -36, 'armR.p': -36 },
    { f: 4, ease: 'in', move: -55, rise: 24, 'hips.y': 3, 'hips.p': 2, 'neck.p': 8, 'head.p': -8, 'jaw.p': -16, 'tail1.p': -16, 'L.x': 6, 'R.x': -3, 'armL.p': -30, 'armR.p': -30, sx: 0.96, sy: 1.06 },
    { f: 5, ease: 'in', stomp: true, move: -56, 'hips.y': -15, 'hips.p': -8, 'neck.p': -20, 'head.p': 16, 'jaw.p': -2, 'tail1.p': 8, 'L.x': 8, 'R.x': -6, 'armL.p': 18, 'armR.p': 18, sx: 1.07, sy: 0.9 },
    { f: 7, ease: 'drift', move: -56, 'hips.y': -12, 'hips.p': -6, 'neck.p': -14, 'head.p': 10, 'tail1.p': 4, 'L.x': 8, 'R.x': -6, sx: 1.02, sy: 0.97 },
    { f: 9, move: -56, 'hips.y': 1, 'hips.p': 5, 'neck.p': 12, 'head.p': -8, 'jaw.p': -20 },
    { f: 11, ease: 'out', move: -56 },
  ],
};
// What a hit does to a Dino on two legs. It looks up, takes the hit, and flies back. shove = on its feet, tumble = head over heels.
export const sees = { f: 4, ease: 'out' as const, 'hips.x': -7, 'hips.y': -6, 'hips.p': 14, 'neck.p': 18, 'head.p': 8, 'jaw.p': -24, 'tail1.p': 5, 'armL.p': -24, 'armR.p': -24, sx: 0.98, sy: 1.02 };
const takes = { f: 0, ease: 'in' as const, 'hips.x': 2, 'hips.y': -17, 'hips.p': -6, 'neck.p': -28, 'head.p': -10, 'jaw.p': -30, 'tail1.p': -14, 'armL.p': 30, 'armR.p': 30, 'L.x': 8, 'R.x': -8, sx: 1.12, sy: 0.84 };
export const SHOVE3: DinoMove = {
  start: [{ f: 0 }, sees],
  strike: [takes],
  recover: [
    { f: 1, ease: 'out', move: -30, rise: 9, 'hips.y': -2, 'hips.p': 26, 'neck.p': 26, 'head.p': 18, 'jaw.p': -42, 'tail1.p': 10, 'L.x': 18, 'L.y': 5, 'R.x': 10, 'armL.p': -40, 'armR.p': -40, sx: 0.96, sy: 1.05 },
    { f: 3, stomp: true, move: -60, 'hips.y': -11, 'hips.p': 16, 'neck.p': 8, 'head.p': 4, 'jaw.p': -24, 'tail1.p': -6, 'L.x': 16, 'R.x': -4, 'armL.p': -20, 'armR.p': -20 },
    { f: 5, ease: 'out', move: -70, 'hips.y': -14, 'hips.p': -4, 'neck.p': -22, 'neck.w': 10, 'head.p': 6, 'head.w': 22, 'jaw.p': -12, 'L.x': 10, 'R.x': -8, sx: 1.03, sy: 0.95 },
    { f: 7, move: -70, 'hips.y': -11, 'neck.p': -14, 'neck.w': -10, 'head.w': -22, 'jaw.p': -16, 'L.x': 9, 'R.x': -7 },
    { f: 9, move: -70, 'hips.y': -5, 'neck.p': 2, 'head.w': 12, 'jaw.p': -8, 'L.x': 5, 'R.x': -4 },
    { f: 12, ease: 'out', move: -70 },
  ],
};
export const TUMBLE3: DinoMove = {
  start: [{ f: 0 }, sees],
  strike: [takes],
  recover: [
    { f: 1, ease: 'out', move: -28, rise: 30, flip: 56, 'hips.p': 10, 'neck.p': 18, 'head.p': 14, 'jaw.p': -48, 'tail1.p': 14, 'L.x': 14, 'L.y': 12, 'R.x': 6, 'R.y': 10, 'armL.p': -45, 'armR.p': -45, sx: 0.95, sy: 1.06 },
    { f: 3, ease: 'drift', move: -78, rise: 68, flip: 168, 'neck.p': -10, 'head.p': 8, 'jaw.p': -44, 'tail1.p': -16, 'L.x': 10, 'L.y': 17, 'R.x': 2, 'R.y': 14, 'armL.p': -40, 'armR.p': -40 },
    { f: 5, ease: 'drift', move: -126, rise: 42, flip: 284, 'neck.p': -4, 'head.p': 6, 'jaw.p': -40, 'tail1.p': -14, 'L.x': 12, 'L.y': 14, 'R.x': 0, 'R.y': 12, 'armL.p': -40, 'armR.p': -40 },
    // Lands flat on the belly, bounces once, and slides
    { f: 6, ease: 'drift', stomp: true, move: -146, flip: 360, 'hips.y': -25, 'hips.p': -3, 'neck.p': -26, 'head.p': 14, 'jaw.p': -34, 'tail1.p': -8, 'L.x': 22, 'R.x': 17, 'armL.p': -50, 'armR.p': -50, sx: 1.12, sy: 0.84 },
    { f: 7, ease: 'out', move: -158, rise: 13, flip: 360, 'hips.y': -18, 'hips.p': 5, 'neck.p': -6, 'head.p': 4, 'jaw.p': -30, 'tail1.p': 8, 'L.x': 18, 'L.y': 5, 'R.x': 12, 'R.y': 6, 'armL.p': -40, 'armR.p': -40 },
    { f: 8, ease: 'in', stomp: true, move: -168, flip: 360, 'hips.y': -26, 'hips.p': -3, 'neck.p': -34, 'head.p': 18, 'jaw.p': -16, 'tail1.p': 4, 'L.x': 22, 'R.x': 17, 'armL.p': -50, 'armR.p': -50, sx: 1.06, sy: 0.92 },
    { f: 14, ease: 'drift', move: -174, flip: 360, 'hips.y': -27, 'hips.p': -3, 'neck.p': -38, 'head.p': 20, 'jaw.p': -8, 'tail1.p': 6, 'L.x': 22, 'R.x': 17, 'armL.p': -50, 'armR.p': -50 },
    // Gets up and shakes its head
    { f: 17, move: -174, flip: 360, 'hips.y': -9, 'hips.p': 8, 'neck.p': -10, 'jaw.p': -12, 'L.x': 8, 'R.x': -6 },
    { f: 19, move: -174, flip: 360, 'hips.y': -4, 'neck.p': -4, 'neck.w': 12, 'head.w': 24, 'jaw.p': -14, 'L.x': 6, 'R.x': -5 },
    { f: 21, move: -174, flip: 360, 'hips.y': -4, 'neck.w': -12, 'head.w': -24, 'jaw.p': -14, 'L.x': 5, 'R.x': -4 },
    { f: 24, ease: 'out', move: -174, flip: 360 },
  ],
};
