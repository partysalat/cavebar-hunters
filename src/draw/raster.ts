// Turns shapes into shaded, outlined pixels at any resolution.
import { at, hash, type Frame, type Placed, type Ramps, type Shape, type V } from './shapes.ts';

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

const LIGHT = [-0.48, 0.62, 0.62];
const rgb = new Map<string, [number, number, number]>();
const toRgb = (hex: string) => {
  let c = rgb.get(hex);
  if (!c) rgb.set(hex, (c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]));
  return c;
};

export function raster(items: Placed[], ramps: Ramps, res: number, fr: Frame): Raster {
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
          } else if (s.tex === 'net') {
            // Knots in a diamond pattern
            const [u, v] = [(((x + y) / 5) % 1 + 1) % 1, (((x - y) / 5) % 1 + 1) % 1];
            t += u < 0.24 || v < 0.24 ? 0.16 : -0.42;
          } else if (s.tex === 'hide') {
            // Mostly flat, with worn spots and short scratches
            const n = Math.sin(x * 0.45 + Math.sin(y * 0.3) * 2) + Math.sin(y * 0.5 + Math.sin(x * 0.27) * 2.4);
            t = 0.55 + (t - 0.55) * 0.55 + (n > 1.25 ? 0.2 : n < -1.2 ? -0.2 : 0);
            if (hash(Math.floor(x / 1.7), Math.floor(y / 3.1)) > 0.94) t -= 0.3;
          } else if (s.tex === 'grass') {
            const col = Math.floor(x * 0.62 + y * 0.03 * Math.sign(x) + Math.sin(y * 0.3) * 0.3);
            t += (hash(col, 5) - 0.5) * 0.75 + (hash(col, Math.floor(y / 6)) - 0.5) * 0.2;
          } else if (s.tex === 'leaves') {
            // Rows of leaves, each row in front of the one above
            const row = Math.floor(y / 5);
            const u = ((x / 5.4 + (row % 2) * 0.5) % 1 + 1) % 1 - 0.5;
            const v = y / 5 - row;
            t += Math.abs(u) * 2 > 0.35 + v * 0.75 ? -0.45 : Math.abs(u) < 0.09 ? -0.15 : hash(row, Math.floor(x / 5.4 + (row % 2) * 0.5)) * 0.4 - 0.08;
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
function normals(r: Raster, depth: number): Uint8ClampedArray {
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

export interface Picture {
  w: number;
  h: number;
  color: Uint8ClampedArray; // RGBA, row 0 = top
  normal: Uint8ClampedArray;
}
/** Draws the shapes with `res` pixels per 100 units. */
export function draw(items: Placed[], ramps: Ramps, res: number, frame: Frame): Picture {
  const r = raster(items, ramps, res, frame);
  return { w: r.w, h: r.h, color: r.color, normal: normals(r, 1.5 + res / 40) }; // more pixels = flatter steps, so scale the relief
}

/** How far the drawing goes: left, low, right, high */
export function bounds(items: Placed[]): [number, number, number, number] {
  const e: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { shape, bone } of items) {
    const r = shape.r === undefined ? 0 : Math.max(...[shape.r].flat());
    for (const p of outline(shape)) {
      const [x, y] = at(bone, p);
      e[0] = Math.min(e[0], x - r);
      e[1] = Math.min(e[1], y - r);
      e[2] = Math.max(e[2], x + r);
      e[3] = Math.max(e[3], y + r);
    }
  }
  return e;
}
/** The smallest frame that holds the drawing. It has whole pixels at 64, 96 and 128 px, and the same width on both sides. */
export function frameOf(items: Placed[]): Frame {
  const [left, low, right, high] = bounds(items);
  const up = (v: number) => Math.ceil((v + 4) / 12.5) * 12.5;
  const [x0, y0] = [up(Math.max(-left, right)), up(Math.max(0, -low))];
  return { x0, y0, w: x0 * 2, h: y0 + up(high) };
}
