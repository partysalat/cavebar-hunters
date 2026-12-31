// One skeleton for all Heroes and Guests: the pose, and the joints in 3D.
import { clamp, rad, type V } from '../shapes.ts';

export type V3 = [forward: number, up: number, side: number]; // side = to the main hand, the right one
export type Hold = 'one' | 'two' | 'bow'; // how a weapon is held

// A Hero pose. Hand and foot values are: forward, up, out. `out` points away from the body.
export interface Pose {
  hip: V;
  torso: number; // degrees
  head: number;
  main: [number, number, number]; // main hand from its shoulder: forward, up, out
  off: [number, number, number];
  weapon: [number, number]; // weapon angle in degrees: forward, out
  footM: V; // main-side foot, offset from rest
  footO: V;
  cape: number;
  squash: number; // 1 = none
  draw: number; // bow string pull 0..1
  grip: number; // 1 = both hands on a two-handed weapon
  spin: number; // the shoulders turn around the spine, in degrees. Positive = the main shoulder goes forward.
  sx: number; // stretch and squash of the whole body, from the feet
  sy: number;
  reach: number; // arm length, 1 = normal
  long: number; // weapon length, 1 = normal
  hair: [number, number, number]; // how far the soft parts are behind the body: forward, up, to the main hand
  beard: [number, number, number];
  fur: [number, number, number];
  cloth: [number, number, number];
}

export const REST: Pose = { hip: [0, 0], torso: 0, head: 0, main: [0, -17, 5], off: [0, -19, 5], weapon: [0, 24], footM: [0, 0], footO: [0, 0], cape: 0, squash: 1, draw: 0, grip: 0, spin: 0, sx: 1, sy: 1, reach: 1, long: 1, hair: [0, 0, 0], beard: [0, 0, 0], fur: [0, 0, 0], cloth: [0, 0, 0] };
// How each hold changes the rest pose. This is all that a new weapon type needs for idle and walk.
export const HOLD: Record<Hold, Partial<Pose>> = {
  one: { main: [0, -11, 10], weapon: [0, 12] },
  two: { main: [0, -9, 12], weapon: [0, 4] },
  bow: { off: [4, -10, 8], weapon: [8, 0] },
};

export const SKELETON = { hipY: 30, neck: 33, shoulder: [25, 25] as V, legX: 10, upper: 15, fore: 14, thigh: 13, shin: 12.2 };
export const PALM = 4.5; // from the wrist to the middle of a closed hand

function limb(a: V3, to: V3, l1: number, l2: number, pole: V3): [V3, V3] {
  let d = to.map((v, i) => v - a[i]) as V3;
  let l = Math.hypot(...d) || 0.001;
  const max = l1 + l2 - 0.2;
  if (l > max) [d, l] = [d.map((v) => (v * max) / l) as V3, max];
  const k = clamp((l1 * l1 - l2 * l2 + l * l) / (2 * l * l), 0, 1);
  const u = d.map((v) => v / l);
  const dot = pole.reduce((q, v, i) => q + v * u[i], 0);
  const f = pole.map((v, i) => v - u[i] * dot);
  const h = Math.sqrt(Math.max(0, l1 * l1 - (k * l) ** 2)) / (Math.hypot(...f) || 1);
  return [a.map((v, i) => v + d[i] * k + f[i] * h) as V3, a.map((v, i) => v + d[i]) as V3];
}
export function joints(p: Pose, hold: Hold, shoulder: number) {
  const reach = (SKELETON.upper + SKELETON.fore) / 23;
  const lean = rad(p.torso);
  const on = (h: number, s: number, f = 0): V3 => [p.hip[0] + Math.sin(lean) * h + f, SKELETON.hipY + p.hip[1] + Math.cos(lean) * h, s];
  const [sinS, cosS] = [Math.sin(rad(p.spin)) * shoulder, Math.cos(rad(p.spin)) * shoulder];
  const shM = on(SKELETON.shoulder[1] * p.squash, cosS, sinS);
  const shO = on(SKELETON.shoulder[1] * p.squash, -cosS, -sinS);
  const [upper, fore] = [SKELETON.upper * p.reach, SKELETON.fore * p.reach];
  const ahead = hold === 'bow' ? 0 : (hold === 'two' ? 19 : 9) * Math.max(0, 1 - Math.abs(p.main[0]) / 8); // at rest the weapon is in front of the body, not beside it
  let [elM, haM] = limb(shM, [shM[0] + p.main[0] * reach + ahead, shM[1] + p.main[1] * reach, shM[2] + p.main[2] * reach], upper, fore, hold === 'bow' ? [-0.6, -0.4, 0.8] : [-0.5, -1, 0.1]); // a low elbow
  const palm = (el: V3, ha: V3) => ha.map((v, i) => v + ((v - el[i]) / SKELETON.fore) * PALM) as V3;
  const paM = palm(elM, haM);
  const side = hold === 'bow' ? -1 : 1;
  const [a, o] = [rad(p.weapon[0]), rad(p.weapon[1])];
  const dir: V3 = [Math.sin(a) * Math.cos(o), Math.cos(a) * Math.cos(o), Math.sin(o) * side];
  let off: V3 = [shO[0] + p.off[0] * reach, shO[1] + p.off[1] * reach, shO[2] - p.off[2] * reach];
  if (hold === 'two' && p.grip > 0) {
    const g = paM.map((v, i) => v - 14 * dir[i]) as V3;
    const k = 1 - PALM / (Math.hypot(...g.map((v, i) => v - shO[i])) || 1); // the palm is on the shaft, so the wrist stays short of it
    off = off.map((v, i) => v + (shO[i] + (g[i] - shO[i]) * k - v) * p.grip) as V3;
  }
  if (hold === 'bow' && p.off[0] > 10) off[2] += shoulder; // the bow arm points ahead
  const [elO, haO] = limb(shO, off, upper, fore, [-0.6, -0.4, -0.8]);
  if (p.draw > 0) {
    // The hand on the string is straight behind the hand on the bow, so the arrow passes through both.
    const paO = palm(elO, haO);
    const to = haM.map((v, i) => (i ? v + (paO[i] - v) * Math.min(1, p.draw * 3) : v - 11 * p.draw)) as V3;
    [elM, haM] = limb(shM, to, SKELETON.upper, SKELETON.fore, [-0.6, -0.4, 0.8]);
  }
  const leg = (s: number, f: V) => {
    const hip = on(0, s * SKELETON.legX);
    const [knee, foot] = limb(hip, [f[0] * 1.7, 6 + Math.max(0, f[1]), s * (SKELETON.legX + 4)], SKELETON.thigh, SKELETON.shin, [1, 0, 0.35 * s]);
    return { hip, knee, foot, lift: Math.max(0, f[1]) };
  };
  return { hip: on(0, 0), neck: on(SKELETON.neck * p.squash, 0), shM, elM, haM, shO, elO, haO, paM: palm(elM, haM), paO: palm(elO, haO), dir, M: leg(1, p.footM), O: leg(-1, p.footO) };
}
