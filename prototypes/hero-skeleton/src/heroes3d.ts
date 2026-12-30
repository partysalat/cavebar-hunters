// PROTOTYPE - throwaway (JK-24). The four Heroes on one 3D skeleton, with the system of the Dinos.
// z = +1 is the right side of the Hero: the weapon stays in the right hand in every direction.
import type { Ramp, V } from './rig.ts';
import type { Part3, Pose, Sheet, Skeleton, Tube, TubePt, V3 } from './dinorig.ts';
import type { Dino } from './dinos.ts';
import { heroes, type Hold } from './heroes.ts';

const tube = (mat: string, pts: TubePt[], o: Partial<Tube> = {}): Tube => ({ t: 'tube', mat, pts, ...o });
const both = (f: (z: 1 | -1) => Part3[]): Part3[] => [...f(-1), ...f(1)];
const ball = (mat: string, bone: string, x: number, y: number, z: number, r: number, o: Partial<Tube> = {}) => tube(mat, [[bone, x, y, z, r]], o);
const oval = (rx: number, ry: number, cx = 0, cy = 0, n = 10): V[] => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((i / n) * 2 * Math.PI), cy + ry * Math.sin((i / n) * 2 * Math.PI)]);

const SKELETON: Skeleton = {
  unit: 0.8,
  bones: {
    hips: { at: [0, 31, 0] },
    chest: { parent: 'hips', at: [0, 14, 0] },
    head: { parent: 'chest', at: [2, 17, 0], s: 0.92, pitch: 13 }, // looks up a little, because the art looks down
    cape: { parent: 'chest', at: [-9, 14, 0] },
  },
  legs: Object.fromEntries(
    ([['L', -1], ['R', 1]] as const).map(([n, z]) => [n, { bone: 'hips', hip: [0, -3, z * 9] as V3, foot: [-1, z * 12] as V, ankle: [-1, 8] as V, l: [12, 11.5] as V, bend: 1 as const }]),
  ),
  arms: { M: { bone: 'chest', shoulder: [0, 10, 21], side: 1, l: [15, 15] }, O: { bone: 'chest', shoulder: [0, 10, -21], side: -1, l: [15, 15] } }, // main hand and off hand
};

// ---------- Shared body ----------

const ring = (mat: string, bone: string, y: number, rx: number, rz: number, r: number, o: Partial<Tube> = {}, from = 0, to = 360, lift = 0): Tube =>
  tube(mat, Array.from({ length: 13 }, (_, i): TubePt => {
    const a = ((from + ((to - from) * i) / 12) * Math.PI) / 180;
    return [bone, Math.cos(a) * rx, y + Math.abs(Math.sin(a)) * lift, Math.sin(a) * rz, r];
  }), o);

const body = (chest: string): Part3[] => [
  ...both((z) => {
    const [leg, arm] = z < 0 ? ['L', 'O'] : ['R', 'M'];
    return [
      tube(chest, [['hips', 0, -1, z * 5.5, 11], ['chest', 0, -3, z * 6.5, 11.5], ['chest', -0.5, 8, z * 10, 12.5]]),
      ball(chest, 'chest', 6, 7, z * 7.4, 8.6), // chest muscle
      tube('skin', [[leg + '.hip', 0, 0, 0, 10], [leg + '.knee', 0, 0, 0, 8.4], [leg + '.ankle', 0, 0, 0, 6.8]]),
      tube('wrap', [[leg + '.ankle', 1.4, 7, 0, 8.6], [leg + '.ankle', 0.4, 0, 0, 7.8]], { stripe: { mat: 'leather', every: 4, width: 1.2, low: -1 } }),
      tube('leather', [[leg + '.foot', -2, 4.6, 0, 7], [leg + '.foot', 7, 4, z, 6.8], [leg + '.foot', 13, 3.2, z * 2, 5.8]]),
      tube('skin', [[arm + '.sh', 0, 0, 0, 9.6], [arm + '.el', 0, 0, 0, 7.6], [arm + '.c1', 0, 0, 0, 8.2], [arm + '.hand', 0, 0, 0, 5.8]]),
      tube('cuff', [[arm + '.c1', 0, 0, 0, 8.6], [arm + '.c2', 0, 0, 0, 7.8]]),
      ball('skin', arm + '.hand', 0, 0, 0, 7),
      ...[-3.6, 0, 3.6].map((y) => tube('skin', [[arm + '.hand', 3.4, y, z * 4.6, 2.5], [arm + '.hand', 5.4, y, z * -1.5, 2.4]])), // fingers around the grip
    ];
  }),
  ball('skin', 'chest', 1, 17, 0, 9), // neck
  ring('sig', 'hips', -5, 9, 12, 7.4, { tex: 'fur', jag: 3 }),
  ...Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * 2 * Math.PI;
    return tube('sig', [['hips', Math.cos(a) * 11, -7, Math.sin(a) * 14, 5.5], ['hips', Math.cos(a) * 14, -15 - (i % 2) * 3, Math.sin(a) * 17, 1.5]], { tex: 'fur', jag: 1.5 });
  }),
  ring('belt', 'hips', 2, 11.5, 15.4, 2.7),
  ball('bone', 'hips', 14.5, 2, 0, 3.6),
  ball('dark', 'hips', 17, 2, 0, 1.6),
];
const necklace: Part3[] = [
  ring('leather', 'chest', 12, 14, 14, 1, {}, -80, 80, 4),
  ...[-50, -25, 0, 25, 50].map((d, i) => {
    const [c, s] = [Math.cos((d * Math.PI) / 180), Math.sin((d * Math.PI) / 180)];
    return tube('bone', [['chest', c * 15, 12 + Math.abs(s) * 4, s * 14.5, 1.9], ['chest', c * 16.4, 5 + Math.abs(i - 2) * 2, s * 14.5, 0.4]]);
  }),
];

// ---------- Head. Drawings on the face use the same x and y as the 2D Heroes. ----------

const SKULL = { x: -1, y: 20, r: 17.4 };
const face = (mat: string, p: V[], o: Partial<Sheet> = {}): Sheet => {
  const pts = p.map(([x, y]): V3 => [SKULL.x + Math.sqrt(Math.max(20, SKULL.r ** 2 - (x - 2) ** 2 - ((y - SKULL.y) * 0.75) ** 2)) + 0.4, y, 2 - x]);
  const z = pts.reduce((s, v) => s + v[2], 0) / pts.length;
  return { t: 'sheet', mat, bone: 'head', pts, n: [1, 0.1, z / 14], bias: 2, tone: 2, ...o };
};
const skull: Part3[] = [
  tube('skin', [['head', 0, 12, 0, 14.6], ['head', SKULL.x, 21, 0, SKULL.r]]),
  ...both((z) => [ball('skin', 'head', -1, 18, z * 17.4, 4.4)]),
  tube('skin', [['head', 15.5, 21, 0, 2.2], ['head', 18.4, 15.8, 0, 3.4]]),
  ...[-1, 1].flatMap((s) => {
    const x = 2 + s * 7.6;
    return [
      face('white', oval(4.2, 2.7, x, 21), { bias: 3 }),
      face('dark', oval(1.9, 2.6, x + s * -0.9, 21.2, 8), { bias: 4, tone: 0 }),
      tube('brow', [['head', 16.6, 23.4, -s * 1.8, 2.3], ['head', 15.4, 26.2, -s * 7.5, 2.2], ['head', 11.2, 27.2, -s * 13, 1.4]]),
    ];
  }),
];
interface Beard {
  drop: number;
  wide: number;
  jag: number;
}
const beard = ({ drop, wide, jag }: Beard): Part3[] => [
  ...both((z) => [
    tube('hair', [['head', 0, 17, z * 16, 3.6], ['head', 5, 7, z * 14 * wide, 6.4], ['head', 10, 0, z * 7 * wide, 7.4 * wide]], { tex: 'hair', jag }),
    tube('hair', [['head', 19.2, 11.8, z * 1.6, 2.9], ['head', 17.6, 10, z * 8, 2.5], ['head', 13.6, 5.6, z * 13, 1.1]], { tex: 'hair' }), // moustache
  ]),
  tube('hair', [['head', 9, 4, 0, 10], ['head', 11, -drop * 0.45, 0, 9 * wide], ['head', 11, -drop, 0, 2.4]], { tex: 'hair', jag }),
  ...[['mouth', oval(5.4, 2.7, 0, 6.8), 1, 0], ['white', [[-4.6, 8], [0, 7.4], [4.6, 8], [3.6, 5.9], [0, 5.3], [-3.6, 5.9]], 2, 2]].map(([mat, p, bias, tone]): Sheet => ({
    t: 'sheet', mat: mat as string, bone: 'head', pts: (p as V[]).map(([x, y]) => [19.6 - x * x * 0.06, y, -x]), n: [1, 0, 0], bias: bias as number, tone: tone as number,
  })),
];

// Hair tufts that stand out from the head. Directions: around the head (0 = front) and up, in degrees.
const tufts = (list: [around: number, up: number, len: number][], r: number, tilt = -6): Part3[] =>
  list.map(([a, u, len]) => {
    const [ca, sa, cu, su] = [a, u].flatMap((v) => [Math.cos((v * Math.PI) / 180), Math.sin((v * Math.PI) / 180)]);
    const at = (d: number, dy = 0): TubePt => ['head', -4 + ca * cu * d, 24 + su * d + dy, sa * cu * d, 0];
    const set = (p: TubePt, rr: number): TubePt => [p[0], p[1], p[2], p[3], rr];
    return tube('hair', [set(at(12), r), set(at(18), r * 0.75), set(at(18 + len, tilt * 0.6), 0.5)], { tex: 'hair' });
  });
const crown = (len: number): [number, number, number][] => [
  ...[70, 105, 140, 180, 220, 255, 290].map((a, i): [number, number, number] => [a, -4 - (i % 2) * 14, len * 0.9]),
  ...[35, 75, 115, 155, 205, 245, 285, 325].map((a, i): [number, number, number] => [a, 30 + (i % 2) * 8, len]),
  ...[0, 60, 120, 180, 240, 300].map((a, i): [number, number, number] => [a + 10, 62 + (i % 2) * 8, len * 0.95]),
];

// ---------- Fur ----------

// Mantle over the shoulders, open at the chest. `gap` = half of the opening in degrees.
const mantle = (r: number, gap: number, jag: number): Part3[] => [
  ring('sig', 'chest', 14, 10, 22, r * 1.12, { tex: 'fur', jag }, gap, 360 - gap, 0),
  ring('sig', 'chest', 18, 7, 13, r * 0.85, { tex: 'fur', jag }, gap, 360 - gap, 0),
];
// A cloak is a row of thick strands, so it has folds and looks right from every side.
const cloak = (len: number, wide: number, jag: number, wrap: number): Part3[] =>
  Array.from({ length: 9 }, (_, i) => {
    const k = i / 4 - 1; // -1..1 across the back
    const front = wrap * Math.abs(k) ** 3;
    const end = -len + (i % 2) * 5;
    return tube('sig', [
      ['cape', -1 + front * 0.6, 0, k * 17, 6.5],
      ['cape', -5 + front * 0.9, end * 0.5, k * 21 * wide, 7.2],
      ['cape', -8 + front, end + 7, k * 25 * wide, 7],
      ['cape', -9 + front, end, k * 26 * wide, 2.5],
    ], { tex: 'fur', jag });
  });

// ---------- Weapons: grip at (0, 0), +y is up, +x is the strike direction. Nothing here knows a Hero. ----------

export interface Weapon3 {
  id: string;
  name: string;
  hold: Hold;
  parts: Part3[];
}
const H = 'M.hand';
export const WEAPONS3: Weapon3[] = [
  {
    id: 'club',
    name: 'Bone club',
    hold: 'one',
    parts: [
      tube('bone', [[H, 0, -9, 0, 2.6], [H, 0, 6, 0, 3], [H, 0, 20, 0, 5.4], [H, 0, 32, 0, 8]]),
      ...both((z) => [ball('bone', H, 0, -10, z * 2.4, 3.2)]),
      ...([[6, 34, 4], [-6, 35, -3], [1, 40, 1], [4, 28, -6], [-4, 26, 6], [7, 25, 2], [-7, 27, -3], [0, 36, 7], [2, 34, -7]] as V3[]).map(([x, y, z]) => ball('bone', H, x, y, z, 4.2)),
    ],
  },
  {
    id: 'hammer',
    name: 'Stone hammer',
    hold: 'one',
    parts: [
      tube('wood', [[H, 0, -11, 0, 2.5], [H, 0, 38, 0, 2.5]]),
      tube('stone', [[H, -10, 29, 0, 7.6], [H, 0, 29, 0, 8.6], [H, 10, 29, 0, 7.6]], { tex: 'spots' }),
      ...[-3.5, 3.5].map((x) => tube('leather', oval(9.2, 9.2, 0, 0, 9).concat([[9.2, 0]]).map(([y, z]): TubePt => [H, x, 29 + y, z, 1.2]))),
    ],
  },
  {
    id: 'staff',
    name: 'Skull staff',
    hold: 'two',
    parts: [
      tube('bone', [[H, 0, -30, 0, 2.4], [H, 0, 38, 0, 2.2]]),
      ...both((z) => [ball('bone', H, 0, -31, z * 2.2, 3.1), tube('leaf', [[H, 0, 31, z * 2, 2.6], [H, -2, 25, z * 7, 3], [H, -2, 18, z * 8, 0.8]])]),
      tube('bone', [[H, 2, 37, 0, 5.4], [H, 5, 36, 0, 4.6]]),
      ball('bone', H, 0, 45, 0, 10),
      ...both((z) => [ball('dark', H, 7.6, 44.5, z * 4, 3)]),
      ball('dark', H, 9.4, 40.5, 0, 1.3),
    ],
  },
  {
    id: 'bow',
    name: 'Wooden bow',
    hold: 'bow',
    parts: [
      tube('wood', ([[-9, 33], [-5, 31], [1, 23], [4, 11], [2, 0], [4, -11], [1, -23], [-5, -31], [-9, -33]] as V[]).map(([x, y]): TubePt => ['O.hand', x, y, 0, 2.2])),
      tube('leather', [['O.hand', 2, 5, 0, 2.9], ['O.hand', 2, -5, 0, 2.9]]),
      ...[1, -1].map((s) => tube('string', [['O.hand', -9, 33 * s, 0, 0.6], ['nock', 0, 0, 0, 0.6]])),
    ],
  },
];
export const ARROW: Part3[] = [
  tube('wood', [['nock', 0, 0, 0, 1.1], ['nock', 40, 0, 0, 1.1]]),
  tube('steel', [['nock', 39, 0, 0, 3], ['nock', 46, 0, 0, 0.4]]),
  tube('white', [['nock', 1, 0, 0, 2.6], ['nock', 8, 0, 0, 1.2]]),
];
const shield: Part3[] = [
  { t: 'sheet', mat: 'wood', bone: 'O.hand', pts: oval(18, 18, 0, 0, 14).map(([x, y]): V3 => [x, y, -8]) },
  ...[-9, -3, 3, 9].map((x) => tube('leather', [['O.hand', x, 16 - Math.abs(x) * 0.5, -8.4, 0.5], ['O.hand', x, -16 + Math.abs(x) * 0.5, -8.4, 0.5]])),
  tube('leather', [...oval(18, 18, 0, 0, 14), [18, 0] as V].map(([x, y]): TubePt => ['O.hand', x, y, -8, 2])),
  tube('bone', [['O.hand', 0, 0, -9, 5], ['O.hand', 0, 0, -11, 3.4]]),
];
const quiver: Part3[] = [
  tube('leather', [['chest', -15, -12, -5, 5.2], ['chest', -16, 15, 19, 6.6]]),
  ...([[-18, 18], [-14, 20], [-16, 24]] as V[]).map(([x, z]) => tube('white', [['chest', x, 21, z, 1.6], ['chest', x, 32, z + 5, 2.8]])),
];
const trap: Part3[] = [
  tube('stone', oval(7, 7, 0, 0, 9).concat([[7, 0]]).map(([x, y]): TubePt => ['hips', 9 + x * 0.75, -7 + y, -17 + x * 0.65, 1.5])),
  ...Array.from({ length: 8 }, (_, i) => {
    const [c, s] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
    return tube('stone', [['hips', 9 + c * 5, -7 + s * 6.6, -17 + c * 4.2, 1.2], ['hips', 9 + c * 2, -7 + s * 2.6, -17 + c * 1.6, 0.4]]);
  }),
];

// ---------- The four Heroes ----------

const p = (...pts: V[]) => pts;
const stripe = (x0: number, y0: number, x1: number, y1: number, w: number) => face('paint', p([x0 - w, y0], [x0 + w, y0], [x1 + w * 0.7, y1], [x1 - w * 0.7, y1]), { hard: true });
const LOOKS: Record<string, { weapon: string; parts: Part3[] }> = {
  borr: {
    weapon: 'club',
    parts: [
      ...body('sig'),
      ...skull,
      stripe(-6, 33, -5, 27, 1.8), stripe(0, 34, 0, 27, 1.6), stripe(9, 33, 8.4, 27, 1.8),
      ...[-1, 1].flatMap((s) => [16.5, 12.6].map((y) => face('paint', p([2 + s * 14, y + 1.8], [2 + s * 6, y + 0.4], [2 + s * 6, y - 1.6], [2 + s * 14, y - 0.6]), { hard: true }))),
      ...beard({ drop: 16, wide: 1.12, jag: 2.4 }),
      ball('hair', 'head', -5.5, 25, 0, 17.6, { tex: 'hair' }),
      ...tufts(crown(8), 6),
      ...mantle(8.6, 46, 3.4),
      ...cloak(42, 1.38, 3, 6),
    ],
  },
  ulf: {
    weapon: 'bow',
    parts: [
      ...body('skin'),
      ...necklace,
      ...skull,
      ...[-1, 1].flatMap((s) => [face('paint', p([2 + s * 14, 18.6], [2 + s * 5, 17.4], [2 + s * 8, 11], [2 + s * 13, 13])), stripe(2 + s * 8, 34, 2 + s * 8, 28, 2)]),
      ...beard({ drop: 8, wide: 0.95, jag: 0.8 }),
      ball('hair', 'head', -4.5, 24.5, 0, 18.4, { tex: 'hair' }),
      ...[-2, -1, 0, 1, 2].map((k) => tube('hair', [['head', -12, 27, k * 6, 8], ['head', -19 + Math.abs(k), 8, k * 7, 7], ['head', -20, -12, k * 5.6, 5.6], ['head', -19, -27 + Math.abs(k) * 3, k * 4.4, 1]], { tex: 'hair', jag: 0.8 })),
      ...mantle(7.6, 62, 2.8),
      ...quiver,
    ],
  },
  tikk: {
    weapon: 'hammer',
    parts: [
      ...body('skin'),
      ...necklace,
      ...skull,
      ...[-1, 1].map((s) => stripe(2 + s * 9.4, 33, 2 + s * 9.4, 13, 2)),
      ...beard({ drop: 9, wide: 1, jag: 2 }),
      ball('hair', 'head', -5.5, 25, 0, 17.8, { tex: 'hair' }),
      ...tufts([...crown(9.5), [18, 40, 6], [-18, 40, 6], [0, 34, 5]], 6.8, -9),
      ...mantle(8, 52, 3.2),
      ...cloak(50, 1.3, 3, 5),
      ...trap,
    ],
  },
  orm: {
    weapon: 'staff',
    parts: [
      ...body('skin'),
      ...skull,
      ...[-1, 1].map((s) => face('paint', oval(6.4, 5.6, 2 + s * 8, 21), { bias: 1.5 })),
      ...beard({ drop: 32, wide: 0.92, jag: 1.4 }),
      tube('bone', oval(4.8, 4.8, 0, 0, 9).concat([[4.8, 0]]).map(([x, z]): TubePt => ['head', 11 + x, -19, z, 1.9])), // bead that ties the beard
      tube('hair', [['head', -8, 25, 0, 17.2], ['head', -9, 14, 0, 14.5], ['head', -11, 4, 0, 9]], { tex: 'hair', jag: 1 }),
      ...mantle(9.4, 40, 3.2),
      ...cloak(56, 1.4, 3, 13),
    ],
  },
};

const REST: Record<Hold, Pose> = {
  one: { 'M.x': 9, 'M.y': -17, 'M.z': 8, 'M.p': -12, 'M.w': -35, 'M.q': 14, 'O.x': 5, 'O.y': -20, 'O.z': 8, 'O.w': 35 },
  two: { 'M.x': 11, 'M.y': -15, 'M.z': 8, 'M.p': -2, 'O.x': 3, 'O.y': -21, 'O.z': 7 },
  bow: { 'M.x': 3, 'M.y': -21, 'M.z': 7, 'O.x': 9, 'O.y': -17, 'O.z': 8, 'O.p': -8, 'O.w': 20 },
};

export const HERO_IDS = ['borr', 'ulf', 'tikk', 'orm'];
export function heroes3d(weapons: Record<string, string> = {}): Dino[] {
  return heroes('strong').map((h): Dino => {
    const look = LOOKS[h.id];
    const w = WEAPONS3.find((x) => x.id === weapons[h.id]) ?? WEAPONS3.find((x) => x.id === look.weapon)!;
    const ramps: Record<string, Ramp> = { ...h.ramps, brow: h.ramps.hair.map((_, i) => h.ramps.hair[Math.min(i, 1)]) };
    return {
      id: h.id,
      name: h.name,
      body: 'hero',
      attack: w.hold,
      scale: 1.06,
      tempo: 1,
      skeleton: SKELETON,
      rest: REST[w.hold],
      ramps,
      parts: [...look.parts, ...w.parts, ...(h.id === 'borr' && w.hold === 'one' ? shield : [])],
    };
  });
}
