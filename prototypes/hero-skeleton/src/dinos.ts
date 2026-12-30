// PROTOTYPE - throwaway (JK-21). The three Dinos and the Boss Dino as data on two skeletons.
import type { Ramp, V } from './rig.ts';
import type { Pose, BoneDef, Card, Part3, Sheet, Skeleton, Tube, TubePt, V3 } from './dinorig.ts';

export type Look = 'chibi' | 'natural';
export type Body = 'two' | 'four' | 'hero';
export type Attack = 'bite' | 'ram' | 'tail' | 'one' | 'two' | 'bow';
export interface Dino {
  id: string;
  name: string;
  body: Body;
  attack: Attack;
  rest?: Pose; // stands in every pose, unless the pose sets the same value
  scale: number;
  tempo: number; // larger = slower
  skeleton: Skeleton;
  parts: Part3[];
  bees?: number;
  ramps: Record<string, Ramp>;
  zone?: [dist: number, rx: number, rz: number]; // ground area of the big attack, in units
}

const BASE: Record<string, Ramp> = {
  claw: ['#2a2018', '#7a6a54', '#b8a684', '#e4d6b0', '#fff6dc'],
  eye: ['#5a3208', '#d89018', '#ffc83c', '#ffe27a', '#fff6c8'],
  dark: ['#0e0a0c', '#1a1216', '#2a1a1c', '#3a2428', '#4a3034'],
  white: ['#8a8078', '#d8d0c8', '#ffffff', '#ffffff', '#ffffff'],
  mouth: ['#2a0c10', '#5a1820', '#9a3038', '#c85058', '#e07878'],
  leaf: ['#12301c', '#1f5230', '#2f7a42', '#4c9c56', '#78bf6c'],
  moss: ['#1a2c12', '#34521e', '#51762a', '#76983c', '#a2bc58'],
};

// ---------- Small builders ----------

const tube = (mat: string, pts: TubePt[], o: Partial<Tube> = {}): Tube => ({ t: 'tube', mat, pts, ...o });
const sheet = (mat: string, bone: string, pts: V3[], o: Partial<Sheet> = {}): Sheet => ({ t: 'sheet', mat, bone, pts, ...o });
const card = (mat: string, bone: string, at: V3, pts: V[], o: Partial<Card> = {}): Card => ({ t: 'card', mat, bone, at, pts, ...o });
const both = <T>(f: (z: 1 | -1) => T[]): T[] => [...f(-1), ...f(1)];
const ring = (rx: number, ry: number, cx = 0, cy = 0, n = 10): V[] => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((i / n) * 2 * Math.PI), cy + ry * Math.sin((i / n) * 2 * Math.PI)]);

// Eye with an angry brow, on the side of the head: the same style as the Heroes.
const eyes = (at: V3, r: number, brow: string): Part3[] =>
  both((z) => {
    const on = (p: V[], out = 0): V3[] => p.map(([x, y]) => [at[0] + x, at[1] + y, z * (at[2] + out - x * 0.75)]);
    const n: V3 = [0.75, 0.15, z];
    return [
      sheet('eye', 'head', on(ring(r, r * 0.85)), { n, bias: 4, tone: 2 }),
      sheet('dark', 'head', on(ring(r * 0.36, r * 0.75, r * 0.3)), { n, bias: 5, tone: 0 }),
      sheet('white', 'head', on(ring(r * 0.2, r * 0.2, r * 0.05, r * 0.35, 6)), { n, bias: 6, tone: 2 }),
      sheet(brow, 'head', on([[-r * 1.4, r * 1.35], [r * 1.3, r * 0.5], [r * 1.5, r * 0.05], [-r * 1.2, r * 0.6]]), { n, bias: 7, tone: 0, hard: true }),
    ];
  });

// Teeth along both sides of a jaw. dir -1 = down from the upper jaw, 1 = up from the lower jaw.
const teeth = (bone: string, from: V3, to: V3, n: number, len: number, dir: number): Part3[] =>
  both((z) =>
    Array.from({ length: n }, (_, i) => {
      const u = i / Math.max(1, n - 1);
      const [x, y, s] = [0, 1, 2].map((a) => from[a] + (to[a] - from[a]) * u);
      return tube('claw', [[bone, x, y, z * s, len * 0.3], [bone, x + 0.4, y + dir * len * (i % 2 ? 0.75 : 1), z * s * 0.96, 0.25]]);
    }),
  );

const leg = (n: string, r: [number, number, number, number], mat: string, o: { toes?: number; toeR?: number; belly?: string; tex?: Tube['tex']; stripe?: Tube['stripe'] } = {}): Part3[] => {
  const { toes = 10, toeR = 2.6, ...t } = o;
  return [
    tube(mat, [[n + '.hip', 0, 0, 0, r[0]], [n + '.knee', 0, 0, 0, r[1]], [n + '.ankle', 0, 0, 0, r[2]], [n + '.foot', 1, r[3], 0, r[3]]], t),
    ...[-1, 0, 1].flatMap((s) => {
      const l = toes * (s ? 0.85 : 1);
      return [
        tube(mat, [[n + '.foot', 1, toeR + 0.4, 0, toeR * 1.1], [n + '.foot', l, toeR * 0.9, s * l * 0.5, toeR * 0.9]]),
        tube('claw', [[n + '.foot', l + toeR * 0.5, toeR * 0.8, s * l * 0.52, toeR * 0.6], [n + '.foot', l + toeR * 2.3, 0.6, s * l * 0.62, 0.3]]),
      ];
    }),
  ];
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
// Chibi: large head, short tail. Natural: the opposite.
const PROP: Record<Look, { head: number; tail: number; neck: number }> = { chibi: { head: 1, tail: 1, neck: 1 }, natural: { head: 0.72, tail: 1.45, neck: 1.15 } };

function twoLegs(o: TwoLegs, look: Look, extra: Record<string, BoneDef> = {}): Skeleton {
  const p = PROP[look];
  const l = (z: number) => ({ bone: 'hips', hip: [0, -2, z * o.width] as V3, foot: [2, z * o.width * 1.15] as V, ankle: o.ankle, l: o.l, bend: 1 as const });
  return {
    unit: o.hip / 40,
    bones: {
      hips: { at: [0, o.hip, 0] },
      chest: { parent: 'hips', at: [o.body[0], o.body[1], 0] },
      neck: { parent: 'chest', at: [o.neck[0], o.neck[1], 0] },
      head: { parent: 'neck', at: [o.head[0] * p.neck, o.head[1] * p.neck, 0], s: o.headSize * p.head },
      jaw: { parent: 'head', at: [0, -5, 0] },
      tail1: { parent: 'hips', at: [-o.width, 1, 0], pitch: -o.tailUp },
      tail2: { parent: 'tail1', at: [-o.tail[0] * p.tail, 0, 0], pitch: -o.tailUp * 0.6 },
      tail3: { parent: 'tail2', at: [-o.tail[1] * p.tail, 0, 0], pitch: o.tailUp * 0.4 },
      tip: { parent: 'tail3', at: [-o.tail[2] * p.tail, 0, 0] },
      armL: { parent: 'chest', at: [o.arm[0], o.arm[1], -o.arm[2]], pitch: -50 },
      armR: { parent: 'chest', at: [o.arm[0], o.arm[1], o.arm[2]], pitch: -50 },
      ...extra,
    },
    legs: { L: l(-1), R: l(1) },
  };
}

function fourLegs(look: Look, extra: Record<string, BoneDef> = {}): Skeleton {
  const p = PROP[look];
  return {
    unit: 1.1,
    bones: {
      hips: { at: [-28, 52, 0] },
      chest: { parent: 'hips', at: [52, -9, 0] },
      neck: { parent: 'chest', at: [16, -3, 0] },
      head: { parent: 'neck', at: [20 * p.neck, 5, 0], s: 1.3 * p.head },
      jaw: { parent: 'head', at: [0, -5, 0] },
      tail1: { parent: 'hips', at: [-20, -3, 0], pitch: 3 },
      tail2: { parent: 'tail1', at: [-22 * p.tail, 0, 0], pitch: -10 },
      tail3: { parent: 'tail2', at: [-20 * p.tail, 0, 0], pitch: -14 },
      tip: { parent: 'tail3', at: [-16 * p.tail, 0, 0] },
      ...extra,
    },
    legs: {
      BL: { bone: 'hips', hip: [0, -8, -16], foot: [-2, 0].map((v, i) => (i ? -19 : -28 + v)) as V, ankle: [-3, 8], l: [19, 17], bend: 1 },
      BR: { bone: 'hips', hip: [0, -8, 16], foot: [-30, 19], ankle: [-3, 8], l: [19, 17], bend: 1 },
      FL: { bone: 'chest', hip: [2, -8, -14], foot: [26, -17], ankle: [-2, 7], l: [15, 14], bend: -1 },
      FR: { bone: 'chest', hip: [2, -8, 14], foot: [26, 17], ankle: [-2, 7], l: [15, 14], bend: -1 },
    },
  };
}

// ---------- Nest-Nicker: small feathered raptor that holds a stolen egg ----------

const feather = (mat: string, bone: string, from: V3, to: V3, wide: V3, o: Partial<Sheet> = {}): Sheet => {
  const at = (u: number, k: number): V3 => [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * u + wide[i] * k) as V3;
  return sheet(mat, bone, [at(0, -0.3), at(0.55, -1), at(1, 0), at(0.55, 1), at(0, 0.3)], o);
};

const nicker = (look: Look): Dino => ({
  id: 'nicker',
  name: 'Nest-Nicker',
  body: 'two',
  attack: 'bite',
  scale: 1,
  tempo: 0.8,
  zone: [42, 24, 24],
  skeleton: twoLegs({ hip: 33, body: [14, 6], neck: [5, 6], head: [6, 14], headSize: 1.05, tail: [13, 13, 12], tailUp: 14, width: 7, l: [14, 14], ankle: [-6, 11], arm: [6, -4, 8] }, look, {
    egg: { parent: 'chest', at: [20, -8, 0], pitch: -12 },
  }),
  ramps: {
    ...BASE,
    hide: ['#3a1408', '#8f3a14', '#cc5e1e', '#ee8a34', '#ffb860'],
    belly: ['#6a4a2c', '#c49a64', '#ecca94', '#fbe6bc', '#fff6de'],
    bar: ['#1c0c0a', '#4a1c10', '#6e2c18', '#8c3e20', '#a8522c'],
    plume: ['#0c2a38', '#125468', '#1a8494', '#38b4b4', '#84e0d0'],
    skin: ['#3a2412', '#8a6430', '#bc9048', '#dcb468', '#f2d692'],
    egg: ['#5c5340', '#b8ab8c', '#e6dcc0', '#f8f2de', '#ffffff'],
  },
  parts: [
    tube('hide', [['tip', 4, 0, 0, 2.5], ['tail3', 0, 0, 0, 4], ['tail2', 0, 0, 0, 6.5], ['tail1', 0, 0, 0, 10.5], ['hips', 1, 0, 0, 13], ['chest', 0, -1, 0, 12.5], ['neck', 0, 0, 0, 8.5], ['neck', 4, 8, 0, 7], ['head', -2, 2, 0, 8]], { belly: 'belly', tex: 'feather', stripe: { mat: 'bar', every: 13, width: 4.5 } }),
    // Tail fan and wings
    ...[-1, -0.5, 0, 0.5, 1].map((s) => feather(s % 1 ? 'hide' : 'plume', 'tail3', [-8, 0, 0], [-31 + Math.abs(s) * 5, 3, s * 17], [1, 0.5, 4.2])),
    ...both((z) => [
      tube('hide', [[z < 0 ? 'armL' : 'armR', 0, 0, 0, 4.6], [z < 0 ? 'armL' : 'armR', 8, -2, z, 3.4], ['egg', -2, -3, z * 6.5, 2.3]], { tex: 'feather' }),
      tube('claw', [['egg', -1, -3, z * 6.6, 1.5], ['egg', 4, -1, z * 6, 0.8]]),
      feather('plume', z < 0 ? 'armL' : 'armR', [2, 0, z * 3], [-10, -13, z * 8], [4, -2.5, 0]),
      feather('plume', z < 0 ? 'armL' : 'armR', [6, -1, z * 3], [-3, -16, z * 8], [4, -1.5, 0]),
      feather('hide', z < 0 ? 'armL' : 'armR', [0, 1, z * 4], [-14, -6, z * 9], [3, -3.5, 0]),
    ]),
    tube('egg', [['egg', 0, -2.5, 0, 7.6], ['egg', 0, 3.5, 0, 5.6]], { tex: 'spots', spot: 'bar' }),
    ...leg('L', [8.5, 6, 2.8, 2.4], 'hide', { toes: 8, toeR: 2, tex: 'feather' }),
    ...leg('R', [8.5, 6, 2.8, 2.4], 'hide', { toes: 8, toeR: 2, tex: 'feather' }),
    // Head
    tube('hide', [['head', -4, 5, 0, 10.5], ['head', 4, 4.5, 0, 9.5], ['head', 14, 0.5, 0, 5.8], ['head', 23, -1.5, 0, 3.6]], { belly: 'belly' }),
    tube('belly', [['jaw', 0, 0, 0, 5], ['jaw', 10, 0.5, 0, 3.6], ['jaw', 19, 1.6, 0, 2.2]]),
    ...teeth('head', [12, -4.6, 4], [23, -4.4, 1.8], 4, 3.4, -1),
    ...both((z) => [sheet('dark', 'head', [[24, 0.6, z * 2.6], [25.6, 0.6, z * 2], [24.6, -0.8, z * 2.6]], { n: [0.3, 0.2, z], bias: 3, tone: 0, hard: true })]),
    ...eyes([7.5, 6.6, 8.6], 4.6, 'bar'),
    ...[[-7, 30, 0], [-15, 25, 5], [-15, 25, -5], [-19, 17, 0]].map(([x, y, z]) => feather('plume', 'head', [-3, 11, z * 0.3], [x, y, z], [2.6, 1.8, 0.5])),
  ],
});

// ---------- Capskull: thick skull with mushrooms ----------

const mushroom = (bone: string, at: V3, s: number, lean = 0): Part3[] => [
  card('stem', bone, at, [[-1.8, -2], [-1.4 + lean, 6], [1.4 + lean, 6], [1.8, -2]].map(([x, y]) => [x * s, y * s] as V), { bias: 5 }),
  card('cap', bone, at, [[-7, 4.6], [-6, 9], [0, 12.4], [6, 9], [7, 4.6], [0, 3.4]].map(([x, y]) => [(x + lean) * s, y * s] as V), { bias: 7 }),
  ...([[-3, 7.4, 1.3], [1.6, 9.4, 1.5], [3.8, 6.2, 1]] as V3[]).map(([x, y, r]) => card('white', bone, at, ring(r * s, r * s * 0.8, (x + lean) * s, y * s, 6), { bias: 8, tone: 2 })),
];

const capskull = (look: Look): Dino => ({
  id: 'capskull',
  name: 'Capskull',
  body: 'two',
  attack: 'ram',
  scale: 1.05,
  tempo: 1,
  zone: [75, 65, 24],
  skeleton: twoLegs({ hip: 40, body: [17, 9], neck: [6, 7], head: [7, 12], headSize: 1.15, tail: [18, 16, 14], tailUp: 5, width: 11, l: [18, 17], ankle: [-6, 12], arm: [8, -7, 11] }, look),
  ramps: {
    ...BASE,
    hide: ['#141c34', '#2c4066', '#466594', '#6a8fba', '#98bcd8'],
    belly: ['#4a4438', '#a0967c', '#d0c4a2', '#ece2c4', '#fbf6e2'],
    bar: ['#0e1428', '#1c2a4a', '#2a3e66', '#3a527e', '#4c6892'],
    dome: ['#3c2414', '#8a5c34', '#c08c52', '#e2b67a', '#f8dcac'],
    stem: ['#6a5a44', '#c8b896', '#ecdfc0', '#fbf4de', '#ffffff'],
    cap: ['#3c0a10', '#8c1a1e', '#cc3428', '#ee5c3c', '#ff9468'],
  },
  parts: [
    tube('hide', [['tip', 0, 0, 0, 2.2], ['tail3', 0, 0, 0, 5], ['tail2', 0, 0, 0, 8.5], ['tail1', 0, 0, 0, 13.5], ['hips', 2, 0, 0, 17], ['chest', 0, -2, 0, 16.5], ['neck', 0, 0, 0, 11.5], ['head', -4, 0, 0, 9]], { belly: 'belly', tex: 'scales', stripe: { mat: 'bar', every: 17, width: 6, low: 0.35 } }),
    ...both((z) => {
      const a = z < 0 ? 'armL' : 'armR';
      return [tube('hide', [[a, 0, 0, 0, 5], [a, 9, -2, 0, 3.8], [a, 14, 4, 0, 2.8]]), tube('claw', [[a, 15, 5, 0, 1.6], [a, 18, 7.5, 0, 0.4]])];
    }),
    ...leg('L', [12, 8.5, 4.6, 3.8], 'hide', { toes: 11, toeR: 3, tex: 'scales' }),
    ...leg('R', [12, 8.5, 4.6, 3.8], 'hide', { toes: 11, toeR: 3, tex: 'scales' }),
    tube('hide', [['head', -5, 3, 0, 11], ['head', 4, 1, 0, 10], ['head', 14, -2.5, 0, 6.8], ['head', 20, -4, 0, 5]], { belly: 'belly', tex: 'scales' }),
    tube('belly', [['jaw', 0, -1.5, 0, 6], ['jaw', 10, -2, 0, 4.6], ['jaw', 18, -1.4, 0, 3.2]]),
    // The dome, with a crown of bone knobs
    tube('dome', [['head', -5, 9.5, 0, 12], ['head', 4, 10, 0, 11.5]], { tex: 'scales' }),
    ...both((z) => [[-16, 6, 5], [-12, 5.5, 10], [-4, 4.5, 12.4], [4, 5, 12]].map(([x, y, s]) => tube('dome', [['head', x, y, z * s, 2.9], ['head', x * 1.12, y - 0.5, z * s * 1.12, 1.5]]))),
    ...both((z) => [tube('dome', [['head', 19, 0, z * 3, 1.8], ['head', 20.5, 2.6, z * 3.6, 0.7]]), sheet('dark', 'head', [[23, -2, z * 3], [24.6, -2, z * 2.2], [23.4, -3.6, z * 3]], { n: [0.4, 0.2, z], bias: 3, tone: 0, hard: true })]),
    ...eyes([9.5, 2.2, 8.8], 4, 'dark'),
    ...mushroom('head', [-3, 20, 0], 1.1),
    ...mushroom('head', [-13, 16, -5], 0.8, -1.5),
    ...mushroom('head', [7, 18, 6], 0.62, 1),
    ...mushroom('head', [-11, 15, 7], 0.6, -1),
  ],
});

// ---------- Honeyback: plated Dino with a bee nest on its back ----------

const plate = (bone: string, x: number, y: number, z: number, s: number): Part3[] => {
  const p = ([a, b]: V, k = 1): V3 => [x + a * s * k, y + b * s * k, z + Math.sign(z) * (b * s * k * 0.3 - a * s * k * 0.4)];
  const shape: V[] = [[-4, -4], [-9, 6], [-5, 15], [0, 21], [6, 13], [8, 5], [4, -4]];
  return [
    sheet('plate', bone, shape.map((v) => p(v))),
    ...[1, -1].map((side) => sheet('glow', bone, ([[-2, 0], [-4, 6], [0, 14], [3, 6], [2, 0]] as V[]).map((v) => p(v)), { bias: 1.2, line: false, n: [0.4 * side, 0, side] })),
  ];
};

const honeyback = (look: Look): Dino => ({
  id: 'honeyback',
  name: 'Honeyback',
  body: 'four',
  attack: 'tail',
  scale: 1.25,
  tempo: 1.35,
  bees: 4,
  zone: [30, 85, 85],
  skeleton: fourLegs(look, { nest: { parent: 'hips', at: [22, 17, 0] } }),
  ramps: {
    ...BASE,
    hide: ['#16240f', '#38541f', '#58792e', '#80a044', '#aec86c'],
    belly: ['#4c4228', '#a08e5a', '#ccba80', '#e8dba6', '#faf2cc'],
    bar: ['#101a0c', '#243c18', '#365622', '#4a6e2c', '#5e8638'],
    plate: ['#3c1a10', '#87401e', '#bc642c', '#dc8c44', '#f4b872'],
    glow: ['#87401e', '#a8541e', '#dc8430', '#f4ac4c', '#ffd488'],
    nest: ['#4a2a08', '#8a4c0a', '#b86c10', '#d88c1c', '#f0ac34'],
    comb: ['#2c1604', '#4a2606', '#64380a', '#7c4a0c', '#94600f'],
    honey: ['#a85c04', '#e08c0c', '#ffb41c', '#ffd458', '#fff4b8'],
  },
  parts: [
    tube('hide', [['tip', 0, 0, 0, 3.4], ['tail3', 0, 0, 0, 6.5], ['tail2', 0, 0, 0, 10], ['tail1', 0, 0, 0, 16], ['hips', 0, -2, 0, 25], ['hips', 26, -2, 0, 28], ['chest', 0, -2, 0, 22], ['neck', 0, 0, 0, 13], ['neck', 10, 1, 0, 9.5], ['head', -3, 1, 0, 8]], { belly: 'belly', tex: 'scales', stripe: { mat: 'bar', every: 20, width: 7, low: 0.45 } }),
    ...leg('BL', [15, 11, 7.5, 6.5], 'hide', { toes: 9, toeR: 3.6, tex: 'scales' }),
    ...leg('BR', [15, 11, 7.5, 6.5], 'hide', { toes: 9, toeR: 3.6, tex: 'scales' }),
    ...leg('FL', [12, 8.5, 6.5, 5.6], 'hide', { toes: 8, toeR: 3.3, tex: 'scales' }),
    ...leg('FR', [12, 8.5, 6.5, 5.6], 'hide', { toes: 8, toeR: 3.3, tex: 'scales' }),
    // Plates in two rows, with a gap for the nest
    ...both((z) => [
      ...plate('neck', 6, 9, z * 4, 0.55),
      ...plate('chest', 2, 18, z * 7, 0.9),
      ...plate('hips', -4, 21, z * 9, 1.15),
      ...plate('tail1', -6, 13, z * 6, 0.8),
      ...plate('tail2', -6, 8, z * 4, 0.55),
    ]),
    // Tail spikes
    ...both((z) => [tube('claw', [['tail3', -8, 1, z * 3, 2.6], ['tail3', -14, 9, z * 19, 0.5]]), tube('claw', [['tip', 0, 1, z * 2, 2.4], ['tip', -10, 7, z * 15, 0.5]])]),
    // Wild honeycomb that grows over the whole back, with honey that runs down both sides
    tube('nest', [['nest', -15, 0, 0, 13], ['nest', -5, 6, 0, 18], ['nest', 7, 6, 0, 17.5], ['nest', 17, 0, 0, 12]], { tex: 'comb', spot: 'comb', fill: 'honey' }),
    ...both((z) => ([[-13, 3, 66], [-4, 2.4, 46], [5, 3.4, 76], [14, 2.4, 54]] as V3[]).map(([x, r, end]) => {
      // Follows the round body from the edge of the honeycomb down to `end` degrees.
      const at = (deg: number, k: number): TubePt => ['nest', x, -19 + 29.5 * Math.cos((deg * Math.PI) / 180), z * 29.5 * Math.sin((deg * Math.PI) / 180), r * k];
      return tube('honey', [at(24, 1.2), at((24 + end) / 2, 0.8), at(end, 1.2)]);
    })),
    // Head: small beak, sleepy
    tube('hide', [['head', -3, 3, 0, 9.5], ['head', 6, 1.5, 0, 8.4], ['head', 16, -2.5, 0, 5.8]], { belly: 'belly', tex: 'scales' }),
    tube('claw', [['head', 18, -2.6, 0, 5], ['head', 23, -4.6, 0, 3.2]]),
    tube('belly', [['jaw', 0, 0, 0, 5.4], ['jaw', 9, -0.6, 0, 4.4], ['jaw', 18, -0.6, 0, 2.8]]),
    ...eyes([6, 4.6, 8.2], 3.4, 'bar'),
  ],
});

// ---------- Old Grumblegut: huge, old, overgrown ----------

const fern = (bone: string, at: V3, to: V3, s: number, mat = 'leaf'): Part3[] => {
  const dir = to.map((v, i) => v - at[i]) as V3;
  const p = (u: number, side: number, drop = 0): V3 => [at[0] + dir[0] * u + side * dir[2] * 0.35 * s + side * 3 * s, at[1] + dir[1] * u - drop, at[2] + dir[2] * u - side * dir[0] * 0.35 * s];
  return [sheet(mat, bone, [p(0, 0), p(0.25, 0.7), p(0.35, 0.35), p(0.5, 0.75), p(0.6, 0.3), p(0.75, 0.55), p(1, 0, 3), p(0.75, -0.55), p(0.6, -0.3), p(0.5, -0.75), p(0.35, -0.35), p(0.25, -0.7)], { hard: true, bias: 1 })];
};

const grumblegut = (look: Look, scale: number): Dino => ({
  id: 'boss',
  name: 'Old Grumblegut',
  body: 'two',
  attack: 'bite',
  scale,
  tempo: 1.7,
  zone: [58, 34, 34],
  skeleton: twoLegs({ hip: 46, body: [21, 7], neck: [10, 9], head: [11, 9], headSize: 1.2, tail: [22, 20, 17], tailUp: 4, width: 15, l: [21, 19], ankle: [-6, 12], arm: [11, -9, 13] }, look, {
    belly: { parent: 'hips', at: [13, -5, 0] },
  }),
  ramps: {
    ...BASE,
    hide: ['#1c0e10', '#46242a', '#6c3a3c', '#925852', '#ba8270'],
    belly: ['#4a3620', '#98764a', '#c49e68', '#e2c48e', '#f6e2b8'],
    bar: ['#120a0c', '#2e161c', '#462428', '#5c3436', '#744644'],
    scar: ['#7a3c34', '#c88878', '#e8b4a0', '#f4ccbc', '#ffe4d8'],
  },
  parts: [
    tube('hide', [['tip', 0, 0, 0, 2.4], ['tail3', 0, 0, 0, 6], ['tail2', 0, 0, 0, 10.5], ['tail1', 0, 0, 0, 17], ['hips', 2, 0, 0, 21], ['chest', 0, 0, 0, 19.5], ['neck', 0, 0, 0, 15], ['head', -5, 2, 0, 11]], { belly: 'belly', tex: 'scales', stripe: { mat: 'bar', every: 15, width: 5, low: 0.4 } }),
    tube('hide', [['belly', -4, 0, 0, 19], ['belly', 5, 0, 0, 19]], { belly: 'belly', tex: 'scales' }), // the gut, on its own bone
    ...both((z) => {
      const a = z < 0 ? 'armL' : 'armR';
      return [tube('hide', [[a, 0, 0, 0, 4.4], [a, 7, -2, z, 3], [a, 11, 2, z, 2.2]]), ...[0, 1].map((i) => tube('claw', [[a, 11.5, 2 + i, z * (1 + i * 2 - 1), 1.1], [a, 14.5, 3.4 + i, z * (i * 3 - 0.5), 0.3]]))];
    }),
    ...leg('L', [15.5, 10.5, 5.6, 4.8], 'hide', { toes: 13, toeR: 3.6, tex: 'scales' }),
    ...leg('R', [15.5, 10.5, 5.6, 4.8], 'hide', { toes: 13, toeR: 3.6, tex: 'scales' }),
    // Head: heavy skull and jaw
    tube('hide', [['head', -7, 6, 0, 12.5], ['head', 4, 6, 0, 12.5], ['head', 16, 3, 0, 9.5], ['head', 27, 1, 0, 7.6]], { tex: 'scales' }),
    tube('mouth', [['head', 2, -2.5, 0, 7], ['head', 25, -2.5, 0, 4]]),
    tube('hide', [['jaw', -3, -1, 0, 8.4], ['jaw', 9, -2.5, 0, 7.4], ['jaw', 24, -2, 0, 5.4]], { belly: 'belly', tex: 'scales' }),
    tube('mouth', [['jaw', 6, 2, 0, 4.6], ['jaw', 21, 1.4, 0, 3.4]]),
    ...teeth('head', [10, -3.5, 8], [31, -4, 3.6], 7, 5, -1),
    ...teeth('jaw', [9, 2, 6], [26, 2, 3.4], 5, 4, 1),
    ...both((z) => [
      sheet('dark', 'head', [[31, 5.4, z * 4.4], [33.4, 5, z * 3.2], [32, 3.4, z * 4.4]], { n: [0.4, 0.3, z], bias: 3, tone: 0, hard: true }),
      tube('bar', [['head', -1, 15, z * 7, 3], ['head', 6, 15.4, z * 7.6, 3.2], ['head', 12, 12.5, z * 7, 2]]), // brow ridge
    ]),
    ...eyes([9.5, 9.4, 10.2], 3.2, 'dark'),
    // Scar over one eye
    ...[[[2, 17], [12, 3]], [[5, 17], [13.6, 6]]].map(([a, b]) => sheet('scar', 'head', [[a[0], a[1], 10.6], [a[0] + 1.4, a[1], 10.6], [b[0] + 0.4, b[1], 11.4], [b[0] - 0.6, b[1], 11.4]], { n: [0.2, 0.2, 1], bias: 5, tone: 2, hard: true })),
    // Moss, ferns and vines
    tube('moss', [['tail1', -4, 9.5, 0, 9], ['hips', 2, 11.5, 0, 12], ['chest', 0, 10.5, 0, 11.5], ['neck', 0, 7, 0, 9.5]], { tex: 'feather' }),
    ...([[-14, 26, -17], [-4, 30, 15], [6, 31, -14], [14, 28, 13], [-18, 25, 9], [2, 36, 2]] as V3[]).flatMap((to, i) => fern('hips', [to[0] * 0.35, 18, to[2] * 0.25], [to[0] * 1.15, to[1] + 4, to[2]], 1.7, i % 2 ? 'leaf' : 'moss')),
    ...([[-10, 24, 14], [-8, 25, -13], [4, 27, 9], [6, 25, -10]] as V3[]).flatMap((to, i) => fern('chest', [to[0] * 0.3, 16, to[2] * 0.3], [to[0], to[1] + 3, to[2]], 1.5, i % 2 ? 'moss' : 'leaf')),
    ...([[-12, 17, 8], [-10, 18, -8]] as V3[]).flatMap((to) => fern('tail1', [-4, 13, to[2] * 0.2], to, 1.4)),
    ...both((z) => [
      tube('leaf', [['chest', 4, 17, z * 9, 1.3], ['hips', 16, 2, z * 22, 1.3], ['hips', 4, 11, z * 19, 1.2], ['tail1', 0, 3, z * 17, 1.1]]),
      ...[[13, -1], [6, 8], [-3, 9]].map(([x, y]) => feather('leaf', 'hips', [x, y, z * 21.5], [x - 1, y - 7, z * 22.5], [2.2, 0, 0], { bias: 3 })),
    ]),
  ],
});

export const dinos = (look: Look, boss: number): Dino[] => [nicker(look), capskull(look), honeyback(look), grumblegut(look, boss)];
