// PROTOTYPE - throwaway (JK-21). The Dinos as flat drawings in the style of the 2D Heroes: ink lines, muscle lines, two views.
// The key poses are the same as in 3D. Only the joints come from there; every shape here is drawn for a flat view.
import { project, pt, solve3, type Bones3, type Pose, type V3 } from './dinorig.ts';
import { anim3, setup, steps, type DinoAnim } from './dinoanims.ts';
import type { Dino } from './dinos.ts';
import { at, hash, raster, type Bone, type Frame, type Placed, type Raster, type Shape, type V } from './rig.ts';

const ROOT: Bone = { x: 0, y: 0, rot: 0 };
const YAW = { front: 35, back: 325 }; // the two drawn views, both to the right
type View2 = keyof typeof YAW;

const sh = (mat: string, pts: V[], o: Partial<Shape> = {}): Shape => ({ mat, pts, ...o });
const ell = (cx: number, cy: number, rx: number, ry: number, n = 10): V[] => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((i / n) * 2 * Math.PI), cy + ry * Math.sin((i / n) * 2 * Math.PI)]);
const big = (s: Shape, k: number): Shape => ({ ...s, pts: s.pts.map(([x, y]) => [x * k, y * k]), r: typeof s.r === 'number' ? s.r * k : s.r && [s.r[0] * k, s.r[1] * k], bevel: s.bevel && s.bevel * k, jag: s.jag && s.jag * k });

// ---------- Ribbon: a body part drawn along a line of joints, with its own width above and below ----------

interface Ribbon {
  at: (u: number, v: number) => V; // u = 0..1 along, v = -1 (below, behind) .. 1 (above, in front)
  angle: (u: number) => number;
}
type RibPt = [p: V, up: number, down: number];
function ribbon(pts: RibPt[]): Ribbon {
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
const region = (r: Ribbon, u0: number, u1: number, v0: number, v1: number, n = 8): V[] => [
  ...Array.from({ length: n + 1 }, (_, i) => r.at(u0 + ((u1 - u0) * i) / n, v1)),
  ...Array.from({ length: n + 1 }, (_, i) => r.at(u1 + ((u0 - u1) * i) / n, v0)),
];
const along = (r: Ribbon, p: V[]): V[] => p.map(([u, v]) => r.at(u, v));

// Small arcs, like the muscle lines of the Heroes, but as hide.
const hideMarks = (r: Ribbon, mat: string, n: number, size: number, seed: number, u0: number, u1: number): Shape[] =>
  Array.from({ length: n }, (_, i) => {
    const u = u0 + (u1 - u0) * ((i + 0.3 + 0.5 * hash(i, seed)) / n);
    const v = -0.2 + 0.95 * hash(i, seed + 5);
    const [x, y] = r.at(u, v);
    return sh(mat, [[x - size, y + size * 0.3], [x, y - size * 0.5], [x + size, y + size * 0.3]], { r: 0.5, tone: hash(i, seed + 9) > 0.35 ? 1 : 3 });
  });
// Stripes that taper from the back to the flank.
const stripes = (r: Ribbon, us: number[], w: number, low: number): Shape[] =>
  us.map((u, i) => sh('bar', [r.at(u - w, 0.97), r.at(u + w, 0.97), r.at(u + w * 0.5 + 0.012, 0.5), r.at(u + 0.012, low + (i % 2) * 0.25), r.at(u - w * 0.5, 0.5)], { line: false, bevel: 10 }));

const blade = (mat: string, a: V, b: V, w: number, line = 1): Shape[] => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(dx, dy) || 1;
  const p = (u: number, k: number): V => [a[0] + dx * u - (dy / l) * w * k, a[1] + dy * u + (dx / l) * w * k];
  return [sh(mat, [p(0, 0.3), p(0.35, 0.9), p(0.7, 0.85), p(1, 0), p(0.7, -0.85), p(0.35, -0.9), p(0, -0.3)], { bevel: w }), sh(mat, [p(0.1, 0), p(0.85, 0)], { r: 0.45, tone: line })];
};
const claw = (a: V, b: V, w: number): Shape => sh('claw', [[a[0], a[1] + w], [b[0], b[1]], [a[0], a[1] - w]], { hard: true, bevel: 2 });

// ---------- Heads: drawn once, looking right. The jaw turns on its own. ----------

const eye = (x: number, y: number, r: number, brow: string, lid = 0): Shape[] => [
  sh('dark', ell(x, y, r * 1.22, r * 1.05), { tone: 0 }),
  sh('eye', ell(x, y, r, r * 0.82), { tone: 2 }),
  sh('eye', ell(x - r * 0.2, y - r * 0.35, r * 0.6, r * 0.35, 8), { tone: 3 }),
  sh('dark', ell(x + r * 0.3, y, r * 0.3, r * 0.74, 8), { tone: 0 }),
  sh('white', ell(x + r * 0.05, y + r * 0.34, r * 0.2, r * 0.2, 6), { tone: 2 }),
  ...(lid ? [sh('hide', [[x - r * 1.2, y + r * 1.1], [x + r * 1.3, y + r * 1.1], [x + r * 1.3, y + r * (1 - lid)], [x - r * 1.2, y + r * (1 - lid * 0.8)]], { hard: true, line: false, bevel: 3 })] : []),
  sh(brow, [[x - r * 1.5, y + r * 1.35], [x + r * 0.2, y + r * 1.15], [x + r * 1.7, y + r * 0.35]], { r: [r * 0.3, r * 0.42], tone: 0 }),
];
const fangs = (from: V, to: V, n: number, len: number, dir: number): Shape[] =>
  Array.from({ length: n }, (_, i) => {
    const u = i / Math.max(1, n - 1);
    const [x, y] = [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u];
    const l = len * (i % 2 ? 0.7 : 1);
    return sh('claw', [[x - len * 0.32, y], [x + len * 0.32, y], [x + len * 0.08, y + dir * l]], { hard: true, bevel: 1.6 });
  });
const mushroom = (x: number, y: number, s: number, lean: number): Shape[] => {
  const p = (pts: V[]): V[] => pts.map(([a, b]) => [x + (a + b * lean) * s, y + b * s]);
  return [
    sh('stem', p([[-2, -3], [-1.7, 6], [1.7, 6], [2.2, -3]]), { bevel: 3 }),
    sh('stem', p([[-5.6, 5.2], [0, 3.6], [5.6, 5.2], [0, 6.6]]), { tone: 1 }),
    ...[-3, -1, 1, 3].map((a) => sh('stem', p([[a, 4.4], [a * 0.6, 6]]), { r: 0.35, tone: 0 })),
    sh('cap', p([[-7.6, 5], [-6.6, 9.6], [-2.6, 13], [2.6, 13], [6.6, 9.6], [7.6, 5], [3.5, 6.4], [-3.5, 6.4]]), { bevel: 5 }),
    ...([[-3.8, 8.4, 1.5, 1.2], [0.8, 10.8, 1.7, 1.2], [4.2, 7.6, 1.2, 1], [0.2, 7.6, 0.8, 0.7]] as number[][]).map(([a, b, rx, ry]) => sh('white', p(ell(a, b, rx, ry, 8)), { tone: 2 })),
  ];
};
const cut = (mat: string, pts: V[], r = 0.55, tone = 0): Shape => sh(mat, pts, { r, tone });

interface Head {
  skull: (v: View2) => Shape[];
  jaw: Shape[];
  under?: Shape[]; // between skull and jaw
  jawAt: V;
}
const HEADS: Record<string, Head> = {
  nicker: {
    jawAt: [0, -4],
    jaw: [sh('belly', [[-6, 2], [6, 1], [17, 1.4], [24, 0.6], [22, -2.4], [12, -4.4], [0, -5], [-6, -3]], { bevel: 4 }), ...fangs([13, 1], [21, 1], 3, 2.6, 1), cut('belly', [[2, -2.4], [12, -2.2]], 0.4, 1)],
    under: [sh('mouth', [[2, -3], [22, -3], [20, -7], [4, -7]], { tone: 1 })],
    skull: (v) => [
      ...([[[-8, 14], [-27, 21], 4], [[-7, 16], [-22, 31], 4.2], [[-3, 17], [-11, 37], 4], [[2, 17], [0, 33], 3.2]] as [V, V, number][]).flatMap(([a, b, w]) => blade('plume', a, b, w)),
      sh('hide', [[-14, 4], [-13, 14], [-4, 19.5], [6, 18], [13, 12.5], [21, 8], [28, 4.4], [29.4, 0], [26, -3], [14, -4], [2, -5.6], [-10, -5]], { bevel: 9, tex: 'fur' }),
      sh('belly', [[-12, -4.6], [-7, 1.6], [2, 2.4], [12, 0.8], [22, 0.6], [28.6, -1], [26, -3], [14, -4.2], [2, -5.8]], { line: false, bevel: 4 }),
      sh('bar', [[-13, 12], [-4, 11.6], [2, 9], [2, 5.4], [-5, 6.4], [-13.4, 5]], { line: false, bevel: 6 }), // eye stripe
      ...fangs([13, -2.6], [26, -2.2], 5, 3.4, -1),
      cut('hide', [[2, -3], [13, -2.4], [27.6, -1.6]]),
      cut('dark', [[24.6, 4], [26.6, 3.2]], 0.8),
      cut('hide', [[13, 9.6], [18, 7]], 0.45, 1), cut('hide', [[15, 6.4], [21, 4.4]], 0.45, 3),
      ...eye(7.4, 8.6, 4.5, 'bar'),
      ...(v === 'front' ? [cut('bar', [[13.6, 13.4], [17.4, 11.2]], 1.4), sh('eye', ell(16, 9.8, 1.5, 1.3, 8), { tone: 2 })] : []),
    ],
  },
  capskull: {
    jawAt: [0, -5],
    jaw: [sh('belly', [[-7, 2], [6, 1], [20, 0.6], [22, -2], [16, -5], [2, -6.6], [-7, -4]], { bevel: 5 }), cut('belly', [[0, -3], [13, -3]], 0.4, 1)],
    under: [sh('mouth', [[2, -4], [20, -4], [18, -7], [4, -7]], { tone: 1 })],
    skull: (v) => [
      sh('hide', [[-15, 0], [-13, 10], [0, 12], [11, 9], [18, 5.4], [24, 3], [26, -1.4], [23, -5], [12, -6], [0, -7], [-11, -6]], { bevel: 8 }),
      sh('belly', [[-12, -5.6], [-5, -1], [8, -1.6], [18, -2], [25, -2.6], [22.6, -5], [12, -6.2], [0, -7.2]], { line: false, bevel: 4 }),
      cut('hide', [[2, -4.2], [13, -3.6], [24, -3]]),
      sh('dome', [[-18, 6], [-20.5, 15], [-16, 25], [-6, 30.5], [5, 29.6], [13.4, 23], [15.6, 14], [12, 8.4], [2, 9.4], [-8, 6.6]], { bevel: 13 }),
      // cracks and dents of many hits
      cut('dome', [[-2, 29], [-4, 24], [-1, 21], [-3, 17]], 0.6), cut('dome', [[-4, 24], [-9, 22]], 0.45), cut('dome', [[9, 25], [7, 21], [10, 18]], 0.5),
      cut('dome', [[-14, 20], [-15, 14]], 0.5, 1), cut('dome', [[4, 14], [9, 13]], 0.5, 1), cut('dome', [[-8, 11], [-3, 12.6]], 0.5, 1),
      ...([[-18.6, 7, 3], [-13, 5.4, 3.3], [-6.6, 6, 3.1], [-0.4, 8, 2.8]] as number[][]).map(([x, y, r]) => sh('dome', ell(x, y, r, r * 0.9, 8), { bevel: r })),
      sh('dome', [[17.4, 4.6], [19.4, 10], [21.4, 3.8]], { bevel: 2, hard: true }),
      cut('dark', [[22, 1], [23.6, 0]], 0.85),
      cut('hide', [[13, 5], [17, 2.4]], 0.45, 1), cut('hide', [[11, 0], [16, 0.4]], 0.45, 1),
      ...eye(8.6, 4.4, 3.9, 'dark'),
      ...(v === 'front' ? [cut('dark', [[14.6, 8.6], [17.4, 6.6]], 1.2), sh('eye', ell(16.2, 5.2, 1.3, 1.2, 8), { tone: 2 })] : []),
      ...mushroom(-13, 24.5, 0.85, -0.22), ...mushroom(8, 26, 0.72, 0.2), ...mushroom(-2.4, 28, 1.25, 0.02), ...mushroom(-19, 16, 0.55, -0.6),
    ],
  },
  honeyback: {
    jawAt: [0, -4],
    jaw: [sh('belly', [[-7, 1], [6, 0.6], [19, 0], [20, -2.4], [12, -5], [0, -6], [-7, -4]], { bevel: 5 }), cut('belly', [[0, -3], [12, -2.8]], 0.4, 1)],
    under: [sh('mouth', [[2, -3], [18, -3], [16, -6], [4, -6]], { tone: 1 })],
    skull: (v) => [
      sh('hide', [[-13, -3], [-13, 7], [-5, 12.6], [6, 11.6], [14, 7.4], [21, 2.6], [22, -4], [12, -5], [0, -6], [-10, -6]], { bevel: 9 }),
      sh('belly', [[-11, -5.6], [-4, -1], [8, -1], [18, -2.4], [12, -5], [0, -6.2]], { line: false, bevel: 4 }),
      sh('claw', [[15, 6.4], [20, 4.4], [25, -1], [25.6, -5.6], [22, -5], [17.4, -3.6], [15, 1]], { bevel: 5 }),
      cut('claw', [[21, 1], [22.6, 0]], 0.7),
      cut('hide', [[1, -3], [10, -2.6], [17, -3.2]]),
      cut('hide', [[0, 1.4], [6, 0.2], [11, 1.4]], 0.5, 1), cut('hide', [[-7, 9], [-9, 4]], 0.5, 1), cut('hide', [[-5, 9.6], [-7, 5]], 0.5, 1),
      ...([[12, 6.6], [14, 4], [-9, 0], [-6, -2], [-3, 10.6]] as V[]).map(([x, y]) => cut('hide', [[x - 1, y], [x, y - 0.8], [x + 1, y]], 0.4, 1)),
      ...eye(5.6, 5.4, 3.7, 'bar', 0.55),
      ...(v === 'front' ? [cut('bar', [[11.4, 9.4], [14.4, 7.6]], 1.2)] : []),
    ],
  },
  boss: {
    jawAt: [-2, -4],
    under: [sh('mouth', [[2, -1], [31, -1], [29, -9], [6, -10]], { tone: 1 }), sh('mouth', [[8, -6], [18, -4.6], [27, -7], [20, -9], [9, -9]], { tone: 3 })],
    jaw: [
      ...fangs([14, 1], [32, 1.4], 6, 4.6, 1),
      sh('hide', [[-10, 3], [2, 1.4], [16, 0.4], [33, 1], [35, -2.6], [30, -7.4], [16, -10], [0, -10.6], [-10, -6]], { bevel: 8 }),
      sh('belly', [[-9, -5.6], [4, -5], [18, -5.4], [32, -4.6], [29, -7.6], [16, -10.2], [0, -10.8]], { line: false, bevel: 4 }),
      ...[4, 10, 16, 22].map((x) => cut('belly', [[x, -5.6], [x - 1.4, -9.8]], 0.4, 1)),
      cut('hide', [[2, -1.6], [14, -2.6], [28, -2]], 0.5, 1),
    ],
    skull: (v) => [
      ...(v === 'front' ? [sh('bar', [[17, 17], [22, 18.4], [25, 13.6], [19, 12.6]], { bevel: 3 })] : []),
      ...fangs([11, -4], [34.6, -3], 8, 6, -1),
      sh('hide', [[-20, -2], [-22, 10], [-16, 20], [-5, 23], [6, 22], [15, 17.4], [24, 13.6], [33, 11.4], [38, 5.6], [37, -1], [32, -4], [20, -4.6], [8, -6.4], [-6, -9], [-16, -8]], { bevel: 14 }),
      sh('hide', [[-15, 8], [-9, 14], [-2, 8], [-4, -3], [-12, -4]], { line: false, bevel: 8 }), // jaw muscle
      cut('hide', [[-3, 10], [0, 3], [-3, -5]], 0.6), cut('hide', [[-14, 12], [-16, 4], [-12, -4]], 0.55, 1),
      cut('hide', [[8, -4.4], [20, -2.6], [35.6, -1.6]], 0.7),
      // folds on the snout and around the eye
      cut('hide', [[20, 13], [22, 8], [20, 4]], 0.5, 1), cut('hide', [[24, 12], [26, 8], [24.6, 4]], 0.5, 1), cut('hide', [[28, 11], [29.6, 7.6]], 0.5, 1),
      cut('hide', [[4, 4], [10, 2.4], [16, 4]], 0.55, 1), cut('hide', [[6, 1.4], [11, 0.2]], 0.5, 1), cut('hide', [[16, 1], [22, 0.6], [27, 2]], 0.5, 3),
      ...([[-12, 17], [-8, 19], [-3, 17.6], [2, 18.6], [-15, 14], [30, 3], [33, 4.4], [18, 8], [-7, 15]] as V[]).map(([x, y]) => cut('hide', [[x - 1.1, y + 0.3], [x, y - 0.6], [x + 1.1, y + 0.3]], 0.4, 1)),
      sh('dark', [[32.6, 8.4], [35.4, 7.6], [34.6, 5.8], [32.8, 6.6]], { tone: 0 }),
      cut('bar', [[-2, 17.4], [5, 18], [12, 15.4], [16.4, 11]], 0.1),
      ...eye(9, 9, 3.7, 'dark'),
      sh('bar', [[-1, 14.6], [3, 19], [11, 18], [17.6, 12], [16, 10.6], [9, 13.4], [3, 14]], { bevel: 3 }), // brow ridge
      ...([[4, 19, 12.6, 1.6], [7.6, 19, 15.4, 4]] as number[][]).map(([a, b, c, d]) => sh('scar', [[a, b], [(a + c) / 2 + 0.6, (b + d) / 2], [c, d]], { r: [0.9, 0.35], tone: 2 })),
      sh('scar', [[25, 9.6], [30, 5]], { r: 0.45, tone: 1 }),
    ],
  },
};

// ---------- Heads seen from the front and from the back. Three layers: skull, snout and jaw sit at their own depth. ----------

const flipX = (s: Shape): Shape => ({ ...s, pts: s.pts.map(([x, y]): V => [-x, y]).reverse(), pivot: s.pivot && [-s.pivot[0], s.pivot[1]] });
const pair = (f: Shape[]): Shape[] => [...f, ...f.map(flipX)];
const sym = (mat: string, half: V[], o: Partial<Shape> = {}): Shape => sh(mat, [...half, ...[...half].reverse().filter(([x]) => x !== 0).map(([x, y]): V => [-x, y])], o);
interface HeadEnd {
  at: [skull: V, snout: V, jaw: V]; // in profile: forward, up
  skull: Shape[];
  snout: Shape[];
  jaw: Shape[];
  back: Shape[];
}
const eyeEnd = (x: number, y: number, r: number, brow: string, lid = 0) => pair(eye(-x, y, r, brow, lid)); // both look to the middle
const HEADS_END: Record<string, HeadEnd> = {
  nicker: {
    at: [[0, 8], [22, 1], [18, -4]],
    skull: [
      ...[-1.05, 1.05, -0.55, 0.55, 0].flatMap((a) => blade('plume', [Math.sin(a) * 7, 8], [Math.sin(a) * 25, 10 + Math.cos(a) * 19], 4)),
      sym('hide', [[0, 12], [8, 10], [13, 4], [13, -4], [8, -11], [0, -13]], { bevel: 8, tex: 'fur' }),
      ...pair([sh('bar', [[-13, 5], [-4, 3.4], [-3, -2], [-13, -3]], { line: false, bevel: 5 })]),
      ...eyeEnd(6.6, 1.4, 4, 'bar'),
    ],
    snout: [
      sym('hide', [[0, 8], [4.6, 6], [6.6, 0], [6, -4], [0, -5]], { bevel: 5, tex: 'fur' }),
      sym('belly', [[0, -1], [6, -1], [5.6, -4.4], [0, -5.4]], { line: false, bevel: 3 }),
      ...pair([cut('dark', [[-2.8, 2.6], [-2, 1.6]], 0.8)]),
      ...fangs([-4.6, -4], [4.6, -4], 4, 3, -1),
    ],
    jaw: [sym('belly', [[0, 2], [5, 2], [5, -2], [0, -4]], { bevel: 3 })],
    back: [
      sym('hide', [[0, 12], [8, 10], [13, 4], [13, -4], [8, -11], [0, -13]], { bevel: 9, tex: 'fur' }),
      ...[-1.05, 1.05, -0.55, 0.55, 0].flatMap((a) => blade('plume', [Math.sin(a) * 4, 2], [Math.sin(a) * 25, 8 + Math.cos(a) * 20], 4)),
      ...pair([sh('bar', [[-13, 4], [-9, 3], [-9, -2], [-13, -3]], { line: false, bevel: 5 })]),
    ],
  },
  capskull: {
    at: [[0, 6], [20, -1], [16, -6]],
    skull: [
      sym('hide', [[0, 6], [11, 6], [15, 1], [14, -8], [8, -12], [0, -13]], { bevel: 8 }),
      sym('dome', [[0, 25], [8, 23], [14.6, 16], [16, 7], [12, 2.6], [5, 4.4], [0, 4]], { bevel: 13 }),
      cut('dome', [[1, 23], [-1, 18], [2, 15], [0, 10]], 0.6), cut('dome', [[-1, 18], [-6, 16]], 0.45), cut('dome', [[9, 18], [7, 14], [10, 11]], 0.5),
      ...pair([-13.6, -8.4, -3].map((x) => sh('dome', ell(x, 3 + Math.abs(x) * 0.12, 3, 2.8, 8), { bevel: 3 }))),
      ...eyeEnd(8, -2.6, 3.7, 'dark'),
      ...mushroom(-10, 18.5, 0.85, -0.22), ...mushroom(9.5, 19.5, 0.72, 0.2), ...mushroom(-0.6, 22, 1.25, 0.02),
    ],
    snout: [
      sym('hide', [[0, 6], [6, 5], [9, 0], [8, -5], [0, -6]], { bevel: 6 }),
      sym('belly', [[0, -2.6], [8, -2], [7.4, -5], [0, -6.2]], { line: false, bevel: 3 }),
      ...pair([cut('dark', [[-3.6, 2.4], [-2.6, 1.2]], 0.85), sh('dome', [[-7.6, 4], [-7, 9], [-4.6, 5]], { bevel: 2, hard: true })]),
    ],
    jaw: [sym('belly', [[0, 2], [7, 2], [6.6, -2], [0, -4]], { bevel: 4 })],
    back: [
      sym('hide', [[0, 6], [11, 6], [15, 1], [14, -8], [8, -12], [0, -13]], { bevel: 9 }),
      sym('dome', [[0, 25], [8, 23], [15, 16], [17, 6], [13, -1], [6, -2.6], [0, -3]], { bevel: 14 }),
      cut('dome', [[-2, 22], [0, 16], [-3, 11]], 0.6), cut('dome', [[0, 16], [6, 13]], 0.45), cut('dome', [[-11, 14], [-12, 8]], 0.5, 1), cut('dome', [[8, 5], [12, 6]], 0.5, 1),
      ...pair([-14.4, -9, -3.2].map((x) => sh('dome', ell(x, -3 + Math.abs(x) * 0.22, 3.1, 2.9, 8), { bevel: 3 }))),
      ...mushroom(9, 17.5, 0.85, 0.22), ...mushroom(-10, 19, 0.72, -0.2), ...mushroom(0.6, 21, 1.25, -0.02), ...mushroom(-5, 9, 0.5, -0.1),
    ],
  },
  honeyback: {
    at: [[0, 4], [20, 0], [14, -5]],
    skull: [
      sym('hide', [[0, 9], [8, 8], [12.6, 2], [12, -6], [7, -10], [0, -11]], { bevel: 9 }),
      ...eyeEnd(7.2, 1, 3.6, 'bar', 0.55),
      ...pair([cut('hide', [[-9, -4], [-7, -6]], 0.5, 1), cut('hide', [[-4, 6.4], [-2, 5.4]], 0.5, 1)]),
    ],
    snout: [
      sym('claw', [[0, 9], [5, 7], [7.6, 0], [5, -5], [0, -8]], { bevel: 6 }),
      ...pair([cut('claw', [[-3.4, 3.4], [-2.4, 2]], 0.8)]),
      cut('claw', [[0, 7], [0, 1]], 0.4, 3),
    ],
    jaw: [sym('belly', [[0, 2], [7, 2], [6.4, -3], [0, -5]], { bevel: 4 })],
    back: [
      sym('hide', [[0, 10], [8, 9], [12.6, 2], [12, -6], [7, -10], [0, -11]], { bevel: 10 }),
      ...pair([cut('hide', [[-8, 3], [-6, -3]], 0.5, 1), cut('hide', [[-3.4, 6], [-2.6, 1]], 0.5, 1)]),
    ],
  },
  boss: {
    at: [[0, 8], [29, 2], [24, -6]],
    skull: [
      sym('hide', [[0, 15], [9, 14], [17, 8], [20, -2], [18, -13], [10, -18], [0, -19]], { bevel: 14 }),
      ...pair([
        sh('hide', [[-19, 0], [-14, 3], [-11, -6], [-13, -14], [-17, -12]], { line: false, bevel: 7 }),
        cut('hide', [[-11.6, -3], [-10.6, -10]], 0.6),
        ...([[-6, 11.6], [-12, 8.6], [-2, 9]] as V[]).map(([x, y]) => cut('hide', [[x - 1.1, y + 0.3], [x, y - 0.6], [x + 1.1, y + 0.3]], 0.4, 1)),
      ]),
      ...eyeEnd(9.4, 1.6, 3.8, 'dark'),
      ...pair([sh('bar', [[-18, 6], [-12, 10], [-5.4, 6], [-2.6, 1.4], [-6, 2.6], [-12, 5.4]], { bevel: 3 })]),
      ...([[-13, 11, -9.6, -5], [-9.6, 11, -6.6, -3]] as number[][]).map(([a, b, c, d]) => sh('scar', [[a, b], [(a + c) / 2 + 0.6, (b + d) / 2], [c, d]], { r: [0.9, 0.35], tone: 2 })), // over its right eye
    ],
    snout: [
      ...fangs([-11, -6], [11, -6], 7, 6, -1),
      sym('hide', [[0, 11], [7, 10], [12, 4], [13.6, -3], [11, -7.4], [0, -8]], { bevel: 10 }),
      ...pair([sh('dark', [[-6.4, 4.4], [-3.8, 3.4], [-4, 1.4], [-6.4, 2]], { tone: 0 }), cut('hide', [[-9, 7], [-7, 5.6]], 0.5, 1), cut('hide', [[-11, -2], [-7, -3.6]], 0.55, 1)]),
      cut('hide', [[-4, 9], [0, 7.6], [4, 9]], 0.5, 1), cut('hide', [[-3, 6], [0, 5], [3, 6]], 0.5, 1),
    ],
    jaw: [
      ...fangs([-9, 2], [9, 2], 6, 4.4, 1),
      sym('hide', [[0, 2], [11, 3], [12, -2], [7, -7], [0, -8]], { bevel: 7 }),
      sym('belly', [[0, -2], [9, -2], [6, -6.6], [0, -7.6]], { line: false, bevel: 4 }),
    ],
    back: [
      sym('hide', [[0, 15], [9, 14], [17, 8], [20, -2], [18, -13], [10, -18], [0, -19]], { bevel: 15 }),
      ...pair([
        sh('bar', [[-18, 7], [-14, 10.6], [-10, 11], [-13, 6.6]], { bevel: 3 }),
        cut('hide', [[-13, 0], [-12, -10]], 0.6),
        ...([[-4, 9], [-9, 7], [-3, 3], [-7, -2], [-2, -6]] as V[]).map(([x, y]) => cut('hide', [[x - 1.3, y + 0.4], [x, y - 0.7], [x + 1.3, y + 0.4]], 0.45, 1)),
      ]),
    ],
  },
};

// Outline around two circles
const pill = (a: V, ra: number, b: V, rb: number): V[] => {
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

const fernLeaf = (a: V, b: V, w: number, mat: string): Shape[] => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(dx, dy) || 1;
  const p = (u: number, k: number): V => [a[0] + dx * u - (dy / l) * w * k, a[1] + dy * u + (dx / l) * w * k - Math.max(0, u - 0.6) * l * 0.3];
  const teeth = [0.2, 0.36, 0.52, 0.68, 0.84];
  return [
    sh(mat, [p(0, 0), ...teeth.flatMap((u) => [p(u, 1.15 - u * 0.7), p(u + 0.03, 0.3)]), p(1, 0), ...[...teeth].reverse().flatMap((u) => [p(u + 0.03, -0.3), p(u, -1.15 + u * 0.7)])], { hard: true, bevel: 3 }),
    sh(mat, [p(0.05, 0), p(0.5, 0), p(0.9, 0)], { r: 0.45, tone: 0 }),
  ];
};

// Any direction: `yaw` 0 = right, 90 = to the camera. Everything is drawn as if it looks to the right. The caller flips the shapes for the left.
/** JK-25: something between the jaws. `at` = its place on the bone of the head. `draw` gets this place in the picture. */
export interface Grip {
  at: V3;
  draw: (spot: V) => Placed[];
}
function place2(d: Dino, bones: Bones3, rest: Bones3, yaw: number, t: number, jaw: number, soft: Pose = {}, grip?: Grip): Placed[] {
  const k = d.scale;
  const [sx, sy] = [soft.sx ?? 1, soft.sy ?? 1]; // stretch and squash from the feet (JK-25)
  const flatten = project({ yaw, scale: k });
  const real: typeof flatten = (p) => { const [x, y, z] = flatten(p); return [x * sx, y * sy, z]; };
  const [cos, sin] = [Math.cos((yaw * Math.PI) / 180), Math.sin((yaw * Math.PI) / 180)];
  const left = cos < -1e-6;
  const end = Math.abs(cos) < 0.5; // seen from the front or from the back
  const toCam = sin > 0;
  const P: typeof real = left && !end ? (p) => { const [x, ...o] = real(p); return [-x, ...o] as ReturnType<typeof real>; } : real;
  const [near, far] = left && !end ? ['L', 'R'] : ['R', 'L'];
  const view: View2 = sin > 0.3 ? 'front' : 'back';
  const j = (b: string, v: V3 = [0, 0, 0]): V => P(pt(bones[b], v)).slice(0, 2) as V;
  const front = end ? toCam : view === 'front';
  const items: Placed[] = [];
  const add = (z: number, shapes: Shape[], bone: Bone = ROOT) => shapes.forEach((shape, i) => items.push({ shape, bone, z: z + i * 0.0005 }));
  // Screen angle of a bone, and how far it turned from rest.
  const angle = (bs: Bones3, b: string) => {
    const [o, x] = [P(bs[b].o), P(pt(bs[b], [10, 0, 0]))];
    return Math.atan2(x[1] - o[1], x[0] - o[0]);
  };
  const turned = (b: string) => Math.atan2(Math.sin(angle(rest, b) - angle(bones, b)), Math.cos(angle(rest, b) - angle(bones, b)));
  const w = (n: number) => n * k;
  const two = d.body === 'two';
  const furry = d.id === 'nicker';

  // ----- Body: from the tail tip to the neck -----
  const SPINE: Record<string, [string, number, number][]> = {
    nicker: [['tip', 2, 2], ['tail3', 4.4, 4], ['tail2', 6.6, 6], ['tail1', 10.5, 10], ['hips', 14, 14.5], ['chest', 13, 15.5], ['neck', 9, 10], ['head', 8.5, 8]],
    capskull: [['tip', 1.6, 1.6], ['tail3', 5.2, 5], ['tail2', 9.4, 8.4], ['tail1', 14.5, 13], ['hips', 19, 18], ['chest', 18, 20.5], ['neck', 13, 13.5], ['head', 11, 10]],
    honeyback: [['tip', 3, 3], ['tail3', 7, 6], ['tail2', 11, 9.4], ['tail1', 18, 15.5], ['hips', 28, 24], ['chest', 23, 22.5], ['neck', 13, 13.5], ['head', 10, 9]],
    boss: [['tip', 1.8, 1.8], ['tail3', 6, 5.4], ['tail2', 11, 9.4], ['tail1', 17.5, 15.5], ['hips', 22, 24.5], ['chest', 21, 27], ['neck', 17, 17], ['head', 13.5, 11]],
  };
  const body = ribbon(SPINE[d.id].map(([b, up, down]) => [j(b), w(up), w(down)]));
  const outline = region(body, 0, 1, -1, 1, 26);
  const jag = furry ? { jag: 1.5, tex: 'fur' as const } : {};
  // The highest point of the back
  const top = (u: number, v = 0.86): V => {
    if (!end) return body.at(u, v);
    const [m, q] = [body.at(u, 0), body.at(u, 1)];
    return [m[0], m[1] + Math.hypot(q[0] - m[0], q[1] - m[1]) * v];
  };
  const size = (b: string) => SPINE[d.id].find((x) => x[0] === b)!;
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
    ...stripes(body, furry ? [0.16, 0.24, 0.32, 0.4, 0.48, 0.56, 0.64, 0.72, 0.8] : [0.15, 0.24, 0.33, 0.42, 0.51, 0.62, 0.74, 0.84], furry ? 0.013 : 0.02, d.id === 'honeyback' ? 0.45 : 0.1),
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
  const R: Record<string, number[]> = { nicker: [9.5, 5.6, 3, 0.8], capskull: [14, 8.6, 5, 1.12], honeyback: [15.5, 11, 7.4, 1.15], boss: [17.5, 11, 6, 1.35] };
  const fore = R[d.id].map((v) => v * 0.84);
  if (two) {
    leg(far, end ? 3.1 : 1, R[d.id]);
    leg(near, end ? 3.1 : 5, R[d.id]);
  } else {
    const [zb, zf] = !end ? [5, 5.4] : toCam ? [1.2, 3.7] : [3.1, 1.2];
    leg('B' + far, end ? zb : 1, R[d.id]);
    leg('F' + far, end ? zf : 1.4, fore, true);
    leg('B' + near, zb, R[d.id]);
    leg('F' + near, zf, fore, true);
  }

  // ----- Arms -----
  if (two)
    for (const [n, z, s] of [['arm' + far, end ? (toCam ? 5 : 0.5) : front ? 2 : 1.6, far === 'L' ? -1 : 1], ['arm' + near, end ? (toCam ? 5 : 0.5) : front ? 6 : 5.8, near === 'L' ? -1 : 1]] as [string, number, number][]) {
      const r = { nicker: 3.6, capskull: 4.6, boss: 4.3 }[d.id]!;
      const hand: V = furry ? j('egg', [1, -3, s * 6.4]) : j(n, [13, 3, s]);
      const rib = ribbon([[j(n, [-2, 1, 0]), w(r * 1.25), w(r * 1.2)], [j(n, [4, -1.4, 0]), w(r * 1.15), w(r * 1.1)], [j(n, [8.5, -2, s]), w(r), w(r)], [hand, w(r * 0.7), w(r * 0.7)]]);
      const tip = (x: number, y: number): V => [hand[0] + w(x), hand[1] + w(y)];
      add(z, [
        ...(furry ? [] : [claw(tip(1, 1.4), tip(5.4, 1.8), w(1)), claw(tip(1, -0.8), tip(5, -2), w(1))]),
        sh('hide', region(rib, 0, 1, -1, 1, 8), { bevel: w(r) }),
        cut('hide', along(rib, [[0.55, 0.7], [0.62, 0], [0.56, -0.7]]), 0.5, 1),
      ]);
      if (furry) {
        const a = j(n, [1, 0, s * 2]);
        add(z + 0.05, ([[-15, -5, 'hide'], [-14, -10, 'plume'], [-10, -15, 'plume'], [-4, -17, 'plume']] as [number, number, string][]).flatMap(([x, y, m], i) => {
          const o = end && (s > 0) !== toCam ? -1 : 1; // feathers point away from the body
          return blade(m, [a[0] + i * 2 * o, a[1] - i], [a[0] + (x + i * 2) * o, a[1] + y], 3.4);
        }));
      }
    }

  // ----- Head -----
  const head = HEADS[d.id];
  const hs = bones.head.s * k * (front ? 1 : 0.95);
  const o = j('head');
  const hb: Bone = { x: o[0], y: o[1], rot: turned('head') };
  const zHead = 7;
  if (end) {
    const h = HEADS_END[d.id];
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
  if (!end && jaw < -4) add(zHead, (head.under ?? []).map((s) => big(s, hs)), hb);
  if (!end) add(zHead + 0.1, head.jaw.map((s) => big(s, hs)), jb);
  if (!end) add(zHead + 0.2, head.skull(view).filter((s) => !(left && s.mat === 'scar')).map((s) => big(s, hs)), hb); // the scar is only on its right side

  if (grip) {
    const spot = end ? j('head', grip.at) : at(hb, [grip.at[0] * hs, grip.at[1] * hs]);
    // In front of the lower jaw and behind the upper teeth. From behind, the head hides it.
    const [z, m] = [end ? (toCam ? zHead + 0.25 : 0.5) : zHead + 0.15, left && !end ? -1 : 1];
    const held = grip.draw([spot[0] * m, spot[1]]).sort((p, q) => p.z - q.z);
    held.forEach((p, i) => items.push({ ...p, z: z + i * 0.0002, live: true }));
  }

  // ----- What makes each Dino special -----
  if (furry) {
    const tail = j('tail3');
    const tip = j('tip');
    const dir = end ? Math.atan2(tip[1] - tail[1], tip[0] - tail[0]) : body.angle(0.1) + Math.PI;
    for (const [i, a] of [-0.75, 0.75, -0.38, 0.38, 0].entries()) add((end ? (toCam ? 0.5 : 4.3) : 2.6) + i * 0.05, blade(i % 2 || i === 4 ? 'plume' : 'hide', tail, [tail[0] + Math.cos(dir + a) * (27 - Math.abs(a) * 5), tail[1] + Math.sin(dir + a) * (27 - Math.abs(a) * 5)], 4.4));
    const e = j('egg');
    if (front || !end) add(5.5, [
      sh('egg', [[-7.2, -2.4], [-5.8, 4.4], [0, 9.4], [5.8, 4.4], [7.2, -2.4], [4.4, -8], [0, -9.4], [-4.4, -8]].map(([x, y]) => [e[0] + x, e[1] + y] as V), { bevel: 8 }),
      ...([[-3, 3, 1.4], [2.4, 5, 1], [3.6, -1, 1.5], [-1, -3.6, 1.7], [-4.6, -2, 0.9], [2, -6, 1]] as number[][]).map(([x, y, r]) => sh('bar', ell(e[0] + x, e[1] + y, r, r, 7), { tone: 3 })),
    ]);
    if (!end) add(6.2, [sh('claw', [[e[0] - 4, e[1] - 2], [e[0] + 1, e[1] - 3.4]], { r: [1.2, 0.5], tone: 3 }), sh('claw', [[e[0] - 4, e[1] + 1], [e[0] + 1.6, e[1] + 0.4]], { r: [1.2, 0.5], tone: 3 })]);
  }
  if (d.id === 'honeyback') {
    const plate = (u: number, s: number, z: number, side: number) => {
      const [x, y] = top(u);
      const b: Bone = end ? { x: x + Math.sign(side) * w((toCam ? 6 : 13) * s), y, rot: Math.sign(side) * (toCam ? 0.25 : 0.5) } : { x: x + side * w(3), y: y - (side > 0 ? w(3.4) : 0), rot: -(body.angle(u) + 0.12) };
      add(z, [
        sh('plate', [[-5, -5], [-9.6, 5], [-7, 14], [-1, 23], [6, 15], [9, 5], [5, -5]], { bevel: 7 }),
        sh('plate', [[-3, 0], [-1, 9], [-1, 19]], { r: 0.6, tone: 1 }),
        sh('plate', [[-1.4, 7], [-5.6, 11]], { r: 0.5, tone: 1 }), sh('plate', [[-1, 10], [3.6, 14]], { r: 0.5, tone: 1 }), sh('plate', [[-2, 3], [4.4, 7]], { r: 0.5, tone: 1 }),
        sh('glow', [[-6.6, 5], [-5, 12], [-2, 18]], { r: 0.7, tone: 4 }),
      ].map((q) => big(q, s * k)), b);
    };
    const us: V[] = [[0.2, 0.5], [0.3, 0.68], [0.405, 0.95], [0.75, 0.82], [0.87, 0.52]];
    for (const [u, s] of us) {
      const z = toCam ? (u > 0.5 ? 3.6 : 0.9) + u * 0.1 : u > 0.5 ? 1.7 : 4.4 - u;
      plate(end ? u : u + 0.02, s, end ? z : 2.4, 1.6);
      plate(u, s, end ? z : 3.45, -0.6);
    }
    // Honeycomb: every cell is drawn
    const [cx, cy] = top(0.575, end ? 0.5 : 0.72);
    const cb: Bone = { x: cx, y: cy, rot: end ? 0 : -body.angle(0.575) };
    const zc = !end ? 3.3 : toCam ? 3.3 : 3.8;
    const dome = (x: number, y: number) => (x / 22) ** 2 + (y / 21) ** 2;
    const cells: Shape[] = [];
    for (let row = -1; row < 7; row++)
      for (let c = -4; c <= 4; c++) {
        const [x, y] = [(c + (row & 1) * 0.5) * 8, row * 6.9 - 3];
        if (dome(x, y) > 0.78 || y < -5) continue;
        const full = hash(row + 3, c + 9) > 0.25;
        cells.push(sh(full ? 'honey' : 'comb', Array.from({ length: 6 }, (_, i): V => [x + Math.sin((i * Math.PI) / 3) * 3.9, y + Math.cos((i * Math.PI) / 3) * 3.9]), { tone: full ? 2 + (hash(c + 5, row) > 0.5 ? 1 : 0) : 0, line: false }));
        if (full) cells.push(sh('honey', ell(x - 1.1, y + 1.3, 1, 0.7, 6), { tone: 4 }));
      }
    add(zc, [sh('nest', [[-23, -7], [-22, 3], [-17, 13], [-8, 20], [2, 21], [12, 18], [20, 9], [23, -2], [21, -8], [8, -10], [-8, -10]], { tone: 0 }), ...cells].map((q) => big(q, k)), cb);
    add(zc + 0.15, ([[-15, 17, 2.6], [-8, 9, 1.9], [-1, 24, 3], [7, 12, 2.1], [14, 19, 2.5]] as number[][]).flatMap(([x, len, r]) => [
      sh('honey', [[x, -4], [x + 0.6, -5 - len * 0.5], [x, -5 - len]], { r: [r * 0.85, r * 1.25], bevel: 2.6 }),
      sh('honey', [[x - r * 0.4, -7 - len * 0.4], [x - r * 0.4, -5 - len]], { r: 0.5, tone: 4 }),
    ]).map((q) => big(q, k)), cb);
    // Tail spikes
    const [t3, tp] = [j('tail3', [-8, 0, 0]), j('tip')];
    if (end) add(toCam ? 0.7 : 4.5, [-1, 1].flatMap((q) => [claw([tp[0], tp[1]], [tp[0] + q * w(17), tp[1] + w(9)], w(2.2)), claw([t3[0], t3[1]], [t3[0] + q * w(17), t3[1] + w(4)], w(2.4))]));
    else add(3.6, [claw([t3[0], t3[1]], [t3[0] - w(5), t3[1] + w(17)], w(2.4)), claw([tp[0], tp[1]], [tp[0] - w(9), tp[1] + w(15)], w(2.2)), claw([t3[0] + w(2), t3[1]], [t3[0] + w(9), t3[1] - w(12)], w(2)), claw([tp[0], tp[1]], [tp[0] - w(13), tp[1] - w(6)], w(2))]);
    for (let i = 0; i < 4; i++) {
      const a = (t + i / 4) * 2 * Math.PI;
      const [x, y] = [cx + w(Math.cos(a) * 25), cy + w(16 + Math.sin(a * 2 + i) * 9)];
      add(Math.sin(a) > 0 ? 9 : 2, [sh('white', ell(x - 1, y + 3, 1.8, 2.4, 8), { tone: 1 }), sh('white', ell(x + 1.6, y + 3, 1.6, 2.2, 8), { tone: 2 }), sh('honey', ell(x, y, 3.4, 2.4, 8), { bevel: 2 }), sh('dark', [[x - 0.8, y + 2], [x - 0.8, y - 2]], { r: 0.6, tone: 0 }), sh('dark', [[x + 1.4, y + 1.6], [x + 1.4, y - 1.6]], { r: 0.6, tone: 0 })]);
    }
  }
  if (d.id === 'boss') {
    // The gut hangs over the legs
    const g = j('belly', [4, -2, 6]);
    const gs = bones.belly.s * k;
    if (!end || toCam) add(front ? 4.4 : 2.5, [
      sh('belly', ell(0, 0, front ? 19 : 14, 17, 12), { bevel: 15 }),
      ...[-10, -5, 0, 5, 10].map((y) => sh('belly', [[-15 + Math.abs(y) * 0.4, y - 1], [0, y - 3.4], [15 - Math.abs(y) * 0.4, y]], { r: 0.55, tone: 1 })),
      sh('belly', ell(5, -5, 1.6, 1.3, 8), { tone: 0 }), // navel
    ].map((q) => big(q, gs)), { x: g[0], y: g[1], rot: 0 });
    const pad = top(0.62, 0.7);
    if (end) add(toCam ? 3.4 : 3.5, [sh('moss', ell(pad[0], pad[1], w(17), w(9), 14), { jag: 3.4, tex: 'fur', bevel: w(5) })]);
    else add(3.5, [
      sh('moss', [...Array.from({ length: 11 }, (_, i) => body.at(0.4 + i * 0.047, 1.05)), ...Array.from({ length: 11 }, (_, i) => body.at(0.87 - i * 0.047, 0.55 + (i % 3) * 0.12))], { jag: 3.4, tex: 'fur', bevel: w(5) }),
    ]);
    const leaves: [number, number, number, number, string][] = [[0.4, -12, 17, 5, 'leaf'], [0.47, -6, 25, 6, 'moss'], [0.53, -14, 14, 5, 'leaf'], [0.58, 2, 29, 6.4, 'leaf'], [0.64, -8, 22, 5.6, 'moss'], [0.7, 7, 25, 6, 'leaf'], [0.76, -5, 18, 5, 'moss'], [0.81, 6, 17, 4.6, 'leaf']];
    leaves.forEach(([u, x, y, ww, m], i) => {
      const a = top(end ? 0.62 : u, 0.85);
      const fan = (i - 3.5) * 5; // from the front and the back they stand side by side
      if (end) fernLeaf([a[0] + w(fan * 0.6), a[1]], [a[0] + w(fan * 1.5), a[1] + w(y * (1.1 - Math.abs(fan) * 0.02))], w(ww), m).forEach((s) => add(toCam ? 3.3 : 3.6, [s]));
      else add(i % 2 ? 3.6 : 2.7, fernLeaf(a, [a[0] + w(x + (soft['fern.x'] ?? 0) * Math.sign(cos)), a[1] + w(y + (soft['fern.y'] ?? 0))], w(ww), m));
    });
    if (!end) for (const [u0, u1, sag] of [[0.46, 0.62, 0.15], [0.62, 0.8, -0.05]]) {
      const vine = along(body, [[u0, 0.75], [u0 + (u1 - u0) * 0.3, sag + 0.1], [u0 + (u1 - u0) * 0.6, sag], [u1, 0.7]]);
      add(3.65, [sh('leaf', vine, { r: w(0.9), tone: 1 }), ...[0.3, 0.45, 0.6, 0.75].flatMap((q) => {
        const p = body.at(u0 + (u1 - u0) * q, sag + 0.12);
        return blade('leaf', p, [p[0] + w(q > 0.5 ? 3 : -3), p[1] - w(7)], w(2.2), 0);
      })]);
    }
  }
  return items;
}

// ---------- The same interface as the 3D version ----------

// The tail attack turns the Dino. A flat drawing can only switch between its two views and their mirror images.
function pose2(d: Dino, name: DinoAnim, t: number, yaw: number, turned = false): { items: Placed[]; flip: boolean } {
  const s = setup(d, name, t, yaw);
  return drawn(d, s.bones, s.pose, t, s.cam.yaw, turned);
}
/** One free pose (JK-25). `yaw` includes the turn of the pose. */
export const posed = (d: Dino, pose: Pose, t: number, yaw: number, grip?: Grip): Placed[] => drawn(d, solve3(d.skeleton, pose), pose, t, yaw, true, grip).items;
function drawn(d: Dino, bones: Bones3, pose: Pose, t: number, camYaw: number, turned: boolean, grip?: Grip): { items: Placed[]; flip: boolean } {
  const a = (((camYaw % 360) + 360) % 360) * (Math.PI / 180);
  const place = (y: number) => place2(d, bones, solve3(d.skeleton, {}), y, t, pose['jaw.p'] ?? 0, pose, grip);
  if (turned) {
    // Every direction is a new drawing. The shapes of the left directions are turned around before the light is added.
    const c = Math.cos(a);
    const items = place(camYaw);
    return { items: c > -0.5 ? items : items.map(({ shape, bone, z, live }) => live ? { shape, bone, z } : ({ z, bone: ROOT, shape: flipX({ ...shape, pts: shape.pts.map((p) => at(bone, p)), pivot: shape.pivot && at(bone, shape.pivot) }) })), flip: false };
  }
  return { items: place(YAW[Math.sin(a) >= 0 ? 'front' : 'back']), flip: Math.cos(a) < -1e-6 };
}
export function dinoFrame2(d: Dino, turned = false): Frame {
  return frameOf((['idle', 'walk', 'attack'] as DinoAnim[]).flatMap((name) => {
    const n = steps(anim3(d, name));
    return Array.from({ length: n }, (_, i) => (turned ? [0, 45, 90, 135, 180, 225, 270, 315] : [45, 315]).map((yaw) => () => pose2(d, name, i / n, yaw, turned).items)).flat();
  }));
}
/** The smallest frame that holds all these pictures. Whole pixels at 96 px, and the same on both sides. */
export function frameOf(pictures: (() => Placed[])[]): Frame {
  const e = [0, 0, 0, 0];
  for (const items of pictures)
    for (const { shape, bone } of items()) {
      const m = (shape.r ? Math.max(...[shape.r].flat()) : 0) + (shape.jag ?? 0) + 2;
      for (const p of shape.pts) {
        const [x, y] = at(bone, p);
        e[0] = Math.max(e[0], Math.abs(x) + m);
        e[1] = Math.min(e[1], y - m);
        e[3] = Math.max(e[3], y + m);
      }
    }
  const up = (v: number) => Math.ceil((v + 4) / 12.5) * 12.5;
  return { x0: up(e[0]), y0: up(-e[1]), w: up(e[0]) * 2, h: up(-e[1]) + up(e[3]) };
}
export function drawDino2(d: Dino, fr: Frame, name: DinoAnim, t: number, yaw: number, res: number, turned = false): Raster {
  const { items, flip } = pose2(d, name, t, yaw, turned);
  const r = raster(items, d.ramps, res, fr);
  if (flip)
    for (let y = 0; y < r.h; y++) {
      const [row, hs] = [new Uint32Array(r.color.buffer, y * r.w * 4, r.w), r.height.subarray(y * r.w, (y + 1) * r.w)];
      row.reverse();
      hs.reverse();
    }
  return r;
}
