// The flat Hero drawings on 3D joints: 8 real directions, and nothing is mirrored.
//   Limbs and weapons follow joints in 3D.
//   Head and torso: the front and back drawings lie around a round body, so a face slides around the head when the Hero turns.
import { at, clamp, rad, ROOT, scale, type Bone, type Frame, type Placed, type Shape, type V } from '../shapes.ts';
import { draw, type Picture } from '../raster.ts';
import { BUILDS, fist, type Hero } from './body.ts';
import { applyFace, headPose, type FaceState } from './faces.ts';
import { joints, SKELETON, type Pose, type V3 } from './skeleton.ts';
import type { Weapon } from './weapons.ts';

const TILT = 0.3; // how much lower a point is drawn when it is nearer to the camera
/** Holds a Hero with any weapon that stands or walks. A long weapon can point to both sides. */
export const HERO_FRAME: Frame = { x0: 137.5, y0: 12.5, w: 275, h: 162.5 };

const warp = (s: Shape, f: (p: V) => V): Shape => ({ ...s, pts: s.pts.map(f), pivot: s.pivot && f(s.pivot) });
const sized = (s: Shape, kx: number, ky: number) => warp(s, ([x, y]) => [x * kx, y * ky]);
const midX = (s: Shape) => (Math.min(...s.pts.map((p) => p[0])) + Math.max(...s.pts.map((p) => p[0]))) / 2;
const topY = (s: Shape) => Math.max(...s.pts.map((p) => p[1]));
const lowY = (s: Shape) => Math.min(...s.pts.map((p) => p[1]));
export interface PlacedHero {
  items: Placed[];
  tip: V; // of the weapon. The effects need this and the feet.
  feet: V[];
}
export interface Trail {
  from: Pose; // where the trail of the weapon starts
  u: number; // how much of its old end is already gone
}
/** One pose, seen from `yaw`: 0 = right, 90 = to the camera, 180 = left, 270 = away. */
export function placeHero(hero: Hero, weapon: Weapon, yaw: number, pose: Pose, look: FaceState, trail?: Trail): PlacedHero {
  const hold = weapon.hold;
  const build = BUILDS[hero.build];
  const p = { ...pose };
  const bare = !weapon.shapes.length; // open hands
  if (bare) p.main = [...p.off];
  const [c, s] = [Math.cos(rad(yaw)), Math.sin(rad(yaw))];
  const front = s > -0.01; // which drawing is on top
  const P = ([f, u, sd]: V3): [number, number, number] => {
    const depth = f * s + sd * c;
    return [(f * c - sd * s) * p.sx, (u - depth * TILT) * p.sy, depth];
  };
  const J = joints(p, bare ? 'bow' : hold, build.shoulder);
  const items: Placed[] = [];
  const add = (z: number, shapes: Shape[], bone: Bone = ROOT) => shapes.forEach((shape) => items.push({ shape, bone, z }));
  const parts = hero.parts[front ? 'front' : 'back'];
  let cape: Bone | undefined;
  const drawing = (bone: string, view = front) => hero.parts[view ? 'front' : 'back'].filter((q) => q.bone === bone).flatMap((q) => q.shapes);

  // ----- Soft parts: the further from the body, the more they are behind the motion -----
  function soften(list: Placed[]) {
    const on2 = (v: V3): V => [v[0] * c - v[2] * s, v[1] - (v[0] * s + v[2] * c) * TILT];
    const [hair, beard, fur, cloth] = [p.hair, p.beard, p.fur, [Math.min(6, p.cloth[0]), p.cloth[1], p.cloth[2]] as V3].map(on2); // the legs stop the cape
    cloth[1] = clamp(cloth[1], -2, 14); // cloth can fly up, but it does not get longer, and it does not fold flat
    const drag = (q: Shape, [x, y]: V, k: (py: number) => number) => (Math.hypot(x, y) < 0.3 ? q : warp(q, ([a, b]) => [a + x * k(b) ** 1.4, b + y * k(b) ** 1.4]));
    const ease = (y: number, from: number, to: number) => clamp((y - from) / (to - from), 0, 1);
    for (const i of list) {
      const q = i.shape;
      if (i.bone === head) {
        if (p.sx !== 1 || p.sy !== 1) i.shape = scale(q, 1 + (p.sx - 1) * 0.5, 1 + (p.sy - 1) * 0.5);
        if (q.slot === 'beard') i.shape = drag(i.shape, beard, (y) => ease(y, 12 * hk, -12 * hk));
        else if (q.mat === 'hair' && q.slot !== 'brows' && q.slot !== 'tash') i.shape = drag(drag(i.shape, hair, (y) => ease(y, 30 * hk, 46 * hk)), beard, (y) => ease(y, 14 * hk, -14 * hk));
      } else if (i.bone === torso && q.mat === 'sig') i.shape = lowY(q) > 8 ? drag(q, fur, (y) => 1 - ease(y, 22, 44) * 0.6) : drag(q, cloth, (y) => ease(y, 4, -14) * 0.4);
      else if (i.bone === cape) i.shape = drag(q, cloth, (y) => ease(y, 4, -52) * 1.6);
    }
  }

  // ----- Limbs: each drawing runs from joint to joint, and gets shorter when it points at the camera -----
  const segment = (a: V3, b: V3, length: number): { bone: Bone; k: number } => {
    const [q, r] = [P(a), P(b)];
    const [dx, dy] = [r[0] - q[0], r[1] - q[1]];
    return { bone: { x: q[0], y: q[1], rot: -(Math.atan2(dy, dx) + Math.PI / 2) }, k: clamp(Math.hypot(dx, dy) / length, 0.5, 1.08 * Math.max(p.reach, p.sy)) };
  };
  const fists = bare ? [] : [hold === 'bow' ? 'O' : 'M', ...(hold === 'two' && p.grip > 0.6 ? ['O'] : [])]; // hands on the shaft
  const limbZ: Record<string, number> = {};
  for (const [k, sh, el, ha] of [['M', J.shM, J.elM, J.haM], ['O', J.shO, J.elO, J.haO]] as [string, V3, V3, V3][]) {
    const chest = p.draw > 0 && s < -0.5; // from behind, the body hides the hand on the string
    const near = !chest && (P(el)[2] + P(ha)[2]) / 2 > (front ? -4 : 4);
    const [u, f] = [segment(sh, el, SKELETON.upper), segment(el, ha, SKELETON.fore)];
    const [h] = [P(ha)];
    const z = (limbZ[k] = near ? 12 : 3);
    add(near ? 8.5 : 3, drawing('upper' + k).map((q) => sized(q, 1, u.k)), u.bone);
    add(z + 0.3, drawing('fore' + k).map((q) => sized(q, 1, f.k)), f.bone);
    if (!fists.includes(k)) add(z + 0.9, drawing('hand' + k), { x: h[0], y: h[1], rot: f.bone.rot });
  }
  for (const [k, l] of [['M', J.M], ['O', J.O]] as const) {
    const near = P(l.foot)[2] > (k === 'M' ? 0 : 0.01) ? 0.5 : 0;
    const [a, b, q] = [segment(l.hip, l.knee, SKELETON.thigh), segment(l.knee, l.foot, SKELETON.shin), P(l.foot)];
    add(4 + near, drawing('thigh' + k).map((x) => sized(x, 1, a.k)), a.bone);
    // Toes: to the side, to the camera or away
    const side = Math.abs(c) > 0.4;
    add(4.1 + near, drawing('foot' + k, side).map((x) => sized(x, c < -0.4 ? -1 : 1, 1)), { x: q[0], y: q[1], rot: rad(l.lift * 2.5) * c });
    add(4.2 + near, drawing('shin' + k).map((x) => sized(x, 1, b.k)), b.bone);
  }

  // ----- Round body parts: x of the drawing -> angle around the body -> x after the turn -----
  const turn = (view: boolean, from = yaw) => rad(((((view ? 90 : 270) - from) % 360) + 540) % 360 - 180);
  // `stick`: the outer edge stays on the outer edge, so hair and hides always go all the way around.
  const around = (x: number, r: number, depth: number, phi: number, stick: boolean, hem = 1): number => {
    const [C, D] = [Math.cos(phi), Math.sin(phi)];
    const w = Math.hypot(r * C, depth * D);
    const out = Math.max(0, Math.abs(x) - r) * (1 - (1 - hem) * Math.abs(D));
    if (stick && Math.abs(x) >= r * 0.88) return Math.sign(x) * (w + out);
    const a = Math.asin(clamp(x / r, -1, 1));
    const edge = Math.atan2(r * C, depth * D);
    if (a > edge) return w + out;
    if (a < edge - Math.PI) return -(w + out);
    return r * Math.sin(a) * C + depth * Math.cos(a) * D + Math.sign(x) * out * C;
  };
  const seen = (sp: Shape, r: (y: number) => number, depth: number, phi: number) => {
    const [mx, my] = [sp.cx ?? midX(sp), (topY(sp) + lowY(sp)) / 2];
    const a = Math.asin(clamp(mx / r(my), -1, 1));
    const edge = Math.atan2(r(my) * Math.cos(phi), r(my) * depth * Math.sin(phi));
    return a < edge - 0.12 && a > edge - Math.PI + 0.12;
  };

  // Torso
  const [hip, neck] = [P(J.hip), P(J.neck)];
  const torso: Bone = { x: hip[0], y: hip[1], rot: Math.atan2(neck[0] - hip[0], neck[1] - hip[1]) };
  const tall = clamp(Math.hypot(neck[0] - hip[0], neck[1] - hip[1]) / SKELETON.neck, 0.8, 1.1 * Math.max(1, p.sy));
  // The shoulders turn the chest. The drawing stops a little after the exact side view, because the other drawing would start there.
  const spun = yaw - p.spin;
  const phi = turn(front, front ? clamp(spun, -12, 192) : clamp(spun, 168, 372));
  const [C, D] = [Math.cos(phi), Math.sin(phi)];
  const chestR = (y: number) => (15 + clamp(y / 25, 0, 1) * 10.5) * build.torso;
  const sideR = (y: number, depth: number) => {
    const s = build.side;
    if (!s) return chestR(y) * depth;
    const i = clamp(s.findIndex((q) => q[0] > y), 1, s.length - 1) || 1;
    const j = y >= s[s.length - 1][0] ? s.length - 1 : i;
    const [a, b] = [s[j - 1], s[j]];
    return a[1] + (b[1] - a[1]) * clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  };
  const T = (shapes: Shape[], f: (q: Shape) => Shape | null) => shapes.flatMap((q) => f(q) ?? []).map((q) => sized(q, 1, tall));
  const wrapT = (depth: number, all = false) => (q: Shape): Shape | null => {
    const wide = Math.max(...q.pts.map(([x, y]) => Math.abs(x) / chestR(y))) > 0.93 && (!!build.side || lowY(q) < 6);
    if (!wide && !all && !seen(q, chestR, depth, phi)) return null;
    return warp(q, ([x, y]) => [around(x, chestR(y), sideR(y, depth), phi, wide || all, build.side ? 0.6 : 1), y]);
  };
  // A part that keeps its shape and sits at one place: x to the side, z to the front of the body
  const rigid = (q: Shape, x: number, z: number, view: number, squeeze = 1): Shape => warp(q, ([a, b]) => [(a - x) * squeeze + x * Math.cos(view) + z * Math.sin(view), b]);
  for (const part of parts) {
    const { bone, z, shapes } = part;
    if (bone === 'cape') {
      const back = front ? -12 : 12;
      const b: Bone = (cape = { x: neck[0], y: neck[1], rot: rad(p.cape) * c });
      add(front ? 0 : 7, shapes.map((q) => warp(q, ([x, y]) => [x * Math.hypot(C, 0.36 * D) + back * D * clamp(-y / 14, 0.4, 1), y])), b);
    }
    if (bone !== 'torso') continue;
    if (z === (front ? 2 : 9.2)) add(z, T(shapes, (q) => rigid(q, 0, front ? -15 : 15, phi, Math.max(0.6, Math.abs(C)))), torso); // quiver
    else if (z === 7.5) {
      // Trap: always on the left hip. The back drawing has it on the other side, so move it.
      const [x0, x, zz] = front ? [15, 15, 9] : [15, -15, -9];
      add(zz * C - x * D > 0 ? 7.6 : 4.8, T(shapes, (q) => rigid(warp(q, ([a, b]) => [a - x0 + x, b]), x, zz, phi)), torso);
    } else if (front && (z === 9 || z === 8.2)) {
      // Fur on the shoulders, one piece for each side
      for (const q of shapes) {
        const left = midX(q) < 0; // left on the front drawing = the side of the main hand
        const near = left ? c > -0.3 : c < 0.3;
        add(near ? z : 6.6, T([q], (y) => rigid(y, midX(y) * 0.92, 0, phi, 1 - 0.12 * Math.abs(D))), torso);
      }
    } else if (!front && z === 9) add(z, T(shapes, wrapT(0.95, true)), torso);
    else add(z, T(shapes, wrapT(z >= 6 && lowY(shapes[0]) < -6 ? 0.85 : 0.72)), torso);
  }
  if (Math.abs(D) > 0.3 && front) {
    // From the side, the far end of the fur would leave a gap at the neck
    const fur = hero.parts.back.find((q) => q.bone === 'torso' && q.z === 9)?.shapes[0];
    if (fur) add(5.8, T([fur], (q) => warp(q, ([x, y]) => [x * 0.62 - 5 * D, y])), torso);
  }

  // Head
  const hk = build.head;
  const yawH = Math.abs(c) > 0.85 ? (c > 0 ? 35 : 145) : yaw; // from the exact side, the head turns 35 degrees to the camera
  const cH = Math.cos(rad(yawH));
  const headR = (y: number) => {
    const v = y / hk;
    return hk * (v > 20 ? Math.max(9, 18.6 * Math.sqrt(Math.max(0, 1 - ((v - 20) / 27) ** 2))) : 18.6 - (20 - Math.max(-10, v)) * 0.12);
  };
  const wrapH = (view: boolean, stick: (q: Shape) => boolean) => (q: Shape): Shape[] => {
    const f = turn(view, yawH);
    const st = stick(q);
    if (!st && Math.max(...q.pts.map((v) => v[0])) - Math.min(...q.pts.map((v) => v[0])) < 20 * hk && !seen(q, headR, 1, f)) return [];
    const isNose = view && !q.slot && q.mat === 'skin' && lowY(q) > 12 * hk && topY(q) < 23 * hk && Math.abs(midX(q)) < 6;
    const out = (y: number) => (isNose ? 5.5 : y < 12 * hk && !st ? 3 : 0) * Math.sin(f);
    return [warp(q, ([x, y]) => [around(x - (view ? 1.2 : 0), headR(y), headR(y), f, st) + out(y), y])];
  };
  const act = headPose(look);
  const head: Bone = { x: neck[0], y: neck[1] + act.lift + (build.neck ?? 0), rot: rad(p.head) * c + rad(act.roll) };
  const face = applyFace(drawing('head', true), look, hk);
  const isHair = (q: Shape) => topY(q) > 40 * hk; // or a bald skull
  const nape = hero.parts.back.filter((q) => q.bone === 'head').flatMap((q) => q.shapes.slice(2)); // without the ears
  const long = hero.parts.front.filter((q) => q.bone === 'head' && q.z === 1).flatMap((q) => q.shapes);
  const ear = (view: boolean) => {
    const q = face[long.length]; // the ear on the side of the main hand
    const k = cH > 0 ? 1 : -1;
    const x = 17 * hk * -k; // on the front drawing
    const f = turn(true, yawH);
    const px = headR(18) * (Math.sin(Math.asin(clamp(x / headR(18), -0.98, 0.98)) + f));
    return Math.abs(cH) > 0.4 ? [warp(q, ([a, b]): V => [px + (a - midX(q)) * (view ? 1 : 0.9), b])] : [];
  };
  if (front) {
    add(1, long.flatMap(wrapH(true, () => true)), head);
    const hangs = (q: Shape) => !!build.side && lowY(q) < -6 * hk; // long hair stays behind the body
    add(9.9, nape.filter((q) => !hangs(q)).flatMap(wrapH(false, () => true)), head);
    add(1.1, nape.filter(hangs).flatMap(wrapH(false, () => true)), head);
    add(10, face.filter((q) => !long.includes(q)).flatMap(wrapH(true, isHair)).map((q) => (Math.abs(Math.cos(turn(true, yawH))) < 0.5 && isHair(q) ? { ...q, line: false } : q)), head);
    if (Math.abs(cH) > 0.85) {
      const k = Math.sign(cH) * hk;
      add(10.05, [{ mat: 'skin', pts: [[17.6 * k, 19.6 * hk], [19.6 * k, 19.4 * hk], [24 * k, 15 * hk], [22.4 * k, 12.4 * hk], [17 * k, 12.6 * hk]], bevel: 3 }], head); // nose in profile
    }
    add(10.1, ear(true), head);
  } else {
    // The cheek and the beard show at the edge
    if (Math.abs(c) > 0.3) add(9.9, face.filter((q) => !(q.mat === 'skin' && isHair(q)) && (q.mat === 'skin' && topY(q) > 34 * hk && lowY(q) < 8 * hk) || isHair(q)).flatMap((q) => wrapH(true, () => false)(q)), head);
    if (Math.abs(c) > 0.3) add(8.9, face.filter((q) => q.mat === 'hair' && lowY(q) < -4 * hk && !long.includes(q)).flatMap(wrapH(true, () => false)), head); // the fur hides the beard
    add(10, nape.flatMap(wrapH(false, (q) => q.mat === 'skin')).map((q) => ({ ...q, line: q.mat === 'skin' })), head);
    // The skull below the hair, so there is no gap at the cheek and the neck
    add(9.85, face.filter((q) => q.mat === 'skin' && topY(q) > 34 * hk && lowY(q) < 8 * hk).flatMap(wrapH(true, () => true)), head);
    add(10.1, ear(false), head);
  }

  // ----- Things with a place in 3D on the head or the torso -----
  for (const q of hero.solids ?? []) {
    const onHead = q.on === 'head';
    const a = rad(onHead ? yawH : spun);
    const [ca, sa, k] = [Math.cos(a), Math.sin(a), onHead ? hk : 1];
    const wide = onHead ? hk : build.torso;
    const n = q.pts.length - 1;
    const at2 = q.pts.map(([f, u, sd], i): V3 => {
      const [ff, uu, ss] = [f * k, u * k, sd * wide];
      const e = q.sway ? (i / n) ** 1.4 : 0;
      const [F, U, S] = [ff + p.hair[0] * e, uu + p.hair[1] * e, ss + p.hair[2] * e];
      const depth = F * sa + S * ca;
      return [F * ca - S * sa, U - depth * TILT, depth];
    });
    const near = at2.reduce((m, v) => m + v[2], 0) / at2.length > (onHead ? -3 : 0);
    const z = near ? q.z ?? (onHead ? 10.6 : 7.7) : onHead ? 0.9 : 2;
    const [x, y] = at2[0];
    const squeeze = ((q.flat ?? 1) + (1 - (q.flat ?? 1)) * Math.abs(sa)) * (sa < -0.01 ? -1 : 1); // from behind, left is right
    const list: Shape[] = q.shapes ? q.shapes.map((w) => warp(scale(w, k, k), ([u, v]): V => [x + u * squeeze, y + v])) : [{ mat: q.mat!, r: q.r, tone: q.tone, pts: at2.map(([u, v]): V => [u, v]) }];
    add(z, list, onHead ? head : torso);
  }

  // ----- Weapon -----
  const holder = hold === 'bow' ? 'O' : 'M';
  const wz = limbZ[holder] + 0.5;
  const sz = p.draw > 0.1 && Math.abs(c) > 0.5 ? 11.9 : wz; // from the side, the string and the arrow are in front of the beard, or nobody sees the full draw
  const weaponBone = (j: ReturnType<typeof joints>): Bone & { k: number } => {
    const h = hold === 'bow' ? j.paO : j.paM;
    const [q, r] = [P(h), P(h.map((v, i) => v + j.dir[i]) as V3)];
    const [dx, dy] = [r[0] - q[0], r[1] - q[1]];
    return { x: q[0], y: q[1], rot: Math.atan2(dx, dy), k: clamp(Math.hypot(dx, dy), 0.45, 1) };
  };
  const wb = weaponBone(J);
  wb.k *= p.long;
  const tip = at(wb, [0, weapon.tip[1] * 0.85 * wb.k]);
  const feet = [P(J.M.foot), P(J.O.foot)].map(([x, y]): V => [x, y]);
  const kx = hold === 'bow' ? (Math.abs(c) < 0.35 ? 0.35 : c) : c < -0.4 ? -1 : Math.abs(c) < 0.4 ? 0.8 : 1; // the bow bends to the front
  add(wz, weapon.shapes.filter((q) => front || !q.faceOnly).map((q) => sized(q, kx, wb.k)), wb);
  for (const k of fists) {
    const [x, y] = P(k === 'M' ? J.paM : J.paO);
    // From the front you see the fingers and the thumb. From the side of the hand and from behind, the back of the hand.
    const inside = s > 0.4 || (k === 'M' ? c < -0.4 : c > 0.4);
    const thumb = Math.abs(c) > 0.8 ? (c > 0 ? -1 : 1) : (k === 'M') === front ? 1 : -1;
    add(Math.max(limbZ[k], limbZ[holder]) + 0.9, fist(hero.build, inside, thumb), { x, y, rot: wb.rot });
  }
  if (hold === 'one') add(c < -0.4 ? 13.5 : 2.8, (hero.offhand ?? []).map((q) => sized(q, Math.max(0.55, Math.abs(c)), 1)), (({ x, y }) => ({ x, y, rot: 0 }))({ x: P(J.haO)[0], y: P(J.haO)[1] }));
  if (hold === 'bow') {
    const [top, low, rest] = [33, -33, 0].map((y) => at(wb, [-9 * kx, y * wb.k]));
    const hand = P(J.haM);
    const nock: V = [rest[0] + (hand[0] - rest[0]) * p.draw, rest[1] + (hand[1] - rest[1]) * p.draw];
    add(sz + 0.05, [{ mat: 'string', pts: [top, nock, low], r: 0.55, hard: true, tone: 0 }]);
    if (p.draw > 0.1) {
      const [from, to] = [P([0, 0, 0]), P([64, 0, 0])];
      const tip: V = [nock[0] + to[0] - from[0], nock[1] + to[1] - from[1]]; // straight ahead
      const l = Math.max(12, Math.hypot(tip[0] - nock[0], tip[1] - nock[1]));
      const b = { x: nock[0], y: nock[1], rot: Math.atan2(tip[0] - nock[0], tip[1] - nock[1]) };
      add(sz + 0.08, [
        { mat: 'wood', pts: [[0, 0], [0, l - 6]], r: 1, tone: 3 },
        { mat: 'steel', pts: [[-3, l - 7], [0, l], [3, l - 7]], hard: true, bevel: 2 },
        { mat: 'white', pts: [[0, 1], [0, 8]], r: [2.4, 1.2] },
      ], b);
    }
  }
  if (trail) {
    // The way of the weapon through 3D
    const { from: old, u: u0 } = trail;
    const [outer, inner]: V[][] = [[], []];
    for (let i = 0; i <= 8; i++) {
      const u = u0 + (i / 8) * (0.97 - u0);
      const mix = (a: number[], b: number[]) => a.map((v, n) => v + (b[n] - v) * u);
      const b = weaponBone(joints({ ...p, main: mix(old.main, p.main) as V3, weapon: mix(old.weapon, p.weapon) as V, spin: old.spin + (p.spin - old.spin) * u }, hold, build.shoulder));
      outer.push(at(b, [0, weapon.tip[1] * b.k]));
      inner.push(at(b, [0, (weapon.tip[1] - (weapon.tip[1] - weapon.tip[0]) * (i / 8)) * b.k]));
    }
    add(front ? 9.5 : 2.9, [{ mat: 'smear', pts: [...outer, ...inner.reverse()], line: false, bevel: 5 }]);
  }
  soften(items);
  const size = build.height;
  return { items: size === 1 ? items : items.map((i) => ({ ...i, shape: scale(i.shape, size, size), bone: { ...i.bone, x: i.bone.x * size, y: i.bone.y * size } })), tip, feet };
}

// ---------- A face on top of a body picture ----------
// A face changes more often than the body. So only the area of the head is drawn again, and copied onto the finished picture of the body.

const BOX = { side: 40, up: 54, down: 40 }; // units around the neck: room for wild hair, long beards and a rolling head
const EDGE = 3; // pixels at the edge of a patch miss their neighbors, so they are not copied

/** `body` = the same pose in HERO_FRAME, with another face. `items` = the pose with the new face. */
export function withFace(body: Picture, items: Placed[], hero: Hero, res: number): Picture {
  const neck = items.find((i) => i.shape.slot)?.bone;
  if (!neck) return body; // seen from behind
  const k = res / 100;
  const [x, y] = [Math.floor((neck.x - BOX.side + HERO_FRAME.x0) * k), Math.max(0, Math.floor((neck.y - BOX.down + HERO_FRAME.y0) * k))]; // from the left and from below
  const [w, h] = [Math.ceil(BOX.side * 2 * k), Math.min(body.h - y, Math.ceil((BOX.up + BOX.down) * k))];
  const patch = draw(items, hero.ramps, res, { x0: HERO_FRAME.x0 - x / k, y0: HERO_FRAME.y0 - y / k, w: w / k, h: h / k });
  const top = body.h - y - h;
  const out = { ...body, color: body.color.slice(), normal: body.normal.slice() };
  for (const n of ['color', 'normal'] as const)
    for (let row = EDGE; row < h - EDGE; row++) out[n].set(patch[n].subarray((row * w + EDGE) * 4, ((row + 1) * w - EDGE) * 4), ((row + top) * body.w + x + EDGE) * 4);
  return out;
}
