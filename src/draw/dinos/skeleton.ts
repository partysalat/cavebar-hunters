// A 3D skeleton as data, for each number of legs. x = forward, y = up, z = the right side of the Dino. The units are the same as for a Hero.
import { rad, type V } from '../shapes.ts';

export type V3 = [number, number, number];

export interface BoneDef {
  parent?: string;
  at: V3; // in the space of the parent
  pitch?: number; // rest angle in degrees, up = positive
  s?: number; // size of this bone and all its children
}
export interface LegDef {
  bone: string; // the leg hangs on this bone
  hip: V3;
  foot: V; // rest position on the ground: forward, side
  ankle: V; // from the foot: back, up
  l: V; // length of the upper and the lower bone
  bend: 1 | -1; // knee forward or backward
}
export interface Skeleton {
  bones: Record<string, BoneDef>; // parents first
  legs: Record<string, LegDef>;
  unit: number; // scales the steps and hops of the shared animations
}

// A pose is a sparse list of numbers. A missing number is 0.
//   "<bone>.p" pitch, ".w" sideways turn, ".q" roll, ".s" size change, ".x/.y" offset from the parent
//   "<leg>.x/.y/.z" foot offset, "hips.x/.y" body offset
//   "flip" the whole body turns over, "turn" it turns on the ground, both in degrees
//   "move" units forward on the ground, "rise" units above it, "sx/sy" stretch and squash from the feet (1 = none)
export type Pose = Record<string, number>;

export interface Bone3 {
  o: V3;
  m: [V3, V3, V3]; // scaled axes
  s: number;
}
export type Bones3 = Record<string, Bone3>;

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mul = (m: Bone3['m'], v: V3): V3 => add(add([m[0][0] * v[0], m[0][1] * v[0], m[0][2] * v[0]], m[1], v[1]), m[2], v[2]);
export const pt = (b: Bone3, v: V3): V3 => add(b.o, mul(b.m, v));

function turnAxes(m: Bone3['m'], pitch: number, yaw: number, roll: number, s: number): Bone3['m'] {
  const [cp, sp, cw, sw, cq, sq] = [pitch, yaw, roll].flatMap((a) => [Math.cos(rad(a)), Math.sin(rad(a))]);
  const x: V3 = [cp * cw, sp, cp * sw];
  const y: V3 = [-sp * cw, cp, -sp * sw];
  const z: V3 = [-sw, 0, cw];
  const mix = (a: V3, ka: number, b: V3, kb: number): V3 => [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];
  return [x, mix(y, cq, z, sq), mix(z, cq, y, -sq)].map((v) => mul(m, v).map((c) => c * s) as V3) as Bone3['m'];
}

const I: Bone3['m'] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

export function solve(sk: Skeleton, p: Pose): Bones3 {
  const g = (k: string) => p[k] ?? 0;
  const b: Bones3 = {};
  for (const [n, d] of Object.entries(sk.bones)) {
    const par = d.parent ? b[d.parent] : { o: [0, 0, 0] as V3, m: I, s: 1 };
    const s = (d.s ?? 1) * (1 + g(n + '.s'));
    const o = pt(par, d.parent ? [d.at[0] + g(n + '.x'), d.at[1] + g(n + '.y'), d.at[2]] : d.at); // an offset stretches the body between two bones
    if (!d.parent) {
      o[0] += g(n + '.x') * sk.unit;
      o[1] += g(n + '.y') * sk.unit;
    }
    b[n] = { o, m: turnAxes(par.m, (d.pitch ?? 0) + g(n + '.p'), g(n + '.w'), g(n + '.q'), s), s: par.s * s };
  }
  for (const [n, l] of Object.entries(sk.legs)) {
    const hip = pt(b[l.bone], l.hip);
    const lift = Math.max(0, g(n + '.y')) * sk.unit;
    const foot: Bone3 = { o: [l.foot[0] + g(n + '.x') * sk.unit, lift, l.foot[1] + g(n + '.z') * sk.unit], m: turnAxes(I, -Math.min(45, lift * 3.5), 0, 0, 1), s: 1 };
    const ankle = pt(foot, [l.ankle[0], l.ankle[1], 0]);
    // Two-bone IK in 3D. A leg that is too short stretches a little, so the foot always stays on the ground.
    const ha = add(ankle, hip, -1);
    const d = Math.hypot(...ha) || 0.001;
    const [l1, l2] = l.l;
    const k = Math.min(1, Math.max(0, ((l1 * l1 - l2 * l2 + d * d) / (2 * d * d))));
    const h = Math.sqrt(Math.max(0, l1 * l1 - k * d * (k * d)));
    const u = ha.map((c) => c / d) as V3;
    const f = add([l.bend, 0, 0], u, -u[0] * l.bend);
    const fl = Math.hypot(...f) || 1;
    const at = (o: V3): Bone3 => ({ o, m: I, s: 1 });
    Object.assign(b, { [n + '.hip']: at(hip), [n + '.knee']: at(add(add(hip, ha, k), f, d < l1 + l2 ? h / fl : 0)), [n + '.ankle']: at(ankle), [n + '.foot']: foot });
  }
  if (p.flip) {
    // The whole body turns over, for a tumble in the air. Positive = backwards.
    const h = sk.bones.hips.at[1];
    const [c, s] = [Math.cos(rad(p.flip)), Math.sin(rad(p.flip))];
    const over = ([x, y, z]: V3): V3 => [x * c - y * s, x * s + y * c, z];
    for (const q of Object.values(b)) [q.o, q.m] = [add(over([q.o[0], q.o[1] - h, q.o[2]]), [0, h, 0]), q.m.map(over) as Bone3['m']];
  }
  return b;
}

/** The drawings look down a little, so a long body shows its back and its feet do not overlap. */
const TILT = rad(28);
const [CT, ST] = [Math.cos(TILT), Math.sin(TILT)];

interface Camera3 {
  yaw: number; // 0 = the Dino faces right, 90 = it faces the camera, 270 = away
  scale: number;
}
// Returns screen x, screen y and depth (larger = nearer).
export const project = (c: Camera3) => {
  const [cy, sy] = [Math.cos(rad(c.yaw)), Math.sin(rad(c.yaw))];
  return (v: V3): V3 => {
    const toward = v[0] * sy + v[2] * cy;
    return [(v[0] * cy - v[2] * sy) * c.scale, (v[1] * CT - toward * ST) * c.scale, (toward * CT + v[1] * ST) * c.scale];
  };
};

// ---------- The two skeletons. Each Dino only fills in its own measures. ----------

interface TwoLegs {
  hip: number;
  body: V;
  neck: V;
  head: V;
  headSize: number;
  tail: [number, number, number];
  tailUp: number;
  width: number;
  l: V;
  ankle: V;
  arm: V3;
}
export function twoLegs(o: TwoLegs, extra: Record<string, BoneDef> = {}): Skeleton {
  const l = (z: number) => ({ bone: 'hips', hip: [0, -2, z * o.width] as V3, foot: [2, z * o.width * 1.15] as V, ankle: o.ankle, l: o.l, bend: 1 as const });
  return {
    unit: o.hip / 40,
    bones: {
      hips: { at: [0, o.hip, 0] },
      chest: { parent: 'hips', at: [o.body[0], o.body[1], 0] },
      neck: { parent: 'chest', at: [o.neck[0], o.neck[1], 0] },
      head: { parent: 'neck', at: [o.head[0], o.head[1], 0], s: o.headSize },
      jaw: { parent: 'head', at: [0, -5, 0] },
      tail1: { parent: 'hips', at: [-o.width, 1, 0], pitch: -o.tailUp },
      tail2: { parent: 'tail1', at: [-o.tail[0], 0, 0], pitch: -o.tailUp * 0.6 },
      tail3: { parent: 'tail2', at: [-o.tail[1], 0, 0], pitch: o.tailUp * 0.4 },
      tip: { parent: 'tail3', at: [-o.tail[2], 0, 0] },
      armL: { parent: 'chest', at: [o.arm[0], o.arm[1], -o.arm[2]], pitch: -50 },
      armR: { parent: 'chest', at: [o.arm[0], o.arm[1], o.arm[2]], pitch: -50 },
      ...extra,
    },
    legs: { L: l(-1), R: l(1) },
  };
}

export function fourLegs(extra: Record<string, BoneDef> = {}): Skeleton {
  return {
    unit: 1.1,
    bones: {
      hips: { at: [-28, 52, 0] },
      chest: { parent: 'hips', at: [52, -9, 0] },
      neck: { parent: 'chest', at: [16, -3, 0] },
      head: { parent: 'neck', at: [20, 5, 0], s: 1.3 },
      jaw: { parent: 'head', at: [0, -5, 0] },
      tail1: { parent: 'hips', at: [-20, -3, 0], pitch: 3 },
      tail2: { parent: 'tail1', at: [-22, 0, 0], pitch: -10 },
      tail3: { parent: 'tail2', at: [-20, 0, 0], pitch: -14 },
      tip: { parent: 'tail3', at: [-16, 0, 0] },
      ...extra,
    },
    legs: {
      BL: { bone: 'hips', hip: [0, -8, -16], foot: [-30, -19], ankle: [-3, 8], l: [19, 17], bend: 1 },
      BR: { bone: 'hips', hip: [0, -8, 16], foot: [-30, 19], ankle: [-3, 8], l: [19, 17], bend: 1 },
      FL: { bone: 'chest', hip: [2, -8, -14], foot: [26, -17], ankle: [-2, 7], l: [15, 14], bend: -1 },
      FR: { bone: 'chest', hip: [2, -8, 14], foot: [26, 17], ankle: [-2, 7], l: [15, 14], bend: -1 },
    },
  };
}
