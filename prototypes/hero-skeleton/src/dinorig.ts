// PROTOTYPE - throwaway (JK-21). One system for any set of bones: a 3D skeleton as data, drawn as pixels from any direction.
// No three.js in here. Units: a Hero is 100 units high. x = forward, y = up, z = the side of the Dino.
import { hash, LIGHT, outline, toRgb, type Frame, type Ramp, type Raster, type V } from './rig.ts';

export type V3 = [number, number, number];

// ---------- Skeleton as data ----------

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
// An arm: the hand goes to a target, and its axes carry the weapon. Targets do not turn with the chest.
export interface ArmDef {
  bone: string; // the shoulder sits on this bone
  shoulder: V3;
  side: 1 | -1;
  l: V;
}
export interface Skeleton {
  bones: Record<string, BoneDef>; // parents first
  legs: Record<string, LegDef>;
  arms?: Record<string, ArmDef>;
  unit: number; // scales the steps and hops of the shared animations
}

// A pose is a sparse list of numbers: "<bone>.p" pitch, ".w" sideways turn, ".q" roll, ".s" size change,
// "<leg>.x/.y/.z" foot offset, "<arm>.x/.y/.z" hand from the shoulder (z = outward), "<arm>.p/.w/.q" weapon angles, "hips.x/.y" body offset. "<bone>.x/.y" offset from the parent. Also "flip" (the whole body, degrees), "turn" (degrees) and "move" (units forward on the ground).
export type Pose = Record<string, number>;

export interface Bone3 {
  o: V3;
  m: [V3, V3, V3]; // scaled axes
  s: number;
}
export type Bones3 = Record<string, Bone3>;

const rad = (d: number) => (d * Math.PI) / 180;
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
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

export function solve3(sk: Skeleton, p: Pose): Bones3 {
  const g = (k: string) => p[k] ?? 0;
  const b: Bones3 = {};
  for (const [n, d] of Object.entries(sk.bones)) {
    const par = d.parent ? b[d.parent] : { o: [0, 0, 0] as V3, m: I, s: 1 };
    const s = (d.s ?? 1) * (1 + g(n + '.s'));
    const o = pt(par, d.parent ? [d.at[0] + g(n + '.x'), d.at[1] + g(n + '.y'), d.at[2]] : d.at); // an offset stretches the body between two bones (JK-25)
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
    // JK-25: the whole body turns over, for a tumble in the air. Positive = backwards.
    const h = sk.bones.hips.at[1];
    const [c, s] = [Math.cos(rad(p.flip)), Math.sin(rad(p.flip))];
    const over = ([x, y, z]: V3): V3 => [x * c - y * s, x * s + y * c, z];
    for (const q of Object.values(b)) [q.o, q.m] = [add(over([q.o[0], q.o[1] - h, q.o[2]]), [0, h, 0]), q.m.map(over) as Bone3['m']];
  }
  for (const [n, a] of Object.entries(sk.arms ?? {})) {
    const root = b.hips;
    const sh = pt(b[a.bone], a.shoulder);
    let to = add(mul(root.m, [g(n + '.x'), g(n + '.y'), g(n + '.z') * a.side]), sh);
    const grip = g('grip');
    if (grip && n !== 'M' && b['M.hand']) to = add([to[0] * (1 - grip), to[1] * (1 - grip), to[2] * (1 - grip)], pt(b['M.hand'], [0, -13, 0]), grip); // second hand on the shaft
    let d3 = add(to, sh, -1);
    let d = Math.hypot(...d3) || 0.001;
    const [l1, l2] = a.l;
    if (d > l1 + l2 - 0.3) [d3, d] = [d3.map((c) => (c * (l1 + l2 - 0.3)) / d) as V3, l1 + l2 - 0.3];
    const hand = add(sh, d3);
    const k = (l1 * l1 - l2 * l2 + d * d) / (2 * d * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - k * d * (k * d)));
    const u = d3.map((c) => c / d) as V3;
    const pole = mul(root.m, [-0.7, -0.5, 0.7 * a.side]); // elbows point back and out
    const f = add(pole, u, -dot(pole, u));
    const el = add(add(sh, d3, k), f, h / (Math.hypot(...f) || 1));
    const at = (o: V3): Bone3 => ({ o, m: I, s: 1 });
    const mid = (t: number) => at(add(el, add(hand, el, -1), t));
    Object.assign(b, { [n + '.sh']: at(sh), [n + '.el']: at(el), [n + '.c1']: mid(0.45), [n + '.c2']: mid(0.78) });
    b[n + '.hand'] = { o: hand, m: turnAxes(root.m, g(n + '.p'), g(n + '.w') * a.side, g(n + '.q') * a.side, 1), s: 1 };
  }
  return b;
}

// ---------- Body parts ----------

export type TubePt = [bone: string, x: number, y: number, z: number, r: number];
export interface Tube {
  t: 'tube'; // round body part along a smooth line. It may run over many bones, so a tail or neck bends without gaps.
  mat: string;
  pts: TubePt[];
  belly?: string; // material of the underside
  stripe?: { mat: string; every: number; width: number; low?: number };
  tex?: 'scales' | 'feather' | 'spots' | 'fur' | 'hair' | 'comb';
  spot?: string; // material of the spots, or of the open honeycomb cells
  fill?: string; // material of the honeycomb cells that hold honey
  jag?: number; // rough fur edge: length of the tufts
}
export interface Sheet {
  t: 'sheet'; // flat part in 3D: plate, feather, eye, leaf
  mat: string;
  bone: string;
  pts: V3[];
  n?: V3; // only visible when this side faces the camera
  hard?: boolean;
  jag?: number;
  tone?: number;
  line?: boolean;
  bias?: number;
}
export interface Card {
  t: 'card'; // flat part that always faces the camera: mushroom, bee
  mat: string;
  bone: string;
  at: V3;
  pts: V[];
  hard?: boolean;
  tone?: number;
  line?: boolean;
  bias?: number;
}
export type Part3 = Tube | Sheet | Card;

// ---------- Projection ----------

export const TILT = rad(28); // the art looks down a little, so a long body shows its back and its feet do not overlap
const [CT, ST] = [Math.cos(TILT), Math.sin(TILT)];

export interface Camera3 {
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

const smooth = <T extends number[]>(p: T[], seg: number): T[] => {
  if (p.length < 3) return p;
  const out: T[] = [];
  const g = (i: number) => p[Math.min(p.length - 1, Math.max(0, i))];
  for (let i = 0; i < p.length - 1; i++)
    for (let k = 0; k < seg; k++) {
      const [a, b, c, d, t] = [g(i - 1), g(i), g(i + 1), g(i + 2), k / seg];
      out.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)) as T);
    }
  out.push(p[p.length - 1]);
  return out;
};

// Screen extent of one pose, to size the frame.
export function extent(parts: Part3[], bones: Bones3, cam: Camera3): [number, number, number, number] {
  const P = project(cam);
  const e: [number, number, number, number] = [1e9, 1e9, -1e9, -1e9];
  const grow = (v: V3, r: number) => {
    e[0] = Math.min(e[0], v[0] - r);
    e[1] = Math.min(e[1], v[1] - r);
    e[2] = Math.max(e[2], v[0] + r);
    e[3] = Math.max(e[3], v[1] + r);
  };
  for (const s of parts) {
    if (s.t === 'tube') for (const [b, x, y, z, r] of s.pts) grow(P(pt(bones[b], [x, y, z])), r * bones[b].s * cam.scale);
    else if (s.t === 'sheet') for (const v of s.pts) grow(P(pt(bones[s.bone], v)), 1);
    else grow(P(pt(bones[s.bone], s.at)), Math.max(...s.pts.map((q) => Math.hypot(...q))) * bones[s.bone].s * cam.scale);
  }
  return e;
}

// ---------- Pixels. A depth buffer decides what is in front, so no direction needs its own layer order. ----------

export function raster3(parts: Part3[], bones: Bones3, cam: Camera3, ramps: Record<string, Ramp>, res: number, fr: Frame): Raster {
  const k = res / 100;
  const w = Math.round(fr.w * k);
  const h = Math.round(fr.h * k);
  const N = w * h;
  const Z = new Float32Array(N).fill(-1e9);
  const tone = new Uint8Array(N);
  const mat = new Uint8Array(N);
  const mats = Object.keys(ramps);
  const id = (m: string) => {
    const i = mats.indexOf(m);
    if (i < 0) throw new Error('unknown material ' + m);
    return i;
  };
  const P = project(cam);
  const shade = (t: number) => (t < 0.3 ? 1 : t < 0.66 ? 2 : t < 0.93 ? 3 : 4);
  const box = (x0: number, y0: number, x1: number, y1: number) => [
    Math.max(1, Math.floor((x0 + fr.x0) * k)), Math.min(w - 2, Math.ceil((x1 + fr.x0) * k)),
    Math.max(1, Math.floor((fr.h - y1 - fr.y0) * k)), Math.min(h - 2, Math.ceil((fr.h - y0 - fr.y0) * k)),
  ];

  for (const s of parts) {
    if (s.t === 'tube') {
      const m = id(s.mat);
      const belly = s.belly ? id(s.belly) : m;
      const stripe = s.stripe ? id(s.stripe.mat) : m;
      let along = 0;
      const raw = s.pts.map(([b, x, y, z, r], i): [number, number, number, number, number] => {
        if (i) along += b === s.pts[i - 1][0] ? Math.hypot(x - s.pts[i - 1][1], y - s.pts[i - 1][2], z - s.pts[i - 1][3]) : 14;
        const q = P(pt(bones[b], [x, y, z]));
        return [q[0], q[1], q[2], r * bones[b].s * cam.scale, along];
      });
      const line = smooth(raw, 6);
      for (let i = 0; i < Math.max(1, line.length - 1); i++) {
        const a = line[i];
        const b = line[i + 1] ?? a;
        const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
        const l2 = dx * dx + dy * dy || 1e-6;
        const m0 = Math.max(a[3], b[3]);
        const [px0, px1, py0, py1] = box(Math.min(a[0], b[0]) - m0, Math.min(a[1], b[1]) - m0, Math.max(a[0], b[0]) + m0, Math.max(a[1], b[1]) + m0);
        for (let py = py0; py <= py1; py++)
          for (let px = px0; px <= px1; px++) {
            const x = (px + 0.5) / k - fr.x0;
            const y = fr.h - (py + 0.5) / k - fr.y0;
            const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
            const r = Math.max(0.55 / k, a[3] + (b[3] - a[3]) * t); // thin parts must not vanish
            const ox = x - a[0] - dx * t;
            const oy = y - a[1] - dy * t;
            const d2 = ox * ox + oy * oy;
            if (d2 >= r * r) continue;
            if (s.jag) {
              const tuft = hash(Math.floor((a[4] + (b[4] - a[4]) * t) / 3.2), Math.floor((Math.atan2(oy, ox) * r) / 3.2));
              if (Math.sqrt(d2) > r - s.jag * cam.scale * tuft) continue;
            }
            const nz = Math.sqrt(1 - d2 / (r * r));
            const z = a[2] + (b[2] - a[2]) * t + r * nz;
            const j = py * w + px;
            if (z <= Z[j]) continue;
            Z[j] = z;
            const [nx, ny] = [ox / r, oy / r];
            const up = ny * CT + nz * ST; // how much this spot looks up in the world
            const u = a[4] + (b[4] - a[4]) * t;
            const side = (ox * -dy + oy * dx) / (Math.sqrt(l2) * r); // -1..1 across the tube
            let v = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
            mat[j] = m;
            if (s.belly && up < -0.12) mat[j] = belly;
            else if (s.stripe && up > (s.stripe.low ?? 0.25) && (u + Math.abs(side) * 3) % s.stripe.every < s.stripe.width * Math.min(1, (up - (s.stripe.low ?? 0.25)) * 3)) mat[j] = stripe;
            if (s.tex) {
              const around = Math.asin(Math.max(-1, Math.min(1, side))) * 4;
              const row = Math.floor(u / 4.5);
              const c = hash(row, Math.floor(around + (row % 2) * 0.5));
              if (s.tex === 'scales') v += c < 0.16 ? -0.24 : c > 0.88 ? 0.16 : 0;
              else if (s.tex === 'feather') v += ((u / 4.5) % 1 < 0.35 ? -0.22 : 0.06) * (c > 0.35 ? 1 : 0);
              else if (s.tex === 'spots') {
                if (c > 0.72) s.spot ? (mat[j] = id(s.spot)) : (v -= 0.55);
              } else if (s.tex === 'hair') {
                const lock = Math.floor(Math.asin(Math.max(-1, Math.min(1, side))) * Math.max(3, r / 1.7));
                v += (hash(lock, i >> 3) - 0.5) * 0.62;
              } else if (s.tex === 'fur') {
                const across = Math.asin(Math.max(-1, Math.min(1, side))) * (r / 2.6);
                const tuft = hash(Math.floor(u / 6 + hash(Math.floor(across), 3)), Math.floor(across));
                v += tuft < 0.24 ? -0.3 : tuft > 0.8 ? 0.2 : 0;
              } else if (s.tex === 'comb') {
                // Hexagon cells, fixed to the surface: turn the screen normal back into the space of the Dino.
                const toward = nz * CT - ny * ST;
                const [cw, sw] = [Math.cos(rad(cam.yaw)), Math.sin(rad(cam.yaw))];
                const lx = nx * cw + toward * sw;
                const lz = toward * cw - nx * sw;
                const R = r / cam.scale;
                const q: V = [(u + R * lx) / 9.6, (Math.atan2(lz, up) * 18.3) / 9.6];
                const cell = [0, 1].map((o) => {
                  const c0: V = [Math.round(q[0] - o * 0.5) + o * 0.5, (Math.round(q[1] / 1.732 - o * 0.5) + o * 0.5) * 1.732];
                  return { c0, e: [Math.abs(q[0] - c0[0]), Math.abs(q[1] - c0[1])] };
                }).sort((m1, m2) => Math.hypot(...m1.e) - Math.hypot(...m2.e))[0];
                const edge = Math.max(cell.e[0], cell.e[0] * 0.5 + cell.e[1] * 0.866);
                if (edge < 0.39) {
                  mat[j] = id(hash(Math.round(cell.c0[0] * 2), Math.round(cell.c0[1] * 2)) > 0.22 ? s.fill! : s.spot!);
                  v = edge < 0.24 ? v + 0.1 : v - 0.18;
                } else v -= 0.42;
              }
            }
            tone[j] = shade(v);
          }
      }
      continue;
    }
    // Flat parts
    const bone = bones[s.bone];
    let pts: V3[];
    if (s.t === 'sheet') {
      if (s.n) {
        const f = P(mul(bone.m, s.n));
        if (f[2] <= 0.12 * bone.s * cam.scale * Math.hypot(...s.n)) continue;
      }
      pts = s.pts.map((v) => P(pt(bone, v)));
    } else {
      const o = P(pt(bone, s.at));
      const u = P(bone.m[1]);
      const a = Math.atan2(u[0], u[1]);
      const kk = bone.s * cam.scale;
      pts = s.pts.map(([x, y]) => [o[0] + (x * Math.cos(a) + y * Math.sin(a)) * kk, o[1] + (y * Math.cos(a) - x * Math.sin(a)) * kk, o[2]]);
    }
    const o = outline({ pts: pts.map((v) => [v[0], v[1]] as V), mat: s.mat, hard: s.hard, jag: s.t === 'sheet' && s.jag ? s.jag * cam.scale : undefined });
    // Depth: the plane through three points of the part.
    const [p0, p1] = pts;
    const p2 = pts[Math.floor(pts.length * 0.6)] ?? p1;
    const det = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p2[0] - p0[0]) * (p1[1] - p0[1]);
    const lo = Math.min(...pts.map((v) => v[2]));
    const hi = Math.max(...pts.map((v) => v[2]));
    const flat = Math.abs(det) < 4;
    const gx = flat ? 0 : ((p1[2] - p0[2]) * (p2[1] - p0[1]) - (p2[2] - p0[2]) * (p1[1] - p0[1])) / det;
    const gy = flat ? 0 : ((p2[2] - p0[2]) * (p1[0] - p0[0]) - (p1[2] - p0[2]) * (p2[0] - p0[0])) / det;
    const bias = (s.bias ?? 0) * cam.scale;
    const m = id(s.mat);
    const xs = o.map((v) => v[0]);
    const ys = o.map((v) => v[1]);
    const [px0, px1, py0, py1] = box(Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1);
    const size = Math.min(8 * cam.scale, Math.max(2, Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2));
    for (let py = py0; py <= py1; py++)
      for (let px = px0; px <= px1; px++) {
        const x = (px + 0.5) / k - fr.x0;
        const y = fr.h - (py + 0.5) / k - fr.y0;
        let best = 1e9;
        let [ex, ey] = [0, 0];
        let inside = false;
        for (let i = 0; i < o.length; i++) {
          const a = o[i];
          const b = o[(i + 1) % o.length];
          const [lx, ly, dx, dy] = [x - a[0], y - a[1], b[0] - a[0], b[1] - a[1]];
          const t = Math.min(1, Math.max(0, (lx * dx + ly * dy) / (dx * dx + dy * dy || 1)));
          const [qx, qy] = [dx * t - lx, dy * t - ly];
          const d2 = qx * qx + qy * qy;
          if (d2 < best) [best, ex, ey] = [d2, qx, qy];
          if (ly < 0 !== ly < dy && lx < (dx * ly) / dy) inside = !inside;
        }
        const d = Math.sqrt(best);
        if (!inside && d * k > 0.35) continue; // keep parts that are seen edge-on
        const z = (flat ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, p0[2] + gx * (x - p0[0]) + gy * (y - p0[1])))) + bias;
        const j = py * w + px;
        if (z <= Z[j]) continue;
        Z[j] = z;
        mat[j] = m;
        if (s.tone !== undefined) tone[j] = s.tone;
        else if (s.line !== false && d * k < 0.95) tone[j] = 0;
        else {
          const tilt = 1 - Math.min(1, d / size);
          const [nx, ny] = [(ex / (d || 1)) * tilt, (ey / (d || 1)) * tilt];
          tone[j] = shade(nx * LIGHT[0] + ny * LIGHT[1] + Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) * LIGHT[2]);
        }
      }
  }

  // Dark line wherever the depth jumps: around the body, and where a leg or the head is in front of the body.
  const color = new Uint8ClampedArray(N * 4);
  const height = new Float32Array(N);
  let zMin = 1e9;
  for (let j = 0; j < N; j++) if (Z[j] > -1e8) zMin = Math.min(zMin, Z[j]);
  const gap = 5 * Math.sqrt(cam.scale);
  const relief = (k / (1.5 + res / 40)) * 0.8;
  for (let j = 0; j < N; j++) {
    const z = Z[j];
    const near = [j - 1, j + 1, j - w, j + w];
    if (z < -1e8) {
      if (near.some((n) => n >= 0 && n < N && Z[n] > -1e8)) {
        color.set([14, 9, 10, 255], j * 4);
        height[j] = 0.15;
      }
      continue;
    }
    if (near.some((n) => z - Z[n] > gap)) tone[j] = 0;
    color.set(toRgb(ramps[mats[mat[j]]][tone[j]]), j * 4);
    color[j * 4 + 3] = 255;
    height[j] = 0.3 + (z - zMin) * relief;
  }
  return { w, h, color, height };
}
