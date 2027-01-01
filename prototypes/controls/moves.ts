// PROTOTYPE - throwaway (JK-35). Rough scenes for the four Daring Moves, so that a timed press belongs to something that the player sees.
// The map still has the real animations as open work. The ring closes at the moment before the blow. Until the press, the blow waits.
import {
  dinoClip, dinoPicture, dinoTargetClip, FLIGHT, flung, FPS, HERO_ATTACKS, heroAttackClip, heroClip, heroPicture, HEROES, project, pt, shotPicture, solve, UNITS, FX_RAMPS, fxItems, GHOST,
  type Armed, type Clip, type DinoKey, type DinoLook, type DinoMove, type HeroKey, type HeroMove, type HeroPose,
} from '../../src/draw/index.ts';
import { joints } from '../../src/draw/heroes/skeleton.ts';
import { BUILDS } from '../../src/draw/heroes/body.ts';
import type { HeroId } from '../../src/game/index.ts';
import { fx, gap, type Ability, type Unit } from './game.ts';
import { glyph, inp, type V } from './input.ts';
import { liesOn } from './acts.ts';
import { DINOS, momentOf, snap, WEAPON } from './scene.ts';
import { cam, createRope, createSprite, onScreen } from './stage.ts';

type DinoPose = Parameters<typeof solve>[1];
type Pair = [forward: number, up: number];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const soft = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };
const mix = (a: V, b: V, k: number): V => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
const minus = (a: V, b: V): V => ({ x: a.x - b.x, z: a.z - b.z });
const plus = (a: V, b: V): V => ({ x: a.x + b.x, z: a.z + b.z });
const HIT = 16 / FPS, HOLD = 14 / FPS; // each of my clips strikes at drawing 16. It waits at 14 for the press.

// ---------- Key poses ----------
const DOWN = { two: { 'hips.y': -26, 'hips.p': -3, 'neck.p': -36, 'head.p': 18, 'jaw.p': -12, 'L.x': 22, 'R.x': 17, 'armL.p': -50, 'armR.p': -50 }, four: { 'hips.y': -20, 'neck.p': -26, 'head.p': 10, 'jaw.p': -14, 'FL.x': 10, 'FR.x': 14, 'BL.x': -8, 'BR.x': -12 } };
const struck: DinoKey = { f: 0, ease: 'in', 'hips.y': -14, 'hips.p': -5, 'neck.p': -26, 'head.p': -8, 'jaw.p': -34, 'tail1.p': -12, 'armL.p': 30, 'armR.p': 30, sx: 1.08, sy: 0.9 };
const noseDown = (f: number, k: number): DinoKey => ({ f, ease: 'out', rise: 20 * k, 'hips.p': -17 * k, 'neck.p': -24, 'head.p': 12, 'jaw.p': -30, 'tail1.p': 26 * k, 'tail2.p': 12, 'L.x': -8, 'L.y': 16 * k, 'R.x': -12, 'R.y': 20 * k, 'BL.x': -10, 'BL.y': 18 * k, 'BR.x': -14, 'BR.y': 22 * k, sx: 0.98, sy: 1.02 });
const rears = (f: number, k: number): DinoKey => ({ f, ease: 'out', rise: 14 * k, 'hips.p': 20 * k, 'neck.p': 18, 'head.p': 10, 'jaw.p': -46, 'tail1.p': -14, 'L.x': 8, 'L.y': 8, 'R.x': -4, 'FL.x': 8, 'FL.y': 26 * k, 'FR.x': 4, 'FR.y': 20 * k, 'armL.p': -40, 'armR.p': -40, sx: 0.97, sy: 1.03 });
const lands = (f: number): DinoKey => ({ f, ease: 'in', stomp: true, 'hips.y': -10, 'hips.p': 2, 'neck.p': -12, 'jaw.p': -18, sx: 1.05, sy: 0.93 });
const BUCK = (k: number): DinoMove => ({
  start: [{ f: 0, 'hips.y': -4, 'jaw.p': -20 }, noseDown(3, k), lands(5), rears(8, k), lands(10), noseDown(13, k), { ...noseDown(14, k * 0.9), ease: 'drift' }],
  strike: [{ f: 1, ease: 'in', 'hips.y': -4, 'jaw.p': -30 }, struck],
  recover: [{ f: 3, ease: 'out', 'hips.y': -8, 'neck.w': 12, 'head.w': 22, 'jaw.p': -16 }, { f: 6, 'hips.y': -4, 'neck.w': -10, 'head.w': -18, 'jaw.p': -20 }],
});
const COWERS: DinoMove = { // sees the Hero in the air
  start: [{ f: 0 }, { f: 8 }, { f: 12, ease: 'out', 'hips.x': -6, 'hips.y': -7, 'hips.p': 12, 'neck.p': 22, 'head.p': 14, 'jaw.p': -30, 'armL.p': -24, 'armR.p': -24 }, { f: 14, ease: 'drift', 'hips.x': -7, 'hips.y': -8, 'hips.p': 13, 'neck.p': 24, 'head.p': 15, 'jaw.p': -34, 'armL.p': -26, 'armR.p': -26 }],
  strike: [{ f: 1, ease: 'drift', 'hips.y': -8, 'neck.p': 20, 'jaw.p': -34 }, struck],
  recover: [{ f: 3, ease: 'out', 'hips.y': -10, 'neck.w': 10, 'head.w': 22, 'jaw.p': -14 }, { f: 5, 'hips.y': -4, 'jaw.p': -20 }, { f: 12, ease: 'out' }],
};
const wild = (body: 'two' | 'four') => BUCK(body === 'two' ? 1 : 0.6); // a long body throws the rider further
const stunned = (body: 'two' | 'four'): DinoMove => {
  const d = DOWN[body], wob = (f: number, w: number): DinoKey => ({ f, ease: 'both', ...d, 'neck.w': w * 0.5, 'head.w': w });
  return { start: wild(body).start, strike: wild(body).strike, recover: [{ f: 2, ease: 'out', rise: 8, 'hips.y': -6, 'neck.p': 10, 'jaw.p': -40, 'neck.w': 16 }, { f: 5, ease: 'in', stomp: true, ...d, sx: 1.12, sy: 0.84 }, wob(8, 20), wob(12, -20), wob(16, 16), { f: 21, ease: 'both', 'hips.y': -4 }, { f: 24, ease: 'out' }] };
};

const seat = { hip: [0, -3] as Pair, footM: [7, 0] as Pair, footO: [7, 0] as Pair, off: [15, -12, 4] as [number, number, number] };
const clubUp: Partial<HeroPose> = { main: [-8, 20, 6], weapon: [-100, 8], spin: -36 };
const slam: HeroKey[] = [
  { f: 1, ease: 'in', ...seat, torso: 4, main: [3, 23, 2], weapon: [-44, 4], long: 1.2, sy: 1.05 },
  { f: 0, ease: 'in', ...seat, torso: 34, head: -8, spin: 34, main: [20, -8, -4], weapon: [104, -4], long: 1.1, sx: 1.05, sy: 0.92 },
];
const sits: HeroKey[] = [{ f: 3, ease: 'drift', face: 'happy', ...seat, torso: 24, head: -12, spin: 20, main: [18, -8, 0], weapon: [96, 0] }, { f: 6, ...seat, torso: 2, main: [8, 2, 10], weapon: [-10, 10] }];
const MOUNT: HeroMove = {
  start: [
    { f: 0, face: 'fierce' },
    { f: 3, ease: 'out', stomp: true, face: 'shout', hip: [-5, -9], torso: 16, head: -8, main: [-10, -6, 9], off: [8, -10, 8], weapon: [-60, 12], footM: [-8, 0], footO: [7, 0], sx: 1.04, sy: 0.93 },
    { f: 6, ease: 'drift', stomp: true, hip: [-3, -13], torso: 24, head: -14, main: [-12, -2, 9], off: [-4, -14, 8], weapon: [-80, 12], footM: [-8, 0], footO: [8, 0], sx: 1.06, sy: 0.88 },
    { f: 8, ease: 'in', hip: [5, 4], torso: 8, head: -6, ...clubUp, off: [14, 12, 6], footM: [-12, 2], footO: [4, 9], sx: 0.94, sy: 1.1 },
    { f: 11, ease: 'out', hip: [-4, 2], torso: -18, head: 12, ...clubUp, off: [18, 10, 5], footM: [8, 15], footO: [12, 17] },
    { f: 14, ease: 'drift', hip: [-3, 0], torso: -20, head: 12, ...clubUp, off: [18, 8, 5], footM: [9, 9], footO: [10, 9] },
  ],
  strike: slam, recover: sits,
};
const RIDE: HeroMove = {
  start: [
    { f: 0, face: 'fierce', ...seat, torso: 2, main: [8, 2, 10], weapon: [-10, 10] },
    { f: 3, ease: 'out', face: 'shout', ...seat, torso: -26, head: 14, main: [-12, 15, 15], weapon: [-50, 30], footM: [15, 5], footO: [15, 5] }, // nose down: falls back
    { f: 5, ease: 'in', ...seat, torso: 6, head: -4, main: [4, -6, 15], weapon: [30, 20], hip: [0, -7], sx: 1.05, sy: 0.92 },
    { f: 8, ease: 'out', ...seat, torso: 32, head: -20, main: [6, 16, 16], weapon: [20, 34], footM: [-5, 3], footO: [-5, 3] }, // rears: holds on to the neck
    { f: 10, ease: 'in', ...seat, torso: 4, hip: [0, -7], main: [2, 4, 14], weapon: [-20, 20], sx: 1.05, sy: 0.92 },
    { f: 13, ease: 'out', ...seat, torso: -24, head: 12, ...clubUp, footM: [14, 4], footO: [14, 4] },
    { f: 14, ease: 'drift', ...seat, torso: -26, head: 13, ...clubUp, footM: [14, 4], footO: [14, 4] },
  ],
  strike: slam, recover: sits,
};
const jumpOff: HeroMove = { // from the back to the ground
  start: [{ f: 0, face: 'happy', ...seat, torso: 10 }, { f: 2, ease: 'out', hip: [0, -9], torso: 24, footM: [6, 4], footO: [6, 4], sy: 0.94 }, { f: 14, ease: 'out', hip: [0, 2], torso: 6, main: [6, 15, 15], off: [6, 16, 14], weapon: [-10, 34], footM: [7, 14], footO: [11, 17] }],
  strike: [{ f: 1, ease: 'in', main: [8, 16, 14], off: [8, 16, 14], footM: [0, 2], footO: [4, 4], sy: 1.06 }, { f: 0, ease: 'in', stomp: true, hip: [-2, -12], torso: 26, main: [8, -13, 13], off: [-8, -10, 13], footM: [-9, 0], footO: [9, 0], sx: 1.06, sy: 0.88 }],
  recover: [{ f: 3, face: 'happy', hip: [1, 1], torso: -6, main: [0, 16, 10], weapon: [0, 14] }, { f: 8, main: [0, 16, 10], weapon: [0, 14], torso: -6 }, { f: 11, ease: 'out' }],
};
const THROWN = flung({ move: 0, rise: 0 }, 1, 0, 8, 0, 1);

const SWING: HeroMove = { // the rope turns over the head, then flies
  start: [
    { f: 0, face: 'fierce' },
    ...[2, 4, 6, 8, 10, 12].map((f, i): HeroKey => ({ f, ease: 'drift', hip: [i % 2 ? 3 : -3, -4], torso: i % 2 ? 4 : -4, off: i % 2 ? [8, 20, 4] : [-7, 20, 12], main: [4, -10, 11], footM: [-6, 0], footO: [6, 0] })),
    { f: 14, ease: 'out', face: 'shout', hip: [-6, -5], torso: -16, head: 10, spin: 30, off: [-14, 16, 8], main: [8, -6, 12], footM: [-10, 0], footO: [8, 4] },
  ],
  strike: [{ f: 1, ease: 'in', hip: [5, -3], torso: 8, spin: -14, off: [10, 20, 2], footM: [-10, 0], footO: [10, 0] }, { f: 0, ease: 'in', stomp: true, hip: [10, -7], torso: 24, head: -12, spin: -34, off: [24, 4, 0], main: [-10, -8, 10], footM: [-12, 0], footO: [14, 0] }],
  recover: [{ f: 6, hip: [0, -7], torso: -4, off: [18, -2, 2], main: [14, -6, 4], footM: [-10, 0], footO: [10, 0] }],
};
const PULL: HeroMove = {
  start: [
    { f: 0, face: 'fierce', hip: [0, -7], torso: -4, off: [18, -2, 2], main: [14, -6, 4], footM: [-10, 0], footO: [10, 0] },
    { f: 4, ease: 'out', stomp: true, hip: [7, -6], torso: 16, head: -8, off: [24, 2, 0], main: [19, -2, 2], footM: [-10, 0], footO: [12, 0] },
    { f: 8, ease: 'out', face: 'shout', stomp: true, hip: [-7, -9], torso: -16, head: 8, off: [22, 0, 0], main: [16, -3, 3], footM: [-12, 0], footO: [12, 0] },
    { f: 14, ease: 'drift', tremble: 1, hip: [-9, -10], torso: -22, head: 10, off: [23, 1, 0], main: [17, -2, 3], footM: [-13, 0], footO: [13, 0] },
  ],
  strike: [{ f: 1, ease: 'in', hip: [-11, -11], torso: -30, off: [14, 2, 2], main: [10, 0, 4], footM: [-13, 0], footO: [13, 0] }, { f: 0, ease: 'in', hip: [-13, -14], torso: -40, head: 16, off: [-2, -2, 8], main: [-6, -2, 10], footM: [-13, 0], footO: [14, 3], sx: 1.04, sy: 0.94 }],
  recover: [{ f: 6, ease: 'drift', hip: [-11, -12], torso: -30, head: 12, off: [-3, 2, 9], main: [-6, 0, 10], footM: [-13, 0], footO: [13, 0] }, { f: 10, face: 'happy', torso: -6, main: [0, 14, 10] }, { f: 14, ease: 'out' }],
};
const DRAGGED: HeroMove = { // on the belly, behind the rope
  start: [{ f: 0, face: 'surprised' }, { f: 1, ease: 'out', hip: [8, 0], torso: 30, off: [24, 8, 0], main: [20, 6, 4] }],
  strike: [{ f: 1, ease: 'in', face: 'shout', flip: -40, off: [20, 18, 2], main: [18, 16, 4], rise: 10 }, { f: 0, ease: 'in', stomp: true, flip: -84, sink: -19, off: [14, 24, 3], main: [10, 24, 6], footM: [-6, 6], footO: [-3, 2] }],
  recover: [{ f: 5, ease: 'drift', flip: -84, sink: -19, off: [14, 24, 3], main: [10, 24, 6], footM: [-2, 2], footO: [-6, 7] }, { f: 10, face: 'hurt', flip: -84, sink: -19, off: [10, 20, 8], main: [8, 18, 10] }, { f: 14, flip: 0, hip: [0, -16], torso: 24, off: [10, -18, 8] }, { f: 18, ease: 'out' }],
};
const TUGS: DinoMove = { // it wants to run away from the rope
  start: [{ f: 0, 'jaw.p': -20 }, ...[3, 6, 9, 12, 14].map((f, i): DinoKey => ({ f, ease: 'out', stomp: true, tremble: 0.6, 'hips.x': i % 2 ? 4 : 9, 'hips.y': -8, 'hips.p': i % 2 ? -2 : -10, 'neck.p': -14, 'jaw.p': i % 2 ? -20 : -44, 'tail1.p': 10, 'tail2.p': -6, 'L.x': i % 2 ? 16 : -10, 'R.x': i % 2 ? -10 : 16, 'FL.x': i % 2 ? 10 : -6, 'FR.x': i % 2 ? -6 : 10, 'BL.x': i % 2 ? -8 : 6, 'BR.x': i % 2 ? 6 : -8 }))],
  strike: [{ f: 1, ease: 'in', 'hips.x': -6, 'hips.p': 16, 'neck.p': 16, 'jaw.p': -46, 'L.x': 14, 'R.x': 12 }, { f: 0, ease: 'in', stomp: true, 'hips.y': -24, 'neck.p': -20, 'jaw.p': -46, 'L.x': 24, 'R.x': 20, 'FL.x': 12, 'FR.x': 14, 'armL.p': -50, 'armR.p': -50, sx: 1.08, sy: 0.9 }],
  recover: [{ f: 9, ease: 'drift', 'hips.y': -24, 'neck.p': -16, 'jaw.p': -36, 'L.x': 24, 'R.x': 20, 'FL.x': 12, 'FR.x': 14 }, { f: 13, 'hips.y': -6, 'neck.w': 12, 'head.w': 22 }, { f: 16, ease: 'out' }],
};
const SPIRIT: HeroMove = {
  start: [
    { f: 0, face: 'fierce' },
    { f: 3, ease: 'out', stomp: true, hip: [-4, -10], torso: 18, head: -8, main: [4, -10, 8], weapon: [10, 0], footM: [-7, 0], footO: [7, 0], sx: 1.05, sy: 0.9 },
    { f: 6, ease: 'drift', hip: [-3, -12], torso: 22, head: -10, main: [0, -12, 8], weapon: [20, 0], footM: [-7, 0], footO: [7, 0], glow: 0.4, sx: 1.05, sy: 0.88 },
    { f: 8, ease: 'in', face: 'shout', hip: [4, 4], torso: 8, main: [2, 18, 3], weapon: [-20, 0], grip: 1, footM: [-10, 0], footO: [0, 8], glow: 0.6, sx: 0.94, sy: 1.12 },
    { f: 11, ease: 'out', hip: [-5, 2], torso: -18, head: 10, main: [-1, 19, 2], weapon: [-40, 0], grip: 1, footM: [-6, 14], footO: [10, 18], glow: 0.9 },
    { f: 14, ease: 'drift', tremble: 0.6, hip: [-7, 2], torso: -22, head: 12, main: [-2, 19, 2], weapon: [-52, 0], grip: 1, footM: [-7, 16], footO: [9, 19], glow: 1 },
  ],
  strike: [{ f: 1, ease: 'in', torso: 10, main: [10, 14, 0], weapon: [50, 0], grip: 1, footM: [-8, 14], footO: [8, 14], glow: 0.8, long: 1.1 }, { f: 0, ease: 'in', torso: 40, head: -10, main: [18, -8, -2], weapon: [140, 0], grip: 1, footM: [-12, 14], footO: [-4, 17], long: 1.15 }],
  recover: [
    { f: 2, ease: 'drift', face: 'fierce', torso: 34, main: [16, -10, -2], weapon: [150, 0], grip: 1, footM: [-8, 16], footO: [0, 18], flip: -60 },
    { f: 7, ease: 'drift', torso: 20, main: [10, 6, 4], weapon: [40, 0], grip: 1, footM: [6, 14], footO: [10, 17], flip: -330 },
    { f: 8, ease: 'drift', stomp: true, hip: [-2, -13], torso: 26, main: [8, -12, 8], weapon: [20, 0], footM: [-9, 0], footO: [9, 0], flip: -360, sx: 1.06, sy: 0.88 },
    { f: 12, face: 'happy', hip: [0, 1], torso: -6, flip: -360 }, { f: 16, ease: 'out', flip: -360 },
  ],
};

/** Where a hand is on the picture, in meters from the feet: to the right, and up. paO = the off hand, paM = the main hand */
export function handAt(who: Armed, pose: HeroPose, yaw: number, hand: 'paO' | 'paM' = 'paO'): [number, number, number] { // third = how far it is in front of the body, in units
  const [c, q] = [Math.cos((yaw * Math.PI) / 180), Math.sin((yaw * Math.PI) / 180)], J = joints(pose, who.weapon.hold, BUILDS[who.hero.build].shoulder)[hand], depth = J[0] * q + J[2] * c;
  return pose.flip ? [Math.abs(c) * Math.sign(c || 1) * 0.75, 0.3, 9] : [(J[0] * c - J[2] * q) / UNITS, (J[1] - depth * 0.3) / UNITS, depth];
}

// ---------- Player ----------
interface Seg {
  h: Clip<HeroPose>; d: Clip<DinoPose>;
  hit: number; hold?: number; until?: number; from?: number; late?: number; // seconds. late = when the clip of the Dino starts
  place: (s: number) => void; // where the two are at this moment
  onHit?: () => void; each?: (s: number) => void; pace?: (s: number) => number; arrow?: boolean;
}
export interface Rules { hit: (i: number) => void | Promise<void>; miss: (i: number) => void | Promise<void>; land?: V }

const shot = createSprite(false), spark = createSprite(false), rope = createRope();
const dark = Object.assign(document.createElement('div'), { id: 'dark' });
document.querySelector('#ui')!.prepend(dark);

export async function daring(u: Unit, a: Ability, t: Unit, rules: Rules) {
  const who: Armed = { hero: HEROES[u.id as HeroId], weapon: WEAPON[u.id as HeroId] }, look: DinoLook = DINOS[t.id];
  const H = (m: HeroMove) => heroClip(who.hero, who.weapon.hold, m, { hits: true }, m === SPIRIT ? 0 : undefined), D = (m: DinoMove) => dinoClip(look, m, { hits: true });
  const l = gap(u, t) || 1, way = { x: (t.x - u.x) / l, z: (t.z - u.z) / l }, dir = (Math.atan2(way.z, way.x) * 180) / Math.PI, sideYaw = way.x >= 0 ? 0 : 180;
  const size = look.scale, up = look.spine.find((x) => x[0] === (look.body === 'two' ? 'hips' : 'chest'))![1];
  const ids = new Map<object, number>(), id = (c: object) => ids.get(c) ?? (ids.set(c, ids.size), ids.size - 1);
  // what the picture shows now
  const now = { k: 0, lift: 0, hero: { x: 0, z: 0 } as V, heroYaw: dir, dinoYaw: dir + 180, rope: 0, pose: {} as DinoPose, dinoLift: 0, close: 1.75 };
  const still = { x: cam.x, z: cam.z };
  let clock = 0, dead = 0, fallen = false; // dead = seconds since the Dino was beaten
  let frozen: Clip<DinoPose>['drawings'][0] | undefined;
  const at = (c: Clip<unknown>, s: number) => c.drawings[Math.max(0, c.drawings.findLastIndex((d) => d.at <= s + 1e-6))];
  const inPicture = (bone: string, p: [number, number, number], yaw = now.dinoYaw): Pair => { const [x, y] = project({ yaw: snap(yaw + cam.turn), scale: size })(pt(solve(look.skeleton, now.pose)[bone], p)); return [(x * (now.pose.sx ?? 1)) / UNITS, (y * (now.pose.sy ?? 1)) / UNITS]; };

  function draw(seg: Seg, s: number) {
    const sd = s - (seg.late ?? 0), [h, ours] = [at(seg.h, s) as Clip<HeroPose>['drawings'][0], at(seg.d, sd) as Clip<DinoPose>['drawings'][0]], hi = seg.h.drawings.indexOf(h);
    let d = ours;
    if (!t.hp && !fallen) {
      const lies = liesOn(d.pose);
      if (a.id === 'ride' ? lies !== 'stands' && now.k < 0.1 : dead > 0.3) { fallen = true; Object.assign(t, { fell: lies, heading: now.dinoYaw, act: undefined, lift: 0, push: 0 }); }
      else if (a.id === 'ride' && lies === 'belly' && seg.hit > 9) frozen ??= d; // it lies still under the rider
    }
    if (frozen) d = frozen;
    const di = seg.d.drawings.indexOf(d);
    const walk = sd < 0 || sd > seg.d.dur;
    now.pose = walk ? {} : d.pose; now.dinoLift = walk ? 0 : momentOf(seg.d, sd).rise / UNITS;
    seg.place(s);
    const on = now.k > 0.98, seat2 = look.body === 'two' ? inPicture('hips', [7, up * 0.8, 0]) : inPicture('chest', [-14, up * 0.85, 0]);
    const ground = minus(t, u);
    u.off = mix(now.hero, ground, now.k);
    u.plane = [seat2[0] * now.k, (seat2[1] - 17 / UNITS) * now.k];
    u.lift = now.lift + now.dinoLift * now.k + (now.k ? 0 : momentOf(seg.h, s).rise / UNITS);
    const yaw = on ? now.dinoYaw : now.heroYaw, toCam = Math.sin((snap(now.dinoYaw + cam.turn) * Math.PI) / 180);
    u.push = on && toCam > 0.8 ? -0.3 : 1.2; // the head of the Dino is in front of the rider when it looks to the camera
    u.act = { key: (y) => ['dh', u.id, a.id, id(seg.h), hi, y].join(), yaw, make: (y) => heroPicture(who, h, hi, y) };
    t.lift = fallen ? 0 : now.dinoLift;
    t.act = walk || fallen ? undefined : { key: (y) => ['dd', t.id, a.id, id(seg.d), di, !!seg.arrow, y].join(), yaw: now.dinoYaw, make: (y) => dinoPicture(look, d, di, y) };
    if (!walk) t.push = 0;
    // rope from the left hand to the tail
    if (now.rope > 0) {
      const f = handAt(who, h.pose, snap(now.heroYaw + cam.turn)), hand = { at: plus(u, u.off), x: f[0], y: f[1] + u.lift };
      const tail = inPicture('tail3', [0, 0, 0]);
      if (now.rope < 1) { const w = s * 15; rope.swing(hand, w); }
      else rope.show(hand, { at: t, x: tail[0], y: tail[1] + t.lift }, now.rope > 1.5 ? 0 : 0.5, 0.2);
    } else rope.hide();
    seg.each?.(s);
    // camera: near, and it moves a little
    clock = Math.min(1, clock);
    const e = soft(clock / 0.5), mid = mix(plus(u, u.off), t, 0.5), turn = Math.sin(clock * 2) * 6;
    cam.scene = { x: still.x + (mid.x - still.x) * e, z: still.z + (mid.z - still.z) * e, up: 0.5 * e, zoom: 1 + (now.close - 1) * e, turn: turn * e };
  }
  /** Plays one part. With `label`, it waits for the press and returns false if the press fails. */
  async function play(seg: Seg, label?: string): Promise<boolean> {
    const hold = seg.hold ?? HOLD, goal = hold + 0.05, near = 0.13, end = seg.until ?? Math.max(seg.h.dur, (seg.late ?? 0) + seg.d.dur);
    let [s, r, waits, hit] = [seg.from ?? 0, 0, !!label, false];
    const ring = label ? makeRing(label) : undefined;
    inp.swallow();
    while (s < end) {
      draw(seg, s);
      if (waits && ring) {
        const good = Math.abs(goal - r) < near;
        ring.show(Math.max(0, goal - r), good);
        const pressed = inp.hit('Space', 'KeyK', 'pad0', 'mouse0');
        if (pressed || r > goal + near) { waits = false; ring.done(pressed && good); if (!(pressed && good)) return false; }
      }
      if (!hit && !waits && s >= seg.hit) { hit = true; hits = 0; seg.onHit?.(); }
      const dt = await fx.frame();
      clock += dt; hits += dt; if (!t.hp) dead += dt; r += dt;
      cam.shake = hits < 0.3 ? 0.1 * (1 - hits / 0.3) * (Math.floor(hits * 24) % 2 ? -1 : 1) : 0;
      if (hits < 0.4) spark.show(`dspark,${kind},${Math.floor(hits * FPS)}`, () => ({ items: fxItems('hit', Math.floor(hits * FPS), 1.2, { hit: [0, 0], feet: [[0, -999]] }, false).filter((q) => q.shape.mat === 'spark'), ramps: kind ? { ...FX_RAMPS, spark: GHOST } : FX_RAMPS }), t, { push: 2, plane: blowAt() }); else spark.hide();
      s = waits ? Math.min(hold, s + dt) : s + dt * (seg.pace?.(s) ?? 1);
    }
    return true;
  }
  let hits = 9;
  const kind = u.id === 'orm', blowAt = (): Pair => { const p = a.id === 'snare' ? inPicture('tail3', [0, 0, 0]) : a.id === 'leap' && look.body === 'four' ? inPicture('chest', [-10, 20, 0]) : inPicture('head', [6, 8, 0]); return [p[0], p[1] + t.lift]; };
  function makeRing(label: string) {
    const ui = document.querySelector('#ui')!, [outer, inner, text] = ['ring', 'ring', 'pop'].map((c) => { const e = document.createElement('div'); e.className = c; ui.append(e); return e; });
    const where = () => { const p = plus(u, u.off); return onScreen((p.x + t.x) / 2, 1.1 + u.lift * 0.4, (p.z + t.z) / 2); };
    return {
      show(left: number, good: boolean) {
        const [x, y] = where();
        for (const [e, q, w, c] of [[outer, 62 + left * 150, 5, good ? '#8dffa8' : '#fff'], [inner, 62, 8, good ? '#8dffa8' : '#ffd070']] as const) Object.assign(e.style, { width: `${q * 2}px`, height: `${q * 2}px`, border: `${w}px solid ${c}`, transform: `translate(${x - q}px,${y - q}px)` });
        text.innerHTML = `${label} &nbsp; ${glyph(0, inp.mouseMode ? 'Click / Space' : 'Space')}`;
        text.style.transform = `translate(${x}px,${y - 210}px) translateX(-50%)`;
      },
      done(ok: boolean) { outer.remove(); inner.remove(); text.textContent = ok ? 'Yes!' : 'Missed'; text.style.color = ok ? '#8dffa8' : '#ff7060'; setTimeout(() => text.remove(), 500); },
    };
  }
  const name = (i: number, verb: string) => `${verb}${a.presses! > 1 ? ` ${i}/${a.presses}` : ''}`;
  const back = (time: number, high: number, from: { k: number; hero: V; lift: number }) => (s: number) => { const q = clamp(s / time); now.k = from.k * (1 - q); now.hero = mix(from.hero, { x: 0, z: 0 }, q); now.lift = from.lift * (1 - q) + Math.sin(q * Math.PI) * high; };
  const fromHere = () => ({ k: now.k, hero: now.hero, lift: now.lift });
  let wait: void | Promise<void> = undefined;

  dark.classList.add('on');
  // ================= Dino Ride =================
  if (a.id === 'ride') {
    const spin = (from: number, to: number, time: number) => (s: number) => { now.k = 1; now.lift = 0; now.dinoYaw = from + (to - from) * soft(s / time); };
    const fall = async (i: number) => {
      const c = H(THROWN), b = back(0.75, 1.6, fromHere()), y = now.dinoYaw, start = c.hit;
      now.heroYaw = dir;
      await play({ h: c, d: D(wild(look.body)), from: start, hit: start + 0.8, until: start + 2, late: start - 0.15, place: (s) => { b(s - start); now.dinoYaw = y; }, onHit: () => { wait = rules.miss(i); hits = 9; } });
    };
    const mount = (s: number) => { const q = clamp((s - 8 / FPS) / (8 / FPS)); now.k = soft(q); now.lift = Math.sin(q * Math.PI) * 1.1; };
    if (!(await play({ h: H(MOUNT), d: D(COWERS), hit: HIT, until: HIT + 0.5, place: mount, onHit: () => { wait = rules.hit(1); } }, name(1, 'Jump on!')))) await fall(1);
    else {
      const turn1 = sideYaw === 0 ? (dir + 180 > 180 ? 360 : 0) : 180, turn2 = turn1 + (sideYaw === 0 && turn1 === 0 ? 180 : turn1 === 360 ? -180 : -180); // it turns with its face to the camera
      const jumpDown = async (dino: DinoMove, from: number) => {
        const c = D(dino), h = H(jumpOff), b = back(HIT - 2 / FPS, 1.2, { k: 1, hero: { x: 0, z: 0 }, lift: 0 });
        now.heroYaw = now.dinoYaw;
        await play({ h, d: c, hit: 99, late: -from, until: Math.max(h.dur, c.dur - from), place: (s) => b(s - 2 / FPS) });
      };
      let ok = true;
      for (const i of [2, 3]) {
        if (!t.hp) break;
        const from = now.dinoYaw, move = i === 3 ? stunned(look.body) : wild(look.body);
        ok = await play({ h: H(RIDE), d: D(move), hit: HIT, until: HIT + (i === 3 ? 0.3 : 0.5), place: spin(from, i === 2 ? turn1 : turn2, i === 2 ? 0.4 : 1), onHit: () => { wait = rules.hit(i); } }, name(i, i === 2 ? 'Hold on!' : 'Strike!'));
        if (!ok) { await fall(i); break; }
      }
      if (ok) await jumpDown(stunned(look.body), HIT + 0.3);
    }
  }
  // ================= Eye Shot =================
  if (a.id === 'eye') {
    now.close = clamp(9 / (l + 3), 1, 1.8);
    const bow = HERO_ATTACKS.bow, c = heroAttackClip(bow, who, 'hit'), fly = (good: boolean) => (s: number) => {
      const q = (s - c.hit) / (FLIGHT / FPS) + 1, yaw = snap(dir + cam.turn, 5), head = project({ yaw: snap(now.dinoYaw + cam.turn), scale: size })(pt(solve(look.skeleton, {}).head, [10, 2, 0])), high = Math.round(56 + (head[1] + (good ? 0 : 34) - 56) * clamp(q)), k = Math.floor(s * 24) % 3;
      if (q >= 0 && q < (good ? 1 : 2.5)) shot.show(`eye,${k},${Math.round(high / 4)},${yaw}`, () => shotPicture('bow', k, Math.round(high / 4) * 4, yaw), plus(u, { x: way.x * (1 + (l - 1.7) * q), z: way.z * (1 + (l - 1.7) * q) }), { push: 1.5 }); else shot.hide();
    };
    const hold = c.hit - 5 / FPS, slow = (s: number) => (s < c.hit ? 0.45 : 1);
    const hurt = dinoTargetClip(bow, look, 'hit'), dodge = dinoTargetClip(bow, look, 'miss');
    const good = await play({ h: c, d: hurt, late: c.hit - hurt.hit, hit: c.hit, hold, place: () => {}, each: fly(true), pace: slow, onHit: () => { wait = rules.hit(1); } }, name(1, 'Shoot!'));
    if (!good) await play({ h: c, d: dodge, late: c.hit - dodge.hit + 0.05, from: hold, hit: c.hit, place: () => {}, each: fly(false), pace: slow, onHit: () => { wait = rules.miss(1); hits = 9; } });
  }
  // ================= Tail Snare =================
  if (a.id === 'snare') {
    now.close = 1.5;
    const swing = H(SWING), tugs = D(TUGS), fail = async (i: number) => {
      const c = H(DRAGGED); // the Dino runs, and the rope takes Tikk with it
      await play({ h: c, d: tugs, late: -0.25, hit: 0.25, until: 1, place: () => { now.rope = 2; now.dinoYaw = dir; }, onHit: () => { wait = rules.miss(i); hits = 9; } });
      now.rope = 0;
      await wait;
      await play({ h: c, d: D(COWERS), from: 1, hit: 99, until: c.dur, late: 99, place: (s) => { now.dinoYaw = dir + 180 * soft((s - 1) / 0.35); } });
    };
    const good = await play({ h: swing, d: D(COWERS), hit: HIT, until: HIT + 0.45, place: (s) => { now.rope = s < HIT - 0.06 ? 0.5 : 1; now.dinoYaw = dir + 180 - 180 * soft((s - 0.7) / 0.4); }, onHit: () => { wait = rules.hit(1); } }, name(1, 'Throw!'));
    if (!good) await fail(1);
    else if (t.hp) {
      const pull = H(PULL);
      if (await play({ h: pull, d: tugs, hit: HIT, place: (s) => { now.rope = s < HIT + 0.9 ? 2 : 0; now.dinoYaw = dir + 180 * soft((s - HIT - 1) / 0.35); }, onHit: () => { wait = rules.hit(2); hits = 9; } }, name(2, 'Pull!'))) { /* the rules drag the Dino while the scene plays */ } else await fail(2);
    }
  }
  // ================= Spirit Leap =================
  if (a.id === 'leap') {
    now.close = 1.5;
    const c = H(SPIRIT), reach = look.body === 'two' ? 1.3 : 2.1, over = { x: way.x * (l - reach), z: way.z * (l - reach) }, goal = rules.land ? minus(rules.land, u) : { x: 0, z: 0 }, top = size > 1.1 ? 2.1 : 1.9;
    const good = await play({
      h: c, d: D(COWERS), hit: HIT, place: (s) => {
        const [q, w] = [clamp((s - 8 / FPS) / (6 / FPS)), clamp((s - HIT - 2 / FPS) / (8 / FPS))];
        now.hero = w ? mix(over, goal, w) : { x: over.x * q, z: over.z * q };
        now.lift = w ? top * (1 - w) + Math.sin(w * Math.PI) * 1 : Math.sin((q * Math.PI) / 2) * top;
        now.heroYaw = dir;
        if (w >= 1 && rules.land) { const e = soft((s - HIT - 10 / FPS) / 0.3); now.heroYaw = dir + 180 * e; now.dinoYaw = dir + 180 - 180 * e; }
      }, onHit: () => { wait = rules.hit(1); },
    }, name(1, 'Strike!'));
    if (!good) {
      const f = H(THROWN), b = back(0.75, 0.3, fromHere());
      await play({ h: f, d: D(BUCK(0.5)), from: f.hit, hit: f.hit + 0.8, until: f.hit + 2, late: f.hit, place: (s) => b(s - f.hit), onHit: () => { wait = rules.miss(1); hits = 9; } });
    } else if (rules.land) Object.assign(u, rules.land);
  }
  await wait;
  for (const x of [shot, spark, rope]) x.hide();
  dark.classList.remove('on');
  cam.scene = undefined; cam.shake = 0; cam.want = { x: u.x, z: u.z };
  for (const x of [u, t]) Object.assign(x, { act: undefined, off: { x: 0, z: 0 }, plane: undefined, lift: 0, push: 0 });
}
