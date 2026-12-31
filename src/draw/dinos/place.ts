// The flat Dino drawings on 3D joints: 8 real directions, and nothing is mirrored.
import { at, ell, hash, ROOT, sh, type Bone, type Placed, type Shape, type V } from '../shapes.ts';
import type { DinoDrawing, DinoLook, Grip } from './look.ts';
import { along, big, claw, cut, flipX, hideMarks, pill, region, ribbon, stripes } from './shapes.ts';
import { project, pt, solve, type Bones3, type Pose, type V3 } from './skeleton.ts';

/** One pose, seen from `yaw`: 0 = right, 90 = to the camera, 180 = left, 270 = away. `t` = 0..1 of the animation. */
export function placeDino(d: DinoLook, pose: Pose, t: number, yaw: number, grip?: Grip): Placed[] {
  const turned = yaw + (pose.turn ?? 0);
  const items = placeRight(d, pose, t, turned, grip);
  if (Math.cos((turned * Math.PI) / 180) > -0.5) return items;
  // The left directions: turn the shapes around before the light is added
  return items.map(({ shape, bone, z, live }) => (live ? { shape, bone, z } : { z, bone: ROOT, shape: flipX({ ...shape, pts: shape.pts.map((p) => at(bone, p)), pivot: shape.pivot && at(bone, shape.pivot) }) }));
}

// Everything is drawn as if it looks to the right.
function placeRight(d: DinoLook, pose: Pose, t: number, yaw: number, grip?: Grip): Placed[] {
  const [bones, rest] = [solve(d.skeleton, pose), solve(d.skeleton, {})];
  const jaw = pose['jaw.p'] ?? 0;
  const k = d.scale;
  const [sx, sy] = [pose.sx ?? 1, pose.sy ?? 1];
  const flatten = project({ yaw, scale: k });
  const real: typeof flatten = (p) => { const [x, y, z] = flatten(p); return [x * sx, y * sy, z]; };
  const [cos, sin] = [Math.cos((yaw * Math.PI) / 180), Math.sin((yaw * Math.PI) / 180)];
  const left = cos < -1e-6;
  const end = Math.abs(cos) < 0.5; // seen from the front or from the back
  const toCam = sin > 0;
  const P: typeof real = left && !end ? (p) => { const [x, ...o] = real(p); return [-x, ...o] as ReturnType<typeof real>; } : real;
  const [near, far] = left && !end ? ['L', 'R'] : ['R', 'L'];
  const j = (b: string, v: V3 = [0, 0, 0]): V => P(pt(bones[b], v)).slice(0, 2) as V;
  const front = end ? toCam : sin > 0.3;
  const items: Placed[] = [];
  const add = (z: number, shapes: Shape[], bone: Bone = ROOT) => shapes.forEach((shape, i) => items.push({ shape, bone, z: z + i * 0.0005 }));
  // Screen angle of a bone, and how far it turned from rest.
  const angle = (bs: Bones3, b: string) => {
    const [o, x] = [P(bs[b].o), P(pt(bs[b], [10, 0, 0]))];
    return Math.atan2(x[1] - o[1], x[0] - o[0]);
  };
  const turned = (b: string) => Math.atan2(Math.sin(angle(rest, b) - angle(bones, b)), Math.cos(angle(rest, b) - angle(bones, b)));
  const w = (n: number) => n * k;
  const furry = d.feathered;

  // ----- Body: from the tail tip to the neck -----
  const body = ribbon(d.spine.map(([b, up, down]) => [j(b), w(up), w(down)]));
  const outline = region(body, 0, 1, -1, 1, 26);
  const jag = furry ? { jag: 1.5, tex: 'fur' as const } : {};
  // The highest point of the back
  const top = (u: number, v = 0.86): V => {
    if (!end) return body.at(u, v);
    const [m, q] = [body.at(u, 0), body.at(u, 1)];
    return [m[0], m[1] + Math.hypot(q[0] - m[0], q[1] - m[1]) * v];
  };
  const drawing: DinoDrawing = { add, at: j, top, w, scale: k, body, bones, pose, t, end, toCam, front, cos };
  const size = (b: string) => d.spine.find((x) => x[0] === b)!;
  if (end) {
    const g = Math.sqrt(k);
    const [hips, chest, neck, headAt] = ['hips', 'chest', 'neck', 'head'].map((b) => j(b));
    const r = (b: string) => w((size(b)[1] + size(b)[2]) / 2);
    const skin = { bevel: w(furry ? 9 : 14), ...jag };
    const arcs = (c: V, rx: number, ry: number, n: number): Shape[] => Array.from({ length: n }, (_, i) => c[1] + ry * (0.62 - (1.3 * i) / n)).map((y) => {
      const x = rx * Math.sqrt(Math.max(0, 1 - ((y - c[1]) / ry) ** 2)) * 0.9;
      return sh('belly', [[c[0] - x, y + ry * 0.05], [c[0], y - ry * 0.05], [c[0] + x, y + ry * 0.05]], { r: 0.45 * g, tone: 1 });
    });
    const patch = (b: string, u: number, v: number, n: number): Shape[] => Array.from({ length: n }, (_, i): V => [j(b)[0] + r(b) * u * (hash(i, 3) * 2 - 1), j(b)[1] + r(b) * v * (hash(i, 8) * 2 - 1)]).map(([x, y], i) => sh('hide', [[x - 1.5 * g, y + 0.5 * g], [x, y - 0.7 * g], [x + 1.5 * g, y + 0.5 * g]], { r: 0.5, tone: i % 3 ? 1 : 3 }));
    // A stripe over the back: a band with a point in the middle
    const band = (c: V, rx: number, h: number): Shape => sh('bar', [[c[0] - rx, c[1] - h * 1.4], [c[0] - rx * 0.5, c[1] + h * 0.5], [c[0], c[1] - h * 0.2], [c[0] + rx * 0.5, c[1] + h * 0.5], [c[0] + rx, c[1] - h * 1.4], [c[0] + rx * 0.5, c[1] - h * 0.5], [c[0], c[1] - h * 1.5], [c[0] - rx * 0.5, c[1] - h * 0.5]], { line: false, bevel: 8 });
    // The tail points at the camera or away: rings that cover each other, the nearest one last
    const rings = Array.from({ length: 7 }, (_, i) => {
      const f = (i / 6) * 2.999;
      const [a, b] = [Math.floor(f), Math.floor(f) + 1].map((n) => ['tail1', 'tail2', 'tail3', 'tip'][n]);
      const m = (x: number, y: number) => x + (y - x) * (f % 1);
      return { c: [m(j(a)[0], j(b)[0]), m(j(a)[1], j(b)[1])] as V, r: m(r(a), r(b)) };
    });
    const order = toCam ? [5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5];
    add(toCam ? 0.8 : 4, order.flatMap((i) => [
      sh('hide', pill(rings[i].c, rings[i].r, rings[i + 1].c, rings[i + 1].r), { bevel: w(8), line: false, ...jag }),
      ...(i % 2 ? [] : [band([rings[i].c[0], rings[i].c[1] + rings[i].r * 0.45], rings[i].r * 0.75, w(2))]),
    ]));
    if (!toCam) add(3.95, [sh('hide', pill(rings[0].c, rings[0].r + 1, rings[6].c, rings[6].r + 1), { tone: 0 })]); // ink line around the tail
    add(toCam ? 2 : 3, [sh('hide', ell(hips[0], hips[1], r('hips') * 1.04, r('hips'), 14), skin), ...(toCam ? [] : [...patch('hips', 0.6, 0.6, furry ? 0 : 9), band([hips[0], hips[1] + r('hips') * 0.55], r('hips') * 0.7, w(2.6))])]);
    const mid: V = [hips[0] + (chest[0] - hips[0]) * 0.5, hips[1] + (chest[1] - hips[1]) * 0.5];
    const low: V = [chest[0], chest[1] - r('chest') * 0.22];
    add(toCam ? 3.5 : 2, [
      sh('hide', pill(mid, r('chest') * 0.95, chest, r('chest')), skin),
      ...(toCam ? [sh('belly', ell(low[0], low[1], r('chest') * 0.7, r('chest') * 0.78, 14), { line: false, bevel: w(9), ...(furry ? { jag: 0.8 } : {}) }), ...(furry ? [] : arcs(low, r('chest') * 0.7, r('chest') * 0.78, 5))] : [band([chest[0], chest[1] + r('chest') * 0.6], r('chest') * 0.7, w(2.6)), ...patch('chest', 0.7, 0.7, furry ? 0 : 8)]),
    ]);
    add(toCam ? 5.6 : 1.5, [sh('hide', pill(neck, r('neck'), headAt, r('head')), skin), ...(toCam ? [sh('belly', pill([neck[0], neck[1] - r('neck') * 0.2], r('neck') * 0.66, headAt, r('head') * 0.6), { line: false, bevel: w(6) })] : [band([neck[0], neck[1] + r('neck') * 0.3], r('neck') * 0.7, w(2.2))])]);
  }
  if (!end) add(3, [
    sh('hide', outline, { bevel: w(furry ? 11 : 17), ...jag }),
    // Pale underside with plates, wider when it faces the camera
    sh('belly', region(body, 0.08, 0.985, -0.99, front ? -0.3 : -0.68, 22), { line: false, bevel: w(9), ...(furry ? { jag: 0.8 } : {}) }),
    ...(furry ? [] : Array.from({ length: 19 }, (_, i) => 0.14 + i * 0.043).map((u) => sh('belly', along(body, [[u, front ? -0.34 : -0.72], [u + 0.006, -0.66], [u - 0.004, -0.96]]), { r: 0.45 * Math.sqrt(k), tone: 1 }))),
    sh('hide', along(body, Array.from({ length: 16 }, (_, i): V => [0.1 + i * 0.058, (front ? -0.31 : -0.69) + (i % 2) * 0.03])), { r: 0.45, tone: 1 }),
    ...stripes(body, furry ? [0.16, 0.24, 0.32, 0.4, 0.48, 0.56, 0.64, 0.72, 0.8] : [0.15, 0.24, 0.33, 0.42, 0.51, 0.62, 0.74, 0.84], furry ? 0.013 : 0.02, d.stripesLow),
    ...(furry ? [] : hideMarks(body, 'hide', Math.round(34 * Math.sqrt(k)), 1.5 * Math.sqrt(k), 11, 0.12, 0.95)),
    // Shoulder and rib lines
    ...(furry ? [] : [cut('hide', along(body, [[0.77, 0.45], [0.8, 0.05], [0.775, -0.3]]), 0.6 * Math.sqrt(k)), cut('hide', along(body, [[0.7, 0.05], [0.712, -0.25]]), 0.5 * Math.sqrt(k), 1), cut('hide', along(body, [[0.67, 0.1], [0.68, -0.22]]), 0.5 * Math.sqrt(k), 1), cut('hide', along(body, [[0.9, 0.5], [0.89, 0], [0.905, -0.3]]), 0.5 * Math.sqrt(k), 1)]),
  ]);

  // ----- Legs: the one toward the camera is in front of the body -----
  const leg = (n: string, z: number, r: number[], fore = false) => {
    const [hip, knee, ankle, foot] = [j(n + '.hip'), j(n + '.knee'), j(n + '.ankle'), j(n + '.foot')];
    if (end) {
      // From the front and the back a leg is a column. The real knee would fold over the hip.
      ankle[1] = foot[1] + w(r[2] * 1.3);
      knee[1] = hip[1] + (ankle[1] - hip[1]) * 0.52;
    }
    const m = (a: V, b: V, u: number): V => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    const rib = ribbon([
      [m(hip, knee, -0.55), w(r[0] * 0.2), w(r[0] * 0.2)], // round top
      [m(hip, knee, -0.3), w(r[0] * 0.85), w(r[0] * 0.85)],
      [m(hip, knee, 0.35), w(r[0] * 1.12), w(r[0] * 1.05)],
      [m(hip, knee, 0.95), w(r[1] * 1.05), w(r[1] * 0.9)],
      [m(knee, ankle, 0.4), w(r[1] * 0.75), w(r[1] * 1.2)], // calf
      [ankle, w(r[2]), w(r[2] * 1.05)],
      [m(ankle, foot, 0.7), w(r[2]), w(r[2] * 0.95)],
    ]);
    const lift = Math.atan2(bones[n + '.foot'].m[0][1], bones[n + '.foot'].m[0][0]);
    const fb: Bone = { x: foot[0], y: foot[1], rot: -lift };
    const s = r[3] * k;
    const toe = front ? -1.4 : 0.6; // toes point down to the camera, or up and away
    if (end) {
      // Toes to the camera, or only the heel
      add(z, [
        ...(toCam ? [-1, 1, 0].flatMap((q) => [claw([q * 4.4 - 1, -1.6], [q * 5 , -4.4], 1.2), sh('claw', [[q * 4.4 - 1.5, -0.6], [q * 4.8, -4.4], [q * 4.4 + 1.5, -0.6]], { hard: true, bevel: 2 }), sh('hide', ell(q * 4.2, 1.4, 2.6, 3, 9), { bevel: 2.4 })]) : [sh('hide', ell(-3.6, 1, 2.4, 2, 8), { bevel: 2 }), sh('hide', ell(3.6, 1, 2.4, 2, 8), { bevel: 2 })]),
        sh('hide', ell(0, 3.4, 5, 3.6, 10), { bevel: 3 }),
      ].map((x) => big(x, s)), fb);
    } else add(z, [
      ...[-0.9, 0.1, 1].flatMap((q, i) => {
        const tip: V = [7.4 + i * 1.3 - Math.abs(q) * 0.6, 1.8 + q * 1.7 + toe * (1.2 - i * 0.3)];
        return [claw([tip[0] + 0.6, tip[1]], [tip[0] + 4, tip[1] - 1.5], 1.1), sh('hide', [[-1.5, 3 + q * 0.7], [2.5, 4.6 + q], [tip[0], tip[1] + 1.4], [tip[0] + 1, tip[1] - 0.6], [tip[0] - 2, tip[1] - 1.6], [-1.5, 0]], { bevel: 2.4 })];
      }).reverse().map((x) => big(x, s)),
      big(sh('hide', [[-3.8, 4.4], [-3.6, 0], [0, -1], [3.4, 0.4], [4, 3.6], [2, 6.4], [-2.4, 6.8]], { bevel: 3 }), s),
    ], fb);
    const g = Math.sqrt(k);
    add(z + 0.1, [
      ...[[knee, r[1] * 1.05], [ankle, r[2] * 1.35]].map(([p, q]) => sh('hide', ell((p as V)[0], (p as V)[1], w(q as number), w(q as number)), { bevel: w(r[1]) })), // fills the inside of a sharp bend
      sh('hide', region(rib, 0, 1, -1, 1, 14), { bevel: w(r[0] * 0.9), ...(furry ? { jag: 1.2, tex: 'fur' as const } : {}) }),
      ...(furry ? [] : [
        sh('hide', region(rib, 0.1, 0.38, -0.45, 0.6, 6), { line: false, bevel: w(r[0] * 0.55) }), // thigh muscle
        cut('hide', along(rib, [[0.1, 0.5], [0.25, 0.62], [0.38, 0.42]]), 0.6 * g),
        cut('hide', along(rib, [[0.16, -0.45], [0.3, -0.5], [0.42, -0.2]]), 0.5 * g, 1),
        cut('hide', along(rib, [[0.45, 0.6], [0.5, 0.1], [0.46, -0.5]]), 0.55 * g), // knee
        cut('hide', along(rib, [[0.55, -0.35], [0.66, -0.45], [0.76, -0.2]]), 0.55 * g),
        ...[0.86, 0.92].map((u) => cut('hide', along(rib, [[u, 0.8], [u + 0.01, 0], [u, -0.8]]), 0.45 * g, 1)),
        ...hideMarks(rib, 'hide', Math.round(9 * g), 1.3 * g, 23, 0.08, 0.8),
      ]),
      ...(fore ? [] : stripes(rib, [0.2, 0.36], 0.035, 0.25)),
    ]);
  };
  const fore = d.legs.map((v) => v * 0.84);
  if (d.body === 'two') {
    leg(far, end ? 3.1 : 1, d.legs);
    leg(near, end ? 3.1 : 5, d.legs);
  } else {
    const [zb, zf] = !end ? [5, 5.4] : toCam ? [1.2, 3.7] : [3.1, 1.2];
    leg('B' + far, end ? zb : 1, d.legs);
    leg('F' + far, end ? zf : 1.4, fore, true);
    leg('B' + near, zb, d.legs);
    leg('F' + near, zf, fore, true);
  }

  // ----- Arms -----
  if (d.arms)
    for (const [n, z, s] of [['arm' + far, end ? (toCam ? 5 : 0.5) : front ? 2 : 1.6, far === 'L' ? -1 : 1], ['arm' + near, end ? (toCam ? 5 : 0.5) : front ? 6 : 5.8, near === 'L' ? -1 : 1]] as [string, number, 1 | -1][]) {
      const { r } = d.arms;
      const hand = d.arms.hand(drawing, n, s);
      const rib = ribbon([[j(n, [-2, 1, 0]), w(r * 1.25), w(r * 1.2)], [j(n, [4, -1.4, 0]), w(r * 1.15), w(r * 1.1)], [j(n, [8.5, -2, s]), w(r), w(r)], [hand, w(r * 0.7), w(r * 0.7)]]);
      const tip = (x: number, y: number): V => [hand[0] + w(x), hand[1] + w(y)];
      add(z, [
        ...(furry ? [] : [claw(tip(1, 1.4), tip(5.4, 1.8), w(1)), claw(tip(1, -0.8), tip(5, -2), w(1))]),
        sh('hide', region(rib, 0, 1, -1, 1, 8), { bevel: w(r) }),
        cut('hide', along(rib, [[0.55, 0.7], [0.62, 0], [0.56, -0.7]]), 0.5, 1),
      ]);
      d.arms.extras?.(drawing, n, s, z);
    }

  // ----- Head -----
  const head = d.head;
  const hs = bones.head.s * k * (front ? 1 : 0.95);
  const o = j('head');
  const hb: Bone = { x: o[0], y: o[1], rot: turned('head') };
  const zHead = 7;
  if (end) {
    const h = d.headEnd;
    const place = (b: string, p: V): Bone => ({ x: j(b, [p[0], p[1], 0])[0], y: j(b, [p[0], p[1], 0])[1], rot: 0 });
    const n = bones.head.s * k;
    if (toCam) {
      const [a, b] = [place('head', h.at[1]), place('jaw', [h.at[2][0], h.at[2][1] + 5])];
      add(zHead, h.skull.map((s) => big(s, n)), place('head', h.at[0]));
      const r = Math.max(...h.jaw.flatMap((s) => s.pts.map((p) => p[0]))) * n * 0.86;
      if (jaw < -4) add(zHead + 0.1, [sh('mouth', [[a.x - r, a.y], [a.x + r, a.y], [b.x + r * 0.9, b.y], [b.x - r * 0.9, b.y]], { tone: 1, hard: true }), sh('mouth', ell(b.x, b.y + n * 3, r * 0.6, n * 3.4, 10), { tone: 3 })]);
      add(zHead + 0.2, h.jaw.map((s) => big(s, n)), b);
      add(zHead + 0.3, h.snout.map((s) => big(s, n)), a);
    } else add(1, h.back.map((s) => big(s, n)), place('head', h.at[0]));
  }
  const hinge = at(hb, [head.jawAt[0] * hs, head.jawAt[1] * hs]);
  const jb: Bone = { x: hinge[0], y: hinge[1], rot: hb.rot + (-jaw * Math.PI) / 180 };
  if (!end && jaw < -4) add(zHead, head.under.map((s) => big(s, hs)), hb);
  if (!end) add(zHead + 0.1, head.jaw.map((s) => big(s, hs)), jb);
  if (!end) add(zHead + 0.2, head.skull(sin > 0.3).filter((s) => !(left && s.mat === 'scar')).map((s) => big(s, hs)), hb); // the scar is only on its right side

  if (grip) {
    const spot = end ? j('head', grip.at) : at(hb, [grip.at[0] * hs, grip.at[1] * hs]);
    // In front of the lower jaw and behind the upper teeth. From behind, the head hides it.
    const [z, m] = [end ? (toCam ? zHead + 0.25 : 0.5) : zHead + 0.15, left && !end ? -1 : 1];
    const held = grip.draw([spot[0] * m, spot[1]]).sort((p, q) => p.z - q.z);
    held.forEach((p, i) => items.push({ ...p, z: z + i * 0.0002, live: true }));
  }

  d.extras?.(drawing);
  return items;
}
