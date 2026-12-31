// PROTOTYPE - throwaway (JK-20). Animations as data, plus the function that places all parts for one pose.
import { at, solve, type Placed, type Pose, type Shape, type V, type View } from './rig.ts';
import type { Expr } from './faces.ts';
import { BUILDS, fist, HAND_Z, OFFHAND_Z, WEAPON_Z, type Hero, type Hold, type Weapon } from './heroes.ts';

export type AnimName = 'idle' | 'walk' | 'attack';
type Key = Partial<Pose> & { t: number; face?: Expr }; // the face holds from this key until the next key with a face
export interface Anim {
  dur: number; // seconds
  loop: boolean;
  keys: Key[];
}

export const REST: Pose = { hip: [0, 0], torso: 0, head: 0, main: [0, -17, 5], off: [0, -19, 5], weapon: [0, 24], footM: [0, 0], footO: [0, 0], cape: 0, squash: 1, draw: 0, grip: 0, twist: 0, smear: 0, spin: 0, sx: 1, sy: 1, reach: 1, long: 1, hair: [0, 0, 0], beard: [0, 0, 0], fur: [0, 0, 0], cloth: [0, 0, 0] };
// How each hold changes the rest pose. This is all that a new weapon type needs for idle and walk.
export const HOLD: Record<Hold, Partial<Pose>> = {
  one: { main: [0, -11, 10], weapon: [0, 12] },
  two: { main: [0, -9, 12], weapon: [0, 4] },
  bow: { off: [4, -10, 8], weapon: [8, 0] },
};

const idle: Anim = {
  dur: 1.8,
  loop: true,
  keys: [
    { t: 0 },
    { t: 0.5, squash: 0.955, head: 1.2, cape: 0.8 },
    { t: 1 },
  ],
};
const walk: Anim = {
  dur: 0.72,
  loop: true,
  keys: [
    // The sprite shows the Hero half from above, so a step forward is mostly a step down on the screen.
    { t: 0, hip: [0, -1.5], footM: [4, -2], footO: [-4, 3], torso: 3, cape: 3 },
    { t: 0.25, hip: [0, 2], footM: [1, 0], footO: [0, 7], torso: 4, head: -2, cape: 6 },
    { t: 0.5, hip: [0, -1.5], footM: [-4, 3], footO: [4, -2], torso: 3, cape: 3 },
    { t: 0.75, hip: [0, 2], footM: [0, 7], footO: [-1, 0], torso: 4, head: 2, cape: 6 },
    { t: 1, hip: [0, -1.5], footM: [4, -2], footO: [-4, 3], torso: 3, cape: 3 },
  ],
};
// Attacks: one per hold, not one per weapon and not one per Hero.
const ATTACK: Record<Hold, Anim> = {
  one: {
    dur: 0.95,
    loop: false,
    keys: [
      { t: 0, face: 'fierce' },
      { t: 0.3, face: 'shout', hip: [-4, -1], torso: -9, head: -4, main: [-9, 14, 3], off: [6, -10, 4], weapon: [-55, 0], footM: [-5, 0], footO: [3, 0], cape: -3 },
      { t: 0.42, hip: [6, -3], torso: 13, head: 5, twist: 17, main: [21, -5, 0], off: [-6, -12, 4], weapon: [82, 0], footM: [-3, 0], footO: [9, 0], cape: 10, squash: 0.96, smear: 1 },
      { t: 0.68, face: 'fierce', hip: [7, -4], torso: 15, head: 6, twist: 14, main: [18, -13, 0], off: [-7, -13, 4], weapon: [112, 0], footM: [-3, 0], footO: [9, 0], cape: 5, squash: 0.94 },
      { t: 1 },
    ],
  },
  two: {
    dur: 1.1,
    loop: false,
    keys: [
      { t: 0, face: 'fierce' },
      { t: 0.32, face: 'shout', hip: [-5, 1], torso: -10, head: -5, main: [-3, 17, 0], weapon: [-42, 0], grip: 1, footM: [-6, 0], footO: [3, 0], cape: -4 },
      { t: 0.44, hip: [6, -3], torso: 14, head: 6, twist: 14, main: [19, -8, 0], weapon: [70, 0], grip: 1, footM: [-4, 0], footO: [9, 0], cape: 11, squash: 0.95, smear: 1 },
      { t: 0.7, face: 'fierce', hip: [7, -4], torso: 16, head: 6, twist: 12, main: [17, -13, 0], weapon: [94, 0], grip: 1, footM: [-4, 0], footO: [9, 0], cape: 5, squash: 0.93 },
      { t: 1 },
    ],
  },
  bow: {
    dur: 1.2,
    loop: false,
    keys: [
      { t: 0, face: 'fierce' },
      { t: 0.25, hip: [-1, -1], torso: -2, off: [21, 1, 0], main: [15, -4, 0], weapon: [0, 0], footM: [-5, 0], footO: [5, 0], draw: 0.15 },
      { t: 0.5, hip: [-3, -1], torso: -5, head: -2, off: [22, 3, 0], main: [9, -2, 0], weapon: [0, 0], footM: [-6, 0], footO: [6, 0], cape: -2, draw: 1 },
      { t: 0.6, hip: [-3, -1], torso: -5, head: -2, off: [22, 3, 0], main: [9, -2, 0], weapon: [0, 0], footM: [-6, 0], footO: [6, 0], cape: -2, draw: 1 },
      { t: 0.65, face: 'shout', hip: [0, -1], torso: 2, head: 2, off: [22, 2, 0], main: [-8, 1, 4], weapon: [6, 0], footM: [-6, 0], footO: [6, 0], cape: 5, squash: 0.97 },
      { t: 0.8, face: 'fierce', hip: [0, -1], torso: 1, off: [21, 0, 0], main: [-6, -4, 4], weapon: [6, 0], footM: [-6, 0], footO: [6, 0] },
      { t: 1 },
    ],
  },
};

export const animFor = (a: AnimName, hold: Hold): Anim => (a === 'attack' ? ATTACK[hold] : a === 'walk' ? walk : idle);

/** The face that the body animation asks for, or undefined. */
export const faceAt = (anim: Anim, t: number): Expr | undefined => anim.keys.filter((k) => k.t <= t && k.face).pop()?.face;

const mix = (a: number | number[], b: number | number[], t: number): any =>
  Array.isArray(a) ? a.map((v, i) => v + ((b as number[])[i] - v) * t) : a + ((b as number) - a) * t;

// `step` holds each key pose until the next one (variant C).
export function poseAt(anim: Anim, hold: Hold, t: number, step: boolean): Pose {
  const base = { ...REST, ...HOLD[hold] };
  const full = (k: Key): Pose => ({ ...base, ...k });
  let i = 0;
  while (i < anim.keys.length - 2 && t >= anim.keys[i + 1].t) i++;
  const [a, b] = [anim.keys[i], anim.keys[i + 1]];
  // Loops hold the pose they left. Attacks jump to the next pose at once, so they do not start late.
  if (step) return full(anim.loop ? a : b);
  let u = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
  u = b.smear ? u * u * u : u * u * (3 - 2 * u); // a strike speeds up, all else eases in and out
  const [pa, pb] = [full(a), full(b)];
  const out: any = {};
  for (const k of Object.keys(REST) as (keyof Pose)[]) out[k] = mix(pa[k], pb[k], u);
  return out;
}

// Previous key pose, for the weapon trail.
const before = (anim: Anim, hold: Hold): Pose => ({ ...REST, ...HOLD[hold], ...anim.keys[anim.keys.findIndex((k) => k.smear) - 1] });

export function place(hero: Hero, weapon: Weapon, view: View, anim: Anim, t: number, step: boolean): Placed[] {
  const hold = weapon.hold;
  const p = poseAt(anim, hold, t, step);
  const shoulder = BUILDS[hero.build].shoulder;
  const bones = solve(p, view, hold, shoulder);
  const wz = WEAPON_Z(view);
  // A hand that holds something is a fist on the shaft, not the open hand of the body.
  const fists = [hold === 'bow' ? 'handO' : 'handM', ...(hold === 'two' && p.grip > 0.6 ? ['handO'] : [])];
  const items: Placed[] = hero.parts[view].filter((part) => !fists.includes(part.bone)).flatMap((part) => part.shapes.map((shape) => ({ shape, bone: bones[part.bone], z: part.z })));
  for (const shape of weapon.shapes) if (view === 'front' || !shape.faceOnly) items.push({ shape, bone: bones.weapon, z: wz });
  fists.forEach((hand, i) => {
    const thumb = (hand === 'handM') === (view === 'front') ? 1 : -1; // on the side of the body
    for (const shape of fist(hero.build, view === 'front', thumb)) items.push({ shape, bone: i ? bones.gripO : bones.weapon, z: HAND_Z(view) });
  });

  if (hold === 'one') for (const shape of hero.offhand ?? []) items.push({ shape, bone: bones.handO, z: OFFHAND_Z(view) });

  const root = bones.root;
  if (hold === 'bow') {
    const top = at(bones.weapon, [-9, 33]);
    const low = at(bones.weapon, [-9, -33]);
    const rest = at(bones.weapon, [-9, 0]);
    const hand: V = [bones.handM.x, bones.handM.y];
    const nock: V = p.draw > 0 ? [rest[0] + (hand[0] - rest[0]) * p.draw, rest[1] + (hand[1] - rest[1]) * p.draw] : rest;
    items.push({ shape: { mat: 'string', pts: [top, nock, low], r: 0.55, hard: true, tone: 0 }, bone: root, z: wz + 0.05, live: true });
    if (p.draw > 0.1) {
      const grip = at(bones.weapon, [2, 0]);
      const a = Math.atan2(grip[0] - nock[0], grip[1] - nock[1]);
      const b = { x: nock[0], y: nock[1], rot: a };
      const arrow: Shape[] = [
        { mat: 'wood', pts: [[0, 0], [0, 62]], r: 1, tone: 3 },
        { mat: 'steel', pts: [[-3, 61], [0, 69], [3, 61]], hard: true, bevel: 2 },
        { mat: 'white', pts: [[0, 1], [0, 8]], r: [2.4, 1.2] },
      ];
      for (const shape of arrow) items.push({ shape, bone: b, z: wz + 0.08, live: true });
    }
  }
  const prev = p.smear > 0.9 ? before(anim, hold) : null;
  if (prev) {
    // Weapon trail: the area that the weapon passed since the last key pose.
    const from = solve({ ...p, main: prev.main, weapon: prev.weapon }, view, hold, shoulder).weapon;
    const to = bones.weapon;
    const outer: V[] = [];
    const inner: V[] = [];
    for (let i = 0; i <= 8; i++) {
      const u = 0.25 + (i / 8) * 0.72;
      const b = { x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u, rot: from.rot + (to.rot - from.rot) * u };
      outer.push(at(b, [0, weapon.tip[1]]));
      inner.push(at(b, [0, weapon.tip[1] - (weapon.tip[1] - weapon.tip[0]) * (i / 8)]));
    }
    items.push({ shape: { mat: 'smear', pts: [...outer, ...inner.reverse()], line: false, bevel: 5 }, bone: root, z: view === 'front' ? 9.5 : wz - 0.1 }); // behind the head
  }
  return items;
}
