// PROTOTYPE - throwaway (JK-20). Skeleton, IK and the vector-to-pixel rasterizer. No three.js in here.
// Units: a Hero is 100 units high, feet at y = 0, y goes up. Resolution = pixels per 100 units.

export type V = [number, number];
export type View = 'front' | 'back';

// A shape is a closed smooth outline, or a stroke (open line with a radius) when `r` is set.
export interface Shape {
  pts: V[];
  mat: string;
  r?: number | [number, number]; // stroke radius, or [start, end]
  hard?: boolean; // no curve smoothing
  jag?: number; // fur edge: spike length
  tex?: 'fur' | 'hair' | 'grain';
  pivot?: V; // hair strands run away from this point
  faceOnly?: boolean; // hidden in the back view
  tone?: number; // flat ramp index instead of shading
  line?: boolean; // dark inner outline (default true)
  bevel?: number;
  detail?: 1 | 2; // muscle line: 1 = main, 2 = fine. Softer builds leave them out.
  slot?: Slot; // a part of the face that an expression can change (JK-22)
  cx?: number; // x that decides if the part is visible after a turn, so all pieces of one eye vanish together
}
export type Slot = 'eyes' | 'brows' | 'mouth' | 'beard' | 'tash';
export interface Part {
  bone: string;
  z: number;
  shapes: Shape[];
}
export type Ramp = string[]; // [line, dark, mid, light, highlight]

export interface Bone {
  x: number;
  y: number;
  rot: number; // radians, clockwise positive (toward +x when the bone points up)
}
export type Bones = Record<string, Bone>;

// All x values point to where the Hero faces (screen right). `out` values point away from the body.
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
  twist: number; // moves the main shoulder forward across the body (front view)
  smear: number; // 1 = draw the weapon trail in this pose
  // JK-25, only for the drawings with 3D joints:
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

const rad = (d: number) => (d * Math.PI) / 180;
export const at = (b: Bone, p: V): V => {
  const c = Math.cos(b.rot);
  const s = Math.sin(b.rot);
  return [b.x + p[0] * c + p[1] * s, b.y - p[0] * s + p[1] * c];
};

// ---------- Skeleton: one for all Heroes ----------

export const SKELETON = { hipY: 30, neck: 33, shoulder: [25, 25] as V, legX: 10, upper: 15, fore: 14, thigh: 13, shin: 12.2 };
export const PALM = 4.5; // from the wrist to the middle of a closed hand
const REACH = (SKELETON.upper + SKELETON.fore) / 23; // poses are written for an arm of 23 units

// Two-bone IK. Limbs point along local -y. `bend` picks the elbow side.
function limb(from: V, to: V, l1: number, l2: number, bend: number): [Bone, Bone, V] {
  let dx = to[0] - from[0];
  let dy = to[1] - from[1];
  let d = Math.hypot(dx, dy) || 0.001;
  const max = l1 + l2 - 0.2;
  if (d > max) {
    dx *= max / d;
    dy *= max / d;
    d = max;
  }
  d = Math.max(d, Math.abs(l1 - l2) + 0.5);
  const base = Math.atan2(dy, dx);
  const a = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const t1 = base + a * bend;
  const mid: V = [from[0] + Math.cos(t1) * l1, from[1] + Math.sin(t1) * l1];
  const end: V = [from[0] + dx, from[1] + dy];
  const t2 = Math.atan2(end[1] - mid[1], end[0] - mid[0]);
  const rot = (t: number) => -(t + Math.PI / 2);
  return [{ x: from[0], y: from[1], rot: rot(t1) }, { x: mid[0], y: mid[1], rot: rot(t2) }, end];
}

export function solve(p: Pose, view: View, hold: 'one' | 'two' | 'bow', shoulderX = SKELETON.shoulder[0]): Bones {
  const S = SKELETON;
  // Screen side of the main hand. In the back view the bow changes hands, or the body would hide it.
  const side = view === 'front' || hold === 'bow' ? -1 : 1;
  if (side > 0) {
    // Back view: the feet swap, and a wind-up goes up beside the head, not behind it.
    const up = (v: number) => (v < 0 ? v * 0.15 : v);
    p = { ...p, footM: p.footO, footO: p.footM, main: [up(p.main[0]), p.main[1], p.main[2]], weapon: [up(p.weapon[0]), p.weapon[1]] };
  }
  const reach = (h: [number, number, number]) => h.map((v) => v * REACH) as [number, number, number];
  p = { ...p, main: reach(p.main), off: reach(p.off) };
  const b: Bones = { root: { x: 0, y: 0, rot: 0 } };
  const hip: V = [p.hip[0], S.hipY + p.hip[1]];
  b.torso = { x: hip[0], y: hip[1], rot: rad(p.torso) };
  const neck = at(b.torso, [0, S.neck * p.squash]);
  b.head = { x: neck[0], y: neck[1], rot: rad(p.head) };
  b.cape = { x: neck[0], y: neck[1], rot: rad(p.cape) };
  const shM = at(b.torso, [side * shoulderX + (side < 0 ? p.twist : 0), S.shoulder[1] * p.squash]);
  const shO = at(b.torso, [-side * shoulderX, S.shoulder[1] * p.squash]);

  const mainTo: V = [shM[0] + p.main[0] + side * p.main[2], shM[1] + p.main[1]];
  // The elbow of an arm with a weapon hangs low, so the forearm points away from the body and the shaft crosses it.
  const low = hold !== 'bow' && (mainTo[0] - shM[0]) * side > 0;
  const [um, fm, hm] = limb(shM, mainTo, S.upper, S.fore, low ? -side : side);
  const grip = (h: V, fore: Bone): V => at({ x: h[0], y: h[1], rot: fore.rot }, [0, -PALM]);
  const angle = rad(p.weapon[0] + side * p.weapon[1]);
  let offTo: V = [shO[0] + p.off[0] - side * p.off[2], shO[1] + p.off[1]];
  if (hold === 'two' && p.grip > 0) {
    const m = grip(hm, fm);
    const g = at({ x: m[0], y: m[1], rot: angle }, [0, -14]);
    const l = Math.hypot(g[0] - shO[0], g[1] - shO[1]) || 1;
    const k = 1 - PALM / l; // the palm is on the shaft, so the wrist stays short of it
    const w: V = [shO[0] + (g[0] - shO[0]) * k, shO[1] + (g[1] - shO[1]) * k];
    offTo = [offTo[0] + (w[0] - offTo[0]) * p.grip, offTo[1] + (w[1] - offTo[1]) * p.grip];
  }
  const [uo, fo, ho] = limb(shO, offTo, S.upper, S.fore, -side);
  Object.assign(b, { upperM: um, foreM: fm, handM: { x: hm[0], y: hm[1], rot: fm.rot }, upperO: uo, foreO: fo, handO: { x: ho[0], y: ho[1], rot: fo.rot } });
  const w = hold === 'bow' ? grip(ho, fo) : grip(hm, fm);
  const o = grip(ho, fo);
  b.gripO = { x: o[0], y: o[1], rot: angle };
  b.weapon = { x: w[0], y: w[1], rot: angle };

  for (const [k, s, f] of [['M', side, p.footM], ['O', -side, p.footO]] as [string, number, V][]) {
    const h = at(b.torso, [s * S.legX, 0]);
    const [t, sh, e] = limb(h, [s * (S.legX + 5) + f[0], 6 + f[1]], S.thigh, S.shin, 1);
    b['thigh' + k] = t;
    b['shin' + k] = sh;
    b['foot' + k] = { x: e[0], y: e[1], rot: f[1] > 1 ? rad(f[1] * 2.5) : 0 };
  }
  return b;
}

// ---------- Shape outlines ----------

export const hash = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const outlines = new WeakMap<Shape, V[]>();
export function outline(s: Shape): V[] {
  const hit = outlines.get(s);
  if (hit) return hit;
  let o = s.pts;
  const n = o.length;
  const closed = s.r === undefined;
  if (!s.hard && n > 2) {
    const g = (i: number) => (closed ? s.pts[(i + n) % n] : s.pts[Math.min(n - 1, Math.max(0, i))]);
    o = [];
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
      const seg = s.jag ? Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 1.6)) : 6;
      for (let k = 0; k < seg; k++) {
        const t = k / seg;
        const f = (j: 0 | 1) =>
          0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
        o.push([f(0), f(1)]);
      }
    }
    if (!closed) o.push(s.pts[n - 1]);
  }
  if (s.jag) {
    // Fur: every second point moves out and a bit down, by a stable random length.
    const area = o.reduce((sum, p, i) => sum + p[0] * o[(i + 1) % o.length][1] - o[(i + 1) % o.length][0] * p[1], 0);
    const sg = area > 0 ? 1 : -1;
    o = o.map((p, i) => {
      if (i % 2) return p;
      const a = o[(i - 1 + o.length) % o.length];
      const c = o[(i + 1) % o.length];
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      const k = s.jag! * (0.35 + 0.65 * hash(i, n));
      return [p[0] + (sg * (c[1] - a[1]) * k) / l, p[1] - (sg * (c[0] - a[0]) * k) / l - k * 0.35];
    });
  }
  outlines.set(s, o);
  return o;
}

// ---------- Rasterizer ----------

export interface Raster {
  w: number;
  h: number;
  color: Uint8ClampedArray; // RGBA, row 0 = top
  height: Float32Array;
}
export interface Frame {
  x0: number; // units left of the origin
  y0: number; // units below the origin
  w: number; // units
  h: number;
}
// All four values are whole pixels at 64, 96 and 128 px, so the sprite can sit exactly on the screen pixels.
export const HERO_FRAME: Frame = { x0: 87.5, y0: 12.5, w: 225, h: 162.5 };

export const LIGHT = [-0.48, 0.62, 0.62];
const rgb = new Map<string, [number, number, number]>();
export const toRgb = (hex: string) => {
  let c = rgb.get(hex);
  if (!c) rgb.set(hex, (c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]));
  return c;
};

export interface Placed {
  shape: Shape;
  bone: Bone;
  z: number;
  live?: boolean; // changes shape every frame (bow string, arrow)
}

export function raster(items: Placed[], ramps: Record<string, Ramp>, res: number, fr: Frame = HERO_FRAME): Raster {
  const k = res / 100;
  const w = Math.round(fr.w * k);
  const h = Math.round(fr.h * k);
  const color = new Uint8ClampedArray(w * h * 4);
  const height = new Float32Array(w * h);
  const sorted = items.map((it, i) => ({ ...it, i })).sort((a, b) => b.z - a.z || b.i - a.i);
  // Front to back: a pixel that is already drawn is hidden for all later shapes.
  for (const { shape: s, bone, z } of sorted) {
    const o = outline(s);
    const ramp = ramps[s.mat];
    if (!ramp) throw new Error('unknown material ' + s.mat);
    const stroke = s.r !== undefined;
    const [r0, r1] = !stroke ? [0, 0] : typeof s.r === 'number' ? [s.r, s.r] : s.r!;
    const c = Math.cos(bone.rot);
    const sn = Math.sin(bone.rot);
    let [ax, ay, bx, by] = [1e9, 1e9, -1e9, -1e9];
    for (const p of o) {
      const q = at(bone, p);
      ax = Math.min(ax, q[0]);
      ay = Math.min(ay, q[1]);
      bx = Math.max(bx, q[0]);
      by = Math.max(by, q[1]);
    }
    const m = Math.max(r0, r1) + 1;
    const px0 = Math.max(1, Math.floor((ax - m + fr.x0) * k));
    const px1 = Math.min(w - 2, Math.ceil((bx + m + fr.x0) * k));
    const py0 = Math.max(1, Math.floor((fr.h - (by + m + fr.y0)) * k));
    const py1 = Math.min(h - 2, Math.ceil((fr.h - (ay - m + fr.y0)) * k));
    const bevel = s.bevel ?? (stroke ? Math.max(r0, r1) : 8);
    const n = o.length;
    const ne = stroke ? Math.max(1, n - 1) : n;
    const E = new Float64Array(ne * 5); // ax, ay, dx, dy, 1 / length^2
    for (let i = 0; i < ne; i++) {
      const a = o[i];
      const b = o[(i + 1) % n];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      E.set([a[0], a[1], dx, dy, 1 / (dx * dx + dy * dy || 1)], i * 5);
    }
    // Hair strands are about 2.4 units wide in the middle of the shape.
    const pv0 = s.pivot ?? [0, 40];
    const strands = Math.max(9, Math.hypot(o.reduce((q, v) => q + v[0], 0) / n - pv0[0], o.reduce((q, v) => q + v[1], 0) / n - pv0[1]) / 2.4);
    for (let py = py0; py <= py1; py++)
      for (let px = px0; px <= px1; px++) {
        if (height[py * w + px] > 0) continue;
        const wx = (px + 0.5) / k - fr.x0 - bone.x;
        const wy = fr.h - (py + 0.5) / k - fr.y0 - bone.y;
        const x = wx * c - wy * sn;
        const y = wx * sn + wy * c;
        // Signed distance to the edge (positive = inside), and the direction to the nearest edge.
        let best = 1e9;
        let ex = 0;
        let ey = 0;
        let inside = false;
        let len = 0;
        if (!stroke) {
          for (let e5 = 0; e5 < ne * 5; e5 += 5) {
            const ly = y - E[e5 + 1];
            const dy = E[e5 + 3];
            if (ly < 0 !== ly < dy && x - E[e5] < (E[e5 + 2] * ly) / dy) inside = !inside;
          }
          if (!inside) continue;
        }
        for (let i = 0; i < ne; i++) {
          const e5 = i * 5;
          const lx = x - E[e5];
          const ly = y - E[e5 + 1];
          const dx = E[e5 + 2];
          const dy = E[e5 + 3];
          let t = (lx * dx + ly * dy) * E[e5 + 4];
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = dx * t - lx;
          const qy = dy * t - ly;
          const d2 = qx * qx + qy * qy;
          if (d2 < best) {
            best = d2;
            ex = qx;
            ey = qy;
            len = (i + t) / Math.max(1, n - 1);
          }
        }
        const dist = Math.sqrt(best);
        let d: number;
        let ox: number;
        let oy: number;
        if (stroke) {
          d = r0 + (r1 - r0) * len - dist;
          ox = -ex / (dist || 1);
          oy = -ey / (dist || 1);
          // Thin strokes must not vanish at low resolution.
          if (d < 0 && Math.max(r0, r1) * k < 0.6 && dist * k < 0.5) d = 0.01;
        } else {
          d = inside ? dist : -dist;
          ox = ex / (dist || 1);
          oy = ey / (dist || 1);
        }
        if (d <= 0) continue;
        const e = Math.min(1, d / bevel);
        let idx: number;
        if (s.tone !== undefined) idx = s.tone;
        else if (s.line !== false && d * k < 0.95) idx = 0;
        else {
          const tilt = 1 - e;
          const nx = (ox * c + oy * sn) * tilt;
          const ny = (-ox * sn + oy * c) * tilt;
          const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
          let t = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
          if (s.tex === 'fur') {
            // Mostly flat, with short slanted strands: some dark, some light.
            const row = Math.floor(y / 7 + hash(Math.floor(x / 5), 3));
            const cx = (x + y * 0.25 * (x < 0 ? 1 : -1)) / 5;
            const col = Math.floor(cx);
            const fy = y / 7 + hash(Math.floor(x / 5), 3) - row;
            const pick = hash(row * 3 + 1, col);
            const near = Math.abs(cx - col - 0.2 - 0.6 * hash(col, row)) * 5;
            if (fy > 0.15 && fy < 0.85 && near < 0.8) t += pick < 0.45 ? -0.36 : pick > 0.7 ? 0.24 : 0;
          } else if (s.tex === 'hair') {
            const pv = s.pivot ?? [0, 40];
            const an = Math.atan2(x - pv[0], pv[1] - y);
            const rr = Math.hypot(x - pv[0], y - pv[1]);
            const st = Math.floor(an * strands + Math.sin(rr * 0.22) * 0.5);
            t += (hash(st, 7) - 0.5) * 0.7 + (hash(st, Math.floor(rr / 9)) - 0.5) * 0.25;
          } else if (s.tex === 'grain') {
            t += (hash(Math.floor(x * 0.9), Math.floor(y / 7)) - 0.5) * 0.4;
          }
          idx = t < 0.3 ? 1 : t < 0.66 ? 2 : t < 0.93 ? 3 : 4;
        }
        const j = py * w + px;
        const rgbc = toRgb(ramp[Math.min(idx, ramp.length - 1)]);
        color[j * 4] = rgbc[0];
        color[j * 4 + 1] = rgbc[1];
        color[j * 4 + 2] = rgbc[2];
        color[j * 4 + 3] = 255;
        height[j] = 0.4 + z * 0.02 + 0.5 * Math.sqrt(1 - (1 - e) * (1 - e));
      }
  }
  // Black outline around the silhouette.
  const solid = (j: number) => height[j] > 0;
  const edge: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const j = y * w + x;
      if (solid(j)) continue;
      if ((x > 0 && solid(j - 1)) || (x < w - 1 && solid(j + 1)) || (y > 0 && solid(j - w)) || (y < h - 1 && solid(j + w))) edge.push(j);
    }
  for (const j of edge) {
    color.set([14, 9, 10, 255], j * 4);
    height[j] = 0.15;
  }
  return { w, h, color, height };
}

// Tangent-space normals (green = up), row 0 = top.
export function normals(r: Raster, depth: number): Uint8ClampedArray {
  const { w, h, height: H } = r;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const j = y * w + x;
      const g = (xx: number, yy: number) => (xx < 0 || yy < 0 || xx >= w || yy >= h || H[yy * w + xx] === 0 ? H[j] * 0.6 : H[yy * w + xx]);
      const nx = -(g(x + 1, y) - g(x - 1, y)) * 0.5 * depth;
      const ny = -(g(x, y - 1) - g(x, y + 1)) * 0.5 * depth;
      const l = Math.hypot(nx, ny, 1);
      out[j * 4] = ((nx / l) * 0.5 + 0.5) * 255;
      out[j * 4 + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      out[j * 4 + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      out[j * 4 + 3] = 255;
    }
  return out;
}
