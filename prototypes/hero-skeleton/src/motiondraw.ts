// PROTOTYPE - throwaway (JK-25). Draws one picture of an attack. The worker, the sheet and the check all use this.
import { animFor } from './anims.ts';
import { dinos, type Dino } from './dinos.ts';
import { project, pt, solve3 } from './dinorig.ts';
import { drawDino2, frameOf, posed, type Grip } from './dinos2d.ts';
import { dinoNormals } from './dinoanims.ts';
import type { Pose } from './rig.ts';
import type { Pose as Pose3 } from './dinorig.ts';
import { heroes, WEAPONS, type Hero, type Weapon } from './heroes.ts';
import { placeTurned, type Given } from './heroes8.ts';
import { chargeClip, dinoClip, dinoLeap, dinoSpot, flungClip, FX_RAMPS, fxItems, GRIP, heldPose, heroClip, heroLeap, oldClip, releaseOf, rushClip, staggerClip, thrownClip, SHIN, ENDS, FIGHTS, GHOST, glowItems, isNew, isShot, newClip, newReact, shotItems, shotRamps, type Clip, type Feel, type Subject } from './motion.ts';
import { normals, raster, SKELETON, type Frame, type Placed, type Raster, type Ramp, type V } from './rig.ts';

export type React = 'leap' | 'shove' | 'tumble'; // jumps clear of a miss, is pushed back, flies back
export interface MotionJob {
  subject: Subject;
  feel: Feel | null; // null = the current version
  yaw: number;
  res: number;
  i: number; // which drawing
  cinema?: true; // the attack as a small scene: run, jump, strike
  far?: true; // the scene of a natural 20, if it has its own drawings: the Dino throws the target away
  react?: React; // the target, instead of the attack. `yaw` is then the direction of the target.
  miss?: true; // JK-30: the attacker after a miss, if it has its own drawings
  shot?: number; // JK-30: which drawing of the shot in the air. `yaw` is then where it flies, in steps of 5 degrees.
  fx?: { kind: 'stomp' | 'hit'; k: number; size: number; up?: number }; // an effect that starts in drawing i, instead of the attacker. up = it is at this height on the target
}
const armed = (id: string, weapon: string) => ({ hero: heroes('strong').find((h) => h.id === id)!, weapon: WEAPONS.find((w) => w.id === weapon)! });
const tikk = armed('tikk', 'hammer');
const dino = (id: string): Dino => dinos('chibi', 2.7).find((d) => d.id === id)!;
const boss = dino('boss');
// Who fights in each attack. Read it once: a Dino is a large object.
const casts = Object.fromEntries(Object.entries(FIGHTS).map(([s, f]) => [s, { ...armed(f.hero, f.weapon), beast: f.dino === 'boss' ? boss : dino(f.dino) }])) as Record<Subject, { hero: Hero; weapon: Weapon; beast: Dino }>;
const castOf = (s: Subject) => ({ hero: casts[s].hero, hold: casts[s].weapon.hold, dino: casts[s].beast });

const clips = new Map<string, Clip>();
export function clipOf(subject: Subject, feel: Feel | null, cinema = false, far = false, miss = false): Clip {
  [far, miss] = [far && ENDS.far.includes(subject), miss && ENDS.miss.includes(subject)];
  const key = subject + cinema + far + miss + JSON.stringify(feel);
  let c = clips.get(key);
  if (!c && isNew(subject)) clips.set(key, (c = newClip(subject, castOf(subject), far ? 'far' : miss ? 'miss' : 'hit', feel!)));
  if (!c) clips.set(key, (c = subject === 'club' ? (feel ? (cinema ? chargeClip : heroClip)(casts.club.hero, 'one', feel) : oldClip({ hold: 'one' })) : feel ? (cinema ? rushClip(boss, far, feel) : dinoClip(boss, feel)) : oldClip({ dino: boss })));
  return c;
}

/** Where the drawing has the jaws: units to the right of the feet of the Dino, and above them */
function jawsIn(d: Clip['drawings'][number], yaw: number): V {
  let spot: V = [0, 0];
  posed(boss, d.dino!, d.t, yaw, { at: GRIP, draw: (p) => ((spot = p), []) });
  return spot;
}
// The camera looks down 55 degrees, but the drawings only 28. So the ground under a drawn head is not where the 3D joints say.
// These two calculate it from the drawing, or the jaws would close next to the target.
const LOOK = (55 * Math.PI) / 180;
/** Where the target of the bite stands on the ground, seen from the Dino: right and to the camera. It is a little in front of the jaws, so they do not hide it. */
const spots = new Map<string, V>(); // the camera asks for this many times in each frame
export function biteSpot(feel: Feel, yaw: number): V {
  const key = yaw + JSON.stringify(feel);
  let v = spots.get(key);
  if (!v) spots.set(key, (v = spotOf(feel, yaw)));
  return v;
}
function spotOf(feel: Feel, yaw: number): V {
  const [x, y] = jawsIn(clipOf('bite', feel, true).drawings.find((d) => d.phase === 'hit')!, yaw);
  const a = (yaw * Math.PI) / 180;
  return [x + 36 * Math.cos(a), (SKELETON.hipY - y) / Math.sin(LOOK) + 36 * Math.sin(a)];
}
/** Units in front of the Dino in which the jaws close, along the line of the attack */
export const biteReach = (feel: Feel) => biteSpot(feel, 0)[0];
/** Where the target leaves the jaws: `move` from that point, back to the Dino, and `rise` above the ground.
 *  shortcut: exact only when the Dino is drawn at 45 degrees, as in this scene. The game must use the direction of the moment. */
function release(feel: Feel): { move: number; rise: number } {
  const c = clipOf('bite', feel, true, true);
  const d = c.drawings.find((x) => x.at >= releaseOf(c, feel) - 1e-6)!;
  const [x, y] = jawsIn(d, 45);
  const [, v] = project({ yaw: 45, scale: SKELETON.hipY - SHIN })([Math.cos((d.dino!.hang * Math.PI) / 180), Math.sin((d.dino!.hang * Math.PI) / 180), 0]);
  const along = x / Math.SQRT1_2;
  return { move: biteReach(feel) - along - d.move * boss.scale, rise: (y + v + along * Math.SQRT1_2 * Math.sin(LOOK)) / Math.cos(LOOK) - SKELETON.hipY / Math.cos(LOOK) };
}
/** What the target of this attack does */
export function reactOf(subject: Subject, feel: Feel, react: React): Clip {
  const key = react + subject + JSON.stringify(feel);
  let c = clips.get(key);
  const { beast } = casts[subject];
  if (!c) clips.set(key, (c = isNew(subject) ? newReact(subject, castOf(subject), react, feel) : subject === 'bite' ? tikkIn(feel, react) : react === 'leap' ? dinoLeap(beast, feel) : thrownClip(beast, react === 'tumble', feel)));
  return c;
}

function tikkIn(feel: Feel, react: React): Clip {
  const who = [tikk.hero, tikk.weapon.hold] as const;
  return react === 'leap' ? heroLeap(...who, feel) : react === 'shove' ? staggerClip(...who, feel) : flungClip(...who, release(feel), feel);
}

/** Turns a finished drawing in the picture, around the point `from`, and puts that point at `to`. */
const spun = (items: Placed[], from: V, to: V, a: number): Placed[] => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return items.map((p) => {
    const [x, y] = [p.bone.x - from[0], p.bone.y - from[1]];
    return { ...p, bone: { x: to[0] + x * c + y * s, y: to[1] - x * s + y * c, rot: p.bone.rot + a } };
  });
};
// Tikk hangs out of the jaws by the legs.
const MINE = 'tikk '; // both characters are in one picture, so their colors need different names
const ramps2: Record<string, Ramp> = { ...boss.ramps, ...Object.fromEntries(Object.entries(tikk.hero.ramps).map(([k, v]) => [MINE + k, v])) };
const grip = (d: Clip['drawings'][number], i: number, yaw: number): Grip => ({
  at: GRIP,
  draw: (spot) => {
    const P = project({ yaw, scale: 1 });
    const [a, w] = [d.dino!.hang ?? 0, d.dino!['hang.w'] ?? 0].map((x) => (x * Math.PI) / 180);
    const [x, y] = P([Math.cos(a) * Math.cos(w), Math.sin(a) * Math.cos(w), Math.sin(w)]);
    const items = placeTurned(tikk.hero, tikk.weapon, 45, animFor('attack', tikk.weapon.hold), 0, 'cheat', { expr: d.phase === 'recover' ? 'shout' : 'surprised', style: 'C' }, heldPose(tikk.weapon.hold, i, Math.max(0, -Math.sin(a))));
    return spun(items, [0, SHIN], spot, Math.atan2(x, y)).map((q) => ({ ...q, shape: { ...q.shape, mat: MINE + q.shape.mat } }));
  },
});

const heroItems = (who: { hero: Hero; weapon: Weapon }, c: Clip, i: number, yaw: number, marks?: Given['marks']): Placed[] => {
  const d = c.drawings[i];
  const p = d.hero?.pose as (Pose & { flip?: number; sink?: number }) | undefined;
  const items = placeTurned(who.hero, who.weapon, yaw, animFor('attack', who.weapon.hold), d.t, 'cheat', d.face && { expr: d.face, style: 'C' }, d.hero && { ...d.hero, marks });
  if (!p?.flip && !p?.sink) return items;
  // A Hero is a flat drawing, so the whole drawing turns over: backwards, as seen from this side
  const hip: V = [0, SKELETON.hipY + p.hip[1]];
  return spun(items, hip, [0, hip[1] + (p.sink ?? 0)], ((Math.cos((yaw * Math.PI) / 180) > 0.01 ? -1 : 1) * (p.flip ?? 0) * Math.PI) / 180);
};
/** The arrow in the chest */
function stuck(d: Dino, pose: Pose3, yaw: number): Placed[] {
  const chest = solve3(d.skeleton, pose).chest;
  const [a, b] = [pt(chest, [12, -2, 0]), pt(chest, [46, 2, 0])].map((v) => project({ yaw, scale: d.scale })(v).slice(0, 2) as V);
  const bone = { x: a[0], y: a[1], rot: Math.atan2(b[0] - a[0], b[1] - a[1]) };
  const l = Math.max(10, Math.hypot(b[0] - a[0], b[1] - a[1]));
  return [
    { shape: { mat: 'claw', pts: [[0, 0], [0, l]], r: 1.3, tone: 1 }, bone, z: 14 },
    { shape: { mat: 'white', pts: [[0, l - 10], [0, l]], r: [1.4, 3.2] }, bone, z: 14.1 },
  ];
}
const sizes = new Map<string, Frame>();
const HERO: Frame = { x0: 162.5, y0: 50, w: 325, h: 225 }; // a club that swings to the camera is drawn below the feet, and a stretched arm holds it high over the head
const FX_FRAME: Frame = { x0: 325, y0: 100, w: 650, h: 450 };

/** The Dino in this picture, or null for a Hero */
const dinoIn = (j: MotionJob): Dino | null => (j.shot === undefined && FIGHTS[j.subject].heroAttacks === !!j.react ? casts[j.subject].beast : null);
const SHOT_FRAME: Frame = { x0: 125, y0: 75, w: 250, h: 225 };
const ghostly = (ramps: Record<string, Ramp>) => Object.fromEntries(Object.keys(ramps).map((k) => [k, k === 'dark' ? shotRamps.dark : GHOST]));

export function drawMotion(j: MotionJob): Raster & { frame: Frame; count: number } {
  if (j.shot !== undefined) {
    // On the screen the ground is flatter than in the drawing of a character, so the shot follows the angle of the camera
    const a = Math.atan2(-Math.sin((j.yaw * Math.PI) / 180) * Math.sin(LOOK), Math.cos((j.yaw * Math.PI) / 180));
    return { ...raster(shotItems(j.subject, j.shot, FIGHTS[j.subject].impact!, a), shotRamps, j.res, SHOT_FRAME), frame: SHOT_FRAME, count: 1 };
  }
  const c = j.react ? reactOf(j.subject, j.feel!, j.react) : clipOf(j.subject, j.feel, j.cinema, j.far, j.miss);
  const d = c.drawings[j.i];
  const count = c.drawings.length;
  const [beast, who] = [dinoIn(j), casts[j.subject]];
  const yaw = j.yaw + (d.dino?.turn ?? 0); // the tail swing turns the whole Dino
  if (j.fx) {
    const marks: NonNullable<Given['marks']> = {};
    if (!beast) heroItems(who, c, j.i, j.yaw, marks);
    const spot: { hit: V; feet: V[] } = j.fx.up !== undefined ? { hit: [0, j.fx.up], feet: [[-14, 0], [14, 0]] } : beast ? dinoSpot(beast, d.dino!, yaw, isNew(j.subject) ? [0, 0] : j.cinema && jawsIn(d, j.yaw)) : { hit: marks.tip!, feet: marks.feet! };
    const items = fxItems(j.fx.kind, j.fx.k, j.fx.size * (beast === boss ? 2.4 : beast?.body === 'four' ? 1.5 : 1), spot, !!beast);
    const frame = isNew(j.subject) ? frameOf([() => items]) : j.react || (j.subject === 'club' && j.fx.kind === 'stomp') ? HERO : j.cinema && beast ? frameOf([() => items]) : FX_FRAME;
    return { ...raster(items, j.subject === 'staff' ? { ...FX_RAMPS, spark: GHOST } : FX_RAMPS, j.res, frame), frame, count };
  }
  if (!beast) {
    const marks: NonNullable<Given['marks']> = {};
    const items = heroItems(who, c, j.i, j.yaw, marks);
    const glow = (d.hero?.pose as { glow?: number } | undefined)?.glow ?? 0;
    if (glow) items.push(...glowItems(marks.tip!, glow, j.i));
    const frame = isNew(j.subject) || j.react === 'tumble' ? frameOf([() => items]) : HERO; // upside down, the head is far below the feet
    return { ...raster(items, glow ? { ...who.hero.ramps, ghost: GHOST } : who.hero.ramps, j.res, frame), frame, count };
  }
  if (j.cinema) {
    // A scene has many more drawings of the Boss Dino, so each one gets a picture that is only as large as it needs
    const items = posed(beast, d.dino!, d.t, yaw, d.held ? grip(d, j.i, j.yaw) : undefined);
    const frame = frameOf([() => items]);
    return { ...raster(items, d.held ? ramps2 : beast.ramps, j.res, frame), frame, count };
  }
  if (isNew(j.subject)) {
    const items = posed(beast, d.dino!, d.t, j.yaw);
    if (j.subject === 'bow' && j.react !== 'leap' && d.at >= c.hit - 1e-6) items.push(...stuck(beast, d.dino!, j.yaw));
    const frame = frameOf([() => items]);
    return { ...raster(items, d.ghost ? ghostly(beast.ramps) : beast.ramps, j.res, frame), frame, count };
  }
  const key = j.react + '|' + j.yaw + JSON.stringify(j.feel);
  let frame = sizes.get(key);
  if (!frame) sizes.set(key, (frame = j.feel ? frameOf(c.drawings.map((x) => () => posed(beast, x.dino!, x.t, j.yaw))) : { x0: 287.5, y0: 100, w: 575, h: 412.5 }));
  return { ...(j.feel ? raster(posed(beast, d.dino!, d.t, j.yaw), beast.ramps, j.res, frame) : drawDino2(beast, frame, 'attack', d.t, j.yaw, j.res, true)), frame, count };
}
export const motionNormals = (r: Raster, j: MotionJob) => (dinoIn(j) && !j.fx && j.shot === undefined ? dinoNormals(r, j.res) : normals(r, 1.5 + j.res / 40));
