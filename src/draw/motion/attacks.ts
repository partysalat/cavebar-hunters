// The attacks of the Heroes, one for each kind of weapon. The attacks of the Dinos are in their content folders.
import type { V3 } from '../dinos/skeleton.ts';
import type { DinoKey, DinoMove, HeroKey, HeroMove } from './clip.ts';
import { LEAP3, sees, SHOVE3, times, TUMBLE3 } from './reactions.ts';

export type Result = 'miss' | 'hit' | 'natural20';
export type From = { move: number; rise: number }; // where the flight of a target starts, on the ground and above it
interface Attack<K, Target, Far = Target> {
  reach?: number; // units from the attacker to the target
  impact?: number; // height of the hit on the target
  start: K[];
  strike: K[];
  recover: { hit: K[]; miss?: K[]; natural20?: K[] }; // up to the hit, all results are the same
  target: { miss: Target; hit: Target; natural20: Far };
}
export interface HeroAttack extends Attack<HeroKey, DinoMove> {
  trail?: number; // how many frames before the hit the weapon stops. Without it, the weapon has no trail.
  shot?: true; // it flies to the target
  arrow?: true; // it stays in the target
  haunt?: number; // frames after the hit in which the spirit holds the target of a natural 20
}
export interface DinoAttack extends Attack<DinoKey, HeroMove, HeroMove | ((from: From) => HeroMove)> {
  springs?: number; // less than 1 if the key poses set the tail
  /** On a natural 20 the target hangs in the jaws. at = the middle of the jaws, on the bone of the head. */
  grip?: { at: V3; release: number }; // release = frames after the hit
}

export const FLIGHT = 4; // frames from the release of a shot to the hit. The same at every distance.
const DROP = 15; // frames after the hit: the spirit lets the target fall

// Borr runs in, jumps, and strikes from above. The move ends at 0, the place where the club reaches the target.
const CHARGE: HeroMove = {
  start: [
    { f: 0, face: 'fierce', move: -165 },
    { f: 2, ease: 'out', face: 'shout', stomp: true, move: -168, hip: [-7, -8], torso: -10, head: 6, spin: -22, main: [-7, -5, 10], off: [9, -9, 6], weapon: [-34, 12], footM: [-9, 0], footO: [7, 0], sx: 1.03, sy: 0.95 },
    // Three steps, with the club behind
    { f: 3, ease: 'in', move: -152, rise: 2, hip: [4, -3], torso: 22, head: -14, spin: -24, main: [-11, -4, 9], off: [11, -8, 6], weapon: [-66, 12], footM: [13, 2], footO: [-13, 8] },
    { f: 4, ease: 'drift', move: -134, rise: 7, hip: [6, 0], torso: 20, head: -12, spin: -14, main: [-9, -5, 9], off: [2, -14, 7], weapon: [-60, 12], footM: [1, 0], footO: [4, 13] },
    { f: 5, ease: 'drift', move: -115, rise: 2, hip: [4, -3], torso: 22, head: -14, spin: -4, main: [-7, -6, 9], off: [-11, -10, 7], weapon: [-54, 12], footM: [-13, 8], footO: [13, 2] },
    { f: 6, ease: 'drift', move: -97, rise: 7, hip: [6, 0], torso: 20, head: -12, spin: -14, main: [-9, -5, 9], off: [2, -14, 7], weapon: [-60, 12], footM: [4, 13], footO: [1, 0] },
    // Both feet down, deep, then up
    { f: 7, ease: 'drift', stomp: true, move: -80, hip: [-3, -11], torso: 22, head: -12, spin: -26, main: [-12, 0, 9], off: [4, -14, 8], weapon: [-86, 10], footM: [9, 0], footO: [-6, 0], squash: 0.95, sx: 1.06, sy: 0.9 },
    { f: 8, ease: 'in', move: -62, rise: 30, hip: [5, 5], torso: 4, head: -4, spin: -34, main: [-6, 17, 7], off: [14, 13, 5], weapon: [-78, 8], footM: [-12, 2], footO: [3, 9], sx: 0.94, sy: 1.1 },
    // The highest point: the body is a bow, the club is behind the head
    { f: 10, ease: 'out', move: -34, rise: 72, hip: [-5, 2], torso: -20, head: 12, spin: -50, main: [-10, 18, 6], off: [18, 10, 4], weapon: [-112, 8], footM: [-9, 12], footO: [11, 17], sx: 0.98, sy: 1.02 },
    { f: 11, ease: 'drift', move: -25, rise: 74, hip: [-6, 2], torso: -23, head: 14, spin: -54, main: [-11, 18, 6], off: [18, 12, 4], weapon: [-118, 8], footM: [-10, 14], footO: [12, 18] },
  ],
  strike: [
    { f: 1, ease: 'in', move: -14, rise: 52, hip: [5, 0], torso: 0, head: 2, spin: -20, main: [-3, 23, 3], off: [8, 0, 8], weapon: [-62, 4], footM: [-12, 9], footO: [13, 8], reach: 1.2, long: 1.25, sx: 1.02, sy: 1.1 },
    { f: 0, ease: 'in', move: 0, hip: [14, -12], torso: 30, head: -4, spin: 42, main: [21, -7, -6], off: [-16, -4, 8], weapon: [100, -4], footM: [-11, 0], footO: [16, 0], squash: 0.95, reach: 1.1, long: 1.12, sx: 1.1, sy: 0.86 },
  ],
  recover: [
    { f: 1, ease: 'out', hip: [15, -13], torso: 35, head: -2, spin: 50, main: [16, -10, -10], off: [-18, -1, 8], weapon: [116, -22], footM: [-11, 1], footO: [16, 0], squash: 0.92, sx: 1.04, sy: 0.95 },
    { f: 5, ease: 'out', face: 'fierce', hip: [13, -11], torso: 28, head: -10, spin: 42, main: [15, -12, -8], off: [-10, -12, 8], weapon: [122, -24], footM: [-11, 0], footO: [16, 0], squash: 0.94 },
    { f: 9, hip: [-3, 1], torso: -6, head: 4, spin: -10, main: [5, -8, 10], off: [2, -18, 7], weapon: [24, 10], footM: [-4, 0], footO: [6, 0], squash: 1.02 },
    { f: 12, ease: 'out' },
  ],
};

// A shot has no run. The weight comes from the load (a long draw that trembles), the snap, and the hit on the other side.
// The strike of a shot is the release and the flight. So the die stops when the shot is fully loaded.
const BOW: HeroMove = {
  start: [
    { f: 0, face: 'fierce' },
    // Takes an arrow out of the quiver
    { f: 2, ease: 'out', hip: [3, -5], torso: 9, head: -4, spin: -14, main: [-8, 15, 3], off: [8, -14, 6], weapon: [20, 0], footM: [-3, 0], footO: [3, 0], sx: 1.03, sy: 0.95 },
    // A wide step, bow up
    { f: 4, ease: 'out', stomp: true, hip: [2, -7], torso: 5, head: 0, spin: 4, off: [19, -3, 0], main: [14, -3, 0], weapon: [6, 0], footM: [-9, 0], footO: [9, 0], draw: 0.12, sx: 1.04, sy: 0.93 },
    // Full draw: the whole body leans away from the target
    { f: 7, ease: 'out', hip: [-7, -4], torso: -11, head: 7, spin: -16, off: [23, 5, 0], main: [7, 0, 0], weapon: [0, 0], footM: [-10, 0], footO: [10, 0], draw: 1, long: 1.06, sx: 0.98, sy: 1.03 },
    { f: 12, ease: 'drift', tremble: 0.6, hip: [-10, -6], torso: -15, head: 10, spin: -20, off: [23, 7, 0], main: [6, 1, 0], weapon: [-2, 0], footM: [-10, 0], footO: [11, 2], draw: 1, long: 1.1, sx: 0.98, sy: 1.03 },
  ],
  strike: [
    { f: FLIGHT, ease: 'in', face: 'shout', stomp: true, hip: [8, -2], torso: 7, head: -2, spin: 14, off: [25, 0, 0], main: [-13, 6, 7], weapon: [16, 0], footM: [-10, 0], footO: [11, 0], long: 0.94, sx: 1.05, sy: 0.97 },
    // The string hand flies back. The body holds this line and looks after the arrow.
    { f: 2, ease: 'out', hip: [4, -3], torso: -4, head: 4, spin: -12, off: [24, 2, 0], main: [-17, 11, 10], weapon: [30, 0], footM: [-10, 0], footO: [11, 0], sx: 0.98, sy: 1.03 },
    { f: 0, ease: 'drift', hip: [5, -4], torso: 2, head: -2, spin: -8, off: [23, 1, 0], main: [-15, 6, 10], weapon: [24, 0], footM: [-10, 0], footO: [11, 0] },
  ],
  recover: [
    { f: 5, ease: 'drift', face: 'fierce', hip: [6, -4], torso: 5, head: -4, spin: -4, off: [22, -2, 0], main: [-12, 0, 9], weapon: [22, 0], footM: [-10, 0], footO: [11, 0] },
    { f: 9, hip: [-3, 1], torso: -5, head: 4, spin: 6, off: [6, -14, 8], main: [2, -17, 7], weapon: [2, 0], footM: [-3, 0], footO: [4, 0], squash: 1.02 },
    { f: 12, ease: 'out' },
  ],
};
// Spark: the skull on the staff fills with light over the head, and the slam throws it. The kick pushes Orm back.
const STAFF: HeroMove = {
  start: [
    { f: 0, face: 'fierce' },
    { f: 2, ease: 'out', hip: [4, -7], torso: 13, head: 2, spin: 10, main: [8, -13, 6], weapon: [16, 0], grip: 1, footM: [-3, 0], footO: [4, 0], sx: 1.05, sy: 0.92 },
    { f: 5, ease: 'out', face: 'shout', hip: [-6, 1], torso: -14, head: 10, spin: -20, main: [0, 18, 2], weapon: [-24, 0], grip: 1, footM: [-7, 0], footO: [6, 6], glow: 0.35, sx: 0.96, sy: 1.06 },
    { f: 12, ease: 'drift', tremble: 0.8, hip: [-9, 2], torso: -19, head: 14, spin: -28, main: [-2, 19, 2], weapon: [-38, 0], grip: 1, footM: [-7, 0], footO: [7, 9], glow: 1, sx: 0.98, sy: 1.03 },
  ],
  strike: [
    { f: FLIGHT, ease: 'in', stomp: true, hip: [14, -7], torso: 20, head: -6, spin: 26, main: [20, 4, -3], weapon: [74, 0], grip: 1, footM: [-10, 0], footO: [15, 0], reach: 1.08, long: 1.14, sx: 1.06, sy: 0.95 },
    { f: 2, ease: 'out', move: -14, hip: [2, -6], torso: 2, head: 2, spin: 10, main: [17, 6, -1], weapon: [58, 0], grip: 1, footM: [-10, 0], footO: [13, 0], sx: 0.97, sy: 1.03 },
    { f: 0, ease: 'drift', move: -18, hip: [1, -6], torso: 2, head: 0, spin: 10, main: [17, 3, -1], weapon: [64, 0], grip: 1, footM: [-10, 0], footO: [13, 0] },
  ],
  recover: [
    { f: 4, ease: 'drift', face: 'fierce', move: -18, hip: [2, -7], torso: 5, head: -2, spin: 12, main: [16, 0, 0], weapon: [68, 0], grip: 1, footM: [-10, 0], footO: [13, 0] },
    { f: 8, move: -18, hip: [-3, 1], torso: -6, head: 4, spin: -8, main: [3, -8, 11], weapon: [-6, 0], footM: [-4, 0], footO: [5, 0], squash: 1.02 },
    { f: 11, ease: 'out', move: -18 },
  ],
};
// A natural 20: Orm holds the target in the air with the staff, and then slams both down.
const HAUNT: HeroKey[] = [
  { f: 2, ease: 'out', face: 'shout', move: -18, hip: [-5, 1], torso: -12, head: 6, spin: -10, main: [6, 18, 2], weapon: [6, 0], grip: 1, footM: [-9, 0], footO: [9, 0], glow: 0.7, sx: 0.96, sy: 1.05 },
  { f: DROP - 2, ease: 'drift', tremble: 1.2, move: -18, hip: [-8, 2], torso: -18, head: 10, spin: -20, main: [2, 19, 2], weapon: [-14, 0], grip: 1, footM: [-9, 0], footO: [9, 0], glow: 1, sx: 0.98, sy: 1.04 },
  { f: DROP, ease: 'in', stomp: true, move: -18, hip: [13, -13], torso: 30, head: -6, spin: 26, main: [18, -9, -2], weapon: [92, 0], grip: 1, footM: [-10, 0], footO: [14, 0], long: 1.1, sx: 1.08, sy: 0.88 },
  { f: DROP + 5, ease: 'drift', face: 'fierce', move: -18, hip: [12, -11], torso: 26, head: -10, spin: 22, main: [17, -10, 0], weapon: [96, 0], grip: 1, footM: [-10, 0], footO: [14, 0] },
  { f: DROP + 9, move: -18, hip: [-3, 1], torso: -6, head: 4, spin: -8, main: [3, -8, 11], weapon: [-6, 0], footM: [-4, 0], footO: [5, 0], squash: 1.02 },
  { f: DROP + 12, ease: 'out', move: -18 },
];


// A shot comes from the front, not from above: the chest goes back, and the head stays behind for a moment.
const pierced = { f: 0, ease: 'in' as const, 'hips.x': -5, 'hips.y': -4, 'hips.p': 20, 'neck.p': -14, 'head.p': -18, 'jaw.p': -44, 'tail1.p': 14, 'armL.p': -46, 'armR.p': -46, 'L.x': 8, 'R.x': -7, sx: 0.93, sy: 1.03 };
// The arrow of a natural 20: knocked over on its back. It slides, kicks with the legs, and rolls up again.
const onBack = (k: number) => ({ flip: 180, 'hips.y': 11, 'hips.p': -4, 'neck.p': 12, 'head.p': 10, 'jaw.p': -30, 'tail1.p': 6, 'L.x': k ? 14 : -4, 'L.y': k ? 30 : 22, 'R.x': k ? -6 : 12, 'R.y': k ? 22 : 30, 'armL.p': k ? -50 : 10, 'armR.p': k ? 10 : -50 });
const KNOCKED: DinoMove = {
  start: [{ f: 0 }, sees],
  strike: [pierced],
  recover: [
    { f: 1, ease: 'out', move: -30, rise: 24, flip: 46, 'hips.p': 6, 'neck.p': 24, 'head.p': 18, 'jaw.p': -48, 'L.x': 18, 'L.y': 14, 'R.x': 10, 'R.y': 10, 'armL.p': -45, 'armR.p': -45, sx: 1.04, sy: 1 },
    { f: 3, ease: 'drift', move: -88, rise: 26, flip: 128, 'hips.y': 6, 'neck.p': 12, 'head.p': 14, 'jaw.p': -44, 'L.x': 12, 'L.y': 22, 'R.x': 4, 'R.y': 18, 'armL.p': -45, 'armR.p': -45 },
    { f: 4, ease: 'drift', stomp: true, move: -116, ...onBack(0), sx: 1.1, sy: 0.88 },
    { f: 6, ease: 'out', move: -146, ...onBack(1) },
    { f: 8, move: -158, ...onBack(0) },
    { f: 10, ease: 'drift', move: -162, ...onBack(1) },
    { f: 12, ease: 'drift', move: -162, ...onBack(0) },
    // Swings the legs, and comes up
    { f: 14, move: -162, flip: 158, 'hips.y': 10, 'neck.p': 20, 'jaw.p': -14, 'L.y': 26, 'R.y': 26, 'L.x': 12, 'R.x': 12 },
    { f: 16, ease: 'in', move: -170, rise: 14, flip: 270, 'hips.y': 4, 'neck.p': -20, 'jaw.p': -14, 'L.y': 18, 'R.y': 18 },
    { f: 17, ease: 'in', stomp: true, move: -176, flip: 360, 'hips.y': -14, 'hips.p': -6, 'neck.p': -20, 'head.p': 10, 'L.x': 9, 'R.x': -7, sx: 1.06, sy: 0.9 },
    { f: 19, move: -176, flip: 360, 'hips.y': -5, 'neck.w': 12, 'head.w': 24, 'jaw.p': -14, 'L.x': 6, 'R.x': -5 },
    { f: 21, move: -176, flip: 360, 'hips.y': -4, 'neck.w': -12, 'head.w': -24, 'jaw.p': -14, 'L.x': 5, 'R.x': -4 },
    { f: 24, ease: 'out', move: -176, flip: 360 },
  ],
};
// The Spark of a natural 20: the spirit lifts it, holds it stiff in the air, shakes it, and lets it fall.
const floats = (f: number, rise: number, w: number): DinoKey => ({ f, ease: 'drift', tremble: 1, move: -8, rise, 'hips.y': 2, 'hips.p': 16, 'hips.w': w * 0.3, 'neck.p': 22, 'neck.w': w, 'head.p': 14, 'head.w': w, 'jaw.p': -46, 'tail1.p': 22, 'tail2.p': 10, 'L.x': 8 + w * 0.3, 'L.y': 4, 'R.x': -4 - w * 0.3, 'R.y': 2, 'armL.p': -50, 'armR.p': -50, sx: 0.95, sy: 1.08 });
const LIFTED: DinoMove = {
  start: [{ f: 0 }, sees],
  strike: [pierced],
  recover: [
    { ...floats(2, 40, 0), ease: 'out' },
    { ...floats(5, 88, 14), ease: 'out' },
    floats(7, 94, -16), floats(9, 98, 18), floats(11, 102, -18),
    { ...floats(DROP - 2, 112, 0), ease: 'out' },
    { f: DROP, ease: 'in', stomp: true, move: -8, 'hips.y': -27, 'hips.p': -3, 'neck.p': -28, 'head.p': 14, 'jaw.p': -34, 'tail1.p': -8, 'L.x': 22, 'R.x': 17, 'armL.p': -50, 'armR.p': -50, sx: 1.16, sy: 0.8 },
    { f: DROP + 1, ease: 'out', move: -8, rise: 10, 'hips.y': -20, 'neck.p': -8, 'jaw.p': -30, 'L.x': 19, 'L.y': 4, 'R.x': 14, 'R.y': 4, 'armL.p': -40, 'armR.p': -40, sx: 0.98, sy: 1.03 },
    { f: DROP + 2, ease: 'in', stomp: true, move: -8, 'hips.y': -27, 'hips.p': -3, 'neck.p': -36, 'head.p': 18, 'jaw.p': -14, 'L.x': 22, 'R.x': 17, 'armL.p': -50, 'armR.p': -50, sx: 1.06, sy: 0.92 },
    { f: DROP + 8, ease: 'drift', move: -8, 'hips.y': -27, 'hips.p': -3, 'neck.p': -38, 'head.p': 20, 'jaw.p': -8, 'L.x': 22, 'R.x': 17, 'armL.p': -50, 'armR.p': -50 },
    { f: DROP + 11, move: -8, 'hips.y': -9, 'hips.p': 8, 'neck.p': -10, 'jaw.p': -12, 'L.x': 8, 'R.x': -6 },
    { f: DROP + 13, move: -8, 'hips.y': -4, 'neck.w': 12, 'head.w': 24, 'jaw.p': -14, 'L.x': 6, 'R.x': -5 },
    { f: DROP + 15, move: -8, 'hips.y': -4, 'neck.w': -12, 'head.w': -24, 'jaw.p': -14, 'L.x': 5, 'R.x': -4 },
    { f: DROP + 18, ease: 'out', move: -8 },
  ],
};

export const HERO_ATTACKS = {
  club: { reach: 184, trail: 0, start: CHARGE.start, strike: CHARGE.strike, recover: { hit: CHARGE.recover }, target: { miss: LEAP3, hit: SHOVE3, natural20: TUMBLE3 } },
  bow: { reach: 430, impact: 56, shot: true, arrow: true, start: BOW.start, strike: BOW.strike, recover: { hit: BOW.recover }, target: { miss: times(LEAP3, 1.7), hit: { ...times(SHOVE3, 0.7), strike: [pierced] }, natural20: KNOCKED } },
  staff: { reach: 380, impact: 56, shot: true, trail: FLIGHT, haunt: DROP, start: STAFF.start, strike: STAFF.strike, recover: { hit: STAFF.recover, natural20: HAUNT }, target: { miss: times(LEAP3, 1.7), hit: { ...SHOVE3, strike: [pierced] }, natural20: LIFTED } },
} satisfies Record<string, HeroAttack>;
