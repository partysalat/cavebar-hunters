// PROTOTYPE - throwaway (JK-24). The flat 2D Hero drawings on 3D joints: 8 real directions, and nothing is mirrored.
//   Limbs and weapons follow joints in 3D (the 2D key poses already say "forward, up, out").
//   Head and torso: the front and back drawings lie around a round body, so a face slides around the head when the Hero turns.
// yaw: 0 = right, 90 = to the camera, 180 = left, 270 = away.
import { animFor, faceAt, poseAt, type Anim, type AnimName } from './anims.ts';
import { BUILDS, fist, scale, type Hero, type Weapon } from './heroes.ts';
import { at, normals, PALM, raster, SKELETON as S, type Bone, type Frame, type Placed, type Pose, type Shape, type V } from './rig.ts';
import { SIDE } from './guests.ts';
import { applyFace, headPose, type FaceState } from './faces.ts';
import { flip, FPS, type Pixels } from './sprite.ts';

type V3 = [f: number, u: number, s: number]; // forward, up, to the right hand (the main hand)
const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const TILT = 0.3; // how much lower a point is drawn when it is nearer to the camera
export const FRAME8: Frame = { x0: 137.5, y0: 12.5, w: 275, h: 162.5 }; // a long weapon can point to both sides
const ROOT: Bone = { x: 0, y: 0, rot: 0 };
const warp = (s: Shape, f: (p: V) => V): Shape => ({ ...s, pts: s.pts.map(f), pivot: s.pivot && f(s.pivot) });
const sized = (s: Shape, kx: number, ky: number) => warp(s, ([x, y]) => [x * kx, y * ky]);
const midX = (s: Shape) => (Math.min(...s.pts.map((p) => p[0])) + Math.max(...s.pts.map((p) => p[0]))) / 2;
const topY = (s: Shape) => Math.max(...s.pts.map((p) => p[1]));
const lowY = (s: Shape) => Math.min(...s.pts.map((p) => p[1]));

// ---------- Joints in 3D ----------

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
export function joints(p: Pose, hold: Weapon['hold'], shoulder: number) {
  const reach = (S.upper + S.fore) / 23;
  const lean = rad(p.torso);
  const on = (h: number, s: number, f = 0): V3 => [p.hip[0] + Math.sin(lean) * h + f, S.hipY + p.hip[1] + Math.cos(lean) * h, s];
  const [sinS, cosS] = [Math.sin(rad(p.spin)) * shoulder, Math.cos(rad(p.spin)) * shoulder];
  const shM = on(S.shoulder[1] * p.squash, cosS, p.twist * 0.5 + sinS);
  const shO = on(S.shoulder[1] * p.squash, -cosS, -p.twist * 0.3 - sinS);
  const [upper, fore] = [S.upper * p.reach, S.fore * p.reach];
  const cross = p.twist * 0.9; // a strike ends in front of the body, not beside it
  const ahead = hold === 'bow' ? 0 : (hold === 'two' ? 19 : 9) * Math.max(0, 1 - Math.abs(p.main[0]) / 8); // at rest the weapon is in front of the body, not beside it
  let [elM, haM] = limb(shM, [shM[0] + p.main[0] * reach + ahead, shM[1] + p.main[1] * reach, shM[2] + p.main[2] * reach - cross], upper, fore, hold === 'bow' ? [-0.6, -0.4, 0.8] : [-0.5, -1, 0.1]); // a low elbow
  const palm = (el: V3, ha: V3) => ha.map((v, i) => v + ((v - el[i]) / S.fore) * PALM) as V3;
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
    [elM, haM] = limb(shM, to, S.upper, S.fore, [-0.6, -0.4, 0.8]);
  }
  const leg = (s: number, f: V) => {
    const hip = on(0, s * S.legX);
    const [knee, foot] = limb(hip, [f[0] * 1.7, 6 + Math.max(0, f[1]), s * (S.legX + 4)], S.thigh, S.shin, [1, 0, 0.35 * s]);
    return { hip, knee, foot, lift: Math.max(0, f[1]) };
  };
  return { hip: on(0, 0), neck: on(S.neck * p.squash, 0), shM, elM, haM, shO, elO, haO, paM: palm(elM, haM), paO: palm(elO, haO), dir, M: leg(1, p.footM), O: leg(-1, p.footO) };
}

// ---------- One pose, seen from `yaw` ----------

// How the head looks in the exact side view (JK-24).
//   wrap: the front drawing slides around the head. cheat: the same, but the head turns 35 degrees to the camera. side: its own drawing.
export type Face = 'wrap' | 'cheat' | 'side';

// JK-25: a pose from motion.ts instead of the key poses, and where the weapon and the feet are, for the effects.
export interface Given {
  pose: Pose;
  trail?: { from: Pose; u: number }; // the weapon trail starts at `from`. u = how much of its old end is already gone
  marks?: { tip?: V; feet?: V[] };
}
export function placeTurned(hero: Hero, weapon: Weapon, yaw: number, anim: Anim, t: number, face8: Face = 'cheat', look?: FaceState, given?: Given): Placed[] {
  const hold = weapon.hold;
  const build = BUILDS[hero.build];
  const p = given ? { ...given.pose } : poseAt(anim, hold, t, false);
  const bare = weapon.id === 'none'; // open hands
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

  // ----- Soft parts (JK-25): the further from the body, the more they are behind the motion -----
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
    const [u, f] = [segment(sh, el, S.upper), segment(el, ha, S.fore)];
    const [h] = [P(ha)];
    const z = (limbZ[k] = near ? 12 : 3);
    add(near ? 8.5 : 3, drawing('upper' + k).map((q) => sized(q, 1, u.k)), u.bone);
    add(z + 0.3, drawing('fore' + k).map((q) => sized(q, 1, f.k)), f.bone);
    if (!fists.includes(k)) add(z + 0.9, drawing('hand' + k), { x: h[0], y: h[1], rot: f.bone.rot });
  }
  for (const [k, l] of [['M', J.M], ['O', J.O]] as const) {
    const near = P(l.foot)[2] > (k === 'M' ? 0 : 0.01) ? 0.5 : 0;
    const [a, b, q] = [segment(l.hip, l.knee, S.thigh), segment(l.knee, l.foot, S.shin), P(l.foot)];
    add(4 + near, drawing('thigh' + k).map((x) => sized(x, 1, a.k)), a.bone);
    // Toes: to the side, to the camera or away
    const side = Math.abs(c) > 0.4;
    add(4.1 + near, drawing('foot' + k, side).map((x) => sized(x, c < -0.4 ? -1 : 1, 1)), { x: q[0], y: q[1], rot: rad(l.lift * 2.5) * c });
    add(4.2 + near, drawing('shin' + k).map((x) => sized(x, 1, b.k)), b.bone);
  }

  // ----- Round body parts: x of the drawing -> angle around the body -> x after the turn -----
  const turn = (view: boolean, from = yaw) => rad(((((view ? 90 : 270) - from) % 360) + 540) % 360 - 180);
  // `stick`: the outer edge stays on the outer edge, so hair and hides always go all the way around.
  const around = (x: number, r: number, depth: number, phi: number, stick: boolean): number => {
    const [C, D] = [Math.cos(phi), Math.sin(phi)];
    const w = Math.hypot(r * C, depth * D);
    const out = Math.max(0, Math.abs(x) - r);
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
  const tall = clamp(Math.hypot(neck[0] - hip[0], neck[1] - hip[1]) / S.neck, 0.8, 1.1 * Math.max(1, p.sy));
  // The shoulders turn the chest. The drawing stops a little after the exact side view, because the other drawing would start there.
  const spun = yaw - p.spin;
  const phi = turn(front, front ? clamp(spun, -12, 192) : clamp(spun, 168, 372));
  const [C, D] = [Math.cos(phi), Math.sin(phi)];
  const chestR = (y: number) => (15 + clamp(y / 25, 0, 1) * 10.5) * build.torso;
  const T = (shapes: Shape[], f: (q: Shape) => Shape | null) => shapes.flatMap((q) => f(q) ?? []).map((q) => sized(q, 1, tall));
  const wrapT = (depth: number, all = false) => (q: Shape): Shape | null => {
    const wide = Math.max(...q.pts.map(([x, y]) => Math.abs(x) / chestR(y))) > 0.93 && lowY(q) < 6;
    if (!wide && !all && !seen(q, chestR, depth, phi)) return null;
    return warp(q, ([x, y]) => [around(x, chestR(y), chestR(y) * depth, phi, wide || all), y]);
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
  const isSide = Math.abs(c) > 0.85;
  const yawH = isSide && face8 === 'cheat' ? (c > 0 ? 35 : 145) : yaw;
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
  const act = look ? headPose(look) : { roll: 0, lift: 0 };
  const head: Bone = { x: neck[0], y: neck[1] + act.lift, rot: rad(p.head) * c + rad(act.roll) };
  const face = look ? applyFace(drawing('head', true), look, hk) : drawing('head', true);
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
  if (isSide && face8 === 'side') add(10, SIDE[hero.id](c > 0).map((q) => scale(q, hk * Math.sign(c), hk)), head);
  else if (front) {
    add(1, long.flatMap(wrapH(true, () => true)), head);
    add(9.9, nape.flatMap(wrapH(false, () => true)).map((q) => ({ ...q, pts: q.pts })), head);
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

  // ----- Weapon -----
  const holder = hold === 'bow' ? 'O' : 'M';
  const wz = limbZ[holder] + 0.5;
  const sz = given && p.draw > 0.1 && Math.abs(c) > 0.5 ? 11.9 : wz; // JK-30: from the side, the string and the arrow are in front of the beard, or nobody sees the full draw
  const weaponBone = (j: ReturnType<typeof joints>): Bone & { k: number } => {
    const h = hold === 'bow' ? j.paO : j.paM;
    const [q, r] = [P(h), P(h.map((v, i) => v + j.dir[i]) as V3)];
    const [dx, dy] = [r[0] - q[0], r[1] - q[1]];
    return { x: q[0], y: q[1], rot: Math.atan2(dx, dy), k: clamp(Math.hypot(dx, dy), 0.45, 1) };
  };
  const wb = weaponBone(J);
  wb.k *= p.long;
  if (given?.marks) Object.assign(given.marks, { tip: at(wb, [0, weapon.tip[1] * 0.85 * wb.k]), feet: [P(J.M.foot), P(J.O.foot)].map(([x, y]) => [x, y] as V) });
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
  if (p.smear > 0.9 || given?.trail) {
    // Weapon trail between the last key pose and this one, through 3D
    const old = given?.trail?.from ?? poseAt(anim, hold, anim.keys[anim.keys.findIndex((k) => k.smear) - 1].t, false);
    const u0 = given?.trail?.u ?? 0.25;
    const [outer, inner]: V[][] = [[], []];
    for (let i = 0; i <= 8; i++) {
      const u = u0 + (i / 8) * (0.97 - u0);
      const mix = (a: number[], b: number[]) => a.map((v, n) => v + (b[n] - v) * u);
      const b = weaponBone(joints({ ...p, main: mix(old.main, p.main) as V3, weapon: mix(old.weapon, p.weapon) as V, twist: old.twist + (p.twist - old.twist) * u, spin: old.spin + (p.spin - old.spin) * u }, hold, build.shoulder));
      outer.push(at(b, [0, weapon.tip[1] * b.k]));
      inner.push(at(b, [0, (weapon.tip[1] - (weapon.tip[1] - weapon.tip[0]) * (i / 8)) * b.k]));
    }
    add(front ? 9.5 : 2.9, [{ mat: 'smear', pts: [...outer, ...inner.reverse()], line: false, bevel: 5 }]);
  }
  if (given) soften(items);
  const tallness = build.height ?? 1;
  if (tallness !== 1) return items.map((i) => ({ ...i, shape: scale(i.shape, tallness, tallness), bone: { ...i.bone, x: i.bone.x * tallness, y: i.bone.y * tallness } }));
  return items;
}

const frames = new Map<string, Pixels>();
export function drawTurned(hero: Hero, weapon: Weapon, yaw: number, name: AnimName, sec: number, res: number, face: Face = 'cheat'): Pixels {
  const anim = animFor(name, weapon.hold);
  const time = Math.floor(sec * FPS) / FPS;
  const t = anim.loop ? (time / anim.dur) % 1 : Math.min(0.9999, time / anim.dur);
  const key = `8|${hero.id}|${hero.build}|${weapon.id}|${yaw}|${name}|${t.toFixed(3)}|${res}|${face}`;
  let p = frames.get(key);
  if (!p) {
    const r = raster(placeTurned(hero, weapon, yaw, anim, t, face), hero.ramps, res, FRAME8);
    p = { key, w: r.w, h: r.h, color: flip(r.color, r.w, r.h), normal: flip(normals(r, 1.5 + res / 40), r.w, r.h) };
    frames.set(key, p);
  }
  return p;
}

// ---------- A face on top of a body frame (JK-22) ----------
// A face changes more often than the body. So only the area of the head is drawn again, and copied onto the finished body frame.

interface Patch {
  x: number; // pixels from the left and from the bottom of the frame
  y: number;
  w: number;
  h: number;
  color: Uint8Array;
  normal: Uint8Array;
}
const BOX = { side: 40, up: 54, down: 40 }; // units around the neck: room for wild hair, long beards and a rolling head
const EDGE = 3; // pixels at the edge of a patch miss their neighbors, so they are not copied
const patches = new Map<string, Patch>();
export const faceStats = { bodies: 0, bodyMs: 0, patches: 0, patchMs: 0 };

export function facePatch(items: Placed[], hero: Hero, res: number): Patch | null {
  const neck = items.find((i) => i.shape.slot)?.bone;
  if (!neck) return null; // seen from behind
  const k = res / 100;
  const [x, y] = [Math.floor((neck.x - BOX.side + FRAME8.x0) * k), Math.max(0, Math.floor((neck.y - BOX.down + FRAME8.y0) * k))];
  const [w, h] = [Math.ceil(BOX.side * 2 * k), Math.min(Math.round(FRAME8.h * k) - y, Math.ceil((BOX.up + BOX.down) * k))];
  const r = raster(items, hero.ramps, res, { x0: FRAME8.x0 - x / k, y0: FRAME8.y0 - y / k, w: w / k, h: h / k });
  return { x, y, w, h, color: flip(r.color, w, h), normal: flip(normals(r, 1.5 + res / 40), w, h) };
}
export function paste(body: Pixels, p: Patch, key: string): Pixels {
  const out = { ...body, key, color: body.color.slice(), normal: body.normal.slice() };
  for (const n of ['color', 'normal'] as const)
    for (let y = EDGE; y < p.h - EDGE; y++) out[n].set(p[n].subarray((y * p.w + EDGE) * 4, ((y + 1) * p.w - EDGE) * 4), ((y + p.y) * body.w + p.x + EDGE) * 4);
  return out;
}
/** Returns null if `shown` is already this picture. */
export function drawWithFace(hero: Hero, weapon: Weapon, yaw: number, name: AnimName, sec: number, res: number, look: FaceState, shown: string): Pixels | null {
  const anim = animFor(name, weapon.hold);
  const time = Math.floor(sec * FPS) / FPS;
  const t = anim.loop ? (time / anim.dur) % 1 : Math.min(0.9999, time / anim.dur);
  const own = faceAt(anim, t);
  if (own) look = { ...look, expr: own, mouth: undefined, blink: false }; // the attack has its own face
  const bodyKey = `f|${hero.id}|${weapon.id}|${yaw}|${name}|${t.toFixed(3)}|${res}`;
  const behind = Math.sin(rad(yaw)) < -0.01;
  const key = behind ? bodyKey : `${bodyKey}|${look.style}|${look.expr}|${look.mouth}|${!!look.blink}`;
  if (key === shown) return null;
  let body = frames.get(bodyKey);
  if (!body) {
    const t0 = performance.now();
    const r = raster(placeTurned(hero, weapon, yaw, anim, t, 'cheat', { expr: 'calm', style: 'A' }), hero.ramps, res, FRAME8);
    body = { key: bodyKey, w: r.w, h: r.h, color: flip(r.color, r.w, r.h), normal: flip(normals(r, 1.5 + res / 40), r.w, r.h) };
    frames.set(bodyKey, body);
    faceStats.bodies++;
    faceStats.bodyMs += performance.now() - t0;
  }
  if (behind) return body;
  let p = patches.get(key);
  if (!p) {
    const t0 = performance.now();
    p = facePatch(placeTurned(hero, weapon, yaw, anim, t, 'cheat', look), hero, res)!;
    patches.set(key, p);
    faceStats.patches++;
    faceStats.patchMs += performance.now() - t0;
  }
  return paste(body, p, key);
}
