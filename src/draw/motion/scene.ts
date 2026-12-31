// An attack as a small scene: the clip of each character, and the picture of each drawing.
import { LOOK, type Placed, type Ramps, type V } from '../shapes.ts';
import type { DinoLook, Grip } from '../dinos/look.ts';
import { placeDino } from '../dinos/place.ts';
import { project, pt, solve, type Pose as DinoPose, type V3 } from '../dinos/skeleton.ts';
import type { Hero } from '../heroes/body.ts';
import { placeHero, type PlacedHero } from '../heroes/place.ts';
import { SKELETON } from '../heroes/skeleton.ts';
import type { Weapon } from '../heroes/weapons.ts';
import type { DinoAttack, From, HeroAttack, Result } from './attacks.ts';
import { dinoClip, FPS, heldPose, heroClip, HIT_HOLD, type Clip, type Drawing, type HeroPose } from './clip.ts';
import { GHOST, glowItems, SHOT_RAMPS, shotItems } from './effects.ts';

export interface Armed {
  hero: Hero;
  weapon: Weapon;
}
export interface Drawn {
  items: Placed[];
  ramps: Ramps;
}
type Bite = DinoAttack & { grip: NonNullable<DinoAttack['grip']> };
const bites = (a: DinoAttack): a is Bite => !!a.grip;

// ---------- Clips ----------

const recovery = <K>(a: { start: K[]; strike: K[]; recover: { hit: K[]; miss?: K[]; natural20?: K[] } }, result: Result) => ({ start: a.start, strike: a.strike, recover: a.recover[result] ?? a.recover.hit });
/** Is this drawing between the hit and `frames` after it? The spirit or the jaws then hold the target. */
export const isHeld = <P>(c: Clip<P>, d: Drawing<P>, frames: number) => d.at >= c.hit - 1e-6 && d.at < c.hit + (HIT_HOLD + frames) / FPS - 1e-6;

export const heroAttackClip = (a: HeroAttack, who: Armed, result: Result, slow?: boolean): Clip<HeroPose> =>
  heroClip(who.hero, who.weapon.hold, recovery(a, result), { hits: result !== 'miss', slow }, a.trail);
export function dinoAttackClip(look: DinoLook, a: DinoAttack, result: Result, slow?: boolean): Clip<DinoPose> {
  const c = dinoClip(look, recovery(a, result), { hits: result !== 'miss', slow }, a.springs);
  // The jaws cannot close around the target
  if (a.grip && result === 'natural20') c.drawings.filter((d) => isHeld(c, d, a.grip!.release)).forEach((d, i) => (d.pose['jaw.p'] = i % 2 ? -13 : -10));
  return c;
}
export const dinoTargetClip = (a: HeroAttack, look: DinoLook, result: Result, slow?: boolean): Clip<DinoPose> => dinoClip(look, a.target[result], { hits: result !== 'miss', slow });
export function heroTargetClip(look: DinoLook, a: DinoAttack, who: Armed, result: Result, slow?: boolean): Clip<HeroPose> {
  const target = a.target[result];
  return heroClip(who.hero, who.weapon.hold, typeof target === 'function' ? target(bites(a) ? leavesJaws(look, a) : { move: 0, rise: 0 }) : target, { hits: result !== 'miss', slow });
}

// ---------- The jaws. The camera looks down more than the drawings do, so the ground under a drawn head is not where the 3D joints say. ----------

const DOWN = (LOOK * Math.PI) / 180;
const SHIN = 14; // units above the feet of a Hero: here the jaws hold it

/** The jaws in the picture: units to the right of the feet of the Dino, and above them */
export function jawsIn(look: DinoLook, at: V3, d: Drawing<DinoPose>, yaw: number): V {
  let spot: V = [0, 0];
  placeDino(look, d.pose, d.t, yaw, { at, draw: (p) => ((spot = p), []) });
  return spot;
}
/** Where the target of a bite stands on the ground, seen from the Dino: right and to the camera. It is a little in front of the jaws, so they do not hide it. */
export function biteSpot(look: DinoLook, a: Bite, yaw: number): V {
  const [x, y] = jawsIn(look, a.grip.at, dinoAttackClip(look, a, 'hit').drawings.find((d) => d.phase === 'hit')!, yaw);
  const angle = (yaw * Math.PI) / 180;
  return [x + 36 * Math.cos(angle), (SKELETON.hipY - y) / Math.sin(DOWN) + 36 * Math.sin(angle)];
}
/** Where the target leaves the jaws: `move` from the place where it stood, back to the Dino, and `rise` above the ground.
 *  shortcut: exact only for a Dino that is drawn at 45 degrees. Use the direction of the attack when a bite is played in the game. */
function leavesJaws(look: DinoLook, a: Bite): From {
  const c = dinoAttackClip(look, a, 'natural20');
  const d = c.drawings.find((x) => x.phase === 'recover' && !isHeld(c, x, a.grip.release))!;
  const [x, y] = jawsIn(look, a.grip.at, d, 45);
  const hang = (d.pose.hang * Math.PI) / 180;
  const [, v] = project({ yaw: 45, scale: SKELETON.hipY - SHIN })([Math.cos(hang), Math.sin(hang), 0]);
  const along = x / Math.SQRT1_2;
  return { move: biteSpot(look, a, 0)[0] - along - d.move * look.scale, rise: (y + v + along * Math.SQRT1_2 * Math.sin(DOWN)) / Math.cos(DOWN) - SKELETON.hipY / Math.cos(DOWN) };
}

// ---------- Pictures ----------

/** Turns a finished drawing in the picture, around the point `from`, and puts that point at `to`. */
const spun = (items: Placed[], from: V, to: V, a: number): Placed[] => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return items.map((p) => {
    const [x, y] = [p.bone.x - from[0], p.bone.y - from[1]];
    return { ...p, bone: { x: to[0] + x * c + y * s, y: to[1] - x * s + y * c, rot: p.bone.rot + a } };
  });
};

/** `i` = the number of the drawing. Use `tip` and `feet` for the effects. */
export function heroPicture(who: Armed, d: Drawing<HeroPose>, i: number, yaw: number): Drawn & PlacedHero {
  const p = d.pose;
  const placed = placeHero(who.hero, who.weapon, yaw, p, { expr: d.face ?? 'calm' }, d.trail);
  const drawn = { ...placed, ramps: who.hero.ramps };
  if (p.flip || p.sink) {
    // A Hero is a flat drawing, so the whole drawing turns over: backwards, as seen from this side
    const hip: V = [0, SKELETON.hipY + p.hip[1]];
    drawn.items = spun(placed.items, hip, [0, hip[1] + (p.sink ?? 0)], ((Math.cos((yaw * Math.PI) / 180) > 0.01 ? -1 : 1) * (p.flip ?? 0) * Math.PI) / 180);
  }
  if (!p.glow) return drawn;
  return { ...drawn, items: [...drawn.items, ...glowItems(placed.tip, p.glow, i)], ramps: { ...drawn.ramps, ghost: GHOST } };
}

const PREY = 'prey '; // both characters are in one picture, so their colors need different names
/** arrow = it is in the chest. ghost = the spirit holds the Dino. prey = the Hero in the jaws, who then has no picture of their own. */
export function dinoPicture(look: DinoLook, d: Drawing<DinoPose>, i: number, yaw: number, o: { arrow?: boolean; ghost?: boolean; prey?: { who: Armed; at: V3 } } = {}): Drawn {
  const { prey } = o;
  const items = placeDino(look, d.pose, d.t, yaw, prey && inJaws(prey.who, prey.at, d, i, yaw));
  if (o.arrow) items.push(...arrowIn(look, d.pose, yaw));
  const ramps = o.ghost ? Object.fromEntries(Object.keys(look.ramps).map((k) => [k, k === 'dark' ? SHOT_RAMPS.dark : GHOST])) : look.ramps;
  return { items, ramps: prey ? { ...ramps, ...Object.fromEntries(Object.entries(prey.who.hero.ramps).map(([k, v]) => [PREY + k, v])) } : ramps };
}
const inJaws = (who: Armed, at: V3, d: Drawing<DinoPose>, i: number, yaw: number): Grip => ({
  at,
  draw: (spot) => {
    const [a, w] = [d.pose.hang ?? 0, d.pose['hang.w'] ?? 0].map((x) => (x * Math.PI) / 180);
    const [x, y] = project({ yaw, scale: 1 })([Math.cos(a) * Math.cos(w), Math.sin(a) * Math.cos(w), Math.sin(w)]);
    const { items } = placeHero(who.hero, who.weapon, 45, heldPose(who.weapon.hold, i, Math.max(0, -Math.sin(a))), { expr: d.phase === 'recover' ? 'shout' : 'surprised' });
    return spun(items, [0, SHIN], spot, Math.atan2(x, y)).map((q) => ({ ...q, shape: { ...q.shape, mat: PREY + q.shape.mat } }));
  },
});
function arrowIn(look: DinoLook, pose: DinoPose, yaw: number): Placed[] {
  const { chest } = solve(look.skeleton, pose);
  const [a, b] = ([[12, -2, 0], [46, 2, 0]] as V3[]).map((v) => project({ yaw, scale: look.scale })(pt(chest, v)));
  const bone = { x: a[0], y: a[1], rot: Math.atan2(b[0] - a[0], b[1] - a[1]) };
  const l = Math.max(10, Math.hypot(b[0] - a[0], b[1] - a[1]));
  return [
    { shape: { mat: 'claw', pts: [[0, 0], [0, l]], r: 1.3, tone: 1 }, bone, z: 14 },
    { shape: { mat: 'white', pts: [[0, l - 10], [0, l]], r: [1.4, 3.2] }, bone, z: 14.1 },
  ];
}
/** The feet of a Dino in its picture, for the dust */
export function dinoFeet(look: DinoLook, pose: DinoPose, yaw: number): V[] {
  const bones = solve(look.skeleton, pose);
  return Object.keys(look.skeleton.legs).map((n) => project({ yaw: yaw + (pose.turn ?? 0), scale: look.scale })(bones[n + '.foot'].o).slice(0, 2) as V);
}
/** Drawing `k` of a shot in the air, at the height `up`. It follows the angle of the camera, because the ground on the screen is flatter than in the drawing of a character. */
export const shotPicture = (kind: 'bow' | 'staff', k: number, up: number, yaw: number): Drawn => ({
  items: shotItems(kind, k, up, Math.atan2(-Math.sin((yaw * Math.PI) / 180) * Math.sin(DOWN), Math.cos((yaw * Math.PI) / 180))),
  ramps: SHOT_RAMPS,
});
