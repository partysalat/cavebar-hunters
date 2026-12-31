// Pieces for the drawings of Dinos: ink lines, muscle lines, stripes, claws, leaves.
import { ell, hash, sh, type Shape, type V } from '../shapes.ts';

export const big = (s: Shape, k: number): Shape => ({ ...s, pts: s.pts.map(([x, y]) => [x * k, y * k]), r: typeof s.r === 'number' ? s.r * k : s.r && [s.r[0] * k, s.r[1] * k], bevel: s.bevel && s.bevel * k, jag: s.jag && s.jag * k });

// ---------- Ribbon: a body part drawn along a line of joints, with its own width above and below ----------

export interface Ribbon {
  at: (u: number, v: number) => V; // u = 0..1 along, v = -1 (below, behind) .. 1 (above, in front)
  angle: (u: number) => number;
}
export type RibPt = [p: V, up: number, down: number];
export function ribbon(pts: RibPt[]): Ribbon {
  const raw = pts.map(([p, a, b]) => [p[0], p[1], a, b]);
  const last = raw.length - 1;
  const mid = (u: number) => {
    const m = [0, 0, 0, 0];
    const f = Math.min(0.9999, Math.max(0, u)) * last;
    const i = Math.floor(f);
    const t = f - i;
    const [a, b, c, d] = [raw[Math.max(0, i - 1)], raw[i], raw[Math.min(last, i + 1)], raw[Math.min(last, i + 2)]];
    for (let j = 0; j < 4; j++) m[j] = 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
    return m;
  };
  const angle = (u: number) => {
    const [a, b] = [mid(u - 0.02), mid(u + 0.02)];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  };
  return {
    angle,
    at: (u, v) => {
      const m = mid(u);
      const a = angle(u) + Math.PI / 2;
      const w = v > 0 ? m[2] * v : m[3] * v;
      return [m[0] + Math.cos(a) * w, m[1] + Math.sin(a) * w];
    },
  };
}
export const region = (r: Ribbon, u0: number, u1: number, v0: number, v1: number, n = 8): V[] => [
  ...Array.from({ length: n + 1 }, (_, i) => r.at(u0 + ((u1 - u0) * i) / n, v1)),
  ...Array.from({ length: n + 1 }, (_, i) => r.at(u1 + ((u0 - u1) * i) / n, v0)),
];
export const along = (r: Ribbon, p: V[]): V[] => p.map(([u, v]) => r.at(u, v));

// Small arcs, like the muscle lines of the Heroes, but as hide.
export const hideMarks = (r: Ribbon, mat: string, n: number, size: number, seed: number, u0: number, u1: number): Shape[] =>
  Array.from({ length: n }, (_, i) => {
    const u = u0 + (u1 - u0) * ((i + 0.3 + 0.5 * hash(i, seed)) / n);
    const v = -0.2 + 0.95 * hash(i, seed + 5);
    const [x, y] = r.at(u, v);
    return sh(mat, [[x - size, y + size * 0.3], [x, y - size * 0.5], [x + size, y + size * 0.3]], { r: 0.5, tone: hash(i, seed + 9) > 0.35 ? 1 : 3 });
  });
// Stripes that taper from the back to the flank.
export const stripes = (r: Ribbon, us: number[], w: number, low: number): Shape[] =>
  us.map((u, i) => sh('bar', [r.at(u - w, 0.97), r.at(u + w, 0.97), r.at(u + w * 0.5 + 0.012, 0.5), r.at(u + 0.012, low + (i % 2) * 0.25), r.at(u - w * 0.5, 0.5)], { line: false, bevel: 10 }));

export const blade = (mat: string, a: V, b: V, w: number, line = 1): Shape[] => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(dx, dy) || 1;
  const p = (u: number, k: number): V => [a[0] + dx * u - (dy / l) * w * k, a[1] + dy * u + (dx / l) * w * k];
  return [sh(mat, [p(0, 0.3), p(0.35, 0.9), p(0.7, 0.85), p(1, 0), p(0.7, -0.85), p(0.35, -0.9), p(0, -0.3)], { bevel: w }), sh(mat, [p(0.1, 0), p(0.85, 0)], { r: 0.45, tone: line })];
};
export const claw = (a: V, b: V, w: number): Shape => sh('claw', [[a[0], a[1] + w], [b[0], b[1]], [a[0], a[1] - w]], { hard: true, bevel: 2 });

// ---------- Parts of heads. They look to the right. ----------

export const eye = (x: number, y: number, r: number, brow: string, lid = 0): Shape[] => [
  sh('dark', ell(x, y, r * 1.22, r * 1.05), { tone: 0 }),
  sh('eye', ell(x, y, r, r * 0.82), { tone: 2 }),
  sh('eye', ell(x - r * 0.2, y - r * 0.35, r * 0.6, r * 0.35, 8), { tone: 3 }),
  sh('dark', ell(x + r * 0.3, y, r * 0.3, r * 0.74, 8), { tone: 0 }),
  sh('white', ell(x + r * 0.05, y + r * 0.34, r * 0.2, r * 0.2, 6), { tone: 2 }),
  ...(lid ? [sh('hide', [[x - r * 1.2, y + r * 1.1], [x + r * 1.3, y + r * 1.1], [x + r * 1.3, y + r * (1 - lid)], [x - r * 1.2, y + r * (1 - lid * 0.8)]], { hard: true, line: false, bevel: 3 })] : []),
  sh(brow, [[x - r * 1.5, y + r * 1.35], [x + r * 0.2, y + r * 1.15], [x + r * 1.7, y + r * 0.35]], { r: [r * 0.3, r * 0.42], tone: 0 }),
];
export const fangs = (from: V, to: V, n: number, len: number, dir: number): Shape[] =>
  Array.from({ length: n }, (_, i) => {
    const u = i / Math.max(1, n - 1);
    const [x, y] = [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u];
    const l = len * (i % 2 ? 0.7 : 1);
    return sh('claw', [[x - len * 0.32, y], [x + len * 0.32, y], [x + len * 0.08, y + dir * l]], { hard: true, bevel: 1.6 });
  });
export const mushroom = (x: number, y: number, s: number, lean: number): Shape[] => {
  const p = (pts: V[]): V[] => pts.map(([a, b]) => [x + (a + b * lean) * s, y + b * s]);
  return [
    sh('stem', p([[-2, -3], [-1.7, 6], [1.7, 6], [2.2, -3]]), { bevel: 3 }),
    sh('stem', p([[-5.6, 5.2], [0, 3.6], [5.6, 5.2], [0, 6.6]]), { tone: 1 }),
    ...[-3, -1, 1, 3].map((a) => sh('stem', p([[a, 4.4], [a * 0.6, 6]]), { r: 0.35, tone: 0 })),
    sh('cap', p([[-7.6, 5], [-6.6, 9.6], [-2.6, 13], [2.6, 13], [6.6, 9.6], [7.6, 5], [3.5, 6.4], [-3.5, 6.4]]), { bevel: 5 }),
    ...([[-3.8, 8.4, 1.5, 1.2], [0.8, 10.8, 1.7, 1.2], [4.2, 7.6, 1.2, 1], [0.2, 7.6, 0.8, 0.7]] as number[][]).map(([a, b, rx, ry]) => sh('white', p(ell(a, b, rx, ry, 8)), { tone: 2 })),
  ];
};
export const cut = (mat: string, pts: V[], r = 0.55, tone = 0): Shape => sh(mat, pts, { r, tone });

// ---------- Heads from the front and from the back ----------

export const flipX = (s: Shape): Shape => ({ ...s, pts: s.pts.map(([x, y]): V => [-x, y]).reverse(), pivot: s.pivot && [-s.pivot[0], s.pivot[1]] });
export const pair = (f: Shape[]): Shape[] => [...f, ...f.map(flipX)];
export const sym = (mat: string, half: V[], o: Partial<Shape> = {}): Shape => sh(mat, [...half, ...[...half].reverse().filter(([x]) => x !== 0).map(([x, y]): V => [-x, y])], o);
export const eyeEnd = (x: number, y: number, r: number, brow: string, lid = 0) => pair(eye(-x, y, r, brow, lid)); // both look to the middle

// Outline around two circles
export const pill = (a: V, ra: number, b: V, rb: number): V[] => {
  const pts = [...ell(a[0], a[1], ra, ra, 14), ...ell(b[0], b[1], rb, rb, 14)].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const half = (l: V[]) => {
    const h: V[] = [];
    for (const p of l) {
      while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop();
      h.push(p);
    }
    return h.slice(0, -1);
  };
  return [...half(pts), ...half([...pts].reverse())];
};

// ---------- Placing everything for one pose ----------

export const fernLeaf = (a: V, b: V, w: number, mat: string): Shape[] => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(dx, dy) || 1;
  const p = (u: number, k: number): V => [a[0] + dx * u - (dy / l) * w * k, a[1] + dy * u + (dx / l) * w * k - Math.max(0, u - 0.6) * l * 0.3];
  const teeth = [0.2, 0.36, 0.52, 0.68, 0.84];
  return [
    sh(mat, [p(0, 0), ...teeth.flatMap((u) => [p(u, 1.15 - u * 0.7), p(u + 0.03, 0.3)]), p(1, 0), ...[...teeth].reverse().flatMap((u) => [p(u + 0.03, -0.3), p(u, -1.15 + u * 0.7)])], { hard: true, bevel: 3 }),
    sh(mat, [p(0.05, 0), p(0.5, 0), p(0.9, 0)], { r: 0.45, tone: 0 }),
  ];
};
