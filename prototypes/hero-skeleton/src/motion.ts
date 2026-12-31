// PROTOTYPE - throwaway (JK-25). Attacks with weight and life. No three.js in here.
// Question: which rules make an attack look alive? Three versions next to the current one: ?cast=motion&version=A|B|C.
//   A "Weight": strong poses, a strike in one frame, and soft parts that follow late.
//   B "Cartoon": the same poses, pushed further, with stretch and squash.
//   C "Few strong poses": no frames in between. The poses hold, and the effects carry the impact.
//
// What is new against anims.ts and dinoanims.ts:
//   1. Key poses sit on whole frames, so the strongest poses are always drawn.
//   2. An attack has three parts: start, strike, recovery. A slow character stretches the start and the recovery, never the strike.
//   3. A hit holds the picture for some frames. A miss does not.
//   4. Code moves the soft parts (hair, beard, fur, cape, tail, gut, ferns) with springs. No key pose sets them.
import { animFor, faceAt, HOLD, REST } from './anims.ts';
import { anim3, steps } from './dinoanims.ts';
import { pt, solve3, project, type Pose as Pose3 } from './dinorig.ts';
import type { Dino } from './dinos.ts';
import type { Expr } from './faces.ts';
import { BUILDS, type Hero, type Hold } from './heroes.ts';
import { joints, type Given } from './heroes8.ts';
import { SKELETON as S, type Placed, type Pose, type Ramp, type Shape, type V } from './rig.ts';

export const FPS = 12;
export const VERSIONS = { A: 'Weight', B: 'Cartoon', C: 'Few strong poses' };
export type Version = keyof typeof VERSIONS;
export type Subject = 'club' | 'bow' | 'staff' | 'ram' | 'tail' | 'bite' | 'nip';
export const REACH = { club: 148, bite: 270 }; // where the target stands, in units on the ground
// JK-30: who fights whom. `clear` = how the target gets clear of a miss. The shape of the attack decides it:
//   a blow from above: back. An attack along a line (shot, headbutt, bite): aside. A sweep along the ground (tail): up.
export interface Fight {
  name: string;
  short: string; // on the touch button
  hero: string;
  weapon: string;
  dino: string;
  heroAttacks: boolean;
  reach: number; // in the scene
  clear: 'back' | 'aside' | 'up';
  dir: number; // the best direction for the attack
  bonus: number; // the numbers of the roll are only examples
  armor: number;
  view: V; // world units that must fit on a phone
  still: [units: number, up: number, zoom: number]; // the camera of a normal hit and a normal miss
  impact?: number; // height of the hit on the target
}
export const FIGHTS: Record<Subject, Fight> = {
  club: { name: 'Borr: club', short: 'club', hero: 'borr', weapon: 'club', dino: 'capskull', heroAttacks: true, reach: REACH.club + 36, clear: 'back', dir: 0, bonus: 5, armor: 14, view: [8, 5], still: [70, 8, 0.78] },
  bow: { name: 'Ulf: bow', short: 'bow', hero: 'ulf', weapon: 'bow', dino: 'capskull', heroAttacks: true, reach: 430, clear: 'aside', dir: 0, bonus: 5, armor: 14, view: [8.6, 5], still: [215, 10, 0.76], impact: 56 },
  staff: { name: 'Orm: staff (Spark)', short: 'staff', hero: 'orm', weapon: 'staff', dino: 'capskull', heroAttacks: true, reach: 380, clear: 'aside', dir: 0, bonus: 5, armor: 14, view: [8.2, 5], still: [190, 10, 0.78], impact: 56 },
  ram: { name: 'Capskull: headbutt', short: 'headbutt', hero: 'tikk', weapon: 'hammer', dino: 'capskull', heroAttacks: false, reach: 98, clear: 'aside', dir: 0, bonus: 5, armor: 14, view: [8, 5], still: [-34, 8, 0.8], impact: 50 },
  tail: { name: 'Honeyback: tail swing', short: 'tail', hero: 'tikk', weapon: 'hammer', dino: 'honeyback', heroAttacks: false, reach: 122, clear: 'up', dir: 0, bonus: 6, armor: 14, view: [8, 6], still: [30, 16, 0.76], impact: 36 },
  bite: { name: 'Boss Dino: bite', short: 'bite', hero: 'tikk', weapon: 'hammer', dino: 'boss', heroAttacks: false, reach: REACH.bite, clear: 'aside', dir: 45, bonus: 7, armor: 15, view: [10.4, 11], still: [135, 40, 0.84] },
  nip: { name: 'Nest-Nicker: bite', short: 'nick bite', hero: 'tikk', weapon: 'hammer', dino: 'nicker', heroAttacks: false, reach: 76, clear: 'aside', dir: 0, bonus: 4, armor: 14, view: [7, 4.5], still: [0, 4, 0.95], impact: 18 },
};
export const SUBJECTS = Object.keys(FIGHTS) as Subject[];
export const isNew = (s: Subject) => s !== 'club' && s !== 'bite'; // JK-30: only as a scene, without the version of before
export const isShot = (s: Subject) => s === 'bow' || s === 'staff';
export const FLIGHT = 4; // frames from the release of a shot to the hit. The same at every distance.
const DROP = 15; // frames after the hit: the spirit lets the target fall
const YANK = 9; // frames after the hit: the Nest-Nicker pulls the leg away
export interface Feel {
  push: number; // 1 = the poses as written, more = further from the rest pose
  held: boolean; // no frames in between
  overlap: number; // how much the soft parts follow late, 0 = not at all
  stretch: number; // 0 = no stretch and squash
  hold: number; // frames that a hit stands still
  rate: '12' | 'strike' | '24' | 'slow'; // frames per second. strike = 24 only in the strike. slow = 48 in the strike, for slow motion
  tempo: number; // more = a longer start and recovery. The strike does not change.
  hits: boolean; // false = the attack misses
}
export const FEEL: Record<Version, Omit<Feel, 'hits'>> = {
  A: { push: 1, held: false, overlap: 1, stretch: 0, hold: 2, rate: '12', tempo: 1.4 },
  B: { push: 1.35, held: false, overlap: 2.2, stretch: 2, hold: 2, rate: 'strike', tempo: 0.8 },
  C: { push: 1.25, held: true, overlap: 0, stretch: 0, hold: 6, rate: '12', tempo: 1 },
};

// ---------- The attacks as data ----------

// How a pose is reached. out: jumps there, then slows down. in: speeds up. drift: a slow, even move, for a pose that stands.
type Ease = 'out' | 'in' | 'drift';
type Key<P> = P & { f: number; ease?: Ease; face?: Expr; stomp?: boolean; tremble?: number; aside?: number };
interface Move<P> {
  start: Key<P>[]; // f = frame from the start
  strike: Key<P>[]; // f = frame before the hit, 0 = the hit. These frames do not change with the tempo.
  recover: Key<P>[]; // f = frame after the hit
}

const CLUB: Move<Partial<Pose>> = {
  start: [
    { f: 0, face: 'fierce' },
    // A short dip the other way first
    { f: 1, ease: 'out', hip: [3, -4], torso: 8, head: 4, spin: 10, main: [5, -13, 6], off: [4, -17, 6], weapon: [22, 6], footM: [-3, 0], footO: [3, 0], squash: 0.95, sx: 1.05, sy: 0.93 },
    // Coil: weight on the back foot, front foot up, club behind the head, shoulders turned away
    { f: 3, ease: 'out', face: 'shout', hip: [-10, -5], torso: -15, head: 10, spin: -44, main: [-8, 17, 6], off: [17, 3, 3], weapon: [-88, 8], footM: [-8, 0], footO: [7, 7], squash: 1.03, sx: 0.95, sy: 1.05 },
    { f: 6, ease: 'drift', tremble: 1, hip: [-12, -8], torso: -20, head: 14, spin: -52, main: [-10, 17, 6], off: [18, 6, 3], weapon: [-108, 8], footM: [-8, 0], footO: [8, 9], squash: 1, sx: 0.97, sy: 1.02 },
  ],
  strike: [
    // Drag: the hips and the front foot are already there, the club is still behind
    { f: 0.5, ease: 'in', stomp: true, hip: [7, -4], torso: 4, head: 2, spin: -10, main: [-2, 23, 2], off: [4, -6, 8], weapon: [-52, 4], footM: [-9, 0], footO: [15, 0], reach: 1.2, long: 1.25, sx: 1.08, sy: 1.08 },
    { f: 0, ease: 'in', hip: [14, -10], torso: 28, head: -4, spin: 40, main: [21, -6, -6], off: [-16, -6, 8], weapon: [98, -4], footM: [-9, 0], footO: [15, 0], squash: 0.95, reach: 1.1, long: 1.12, sx: 1.1, sy: 0.88 },
  ],
  recover: [
    { f: 1, ease: 'out', hip: [15, -12], torso: 34, head: -2, spin: 50, main: [16, -10, -10], off: [-18, -3, 8], weapon: [116, -22], footM: [-9, 1], footO: [15, 0], squash: 0.92, sx: 1.04, sy: 0.95 },
    { f: 4, ease: 'out', face: 'fierce', hip: [13, -10], torso: 28, head: -6, spin: 42, main: [15, -12, -8], off: [-10, -12, 8], weapon: [122, -24], footM: [-9, 0], footO: [15, 0], squash: 0.94 },
    // The way back goes past the rest pose
    { f: 7, hip: [-3, 1], torso: -5, head: 4, spin: -8, main: [5, -9, 10], off: [2, -18, 7], weapon: [26, 10], footM: [-3, 0], footO: [4, 3], squash: 1.02 },
    { f: 9, ease: 'out' },
  ],
};

const BITE: Move<{ [channel: string]: any }> = {
  start: [
    { f: 0 },
    { f: 1.6, ease: 'out', 'hips.x': 3, 'hips.y': -8, 'hips.p': -7, 'neck.p': -14, 'head.p': 6, 'jaw.p': -2, sx: 1.03, sy: 0.95 },
    // Rears up on one leg
    { f: 4, ease: 'out', 'hips.x': -11, 'hips.y': 2, 'hips.p': 27, 'chest.p': 5, 'neck.p': 24, 'head.p': -36, 'jaw.p': -18, 'tail1.p': 2, 'R.x': 12, 'R.y': 15, 'L.x': -5, 'armL.p': 26, 'armR.p': 26, sx: 0.95, sy: 1.07 },
    // Stomps and sinks: a spring under load
    { f: 5.6, ease: 'in', stomp: true, 'hips.x': -15, 'hips.y': -12, 'hips.p': 14, 'chest.p': 6, 'neck.p': 38, 'head.p': -38, 'jaw.p': -30, 'tail1.p': 4, 'R.x': 14, 'L.x': -7, 'armL.p': 10, 'armR.p': 10, sx: 1.06, sy: 0.93 },
    { f: 12.4, ease: 'drift', tremble: 1, 'hips.x': -21, 'hips.y': -15, 'hips.p': 17, 'chest.p': 8, 'neck.p': 48, 'head.p': -44, 'head.x': -3, 'jaw.p': -52, 'tail1.p': 5, 'tail2.p': 3, 'R.x': 14, 'L.x': -7, 'belly.s': 0.08, 'armL.p': 30, 'armR.p': 30, sx: 1.04, sy: 0.96 },
  ],
  strike: [
    // Leap: the whole body is one long line, both feet off the ground
    { f: 1, ease: 'in', move: 17, 'hips.x': 6, 'hips.y': 5, 'hips.p': -4, 'chest.p': -4, 'chest.x': 4, 'neck.p': -8, 'neck.x': 4, 'head.p': 10, 'head.x': 9, 'jaw.p': -62, 'tail1.p': -4, 'R.x': 24, 'R.y': 11, 'L.x': -20, 'L.y': 9, 'armL.p': -30, 'armR.p': -30, sx: 1.05, sy: 0.98 },
    { f: 0, ease: 'in', stomp: true, move: 32, 'hips.x': 13, 'hips.y': -13, 'hips.p': -19, 'chest.p': -8, 'neck.p': -26, 'head.p': 30, 'head.x': 3, 'jaw.p': 5, 'tail1.p': -10, 'R.x': 24, 'L.x': -10, 'armL.p': 20, 'armR.p': 20, sx: 1.07, sy: 0.92 },
  ],
  recover: [
    // Bites down and shakes the prey
    { f: 1, ease: 'out', move: 32, 'hips.x': 13, 'hips.y': -16, 'hips.p': -20, 'chest.p': -9, 'neck.p': -26, 'neck.w': 14, 'head.p': 27, 'head.w': 12, 'jaw.p': 4, 'tail1.p': -10, 'R.x': 24, 'L.x': -10 },
    { f: 2.2, move: 32, 'hips.x': 12, 'hips.y': -15, 'hips.p': -19, 'chest.p': -8, 'neck.p': -26, 'neck.w': -15, 'head.p': 24, 'head.w': -13, 'jaw.p': 2, 'tail1.p': -8, 'R.x': 24, 'L.x': -10 },
    // Heaves the head up, and goes back in two steps
    { f: 4.6, move: 28, 'hips.x': 2, 'hips.y': -5, 'hips.p': 8, 'neck.p': 16, 'head.p': -12, 'jaw.p': -14, 'R.x': 14, 'L.x': -8, 'L.y': 0 },
    { f: 6.4, move: 17, 'hips.x': -3, 'hips.y': -1, 'hips.p': 5, 'neck.p': 8, 'head.p': -8, 'jaw.p': -4, 'R.x': 2, 'R.y': 9, 'L.x': -5 },
    { f: 8, move: 5, 'hips.x': 0, 'hips.y': -4, 'neck.p': -5, 'head.p': 4, 'R.x': -3, 'L.x': 2, 'L.y': 7 },
    { f: 9.4, ease: 'out' },
  ],
};

// The jump of a target when the attack roll misses: one for each skeleton. The strike of the attack is at f = 0.
// move = units on the ground, rise = units above the ground.
// A Hero turns and leaps aside, so the face shows. aside = how many steps of 45 degrees the Hero has turned to the side.
type Travel = { move?: number; rise?: number };
const LEAP: Move<Partial<Pose> & Travel> = {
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
// A Dino on two legs hops back and keeps its eyes on the attacker.
const LEAP3: Move<{ [channel: string]: any }> = {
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

// ----- Cinema: the same club attack as a small scene -----

// Borr runs in, jumps, and strikes from above. The move ends at 0, the place where the club reaches the target.
const CHARGE: Move<Partial<Pose> & Travel> = {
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
// What a hit does to a Dino on two legs. It looks up, takes the hit, and flies back. shove = on its feet, tumble = head over heels.
const sees = { f: 4, ease: 'out' as const, 'hips.x': -7, 'hips.y': -6, 'hips.p': 14, 'neck.p': 18, 'head.p': 8, 'jaw.p': -24, 'tail1.p': 5, 'armL.p': -24, 'armR.p': -24, sx: 0.98, sy: 1.02 };
const takes = { f: 0, ease: 'in' as const, 'hips.x': 2, 'hips.y': -17, 'hips.p': -6, 'neck.p': -28, 'head.p': -10, 'jaw.p': -30, 'tail1.p': -14, 'armL.p': 30, 'armR.p': 30, 'L.x': 8, 'R.x': -8, sx: 1.12, sy: 0.84 };
const SHOVE3: Move<{ [channel: string]: any }> = {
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
const TUMBLE3: Move<{ [channel: string]: any }> = {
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

// ----- Cinema: the bite of the Boss Dino -----

// It runs in with three heavy steps and bites. `move` ends at 0. The jaws are then at the waist of the target, not at the ground.
type Move3 = Move<{ [channel: string]: any }>;
const step3 = (front: 'L' | 'R', f: number, move: number, jaw: number): Key<{ [channel: string]: any }>[] => {
  const back = front === 'L' ? 'R' : 'L';
  return [
    // The foot falls down fast, and the body goes up slowly over it
    { f, ease: 'in', stomp: true, move, 'hips.y': -10, 'hips.p': -9, 'neck.p': -12, 'head.p': 14, 'jaw.p': jaw, [front + '.x']: 13, [back + '.x']: -13, sx: 1.03, sy: 0.96 },
    { f: f + 1, ease: 'out', move: move + 13, 'hips.y': 1, 'hips.p': -3, 'neck.p': -5, 'head.p': 8, 'jaw.p': jaw - 4, [front + '.x']: 2, [back + '.x']: -2, [back + '.y']: 11, sx: 0.98, sy: 1.03 },
  ];
};
const RUSH: Pick<Move3, 'start' | 'strike'> = {
  start: [
    { f: 0, move: -122, 'neck.p': 4 },
    { f: 1, ease: 'out', move: -120, 'hips.y': -8, 'hips.p': -6, 'neck.p': -12, 'head.p': 8, 'jaw.p': -8, 'R.x': -4 },
    ...step3('L', 3, -94, -12),
    ...step3('R', 6, -64, -16),
    ...step3('L', 9, -36, -20),
    // Loads the neck, with the jaws wide open
    { f: 11, ease: 'out', move: -28, 'hips.x': -10, 'hips.y': -13, 'hips.p': 10, 'chest.p': 5, 'neck.p': 36, 'head.p': -32, 'jaw.p': -40, 'L.x': -4, 'R.x': 12, 'armL.p': 26, 'armR.p': 26, sx: 1.04, sy: 0.95 },
    { f: 13, ease: 'drift', tremble: 1, move: -26, 'hips.x': -14, 'hips.y': -15, 'hips.p': 13, 'chest.p': 6, 'neck.p': 42, 'head.p': -36, 'jaw.p': -50, 'L.x': -5, 'R.x': 13, 'armL.p': 30, 'armR.p': 30, sx: 1.04, sy: 0.95 },
  ],
  strike: [
    { f: 1, ease: 'in', move: -10, 'hips.x': 4, 'hips.y': 2, 'hips.p': -2, 'chest.p': -3, 'chest.x': 3, 'neck.p': -4, 'neck.x': 3, 'head.p': 8, 'head.x': 6, 'jaw.p': -56, 'R.x': 22, 'R.y': 10, 'L.x': -18, 'L.y': 8, 'armL.p': -30, 'armR.p': -30, sx: 1.05, sy: 0.98 },
    { f: 0, ease: 'in', stomp: true, move: 0, 'hips.x': 10, 'hips.y': -11, 'hips.p': -9, 'chest.p': -4, 'neck.p': -14, 'head.p': 14, 'head.x': 2, 'jaw.p': -4, 'tail1.p': -8, 'R.x': 22, 'L.x': -12, 'armL.p': 20, 'armR.p': 20, sx: 1.06, sy: 0.94 },
  ],
};
// A normal hit: the snout pushes the target away. It looks after it and growls.
const SNAP: Move3['recover'] = [
  { f: 1, ease: 'out', move: 5, 'hips.x': 12, 'hips.y': -13, 'hips.p': -11, 'neck.p': -15, 'head.p': 12, 'jaw.p': 4, 'tail1.p': -8, 'R.x': 20, 'L.x': -14 },
  { f: 3, move: 6, 'hips.x': 9, 'hips.y': -11, 'hips.p': -8, 'neck.p': -12, 'neck.w': 9, 'head.p': 10, 'head.w': 10, 'jaw.p': 3, 'R.x': 20, 'L.x': -14 },
  { f: 6, move: 2, 'hips.x': 0, 'hips.y': -4, 'hips.p': 8, 'neck.p': 16, 'head.p': -14, 'jaw.p': -28, 'R.x': 14, 'L.x': -8, 'armL.p': -16, 'armR.p': -16 },
  { f: 10, ease: 'drift', tremble: 0.7, move: 2, 'hips.x': -2, 'hips.y': -5, 'hips.p': 10, 'neck.p': 19, 'head.p': -16, 'jaw.p': -32, 'R.x': 14, 'L.x': -8, 'armL.p': -20, 'armR.p': -20 },
  { f: 13, ease: 'out', move: 2, 'hips.y': -2, 'jaw.p': -6, 'R.x': 6, 'L.x': -4 },
];
// A natural 20: it lifts the target by the legs, shakes it, takes a swing from below, and throws it away.
// hang = where the body of the target points: 0 = away from the Dino, -90 = down. hang.w = sideways. The body is late, like everything soft.
const RELEASE = 14; // frames after the hit
const HURL: Move3['recover'] = [
  { f: 1, ease: 'out', move: 3, 'hips.x': 11, 'hips.y': -14, 'hips.p': -11, 'neck.p': -16, 'head.p': 12, 'tail1.p': -8, 'R.x': 21, 'L.x': -13, hang: 12, sx: 1.04, sy: 0.95 },
  { f: 4, move: 0, 'hips.x': -4, 'hips.y': 0, 'hips.p': 15, 'chest.p': 4, 'neck.p': 24, 'head.p': -20, 'R.x': 13, 'L.x': -9, 'armL.p': 20, 'armR.p': 20, hang: -70, sx: 0.97, sy: 1.05 },
  { f: 6, stomp: true, move: 0, 'hips.x': -2, 'hips.y': -5, 'hips.p': 9, 'chest.w': 2, 'neck.p': 12, 'neck.w': 8, 'head.p': -2, 'head.w': 6, 'R.x': 13, 'L.x': -9, hang: -125, 'hang.w': -35 },
  { f: 8, move: 0, 'hips.x': -2, 'hips.y': -4, 'hips.p': 14, 'chest.w': -2, 'neck.p': 24, 'neck.w': -8, 'head.p': -20, 'head.w': -6, 'R.x': 13, 'L.x': -9, hang: -45, 'hang.w': 35 },
  { f: 10, stomp: true, move: 0, 'hips.x': -2, 'hips.y': -5, 'hips.p': 9, 'chest.w': 2, 'neck.p': 12, 'neck.w': 8, 'head.p': -2, 'head.w': 6, 'R.x': 13, 'L.x': -9, hang: -125, 'hang.w': -35 },
  { f: 12, ease: 'out', move: -5, 'hips.x': -10, 'hips.y': -14, 'hips.p': -4, 'chest.p': -3, 'neck.p': -14, 'head.p': 2, 'tail1.p': 6, 'R.x': 16, 'L.x': -6, hang: -40, sx: 1.05, sy: 0.94 },
  { f: 13, ease: 'in', move: 0, 'hips.x': 0, 'hips.y': -7, 'hips.p': 4, 'neck.p': -2, 'head.p': -2, 'R.x': 17, 'L.x': -10, hang: -120 },
  { f: RELEASE, ease: 'out', stomp: true, move: 6, hang: -20, 'hips.x': 9, 'hips.y': 1, 'hips.p': 13, 'chest.p': 4, 'neck.p': 12, 'neck.x': 3, 'head.p': -6, 'head.x': 4, 'jaw.p': -40, 'tail1.p': -10, 'R.x': 18, 'L.x': -14, 'armL.p': -34, 'armR.p': -34, sx: 0.96, sy: 1.07 },
  { f: RELEASE + 2, ease: 'out', move: 7, 'hips.x': 6, 'hips.y': 0, 'hips.p': 19, 'chest.p': 6, 'neck.p': 22, 'head.p': -10, 'jaw.p': -50, 'tail1.p': -4, 'R.x': 17, 'L.x': -15, 'armL.p': -40, 'armR.p': -40, sx: 0.98, sy: 1.03 },
  // Looks after it, and roars
  { f: RELEASE + 6, move: 6, 'hips.x': 2, 'hips.y': -7, 'hips.p': 4, 'neck.p': 6, 'head.p': -4, 'jaw.p': -30, 'R.x': 16, 'L.x': -12 },
  { f: RELEASE + 8, ease: 'out', move: 6, 'hips.x': 6, 'hips.y': -9, 'hips.p': 0, 'neck.p': 4, 'head.p': -2, 'jaw.p': -48, 'R.x': 16, 'L.x': -12, 'armL.p': -30, 'armR.p': -30, sx: 1.03, sy: 0.97 },
  { f: RELEASE + 14, ease: 'drift', tremble: 1, move: 6, 'hips.x': 7, 'hips.y': -9, 'hips.p': 0, 'neck.p': 5, 'head.p': -3, 'jaw.p': -52, 'R.x': 16, 'L.x': -12, 'armL.p': -34, 'armR.p': -34, sx: 1.03, sy: 0.97 },
  { f: RELEASE + 18, ease: 'out', move: 6, 'hips.y': -2, 'jaw.p': -6, 'R.x': 10, 'L.x': -6 },
];

// The Hero on the other side of the bite. flip = the body turns over, in degrees, backwards. sink = lower than standing, for a body on the ground.
type Thrown = Move<Partial<Pose> & Travel & { flip?: number; sink?: number }>;
const braces: Thrown['start'] = [
  { f: 0, face: 'worried' },
  { f: 4, ease: 'out', face: 'surprised', hip: [-6, -6], torso: -14, head: 8, main: [10, 6, 12], off: [13, 8, 10], weapon: [-20, 30], footM: [-9, 0], footO: [5, 0], sx: 0.97, sy: 1.02 },
];
const bitten: Thrown['strike'] = [{ f: 0, ease: 'in', face: 'hurt', hip: [-9, -5], torso: 26, head: -14, main: [17, 4, 12], off: [18, 6, 10], weapon: [40, 30], footM: [2, 0], footO: [9, 3], sx: 1.08, sy: 0.9 }];
const STAGGER: Thrown = {
  start: braces,
  strike: bitten,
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
// aside = the drawing turns to the side of the camera, so the face shows.
/** `from` = where the flight starts, on the ground and above it. */
function flung(from: { move: number; rise: number }, RELEASE: number, FAR: number, AIR: number, high: number, turns = 0): Thrown {
  // RELEASE, AIR = frames. FAR, high = units. turns = more turns in the air
  const star = (i: number) => (i % 2 ? { main: [13, 15, 15], off: [-10, 16, 15], footM: [13, 10], footO: [-11, 7] } : { main: [-9, 16, 15], off: [14, 13, 15], footM: [-10, 8], footO: [14, 11] }) as Partial<Pose>;
  const flat2 = { sink: -19, weapon: [70, 40] as V, flip: -270 }; // on the back
  return {
    start: braces,
    strike: bitten,
    recover: [
      ...(RELEASE > 1 ? [{ f: 1, ease: 'out' as Ease, ...from }] : []),
      { f: RELEASE, ease: 'drift', aside: 2, face: 'shout', ...from, flip: 110 + 360 * turns, ...star(0), torso: -10 },
      ...Array.from({ length: AIR - 1 }, (_, k): Thrown['recover'][number] => {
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

// ----- JK-30: the other attacks, all as scenes -----

// A shot has no run. The weight comes from the load (a long draw that trembles), the snap, and the hit on the other side.
// The strike of a shot is the release and the flight. So the die stops when the shot is fully loaded.
type Shoots = Move<Partial<Pose> & Travel & { glow?: number }>;
const BOW: Shoots = {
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
const STAFF: Shoots = {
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
const HAUNT: Shoots['recover'] = [
  { f: 2, ease: 'out', face: 'shout', move: -18, hip: [-5, 1], torso: -12, head: 6, spin: -10, main: [6, 18, 2], weapon: [6, 0], grip: 1, footM: [-9, 0], footO: [9, 0], glow: 0.7, sx: 0.96, sy: 1.05 },
  { f: DROP - 2, ease: 'drift', tremble: 1.2, move: -18, hip: [-8, 2], torso: -18, head: 10, spin: -20, main: [2, 19, 2], weapon: [-14, 0], grip: 1, footM: [-9, 0], footO: [9, 0], glow: 1, sx: 0.98, sy: 1.04 },
  { f: DROP, ease: 'in', stomp: true, move: -18, hip: [13, -13], torso: 30, head: -6, spin: 26, main: [18, -9, -2], weapon: [92, 0], grip: 1, footM: [-10, 0], footO: [14, 0], long: 1.1, sx: 1.08, sy: 0.88 },
  { f: DROP + 5, ease: 'drift', face: 'fierce', move: -18, hip: [12, -11], torso: 26, head: -10, spin: 22, main: [17, -10, 0], weapon: [96, 0], grip: 1, footM: [-10, 0], footO: [14, 0] },
  { f: DROP + 9, move: -18, hip: [-3, 1], torso: -6, head: 4, spin: -8, main: [3, -8, 11], weapon: [-6, 0], footM: [-4, 0], footO: [5, 0], squash: 1.02 },
  { f: DROP + 12, ease: 'out', move: -18 },
];

// Capskull: roars, drops its head, paws the ground twice, and runs. The head stays down all the way: this line is the warning.
const paw = (up: boolean) => ({ 'hips.x': -10, 'hips.y': up ? -8 : -11, 'hips.p': -5, 'neck.p': -46, 'head.p': -14, 'tail1.p': -14, 'R.x': up ? 10 : -13, 'R.y': up ? 8 : 0, 'L.x': 3, sx: 1.03, sy: 0.96 });
const gallop = (front: 'L' | 'R', f: number, move: number, far: number): Move3['start'] => {
  const back = front === 'L' ? 'R' : 'L';
  return [
    { f, ease: 'drift', stomp: true, move, 'hips.y': -8, 'hips.p': -10, 'neck.p': -38, 'head.p': -14, 'tail1.p': -8, [front + '.x']: 17, [back + '.x']: -17, [back + '.y']: 4, sx: 1.04, sy: 0.95 },
    { f: f + 1, ease: 'drift', move: move + far, rise: 5, 'hips.y': 2, 'hips.p': -6, 'neck.p': -40, 'head.p': -14, 'tail1.p': 2, [front + '.x']: -2, [back + '.x']: 4, [back + '.y']: 12, sx: 0.98, sy: 1.03 },
  ];
};
const RAM: Pick<Move3, 'start' | 'strike'> = {
  start: [
    { f: 0, move: -222 },
    { f: 2, ease: 'out', move: -226, 'hips.x': -5, 'hips.y': 1, 'hips.p': 18, 'neck.p': 16, 'head.p': 0, 'jaw.p': -36, 'armL.p': -24, 'armR.p': -24, sx: 0.96, sy: 1.05 },
    { f: 4, ease: 'out', move: -230, ...paw(true) },
    { f: 5, ease: 'in', stomp: true, move: -230, ...paw(false) },
    { f: 6, ease: 'out', move: -230, ...paw(true) },
    { f: 7, ease: 'in', stomp: true, move: -230, ...paw(false) },
    ...gallop('L', 9, -198, 30),
    ...gallop('R', 11, -134, 34),
    ...gallop('L', 13, -64, 34),
  ],
  strike: [
    // The last step is a jump, with the dome in front
    { f: 1, ease: 'drift', move: -14, rise: 6, 'hips.x': 2, 'hips.y': -4, 'hips.p': -12, 'neck.p': -40, 'head.p': -12, 'tail1.p': 0, 'R.x': 18, 'R.y': 8, 'L.x': -18, 'L.y': 4, sx: 1.06, sy: 0.96 },
    { f: 0, ease: 'in', stomp: true, move: 0, 'hips.x': 10, 'hips.y': -5, 'hips.p': -8, 'neck.p': -34, 'head.p': -14, 'tail1.p': -10, 'R.x': 17, 'L.x': -17, sx: 0.94, sy: 1.04 },
  ],
};
// A hit stops it. It bounces back and shakes its head.
const BUMP: Move3['recover'] = [
  { f: 1, ease: 'out', move: -8, rise: 6, 'hips.x': -4, 'hips.p': 12, 'neck.p': 8, 'head.p': 8, 'jaw.p': -20, 'R.x': 12, 'L.x': -4, sx: 1.03, sy: 0.98 },
  { f: 3, stomp: true, move: -22, 'hips.x': -6, 'hips.y': -10, 'hips.p': 4, 'neck.p': -14, 'head.p': 4, 'head.w': 18, 'jaw.p': -12, 'R.x': 10, 'L.x': -8, sx: 1.03, sy: 0.95 },
  { f: 5, move: -22, 'hips.y': -7, 'neck.p': -10, 'neck.w': 8, 'head.w': -24, 'jaw.p': -14, 'R.x': 8, 'L.x': -6 },
  { f: 7, move: -22, 'hips.y': -4, 'neck.p': -4, 'neck.w': -6, 'head.w': 18, 'jaw.p': -8, 'R.x': 5, 'L.x': -4 },
  { f: 10, ease: 'out', move: -22 },
];
// A natural 20: the head goes up under the target and throws it high into the air. Then it roars.
const BUCK: Move3['recover'] = [
  { f: 1, ease: 'out', stomp: true, move: 12, 'hips.x': 8, 'hips.y': 5, 'hips.p': 26, 'chest.p': 4, 'neck.p': 34, 'head.p': 8, 'jaw.p': -6, 'tail1.p': -14, 'R.x': 14, 'L.x': -10, 'armL.p': -40, 'armR.p': -40, sx: 0.94, sy: 1.09 },
  { f: 5, ease: 'drift', move: 13, 'hips.x': 4, 'hips.y': 3, 'hips.p': 24, 'neck.p': 34, 'head.p': 4, 'jaw.p': -18, 'tail1.p': -10, 'R.x': 14, 'L.x': -10, 'armL.p': -34, 'armR.p': -34, sx: 0.98, sy: 1.04 },
  { f: 8, stomp: true, move: 13, 'hips.y': -10, 'hips.p': 2, 'neck.p': -8, 'jaw.p': -16, 'R.x': 12, 'L.x': -8, sx: 1.04, sy: 0.94 },
  { f: 11, ease: 'out', move: 13, 'hips.x': 4, 'hips.y': -5, 'hips.p': 8, 'neck.p': 12, 'head.p': -4, 'jaw.p': -44, 'R.x': 12, 'L.x': -8, 'armL.p': -26, 'armR.p': -26 },
  { f: 17, ease: 'drift', tremble: 1, move: 13, 'hips.x': 5, 'hips.y': -5, 'hips.p': 8, 'neck.p': 13, 'head.p': -5, 'jaw.p': -48, 'R.x': 12, 'L.x': -8, 'armL.p': -30, 'armR.p': -30 },
  { f: 21, ease: 'out', move: 13 },
];
// A miss: it cannot stop. It runs through the place of the target, brakes, and looks for the target.
const PAST: Move3['recover'] = [
  { f: 1, ease: 'drift', move: 34, rise: 4, 'hips.y': 1, 'hips.p': -8, 'neck.p': -38, 'head.p': -14, 'R.x': -2, 'L.x': 4, 'L.y': 12 },
  { f: 2, ease: 'drift', stomp: true, move: 66, 'hips.y': -8, 'hips.p': -10, 'neck.p': -34, 'head.p': -10, 'L.x': 17, 'R.x': -17, sx: 1.04, sy: 0.95 },
  { f: 4, ease: 'out', stomp: true, move: 104, 'hips.x': -11, 'hips.y': -13, 'hips.p': 20, 'neck.p': 10, 'head.p': -8, 'jaw.p': -26, 'tail1.p': 12, 'L.x': 18, 'R.x': 13, 'armL.p': -40, 'armR.p': -40, sx: 0.98, sy: 0.98 },
  { f: 6, ease: 'out', move: 116, 'hips.x': -5, 'hips.y': -8, 'hips.p': 8, 'neck.p': -4, 'jaw.p': -14, 'L.x': 12, 'R.x': 2 },
  { f: 8, move: 116, 'hips.y': -3, 'neck.w': 18, 'head.w': 32, 'jaw.p': -8, 'L.x': 6 },
  { f: 11, move: 116, 'hips.y': -3, 'neck.w': -18, 'head.w': -32, 'jaw.p': -8, 'L.x': 6 },
  { f: 14, ease: 'out', move: 116 },
];

// Honeyback turns its back to the target. Three signs tell the player what comes: the turned back,
// the tail with the spikes that stands up, and the tail that shakes two times. (A flat head cannot look back over the shoulder: it folds.) `turn` = degrees that the whole Dino has turned.
const pace4 = (a: 'L' | 'R', f: number, move: number): Move3['start'] => {
  const b = a === 'L' ? 'R' : 'L';
  return [
    { f, ease: 'in', stomp: true, move, 'hips.y': -5, 'neck.p': -10, 'head.p': 6, [`F${a}.x`]: 10, [`B${b}.x`]: 10, [`F${b}.x`]: -8, [`B${a}.x`]: -8, sx: 1.03, sy: 0.96 },
    { f: f + 1, ease: 'out', move: move + 12, 'hips.y': 1, 'neck.p': -4, [`F${b}.y`]: 9, [`B${a}.y`]: 9, sx: 0.99, sy: 1.02 },
  ];
};
const looksBack = { 'neck.w': -10, 'head.w': -8, 'neck.p': 8, 'head.p': 2 };
const tailUp = (w: number) => ({ 'tail1.p': -34, 'tail2.p': -20, 'tail3.p': -8, 'tail1.w': -22, 'tail2.w': -16 + w * 0.4, 'tail3.w': -12 + w });
const SWING: Move3 = {
  start: [
    { f: 0, move: -104 },
    ...pace4('L', 2, -76),
    ...pace4('R', 4, -44),
    { f: 6, ease: 'out', move: -14, turn: 62, 'hips.y': 2, 'neck.w': 10, 'tail1.w': 14, 'FL.y': 12, 'FR.y': 8, 'BL.x': 4, 'tail1.p': -10, sx: 0.98, sy: 1.04 },
    { f: 8, ease: 'in', stomp: true, move: 0, turn: 138, 'hips.y': -9, ...looksBack, ...tailUp(0), 'tail1.w': 6, sx: 1.05, sy: 0.92 },
    { f: 10, ease: 'out', move: 0, turn: 134, 'hips.y': -5, 'hips.p': 4, ...looksBack, ...tailUp(-24) },
    { f: 11, move: 0, turn: 134, 'hips.y': -5, 'hips.p': 4, ...looksBack, ...tailUp(24) },
    { f: 12, move: 0, turn: 133, 'hips.y': -5, 'hips.p': 4, ...looksBack, ...tailUp(-24) },
    { f: 13, move: 0, turn: 132, 'hips.y': -6, 'hips.p': 4, ...looksBack, ...tailUp(20) },
    { f: 15, ease: 'out', tremble: 0.6, move: 0, turn: 122, 'hips.y': -9, 'hips.p': 2, ...looksBack, 'tail1.p': -26, 'tail2.p': -14, 'tail1.w': -34, 'tail2.w': -26, 'tail3.w': -18, sx: 1.04, sy: 0.95 },
  ],
  strike: [
    // The body turns first. The tail is still behind, and comes down.
    { f: 1, ease: 'in', turn: 158, 'hips.y': -4, 'neck.w': 8, 'tail1.p': 2, 'tail2.p': 2, 'tail1.w': -38, 'tail2.w': -30, 'tail3.w': -24, 'FL.y': 7, 'BR.y': 5, sx: 1.05, sy: 0.97 },
    { f: 0, ease: 'in', stomp: true, turn: 190, 'hips.y': -7, 'neck.w': 16, 'tail1.p': 16, 'tail2.p': 10, 'tail3.p': 6, 'tail1.w': -6, 'tail2.w': -8, 'tail3.w': -10, 'FL.y': 3, sx: 1.08, sy: 0.94 },
  ],
  recover: [
    { f: 1, ease: 'out', turn: 226, 'hips.y': -7, 'neck.w': 18, 'tail1.p': 12, 'tail2.p': 6, 'tail1.w': 18, 'tail2.w': 22, 'tail3.w': 20, 'FR.y': 6, sx: 1.05, sy: 0.96 },
    { f: 3, ease: 'out', stomp: true, turn: 244, 'hips.y': -10, 'neck.w': 14, 'tail1.p': 2, 'tail1.w': 30, 'tail2.w': 26, 'tail3.w': 18, sx: 1.04, sy: 0.94 },
    { f: 6, ease: 'drift', turn: 246, 'hips.y': -6, 'neck.w': 10, 'tail1.w': 16, 'tail2.w': 10 },
    { f: 9, turn: 300, 'hips.y': 1, 'neck.w': 14, 'FL.y': 10, 'BR.y': 8, 'tail1.w': -10 },
    { f: 12, stomp: true, turn: 356, 'hips.y': -7, 'neck.p': -6, 'jaw.p': -10, sx: 1.03, sy: 0.96 },
    { f: 15, ease: 'out', turn: 360 },
  ],
};

// Nest-Nicker: two quick hops, and a bite in the shin.
const hop3 = (f: number, from: number, to: number): Move3['start'] => [
  { f, ease: 'out', move: (from + to) / 2, rise: 26, 'hips.y': 3, 'hips.p': 10, 'neck.p': 4, 'jaw.p': -18, 'L.x': 8, 'L.y': 11, 'R.x': 2, 'R.y': 14, 'armL.p': -40, 'armR.p': -40, 'tail1.p': 8, sx: 0.95, sy: 1.07 },
  { f: f + 1, ease: 'in', stomp: true, move: to, 'hips.y': -10, 'hips.p': -8, 'neck.p': -14, 'head.p': 12, 'L.x': 6, 'R.x': -5, 'armL.p': 18, 'armR.p': 18, 'tail1.p': -8, sx: 1.07, sy: 0.9 },
];
const NIP: Pick<Move3, 'start' | 'strike'> = {
  start: [
    { f: 0, move: -148 },
    { f: 1, ease: 'out', move: -150, 'hips.y': -10, 'neck.p': -14, 'head.p': 8, sx: 1.05, sy: 0.92 },
    ...hop3(3, -150, -94),
    ...hop3(6, -94, -40),
    // Ducks, and shows the teeth
    { f: 9, ease: 'out', move: -44, 'hips.x': -9, 'hips.y': -11, 'hips.p': 10, 'neck.p': 22, 'head.p': -26, 'jaw.p': -40, 'R.x': 8, 'L.x': -4, 'armL.p': 30, 'armR.p': 30, sx: 1.04, sy: 0.94 },
    { f: 12, ease: 'drift', tremble: 1, move: -44, 'hips.x': -12, 'hips.y': -13, 'hips.p': 12, 'neck.p': 26, 'head.p': -30, 'jaw.p': -48, 'R.x': 9, 'L.x': -5, 'armL.p': 34, 'armR.p': 34, sx: 1.05, sy: 0.93 },
  ],
  strike: [
    { f: 1, ease: 'in', move: -18, rise: 6, 'hips.x': 4, 'hips.p': -20, 'neck.p': -38, 'head.p': 26, 'jaw.p': -52, 'R.x': 18, 'R.y': 8, 'L.x': -16, 'L.y': 8, 'armL.p': -30, 'armR.p': -30, 'tail1.p': 6, sx: 1.12, sy: 0.94 },
    { f: 0, ease: 'in', stomp: true, move: 0, 'hips.x': 8, 'hips.y': -9, 'hips.p': -24, 'neck.p': -46, 'head.p': 30, 'jaw.p': 2, 'R.x': 16, 'L.x': -12, 'armL.p': 20, 'armR.p': 20, 'tail1.p': -14, sx: 1.05, sy: 0.93 },
  ],
};
const NIP_OFF: Move3['recover'] = [
  { f: 1, move: 0, 'hips.x': 7, 'hips.y': -9, 'hips.p': -24, 'neck.p': -44, 'neck.w': 12, 'head.p': 28, 'head.w': 14, 'jaw.p': 2, 'R.x': 16, 'L.x': -12 },
  { f: 2, move: 0, 'hips.x': 6, 'hips.y': -9, 'hips.p': -22, 'neck.p': -42, 'neck.w': -12, 'head.p': 28, 'head.w': -14, 'jaw.p': 2, 'R.x': 16, 'L.x': -12 },
  ...hop3(4, 0, -58),
  { f: 8, ease: 'out', move: -58, 'hips.p': 10, 'neck.p': 16, 'head.p': -6, 'jaw.p': -34, 'armL.p': -24, 'armR.p': -24, sx: 0.97, sy: 1.04 },
  { f: 11, ease: 'out', move: -58 },
];
// A natural 20: too small to lift the target. It holds the leg, pulls two times, and pulls the target off its feet.
const pull = (f: number, move: number, back: number): Key<{ [channel: string]: any }> => ({ f, ease: 'out', stomp: true, move, 'hips.x': -10 * back, 'hips.y': -12, 'hips.p': -12 + 14 * back, 'neck.p': -40, 'head.p': 26 + 10 * back, 'jaw.p': 2, 'R.x': 14, 'L.x': 8 * back, 'armL.p': 24, 'armR.p': 24, 'tail1.p': 10, sx: 1.1, sy: 0.93 });
const TUG: Move3['recover'] = [
  pull(2, -12, 1),
  { ...pull(4, -4, 0), ease: 'both' as Ease },
  pull(6, -18, 1.1),
  { ...pull(8, -8, 0), ease: 'both' as Ease },
  { f: YANK, ease: 'in', stomp: true, move: -46, 'hips.x': -12, 'hips.y': -4, 'hips.p': 20, 'neck.p': 14, 'head.p': 0, 'jaw.p': 0, 'R.x': 16, 'L.x': 6, 'armL.p': -30, 'armR.p': -30, sx: 1.08, sy: 0.96 },
  { f: YANK + 2, ease: 'out', stomp: true, move: -92, 'hips.x': -6, 'hips.y': -12, 'hips.p': 14, 'neck.p': 6, 'jaw.p': -26, 'R.x': 12, 'L.x': 4, sx: 1.05, sy: 0.93 },
  // Hops for joy
  { ...hop3(YANK + 5, -92, -92)[0] },
  { ...hop3(YANK + 5, -92, -92)[1], f: YANK + 7 },
  { ...hop3(YANK + 5, -92, -92)[0], f: YANK + 9 },
  { ...hop3(YANK + 5, -92, -92)[1], f: YANK + 11 },
  { f: YANK + 14, ease: 'out', move: -92 },
];

// ----- JK-30: what the target does -----

// Up: over the tail. Same crouch and landing as the leap, but on the spot.
const HOP: Move<Partial<Pose> & Travel> = {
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
// A Dino hops to the side of a shot: the same hop, but further.
const times = <P extends object>(m: Move<P>, k: number): Move<P> => {
  const far = (keys: Key<P>[]) => keys.map((x: any) => ({ ...x, ...(x.move && { move: x.move * k }), ...(x.rise && { rise: x.rise * Math.min(1, k) }) }));
  return { start: far(m.start), strike: far(m.strike), recover: far(m.recover) };
};
// A shot comes from the front, not from above: the chest goes back, and the head stays behind for a moment.
const pierced = { f: 0, ease: 'in' as const, 'hips.x': -5, 'hips.y': -4, 'hips.p': 20, 'neck.p': -14, 'head.p': -18, 'jaw.p': -44, 'tail1.p': 14, 'armL.p': -46, 'armR.p': -46, 'L.x': 8, 'R.x': -7, sx: 0.93, sy: 1.03 };
// The arrow of a natural 20: knocked over on its back. It slides, kicks with the legs, and rolls up again.
const onBack = (k: number) => ({ flip: 180, 'hips.y': 11, 'hips.p': -4, 'neck.p': 12, 'head.p': 10, 'jaw.p': -30, 'tail1.p': 6, 'L.x': k ? 14 : -4, 'L.y': k ? 30 : 22, 'R.x': k ? -6 : 12, 'R.y': k ? 22 : 30, 'armL.p': k ? -50 : 10, 'armR.p': k ? 10 : -50 });
const KNOCKED: Move3 = {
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
const floats = (f: number, rise: number, w: number): Move3['recover'][number] => ({ f, ease: 'drift', tremble: 1, move: -8, rise, 'hips.y': 2, 'hips.p': 16, 'hips.w': w * 0.3, 'neck.p': 22, 'neck.w': w, 'head.p': 14, 'head.w': w, 'jaw.p': -46, 'tail1.p': 22, 'tail2.p': 10, 'L.x': 8 + w * 0.3, 'L.y': 4, 'R.x': -4 - w * 0.3, 'R.y': 2, 'armL.p': -50, 'armR.p': -50, sx: 0.95, sy: 1.08 });
const LIFTED: Move3 = {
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
// The leg is in the mouth of the Nest-Nicker. The other leg hops along, the arms look for balance, and then the Hero falls on the back.
const TRIP: Thrown = {
  start: braces,
  strike: [{ f: 0, ease: 'in', face: 'hurt', hip: [-4, -5], torso: 24, head: -10, main: [12, 2, 13], off: [14, 6, 11], weapon: [30, 30], footM: [-3, 0], footO: [9, 3], sx: 1.05, sy: 0.93 }],
  recover: [
    { f: 2, ease: 'out', aside: 1, face: 'surprised', move: 10, rise: 6, hip: [-7, -4], torso: -24, head: 14, main: [-12, 15, 15], off: [12, 18, 13], weapon: [-30, 40], footM: [-6, 0], footO: [16, 7] },
    { f: 4, ease: 'in', aside: 1, stomp: true, move: 4, hip: [-3, -7], torso: 16, head: -8, main: [13, 12, 14], off: [-10, 12, 13], weapon: [36, 36], footM: [-5, 0], footO: [12, 4] },
    { f: 6, ease: 'out', aside: 1, move: 16, rise: 8, hip: [-8, -4], torso: -28, head: 16, main: [-13, 16, 15], off: [13, 19, 13], weapon: [-36, 40], footM: [-7, 0], footO: [17, 9] },
    { f: 8, ease: 'in', aside: 1, stomp: true, move: 9, hip: [-4, -7], torso: 12, head: -6, main: [12, 14, 14], off: [-10, 14, 13], weapon: [30, 36], footM: [-5, 0], footO: [13, 5] },
    { f: YANK, ease: 'drift', aside: 2, face: 'shout', move: 26, rise: 26, flip: 44, hip: [0, 0], torso: -16, head: 12, main: [-8, 18, 16], off: [10, 18, 15], weapon: [-20, 40], footM: [12, 9], footO: [17, 12], sx: 0.98, sy: 1.05 },
    { f: YANK + 2, ease: 'in', aside: 2, stomp: true, face: 'hurt', move: 34, flip: 90, sink: -19, main: [10, 14, 16], off: [12, 12, 16], weapon: [70, 40], footM: [14, 14], footO: [16, 18], sx: 1.06, sy: 0.87 },
    { f: YANK + 3, ease: 'out', aside: 2, move: 34, rise: 12, flip: 80, sink: -19, main: [11, 13, 15], off: [12, 11, 15], weapon: [70, 40], footM: [12, 11], footO: [14, 15] },
    { f: YANK + 5, ease: 'in', aside: 2, stomp: true, move: 34, flip: 90, sink: -19, main: [-4, 14, 17], off: [4, 16, 17], weapon: [70, 40], footM: [8, 8], footO: [10, 12], sx: 1.03, sy: 0.93 },
    { f: YANK + 8, ease: 'out', aside: 2, face: 'out', move: 34, flip: 90, sink: -19, main: [-3, 12, 18], off: [3, 14, 18], weapon: [70, 40], footM: [3, 0], footO: [4, 2] },
    { f: YANK + 11, aside: 2, face: 'hurt', move: 34, flip: 8, sink: 0, hip: [0, -19], torso: 10, head: 14, main: [-7, -14, 14], off: [-6, -15, 12], footM: [15, 0], footO: [16, 3] },
    { f: YANK + 13, aside: 2, move: 34, flip: 0, hip: [0, -19], torso: 14, head: -14, main: [-7, -14, 14], off: [-6, -15, 12], footM: [15, 0], footO: [16, 1] },
    { f: YANK + 15, aside: 2, move: 34, flip: 0, hip: [0, -19], torso: 12, head: 8, main: [-7, -14, 14], off: [-6, -15, 12], footM: [15, 0], footO: [16, 1] },
  ],
};

/** Two poses of a Hero that hangs by the legs: the arms hit around. `down` = how much the head is below the feet: hair, beard and fur then fall over the face. */
export const heldPose = (hold: Hold, i: number, down: number): Given => ({
  pose: unflat({
    ...flat({ ...REST, ...HOLD[hold], grip: 0 }),
    ...flat(i % 2 ? { torso: 14, head: 10, main: [4, 20, 14], off: [18, 4, 12], weapon: [10, 30] } : { torso: -8, head: -12, main: [17, 6, 14], off: [2, 20, 12], weapon: [70, 30] }),
    ...flat({ hair: [0, 9 * down, 0], beard: [0, 9 * down, 0], fur: [0, 4 * down, 0], cloth: [0, 13 * down, 0], sy: 1.04 }),
  }),
});

// ---------- From key poses to drawings ----------

type Flat = Record<string, number>;
const flat = (p: object): Flat => {
  const o: Flat = {};
  for (const [k, v] of Object.entries(p)) {
    if (Array.isArray(v)) v.forEach((x, i) => (o[`${k}:${i}`] = x));
    else if (typeof v === 'number') o[k] = v;
  }
  return o;
};
const unflat = (f: Flat): Pose => {
  const o: any = {};
  for (const [k, v] of Object.entries(f)) {
    const [n, i] = k.split(':');
    if (i === undefined) o[n] = v;
    else (o[n] ??= [])[+i] = v;
  }
  return o;
};
const STRETCH = ['sx', 'sy', 'reach', 'long', 'head.x', 'neck.x', 'chest.x'];
const PUSH = /^(hip|torso|spin|head|squash|hips\.[xyp]|(chest|neck|head|jaw|tail1)\.p)(:|$)/;
const EASE: Record<string, (u: number) => number> = { out: (u) => 1 - (1 - u) ** 3, in: (u) => u ** 3, drift: (u) => u, both: (u) => u * u * (3 - 2 * u) };

interface Timed {
  f: number;
  ease?: Ease;
  face?: Expr;
  stomp?: boolean;
  tremble?: number;
  aside?: number;
  pose: Flat;
}
interface Timeline {
  keys: Timed[];
  strike: number; // the last frame of the start pose
  hit: number;
  end: number;
}
function timeline(m: Move<object>, rest: Flat, tempo: number, feel: Feel): Timeline {
  const fit = (k: Key<object>, f: number): Timed => {
    const pose = { ...rest, ...flat(k) };
    delete pose.f;
    delete pose.tremble;
    delete pose.aside;
    for (const n of Object.keys(pose)) {
      const r = rest[n] ?? 0;
      if (STRETCH.includes(n)) pose[n] = r + (pose[n] - r) * feel.stretch;
      else if (PUSH.test(n)) pose[n] = r + (pose[n] - r) * feel.push;
    }
    return { f, ease: k.ease, face: k.face, stomp: k.stomp, tremble: k.tremble, aside: k.aside, pose };
  };
  const start = m.start.map((k) => fit(k, Math.round(k.f * tempo)));
  const strike = start[start.length - 1].f;
  // The strike begins at a whole frame, so the start pose is drawn in full.
  const hit = strike + Math.ceil(m.strike[0].f + 0.5);
  const keys = [...start, ...m.strike.map((k) => fit(k, hit - k.f)), ...m.recover.map((k) => fit(k, hit + Math.max(1, Math.round(k.f * tempo))))];
  return { keys, strike, hit, end: keys[keys.length - 1].f };
}
function bodyAt(tl: Timeline, f: number, held: boolean): { pose: Flat; key: Timed; u: number } {
  let i = 0;
  while (i < tl.keys.length - 2 && f > tl.keys[i + 1].f) i++;
  const [a, b] = [tl.keys[i], tl.keys[i + 1]];
  const u = Math.min(1, Math.max(0, (f - a.f) / (b.f - a.f || 1)));
  if (held) return { pose: f <= 0 ? a.pose : b.pose, key: b, u };
  const e = EASE[b.ease ?? 'both'](u);
  const pose: Flat = {};
  for (const n of new Set([...Object.keys(a.pose), ...Object.keys(b.pose)])) pose[n] = (a.pose[n] ?? 0) + ((b.pose[n] ?? 0) - (a.pose[n] ?? 0)) * e;
  return { pose, key: b, u };
}

export type Phase = 'start' | 'strike' | 'hit' | 'hold' | 'recover';
export interface Drawing {
  at: number; // seconds
  phase: Phase;
  t: number; // 0..1 of the whole attack. The current version draws from this alone.
  move: number; // units forward on the ground
  rise: number; // units above the ground
  aside: number; // steps of 45 degrees that the target of a miss has turned to the side
  hero?: Given;
  face?: Expr;
  dino?: Pose3;
  ghost?: boolean; // JK-30: the spirit holds the target, so it glows
  held?: boolean; // the target is in the jaws. The picture of the Dino shows both, and the target has no picture of its own.
}
export interface Clip {
  drawings: Drawing[];
  dur: number;
  hit: number; // seconds
  events: { at: number; kind: 'stomp' | 'hit'; i: number; move: number }[]; // i = the drawing in which it starts
}

/** The time of the drawings, in frames. The hit holds: time goes on, but the body stands still. */
function schedule(tl: Timeline, feel: Feel): { r: number; f: number }[] {
  const hold = feel.hits ? feel.hold : 0;
  const out: { r: number; f: number }[] = [];
  for (let r = 0; r < tl.end + hold; ) {
    out.push({ r, f: r <= tl.hit ? r : Math.max(tl.hit, r - hold) });
    r += feel.rate === '24' ? 0.5 : r < tl.strike || r >= tl.hit ? 1 : feel.rate === 'strike' ? 0.5 : feel.rate === 'slow' ? 0.25 : 1;
  }
  return out;
}

const DT = 1 / 240;
/** One soft part on a spring. It stays behind when its anchor speeds up, and swings past when the anchor stops. */
class Spring {
  q: number[];
  v: number[];
  w: number; // how fast it swings
  z: number; // how soon it stops. Below 1 it swings past.
  max: number; // units
  constructor(w: number, z: number, max: number, n = 3) {
    [this.w, this.z, this.max, this.q, this.v] = [w, z, max, Array(n).fill(0), Array(n).fill(0)];
  }
  /** `jump` = change of the speed of the anchor in this step */
  step(jump: number[]) {
    for (let i = 0; i < this.q.length; i++) {
      this.v[i] += (-this.w * this.w * this.q[i] - 2 * this.z * this.w * this.v[i]) * DT - jump[i];
      this.q[i] += this.v[i] * DT;
    }
  }
  get(k: number): number[] {
    const l = Math.hypot(...this.q) * k || 1e-6;
    const lim = this.max * Math.max(1, k * 0.8);
    return this.q.map((x) => (x * k * lim * Math.tanh(l / lim)) / l);
  }
}
/** An angle that follows its target late, and swings past it. */
class Late {
  y: number;
  v = 0;
  w: number;
  z: number;
  constructor(w: number, z: number, y: number) {
    [this.w, this.z, this.y] = [w, z, y];
  }
  step(x: number, push = 0) {
    this.v += (this.w * this.w * (x - this.y) - 2 * this.z * this.w * this.v) * DT + push * DT;
    return (this.y += this.v * DT);
  }
}

type Soft = (body: Flat) => () => Flat; // one step of the springs. The result reads the soft channels.
function heroSoft(hold: Hold, shoulder: number, k: number): Soft {
  const parts = { hair: new Spring(17, 0.3, 9), beard: new Spring(14, 0.28, 10), fur: new Spring(22, 0.4, 4), cloth: new Spring(11, 0.35, 24) };
  let last: Record<string, number[]> | null = null;
  let speed: Record<string, number[]> = {};
  return (body) => {
    const p = unflat(body);
    const J = joints(p, hold, shoulder);
    const a = (p.spin * Math.PI) / 180;
    const h = (p.head * Math.PI) / 180;
    const neck = [J.neck[0] + (body.move ?? 0), J.neck[1] + (body.rise ?? 0), J.neck[2]];
    const now: Record<string, number[]> = {
      hair: [neck[0] + Math.sin(h) * 40, neck[1] + Math.cos(h) * 40, neck[2]],
      beard: [neck[0] - Math.sin(h) * 6, neck[1], neck[2]],
      fur: neck,
      cloth: [neck[0] - 14 * Math.cos(a), neck[1], neck[2] + 14 * Math.sin(a)], // a point on the back, so a turn swings it
    };
    for (const [n, s] of Object.entries(parts)) {
      const v = last ? now[n].map((x, i) => (x - last![n][i]) / DT) : [0, 0, 0];
      s.step(v.map((x, i) => x - (speed[n]?.[i] ?? 0)));
      speed[n] = v;
    }
    last = now;
    return () => flat(Object.fromEntries(Object.entries(parts).map(([n, s]) => [n, s.get(k)])));
  };
}
function dinoSoft(d: Dino, k: number): Soft {
  const heavy = Math.min(1, 1.25 / Math.sqrt(d.scale)); // a large body swings slower
  const g = (p: Flat, n: string) => p[n] ?? 0;
  const chain = ['tail1', 'tail2', 'tail3'];
  let late: Record<string, Late> | null = null;
  const belly = new Spring(16 * heavy, 0.2, 7, 2);
  const fern = new Spring(15, 0.22, 11, 2);
  let last: number[] | null = null;
  let speed = [0, 0];
  return (body) => {
    const world: Flat = {};
    let [p, w] = [g(body, 'hips.p'), g(body, 'hips.w')];
    for (const n of chain) [world[n + '.p'], world[n + '.w']] = [(p += g(body, n + '.p')), (w += g(body, n + '.w'))];
    const chest = g(body, 'hips.p') + g(body, 'chest.p');
    for (const n of ['armL', 'armR']) world[n + '.p'] = chest + g(body, n + '.p');
    const stiff: Flat = { tail1: 15, tail2: 11.5, tail3: 9, armL: 20, armR: 18 };
    late ??= Object.fromEntries(Object.entries(world).map(([n, v]) => [n, new Late(stiff[n.split('.')[0]] * heavy, 0.32, v)]));
    const at = [g(body, 'hips.x') * d.skeleton.unit + g(body, 'move'), g(body, 'hips.y') * d.skeleton.unit + g(body, 'rise')];
    const v = last ? at.map((x, i) => (x - last![i]) / DT) : [0, 0];
    const jump = v.map((x, i) => x - speed[i]);
    [last, speed] = [at, v];
    belly.step(jump);
    fern.step(jump);
    for (const [n, l] of Object.entries(late)) l.step(world[n], n.startsWith('tail') && n.endsWith('.p') ? (jump[1] / DT / 60) * 57 * 0.35 : 0);
    return () => {
      const out: Flat = {};
      for (const axis of ['.p', '.w']) {
        let parent = g(body, 'hips' + axis);
        for (const n of chain) {
          const y = world[n + axis] + (late![n + axis].y - world[n + axis]) * k;
          out[n + axis] = y - parent;
          parent = y;
        }
      }
      for (const n of ['armL', 'armR']) out[n + '.p'] = Math.max(-60, Math.min(60, world[n + '.p'] + (late![n + '.p'].y - world[n + '.p']) * k - chest));
      [out['belly.x'], out['belly.y']] = belly.get(k);
      [out['fern.x'], out['fern.y']] = fern.get(k);
      return out;
    };
  };
}

function compile(tl: Timeline, feel: Feel, soft: Soft, hero: boolean, trail: number | false = hero && 0): Clip { // trail = how many frames before the hit the weapon stops
  const plan = schedule(tl, feel);
  const hold = feel.hits ? feel.hold : 0;
  const bodyTime = (r: number) => (r <= tl.hit ? r : Math.max(tl.hit, r - hold));
  const events: Clip['events'] = [];
  const dur = (tl.end + hold) / FPS;
  let sim = 0; // the springs run in small steps through the real time, so they also move while the hit holds
  let read = soft(bodyAt(tl, 0, feel.held).pose);
  const drawings = plan.map(({ r, f }): Drawing => {
    for (; sim < r / FPS - 1e-9; sim += DT) read = soft(bodyAt(tl, bodyTime(sim * FPS), feel.held).pose);
    const { pose, key, u } = bodyAt(tl, f, feel.held);
    const p: Flat = { ...pose, ...(feel.overlap ? read() : {}) };
    if (key.tremble && f > 0) {
      const k = (Math.floor(r) % 2 ? 1 : -1) * key.tremble * (0.4 + 0.6 * u);
      for (const [n, v] of Object.entries(hero ? { 'hip:0': 0.7, 'weapon:0': 2.4, 'main:0': 0.5 } : { 'hips.x': 0.7, 'head.p': 1.3, 'jaw.p': -2.4 })) p[n] = (p[n] ?? 0) + v * k;
    }
    const phase: Phase = f <= tl.strike ? 'start' : f < tl.hit ? 'strike' : r === tl.hit ? 'hit' : r <= tl.hit + hold ? 'hold' : 'recover';
    const face = tl.keys.filter((x, i) => x.face && (i === 0 || f > tl.keys[i - 1].f)).pop()?.face;
    const out: Drawing = { at: r / FPS, phase, t: r / FPS / dur, move: p.move ?? 0, rise: p.rise ?? 0, aside: key.aside ?? 0, face };
    if (!hero) return { ...out, dino: p };
    out.hero = { pose: unflat(p) };
    // The trail of the weapon: from the start pose to here. It gets shorter in the next drawing, and is then gone.
    const since = r - tl.hit;
    if (trail !== false && f > tl.strike && since < 2 - trail) out.hero.trail = { from: unflat(bodyAt(tl, tl.strike, feel.held).pose), u: since < 1 - trail ? 0.12 : 0.62 };
    return out;
  });
  for (const k of tl.keys) {
    const r = k.f <= tl.hit ? k.f : k.f + hold;
    const i = drawings.findIndex((x) => x.at * FPS >= r - 1e-6);
    if (k.f === tl.hit && feel.hits) events.push({ at: drawings[i].at, kind: 'hit', i, move: drawings[i].move });
    else if (k.stomp && k.f === Math.round(k.f)) events.push({ at: drawings[i].at, kind: 'stomp', i, move: drawings[i].move });
  }
  return { drawings, dur, hit: tl.hit / FPS, events };
}

export const heroClip = (hero: Hero, hold: Hold, feel: Feel): Clip =>
  compile(timeline(CLUB, flat({ ...REST, ...HOLD[hold] }), feel.tempo, feel), feel, heroSoft(hold, BUILDS[hero.build].shoulder, feel.overlap), true);
export const dinoClip = (d: Dino, feel: Feel): Clip => compile(timeline(BITE, { sx: 1, sy: 1 }, (d.tempo * feel.tempo) / FEEL.A.tempo, feel), feel, dinoSoft(d, feel.overlap), false);

export const chargeClip = (hero: Hero, hold: Hold, feel: Feel): Clip => compile(timeline(CHARGE, flat({ ...REST, ...HOLD[hold] }), 1, feel), feel, heroSoft(hold, BUILDS[hero.build].shoulder, feel.overlap), true);
export const thrownClip = (d: Dino, far: boolean, feel: Feel): Clip => compile(timeline(far ? TUMBLE3 : SHOVE3, { sx: 1, sy: 1 }, 1, feel), feel, dinoSoft(d, feel.overlap), false);
/** The bite as a scene. Up to the hit, both are the same. `far` = it throws the target away. */
export function rushClip(d: Dino, far: boolean, feel: Feel): Clip {
  const c = compile(timeline({ ...RUSH, recover: far ? HURL : SNAP }, { sx: 1, sy: 1 }, 1, feel), feel, dinoSoft(d, feel.overlap), false);
  if (far) inJaws(c, feel).forEach((x, i) => ((x.held = true), (x.dino!['jaw.p'] = i % 2 ? -13 : -10))); // the jaws cannot close
  return c;
}
/** The drawings from the hit to the throw */
const inJaws = (c: Clip, feel: Feel) => c.drawings.filter((x) => x.phase === 'hit' || x.phase === 'hold' || (x.phase === 'recover' && x.at < releaseOf(c, feel) - 1e-6));
/** Second in which the jaws let go */
export const releaseOf = (c: Clip, feel: Feel) => c.hit + ((feel.hits ? feel.hold : 0) + RELEASE) / FPS;
export const GRIP: [number, number, number] = [26, -4, 0]; // the middle of the jaws, on the bone of the head
export const staggerClip = (hero: Hero, hold: Hold, feel: Feel): Clip => compile(timeline(STAGGER, flat({ ...REST, ...HOLD[hold] }), 1, feel), feel, heroSoft(hold, BUILDS[hero.build].shoulder, feel.overlap), true, false);
/** `from` = where the flight starts, see `flung` */
export function flungClip(hero: Hero, hold: Hold, from: { move: number; rise: number }, feel: Feel): Clip {
  const c = compile(timeline(flung(from, RELEASE, 215, 8, 62), flat({ ...REST, ...HOLD[hold], grip: 0 }), 1, feel), feel, heroSoft(hold, BUILDS[hero.build].shoulder, feel.overlap), true, false);
  for (const x of inJaws(c, feel)) x.held = true;
  return c;
}
// ----- JK-30 -----
const heroMove = (hero: Hero, hold: Hold, m: Move<object>, feel: Feel, trail: number | false = false) => compile(timeline(m, flat({ ...REST, ...HOLD[hold] }), 1, feel), feel, heroSoft(hold, BUILDS[hero.build].shoulder, feel.overlap), true, trail);
const dinoMove = (d: Dino, m: Move3, feel: Feel, soft = 1) => compile(timeline(m, { sx: 1, sy: 1 }, 1, feel), feel, dinoSoft(d, feel.overlap * soft), false);
/** Which attacks have their own recovery for a natural 20, and for a miss */
export const ENDS: Record<'far' | 'miss', Subject[]> = { far: ['bite', 'staff', 'ram', 'nip'], miss: ['ram'] };
export type End = 'hit' | 'far' | 'miss';
/** Up to the hit, all ends are the same. */
export function newClip(s: Subject, who: { hero: Hero; hold: Hold; dino: Dino }, end: End, feel: Feel): Clip {
  if (s === 'bow') return heroMove(who.hero, who.hold, BOW, feel);
  if (s === 'staff') return heroMove(who.hero, who.hold, end === 'far' ? { ...STAFF, recover: HAUNT } : STAFF, feel, FLIGHT);
  if (s === 'ram') return dinoMove(who.dino, { ...RAM, recover: end === 'far' ? BUCK : end === 'miss' ? PAST : BUMP }, feel);
  if (s === 'nip') return dinoMove(who.dino, { ...NIP, recover: end === 'far' ? TUG : NIP_OFF }, feel);
  return dinoMove(who.dino, SWING, feel, 0.2); // here the tail is the weapon, so the key poses set it. With full springs it comes too late for the hit.
}
/** What the target does. tumble = the natural 20. */
export function newReact(s: Subject, who: { hero: Hero; hold: Hold; dino: Dino }, react: 'leap' | 'shove' | 'tumble', feel: Feel): Clip {
  const miss = { ...feel, hits: false };
  if (isShot(s)) {
    if (react === 'leap') return dinoMove(who.dino, times(LEAP3, 1.7), miss);
    if (react === 'shove') return dinoMove(who.dino, { ...times(SHOVE3, s === 'bow' ? 0.7 : 1), strike: [pierced] }, feel);
    const c = dinoMove(who.dino, s === 'bow' ? KNOCKED : LIFTED, feel);
    if (s === 'staff') for (const x of c.drawings) x.ghost = x.at >= c.hit - 1e-6 && x.at < c.hit + (feel.hold + DROP) / FPS - 1e-6;
    return c;
  }
  if (react === 'leap') return heroMove(who.hero, who.hold, s === 'tail' ? HOP : LEAP, miss);
  if (react === 'shove') return heroMove(who.hero, who.hold, times(STAGGER, s === 'nip' ? 0.45 : 1), feel);
  if (s === 'nip') return heroMove(who.hero, who.hold, TRIP, feel);
  // The headbutt throws high. The tail throws far and flat, with more turns.
  return heroMove(who.hero, who.hold, s === 'ram' ? flung({ move: -20, rise: 34 }, 1, 170, 11, 150) : flung({ move: -26, rise: 20 }, 1, 250, 8, 46, 1), feel);
}
export const SHIN = 14; // units above the feet of a Hero: here the jaws hold it
// A jump takes the same time in every version. Its `hit` is the moment when the attack passes.
export const heroLeap = (hero: Hero, hold: Hold, feel: Feel): Clip =>
  compile(timeline(LEAP, flat({ ...REST, ...HOLD[hold] }), 1, feel), { ...feel, hits: false }, heroSoft(hold, BUILDS[hero.build].shoulder, feel.overlap), true, false);
export const dinoLeap = (d: Dino, feel: Feel): Clip => compile(timeline(LEAP3, { sx: 1, sy: 1 }, 1, feel), { ...feel, hits: false }, dinoSoft(d, feel.overlap), false);

/** The current version, as the same kind of data. */
export function oldClip(who: { hold: Hold } | { dino: Dino }): Clip {
  const an = 'dino' in who ? anim3(who.dino, 'attack') : animFor('attack', who.hold);
  const n = 'dino' in who ? steps(anim3(who.dino, 'attack')) : Math.ceil(an.dur * FPS);
  const at = 'strike' in an ? an.strike! : (an as ReturnType<typeof animFor>).keys.find((k) => k.smear)!.t;
  const before = an.keys[an.keys.findIndex((k) => k.t === at) - 1].t;
  const drawings = Array.from({ length: n }, (_, i): Drawing => {
    const t = 'dino' in who ? i / n : Math.min(0.9999, i / FPS / an.dur);
    const next = (i + 1) / n;
    return { at: t * an.dur, t, move: 0, rise: 0, aside: 0, phase: t <= before ? 'start' : t < at ? 'strike' : t - 1 / n < at && next > at ? 'hit' : 'recover', face: 'dino' in who ? undefined : faceAt(an as ReturnType<typeof animFor>, t) };
  });
  return { drawings, dur: an.dur, hit: at * an.dur, events: [] };
}

// ---------- Effects: a second picture in front of the attacker, with the same origin. So the animation has no effects in it. ----------

export const FX_RAMPS: Record<string, Ramp> = {
  dust: ['#3c2c1e', '#54402c', '#6e563c', '#8a6f50', '#a58a68'],
  spark: ['#d8541c', '#ff9a30', '#ffd860', '#fff6c8', '#ffffff'],
};
export const GHOST: Ramp = ['#0b4a48', '#1f9c8c', '#52e0b8', '#b6ffe2', '#ffffff'];
const SHOT_RAMPS: Record<string, Ramp> = { ghost: GHOST, dark: ['#04201f', '#04201f', '#04201f', '#04201f', '#04201f'], wood: ['#2a1a0e', '#4a3018', '#7a5430', '#a07a48', '#c8a468'], steel: ['#2a3038', '#5a6470', '#8a96a4', '#c0ccd8', '#ffffff'], white: ['#8a8078', '#d8d0c8', '#ffffff', '#ffffff', '#ffffff'] };
export const shotRamps = SHOT_RAMPS;
export const FX_FRAMES = 6;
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
  const add = (z: number, shape: Shape) => out.push({ shape, bone: { x: 0, y: 0, rot: 0 }, z });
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
    bone: { x: 0, y: 0, rot: 0 },
    z,
  });
  const sparks = Array.from({ length: 5 }, (_, i): Placed => ({ shape: { mat: 'ghost', tone: 3, line: false, pts: circle(c[0] + (rnd(i, k) - 0.5) * 60 * size, c[1] + (rnd(i, k + 5) - 0.2) * 56 * size, 1.6) }, bone: { x: 0, y: 0, rot: 0 }, z: 30 }));
  return [flame(24 * size, 1, 0.1, 8), flame(18 * size, 2, 0.2, 7), ...sparks];
}
/** The shot in the air: at the height `up`, and `a` = where it flies on the screen, in radians. */
export function shotItems(s: Subject, k: number, up: number, a: number): Placed[] {
  const bone = { x: 0, y: up, rot: Math.PI / 2 - a }; // y of the shapes = forward
  const add = (z: number, shape: Shape): Placed => ({ shape, bone, z });
  if (s === 'bow')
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

/** Where a bite lands and where the feet are, in the picture of the Dino. The jaws close on the chest of the target. */
export function dinoSpot(d: Dino, pose: Pose3, yaw: number, jaws?: V | false): FxSpot {
  const b = solve3(d.skeleton, pose);
  const P = project({ yaw, scale: d.scale });
  const on = (n: string, v: [number, number, number] = [0, 0, 0]) => P(pt(b[n], v)).slice(0, 2) as V;
  const [ahead, a] = [REACH.bite - (pose.move ?? 0) * d.scale, (yaw * Math.PI) / 180];
  return { hit: jaws || [ahead * Math.cos(a), 48 - ahead * Math.sin(a) * 0.82], feet: Object.keys(d.skeleton.legs).map((n) => on(n + '.foot')) };
}
