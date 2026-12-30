// PROTOTYPE - throwaway (JK-20). Heroes and weapons as data on the shared skeleton.
import type { Part, Ramp, Shape, V, View } from './rig.ts';

export const ell = (cx: number, cy: number, rx: number, ry: number): V[] =>
  Array.from({ length: 10 }, (_, i) => [cx + rx * Math.cos((i * Math.PI) / 5), cy + ry * Math.sin((i * Math.PI) / 5)]);
export const mirror = (p: V[]): V[] => p.map(([x, y]) => [-x, y]);
export const sh = (mat: string, pts: V[], o: Partial<Shape> = {}): Shape => ({ mat, pts, ...o });

// ---------- Colors: [line, dark, mid, light, highlight] ----------

export const BASE: Record<string, Ramp> = {
  skin: ['#6b2f22', '#b9654a', '#e2946c', '#f3b48a', '#ffd0a8'],
  leather: ['#23130c', '#4a2a19', '#6f4126', '#925a34', '#b67a4a'],
  wrap: ['#4a3826', '#9a8058', '#c6ab7c', '#e2cc9e', '#f4e6c2'],
  bone: ['#5d4b38', '#b09a74', '#dccaa0', '#f0e4c4', '#fffbe8'],
  wood: ['#2c170c', '#5f3719', '#875227', '#ab7238', '#cc9550'],
  stone: ['#26272e', '#585b66', '#858995', '#adb2bc', '#d8dce2'],
  white: ['#8a8078', '#d8d0c8', '#ffffff', '#ffffff', '#ffffff'],
  dark: ['#0e0a0c', '#1a1216', '#2a1a1c', '#3a2428', '#4a3034'],
  mouth: ['#2a0c10', '#4a141a', '#7a2028', '#a83038', '#c84850'],
  string: ['#e8dcc0', '#e8dcc0', '#e8dcc0', '#e8dcc0', '#e8dcc0'],
  smear: ['#ffe9b0', '#ffe9b0', '#fff4d4', '#ffffff', '#ffffff'],
  leaf: ['#12301c', '#1f5230', '#2f7a42', '#4c9c56', '#78bf6c'],
  belt: ['#23130c', '#4a2a19', '#6f4126', '#925a34', '#b67a4a'],
  cuff: ['#23130c', '#4a2a19', '#6f4126', '#925a34', '#b67a4a'],
  steel: ['#2a3444', '#5c6c84', '#8c9cb4', '#c0cede', '#f0f8ff'],
};

export interface Hero {
  id: string;
  name: string;
  ramps: Record<string, Ramp>;
  parts: Record<View, Part[]>;
  build: BuildKey;
  offhand?: Shape[]; // in the free hand, but only with a one-handed weapon
}

// ---------- Shared body: every Hero uses it ----------

const muscle = (pts: V[], bevel: number): Shape => sh('skin', pts, { bevel, line: false }); // shading only, no outline
export const line = (pts: V[], r = 0.55, tone = 0): Shape => sh('skin', pts, { r, tone });
// Dark line between muscles: strong lines are the main ones, light lines are fine detail.
const cut = (pts: V[], r = 0.55, tone = 0): Shape => ({ ...line(pts, r, tone), detail: tone ? 2 : 1 });

const upper: Shape[] = [
  sh('skin', [[-7, 3], [-9.5, -5], [-9, -12], [-5, -18], [5, -18], [9, -12], [9.5, -5], [7, 3]], { bevel: 8 }),
  muscle(ell(-1, 1.5, 10, 9), 9), // shoulder
  cut([[-8.5, -2.5], [-1, -7.8], [8, -2.5]]),
  cut([[3.5, -8], [5, -12], [3, -16]], 0.5, 1), // biceps
];
const fore: Shape[] = [
  sh('skin', [[-6.5, 3], [-9.4, -3], [-8.4, -9], [-6, -14], [6, -14], [8.4, -9], [9.4, -3], [6.5, 3]], { bevel: 8 }),
  muscle(ell(0, 1.5, 6.6, 5), 8), // hides the outline at the elbow
  cut([[2, 0], [4, -4], [3, -8]], 0.5, 1),
  sh('cuff', [[-8.8, -6.5], [0, -7.5], [8.8, -6.5], [7, -13.5], [0, -14.5], [-7, -13.5]], { hard: true, bevel: 6 }),
  sh('cuff', [[-7.6, -10.4], [0, -11.4], [7.6, -10.4]], { r: 0.5, tone: 0 }),
];
const hand: Shape[] = [
  sh('skin', [[-6.5, 3], [-8.4, -2], [-6.5, -8], [0, -9.5], [6.5, -8], [8.4, -2], [6.5, 3], [0, 4]], { bevel: 7 }),
  line([[-3, -4], [-3, -8]]),
  line([[0.6, -4], [0.6, -8.5]]),
  line([[4, -4], [4, -7.6]]),
  line([[-6, -2.6], [0, -2], [5.5, -3]], 0.5, 1),
];
// A closed hand on a grip. It turns with the weapon: +y runs along the shaft, and the fingers lie across it.
const palm = sh('skin', [[-6.6, 6.2], [-8.6, 1], [-7.4, -5.6], [0, -7.6], [6.6, -6], [8, 0], [6.4, 6], [0, 7.4]], { bevel: 6 });
const fingers: Shape[] = [
  palm,
  ...[3.4, 0, -3.4].map((y) => line([[-7.6, y + 0.6], [0, y - 0.3], [4.6, y]], 0.6)),
  line([[4.6, 4.6], [5.2, 0], [4.2, -5]], 0.5, 1), // finger tips
  sh('skin', [[7, -1.6], [4.6, 3.6], [-0.6, 6]], { r: [3, 2.3], bevel: 3 }), // thumb
];
const knuckles: Shape[] = [palm, ...[3.4, 0, -3.4].map((y) => line([[-8, y + 0.4], [-3, y]], 0.6)), line([[-2.4, 5], [-1.4, 0], [-2.4, -5]], 0.5, 1)];
// `side`: 1 = thumb at +x, -1 = thumb at -x. `inside`: the fingers are on the side of the viewer.
export const fist = (build: BuildKey, inside: boolean, side: number): Shape[] => (inside ? fingers : knuckles).map((s) => scale(s, BUILDS[build].limb * side, BUILDS[build].limb));
const thigh: Shape[] = [
  sh('skin', [[-8, 4], [-10, -4], [-7.5, -15], [7.5, -15], [10, -4], [8, 4]], { bevel: 8 }),
  cut([[2, -5], [3.5, -9], [2, -13]], 0.5, 1),
];
const shin: Shape[] = [
  sh('skin', [[-6.5, 3], [-8.4, -4], [-6.4, -12], [6.4, -12], [8.4, -4], [6.5, 3]], { bevel: 7 }),
  muscle(ell(0, 1.5, 6.4, 5), 7), // knee
  cut([[-4, -1.6], [0.5, -3], [4.5, -1.6]], 0.5, 1),
  sh('wrap', [[-8, -5], [0, -6], [8, -5], [7, -13], [-7, -13]], { hard: true, bevel: 6 }),
  sh('wrap', [[-7.4, -8.4], [0, -9.4], [7.4, -8.4]], { r: 0.5, tone: 0 }),
];
const foot: Shape[] = [
  sh('leather', [[-7.5, 5], [-8, -3], [-5, -6.5], [7, -6.5], [13, -5], [12, 0.5], [6, 4], [4, 6], [-3, 6.5]], { bevel: 6 }),
  sh('leather', [[-7, -5.6], [11, -5.6]], { r: 0.8, tone: 0 }),
];
const heel: Shape[] = [sh('leather', [[-7.5, 5], [-7.5, -4.5], [-3, -6.5], [6, -6], [9, -2.5], [7, 5]], { bevel: 6 })];
const chest: Shape = sh('skin', [[-14, -4], [-15.5, 5], [-22, 15], [-26, 25], [-20, 32], [-8, 37], [8, 37], [20, 32], [26, 25], [22, 15], [15.5, 5], [14, -4]], { bevel: 9 });
const pec: V[] = [[-22, 24], [-20, 17], [-11, 14], [-1.5, 17], [-1, 27], [-12, 30]];
const torsoFront: Shape[] = [
  chest,
  muscle(pec, 7),
  muscle(mirror(pec).reverse(), 7),
  cut([[-20.5, 18], [-11, 13.8], [-1.5, 16.5], [0, 26]], 0.6),
  cut([[20.5, 18], [11, 13.8], [1.5, 16.5]], 0.6),
  ...[10.6, 6, 1.6].flatMap((y) => [-4.4, 4.4].map((x): Shape => ({ ...muscle(ell(x, y, 4, 2.4), 2.6), detail: 2 }))),
  cut([[0, 13], [0, 0]], 0.5),
  cut([[-7.5, 8.3], [7.5, 8.3]], 0.45, 1),
  cut([[-7.5, 3.8], [7.5, 3.8]], 0.45, 1),
  cut([[-9.5, 12], [-9, 6], [-10, 1]], 0.5, 1),
  cut([[9.5, 12], [9, 6], [10, 1]], 0.5, 1),
  cut([[-18, 12], [-13, 9]], 0.5, 1),
  cut([[18, 12], [13, 9]], 0.5, 1),
];
const skirt: Shape[] = [
  sh('sig', [[-15, 3], [-20, -5], [-14, -9], [-7, -7.5], [0, -14], [7, -7.5], [14, -9], [20, -5], [15, 3]], { jag: 2.4, tex: 'fur' }),
  sh('belt', [[-14.5, 0.5], [0, -1], [14.5, 0.5]], { r: 2.6 }),
];
const buckle: Shape[] = [sh('bone', ell(1, -1, 4, 3.4)), sh('dark', ell(1, -1, 1.4, 1.2), { tone: 0 })];
const necklace: Shape[] = [
  sh('leather', [[-17, 31], [-10, 23], [0, 20], [10, 23], [17, 31]], { r: 0.9, tone: 1 }),
  ...([[-12, 25, 0.5], [-6.5, 22, 1.1], [0, 21, 1.8], [6.5, 22, 1.1], [12, 25, 0.5]] as [number, number, number][]).map(([x, y, s]) =>
    sh('bone', [[x - 2.4 - s * 0.6, y + 1], [x + 2.4 + s * 0.6, y + 1], [x + 0.3, y - 6 - s * 3]], { hard: true, bevel: 2 }),
  ),
];

// Draw order per view. Same skeleton, other layers in front.
export const Z: Record<View, Record<string, number>> = {
  front: { cape: 0, hairBack: 1, quiver: 2, offhand: 3, legs: 4, torso: 6, skirt: 7, necklace: 8, upperO: 8.5, upperM: 8.6, mantle: 9, head: 10, foreO: 12.3, foreM: 12.4, weapon: 12.8, hand: 13 },
  back: { offhand: 0.5, foreO: 1, foreM: 1.1, weapon: 1.15, hand: 1.2, upperO: 2, upperM: 2.1, legs: 4, torso: 5, skirt: 6, necklace: 6, cape: 7, quiver: 8, mantle: 9, head: 10, hairBack: 11 },
};
export const WEAPON_Z = (v: View) => Z[v].weapon;
export const HAND_Z = (v: View) => Z[v].hand;
export const OFFHAND_Z = (v: View) => Z[v].offhand;

export function body(view: View): Part[] {
  const z = Z[view];
  return [
    ...['O', 'M'].flatMap((k, i) => [
      { bone: 'thigh' + k, z: z.legs + i * 0.3, shapes: thigh },
      { bone: 'foot' + k, z: z.legs + i * 0.3 + 0.1, shapes: view === 'front' ? foot : heel },
      { bone: 'shin' + k, z: z.legs + i * 0.3 + 0.2, shapes: shin },
      { bone: 'upper' + k, z: z['upper' + k], shapes: upper },
      { bone: 'fore' + k, z: z['fore' + k], shapes: fore },
      { bone: 'hand' + k, z: z.hand, shapes: hand },
    ]),
    { bone: 'torso', z: z.torso, shapes: view === 'front' ? torsoFront : [chest] },
    { bone: 'torso', z: z.skirt, shapes: view === 'front' ? [...skirt, ...buckle] : skirt },
    ...(view === 'front' ? [{ bone: 'torso', z: z.necklace, shapes: necklace }] : []),
  ];
}

// ---------- Build: how muscular the shared body is. The same shapes, only scaled. ----------

export type BuildKey = 'soft' | 'strong' | 'max' | 'slim' | 'big' | 'child';
interface Build {
  name: string;
  limb: number; // width of arms, legs and hands
  torso: number; // width of the torso, fur and cape
  shoulder: number;
  head: number;
  detail: 0 | 1 | 2; // which muscle lines to draw
  height?: number; // the whole body, 1 = a Hero. The pixel size stays the same.
}
export const BUILDS: Record<BuildKey, Build> = {
  soft: { name: 'Stocky', limb: 0.78, torso: 0.84, shoulder: 20.5, head: 0.92, detail: 0 },
  strong: { name: 'Strong', limb: 0.87, torso: 0.91, shoulder: 22.5, head: 0.88, detail: 1 },
  max: { name: 'Very muscular', limb: 1, torso: 1, shoulder: 25, head: 0.82, detail: 2 },
  // Guests (JK-24)
  slim: { name: 'Slim', limb: 0.68, torso: 0.72, shoulder: 17, head: 0.86, detail: 0 },
  big: { name: 'Big', limb: 0.92, torso: 1.04, shoulder: 24.5, head: 0.88, detail: 0 },
  child: { name: 'Child', limb: 0.74, torso: 0.74, shoulder: 17.5, head: 1.08, detail: 0, height: 0.68 },
};
export const scale = (s: Shape, kx: number, ky: number): Shape => ({
  ...s,
  pts: s.pts.map(([x, y]) => [x * kx, y * ky]),
  pivot: s.pivot && [s.pivot[0] * kx, s.pivot[1] * ky],
  r: typeof s.r === 'number' ? s.r * ky : s.r && [s.r[0] * ky, s.r[1] * ky],
  tone: s.detail ? 1 : s.tone,
});
export const withBuild = (h: HeroData, key: BuildKey): Hero => {
  const b = BUILDS[key];
  const fit = (p: Part): Part => {
    const [kx, ky] = p.bone === 'head' ? [b.head, b.head] : p.bone === 'torso' || p.bone === 'cape' ? [b.torso, 1] : p.bone.startsWith('foot') ? [1, 1] : [b.limb, 1];
    return { ...p, shapes: p.shapes.filter((s) => (s.detail ?? 0) <= b.detail).map((s) => (key === 'max' && p.bone !== 'head' ? s : scale(s, kx, ky))) };
  };
  return { ...h, build: key, parts: { front: h.parts.front.map(fit), back: h.parts.back.map(fit) } };
};
export type HeroData = Omit<Hero, 'build'>;

// ---------- Shared face, with Hero-specific paint, hair and beard around it ----------

export const faceBase: Shape[] = [
  sh('skin', ell(-17, 19, 4, 5.5), { bevel: 4 }),
  sh('skin', ell(19, 19, 3, 5), { bevel: 4 }),
  sh('skin', [[-16, 30], [-17, 18], [-14, 8], [0, 3], [14, 8], [18, 18], [17, 30], [10, 38], [-9, 38]], { bevel: 9 }),
];
const features = (browMat: string): Shape[] => [
  // eyes
  sh('white', ell(-6, 21.2, 4, 2.2), { tone: 2, slot: 'eyes' }),
  sh('white', ell(10, 21.2, 3.8, 2.2), { tone: 2, slot: 'eyes' }),
  sh('dark', ell(-4.6, 21.4, 1.7, 2.3), { tone: 0, slot: 'eyes' }),
  sh('dark', ell(11, 21.4, 1.7, 2.3), { tone: 0, slot: 'eyes' }),
  // nose
  sh('skin', [[0, 22], [-1.5, 16], [2.5, 13.2], [7, 16], [5, 22]], { bevel: 4, line: false }),
  sh('skin', [[-0.8, 14.6], [2.5, 13], [6.4, 14.6]], { r: 0.8, tone: 0 }),
  // angry brows
  sh(browMat, [[-12.5, 26.5], [-6, 25.4], [-0.5, 22.4]], { r: [1.7, 2.3], tone: 1, slot: 'brows' }),
  sh(browMat, [[16.5, 26.5], [11, 25.4], [5.5, 22.4]], { r: [1.7, 2.3], tone: 1, slot: 'brows' }),
];
export const grin: Shape[] = [
  sh('mouth', [[-6, 9], [2, 7.6], [10, 9], [8, 3.6], [2, 2], [-4, 3.6]], { tone: 0, slot: 'mouth' }),
  sh('white', [[-4.6, 8], [2, 6.8], [8.8, 8], [7.4, 5.4], [2, 4.4], [-3.4, 5.4]], { tone: 2, slot: 'mouth' }),
];

// ---------- Ulf Never-Missed: Archer, blue ----------

const ulfHairBack: Shape = sh('hair', [[-16, 32], [-20, 12], [-19, -8], [-12, -24], [-5, -21], [0, -28], [6, -21], [12, -24], [19, -8], [20, 12], [16, 32]], { jag: 1.6, tex: 'hair', pivot: [0, 60] });
const ulf: HeroData = {
  id: 'ulf',
  name: 'Ulf Never-Missed (Archer)',
  ramps: {
    ...BASE,
    sig: ['#0f2038', '#1f4a78', '#2f6ea6', '#4e94c8', '#86c0e4'],
    hair: ['#07070c', '#14141e', '#232432', '#3a3e54', '#5e6684'],
    cuff: ['#0f2038', '#1f4a78', '#2f6ea6', '#4e94c8', '#86c0e4'],
    paint: ['#1f4a78', '#2f6ea6', '#3f86c0', '#5aa0d4', '#86c0e4'],
  },
  parts: {
    front: [
      ...body('front'),
      { bone: 'head', z: Z.front.hairBack, shapes: [ulfHairBack] },
      { bone: 'torso', z: Z.front.quiver, shapes: quiver() },
      {
        bone: 'torso',
        z: Z.front.mantle,
        shapes: [
          sh('sig', [[-29, 21], [-36, 26], [-31, 36], [-18, 41], [-6, 38], [-4, 32], [-9, 26], [-15, 20], [-22, 18]], { jag: 2.6, tex: 'fur', bevel: 10 }),
          sh('sig', mirror([[-29, 21], [-36, 26], [-31, 36], [-18, 41], [-6, 38], [-4, 32], [-9, 26], [-15, 20], [-22, 18]]).reverse(), { jag: 2.6, tex: 'fur', bevel: 10 }),
        ],
      },
      {
        bone: 'head',
        z: Z.front.head,
        shapes: [
          ...faceBase,
          sh('paint', [[-13, 19], [-3, 18], [-6, 14], [-9, 10.5], [-12, 14]], { tone: 2 }),
          sh('paint', [[6, 18], [16, 19], [15, 14], [12, 10.5], [8, 14]], { tone: 2 }),
          sh('paint', [[-9, 34], [-4, 34], [-5, 24], [-8, 24]], { tone: 2, hard: true }),
          sh('paint', [[8, 34], [13, 34], [12, 24], [9, 24]], { tone: 2, hard: true }),
          ...features('hair'),
          // full trimmed beard
          sh('hair', [[-18, 21], [-18.5, 8], [-13, -4], [-4, -9.5], [3, -10.5], [9, -9.5], [16, -4], [19.5, 8], [19, 21], [16, 13], [11, 10.5], [3, 12.5], [-5, 10.5], [-13, 13]], { tex: 'hair', pivot: [1, 24], jag: 0.8, slot: 'beard' }),
          ...grin,
          sh('hair', [[2, 11.5], [-4, 11], [-10, 7]], { r: [2.7, 1.5], tone: 2, slot: 'tash' }),
          sh('hair', [[3, 11.5], [9, 11], [14, 7]], { r: [2.7, 1.5], tone: 2, slot: 'tash' }),
          // long hair, combed back
          sh('hair', [[-18, 21], [-20, 31], [-14, 41], [0, 45.5], [14, 41], [20, 31], [19, 21], [16, 29], [10, 33.5], [0, 34.5], [-9, 33.5], [-15, 29]], { tex: 'hair', pivot: [0, 26] }),
        ],
      },
    ],
    back: [
      ...body('back'),
      { bone: 'torso', z: Z.back.quiver + 1.2, shapes: quiver() },
      {
        bone: 'torso',
        z: Z.back.mantle,
        shapes: [sh('sig', [[-29, 20], [-36, 26], [-30, 36], [-12, 41], [12, 41], [30, 36], [36, 26], [29, 20], [18, 14], [8, 9], [0, 5], [-8, 9], [-18, 14]], { jag: 2.6, tex: 'fur', bevel: 11 })],
      },
      {
        bone: 'head',
        z: Z.back.head,
        shapes: [sh('skin', ell(-18, 18, 3.5, 5)), sh('skin', ell(18, 18, 3.5, 5)), ulfHairBack, sh('hair', [[-18, 14], [-20, 31], [-14, 41], [0, 45.5], [14, 41], [20, 31], [18, 14], [0, 8]], { tex: 'hair', pivot: [0, 40], line: false, bevel: 12 })],
      },
    ],
  },
};

function quiver(): Shape[] {
  // Runs from the lower left to the upper right shoulder, arrows on top.
  const along = (t: number, off: number): V => [-14 + 40 * t + off * 0.8, 4 + 46 * t - off * 0.7];
  return [
    ...[-3.5, 0, 3.5].flatMap((o, i) => [
      sh('wood', [along(0.7, o), along(1.05 + (i % 2) * 0.06, o)], { r: 0.8, tone: 2 }),
      sh('white', [along(1.0 + (i % 2) * 0.06, o), along(1.16 + (i % 2) * 0.06, o)], { r: [2.4, 1.4], bevel: 3 }),
    ]),
    sh('leather', [along(0.05, 0), along(0.85, 0)], { r: [5, 6.5] }),
    sh('sig', [along(0.8, -6), along(0.8, 6)], { r: 1.8 }),
    sh('bone', [along(0.35, -5), along(0.35, 5)], { r: 1.1 }),
  ];
}

// ---------- Orm Old-Smoke: Shaman, green ----------

const ormFlap: V[] = [[-14, 36], [-28, 32], [-36, 8], [-41, -16], [-37, -25], [-28, -22], [-24, -8], [-21, 10], [-16, 26]];
const orm: HeroData = {
  id: 'orm',
  name: 'Orm Old-Smoke (Shaman)',
  ramps: {
    ...BASE,
    sig: ['#10291a', '#24512f', '#3a7440', '#5a9850', '#8cc070'],
    hair: ['#4a1008', '#8a2410', '#be3a18', '#e05a26', '#f88c48'],
    cuff: ['#10291a', '#24512f', '#3a7440', '#5a9850', '#8cc070'],
    paint: ['#24512f', '#3a7440', '#4a8a48', '#5a9850', '#8cc070'],
  },
  parts: {
    front: [
      ...body('front'),
      { bone: 'cape', z: Z.front.cape, shapes: [sh('sig', [[-24, 2], [-38, -22], [-43, -48], [-32, -56], [0, -53], [32, -56], [43, -48], [38, -22], [24, 2]], { jag: 2.6, tex: 'fur', bevel: 5 })] },
      { bone: 'torso', z: Z.front.necklace + 0.2, shapes: [sh('sig', ormFlap, { jag: 2.2, tex: 'fur' }), sh('sig', mirror(ormFlap).reverse(), { jag: 2.2, tex: 'fur' })] },
      {
        bone: 'torso',
        z: Z.front.mantle,
        shapes: [
          sh('sig', [[-31, 18], [-39, 24], [-34, 36], [-18, 43], [-5, 39], [-4, 32], [-9, 25], [-15, 17], [-23, 14]], { jag: 3, tex: 'fur', bevel: 11 }),
          sh('sig', mirror([[-31, 18], [-39, 24], [-34, 36], [-18, 43], [-5, 39], [-4, 32], [-9, 25], [-15, 17], [-23, 14]]).reverse(), { jag: 3, tex: 'fur', bevel: 11 }),
        ],
      },
      {
        bone: 'head',
        z: Z.front.head,
        shapes: [
          ...faceBase,
          sh('paint', ell(-7, 21, 7, 6), { tone: 2 }),
          sh('paint', ell(11, 21, 6.6, 6), { tone: 2 }),
          sh('skin', [[-10, 32], [1, 30.5], [12, 32]], { r: 0.5, tone: 1 }),
          ...features('hair'),
          // longest beard, tied with two bone beads
          sh('hair', [[-18, 20], [-19, 7], [-15, -6], [-9, -16], [-3, -25], [2, -30], [7, -25], [12, -16], [17, -6], [20, 7], [19, 20], [16, 12], [11, 10], [3, 12.5], [-5, 10], [-13, 12]], { tex: 'hair', pivot: [1, 40], jag: 1.4, slot: 'beard' }),
          ...grin,
          sh('hair', [[2, 11.5], [-5, 10.5], [-12, 2]], { r: [3, 1.3], tone: 3, slot: 'tash' }),
          sh('hair', [[3, 11.5], [10, 10.5], [16, 2]], { r: [3, 1.3], tone: 3, slot: 'tash' }),
          sh('bone', [[-3.5, -18], [7.5, -18]], { r: 2.2, slot: 'beard' }),
          // slicked back, high forehead
          sh('hair', [[-18, 19], [-19.5, 30], [-13, 41], [0, 45], [14, 41], [20, 30], [19, 19], [17, 28], [13, 35], [6, 37.5], [0, 35], [-6, 37.5], [-12, 35], [-16, 28]], { tex: 'hair', pivot: [0, 24] }),
        ],
      },
    ],
    back: [
      ...body('back'),
      { bone: 'cape', z: Z.back.cape, shapes: [sh('sig', [[-26, 3], [-33, -20], [-37, -46], [-29, -56], [0, -53], [29, -56], [37, -46], [33, -20], [26, 3]], { jag: 2.8, tex: 'fur', bevel: 12 })] },
      { bone: 'torso', z: Z.back.mantle, shapes: [sh('sig', [[-31, 15], [-39, 24], [-33, 36], [-12, 43], [12, 43], [33, 36], [39, 24], [31, 15], [17, 7], [0, 2], [-17, 7]], { jag: 3, tex: 'fur', bevel: 12 })] },
      {
        bone: 'head',
        z: Z.back.head,
        shapes: [
          sh('skin', ell(-18.5, 18, 3.5, 5)),
          sh('skin', ell(18.5, 18, 3.5, 5)),
          sh('hair', [[-17, 8], [-20, 28], [-13, 41], [0, 45], [13, 41], [20, 28], [17, 8], [9, 2], [0, 0], [-9, 2]], { tex: 'hair', pivot: [0, 42], jag: 1, bevel: 12 }),
        ],
      },
    ],
  },
};

// ---------- Borr Second-Helping: Brute, red ----------

// Spiky hair: an outer arc of spikes, then back along the hairline.
export const mane = (r0: number, r1: number, n: number, from: number, to: number, hairline: V[]): V[] => [
  ...Array.from({ length: n * 2 + 1 }, (_, i): V => {
    const a = ((from + ((to - from) * i) / (n * 2)) * Math.PI) / 180;
    if (i % 2 === 0) return [Math.cos(a) * r0, 24 + Math.sin(a) * r0];
    // The tips have different lengths and hang to one side, away from the parting.
    const r = r1 + [1.5, -1.5, 0.5, -2.5][((i - 1) / 2) % 4];
    const lean = Math.sin(a) > -0.2 ? -0.16 * Math.sign(Math.cos(a) - 0.15) : 0;
    return [Math.cos(a + lean) * r, 24 + Math.sin(a + lean) * r];
  }),
  ...hairline,
];
const both = (mat: string, pts: V[], o: Partial<Shape>): Shape[] => [sh(mat, pts, o), sh(mat, mirror(pts).reverse(), o)];

const tunic: V[] = [[-15, -4], [-16.5, 5], [-22.5, 15], [-26, 25], [-19, 32], [-14, 26], [-8, 17.5], [0, 14.5], [8, 17.5], [14, 26], [19, 32], [26, 25], [22.5, 15], [16.5, 5], [15, -4]];
const borrMantle: V[] = [[-29, 20], [-38, 25], [-34, 37], [-20, 44], [-9, 41], [-8, 34], [-12, 27], [-17, 20], [-23, 16]];
const borr: HeroData = {
  id: 'borr',
  name: 'Borr Second-Helping (Brute)',
  ramps: {
    ...BASE,
    sig: ['#3a0a0e', '#7a1418', '#a81e20', '#cc3228', '#ec5a3c'],
    hair: ['#1e0e08', '#47230f', '#6e3a18', '#935424', '#bb7636'],
    paint: ['#8a1a1c', '#b42222', '#c42a26', '#d8402e', '#ec5a3c'],
  },
  offhand: [
    sh('wood', ell(0, -2, 20, 21), { bevel: 5, tex: 'grain' }),
    ...[-10, -3.4, 3.4, 10].map((x) => sh('wood', [[x, 15 - Math.abs(x) * 0.5], [x, -19 + Math.abs(x) * 0.5]], { r: 0.5, tone: 0 })),
    sh('leather', [...ell(0, -2, 18.6, 19.6), [18.6, -2]], { r: 1.6 }),
    sh('leather', [[-13, -2], [13, -2]], { r: 2 }),
  ],
  parts: {
    front: [
      ...body('front'),
      { bone: 'cape', z: Z.front.cape, shapes: [sh('sig', [[-24, 2], [-39, -18], [-46, -42], [-38, -46], [-30, -40], [-18, -45], [0, -40], [18, -45], [30, -40], [38, -46], [46, -42], [39, -18], [24, 2]], { jag: 3.4, bevel: 6 })] },
      {
        bone: 'torso',
        z: Z.front.torso + 0.5,
        shapes: [
          sh('sig', tunic, { bevel: 9 }),
          ...([[[-21, 17], [-12, 12.5], [-2, 13.5]], [[21, 17], [12, 12.5], [2, 13.5]], [[0, 12], [0, 2]], [[-10, 9], [-8, 1]], [[10, 9], [8, 1]], [[-6, 7], [6, 7]]] as V[][]).map((p, i) => sh('sig', p, { r: 0.55, tone: 1, detail: i < 2 ? 1 : 2 })),
          sh('sig', [[-14, 26], [-8, 17.5], [0, 14.5], [8, 17.5], [14, 26]], { r: 0.9, tone: 0 }),
        ],
      },
      { bone: 'torso', z: Z.front.mantle, shapes: both('sig', borrMantle, { jag: 3.6, tex: 'fur', bevel: 10 }) },
      {
        bone: 'head',
        z: Z.front.head,
        shapes: [
          ...faceBase,
          sh('paint', [[-8, 34], [-7, 26]], { r: 1.7, tone: 2 }),
          sh('paint', [[-3, 34], [-2.6, 27]], { r: 1.4, tone: 2 }),
          sh('paint', [[9, 34], [9.5, 26]], { r: 1.7, tone: 2 }),
          sh('paint', [[-13, 18], [-6, 15.5]], { r: 1.4, tone: 2 }),
          sh('paint', [[-12, 14.5], [-6, 12.5]], { r: 1.3, tone: 2 }),
          sh('paint', [[16.5, 18], [10.5, 15.5]], { r: 1.4, tone: 2 }),
          sh('paint', [[15.5, 14.5], [10.5, 12.5]], { r: 1.3, tone: 2 }),
          ...features('hair'),
          // bushy beard
          sh('hair', [[-18, 20], [-21, 9], [-19, -4], [-11, -13], [-4, -14], [2, -19], [8, -14], [14, -12], [21, -4], [22, 9], [19, 20], [16, 12], [11, 10], [3, 12.5], [-5, 10], [-13, 12]], { tex: 'hair', pivot: [1, 30], jag: 2.6, slot: 'beard' }),
          ...grin,
          sh('hair', [[2, 11.5], [-5, 11], [-12, 6]], { r: [3, 1.6], tone: 3, slot: 'tash' }),
          sh('hair', [[3, 11.5], [10, 11], [16, 6]], { r: [3, 1.6], tone: 3, slot: 'tash' }),
          // wild hair
          sh('hair', mane(21, 26, 9, -8, 188, [[-17, 24], [-15, 30], [-9, 33], [-4, 31], [1, 34], [7, 31], [12, 33], [17, 29], [18, 22]]), { hard: true, tex: 'hair', pivot: [0, 26] }),
        ],
      },
    ],
    back: [
      ...body('back'),
      { bone: 'cape', z: Z.back.cape, shapes: [sh('sig', [[-26, 3], [-33, -18], [-38, -40], [-29, -46], [-20, -40], [-9, -46], [3, -40], [14, -46], [24, -40], [31, -45], [38, -39], [33, -18], [26, 3]], { jag: 2.4, bevel: 9 }), ...([[-20, -14, -23, -38], [-8, -18, -9, -40], [6, -18, 6, -38], [19, -14, 23, -38]] as number[][]).map(([a, b, c, d]) => sh('sig', [[a, b], [c, d]], { r: 0.9, tone: 1 }))] },
      { bone: 'torso', z: Z.back.mantle, shapes: [sh('sig', [[-30, 17], [-38, 25], [-33, 37], [-14, 44], [14, 44], [33, 37], [38, 25], [30, 17], [18, 11], [0, 7], [-18, 11]], { jag: 3.6, tex: 'fur', bevel: 11 })] },
      {
        bone: 'head',
        z: Z.back.head,
        shapes: [sh('skin', ell(-18.5, 18, 3.5, 5)), sh('skin', ell(18.5, 18, 3.5, 5)), sh('hair', mane(21, 25.5, 15, -90, 250, [[0, 3]]), { hard: true, tex: 'hair', pivot: [0, 34], bevel: 12 })],
      },
    ],
  },
};

// ---------- Tikk Nine-Knots: Trapper, yellow ----------

const trap: Shape[] = [
  sh('stone', [...ell(15, -7, 7, 7), [22, -7]], { r: 1.4 }),
  ...Array.from({ length: 8 }, (_, i): Shape => {
    const a = (i * Math.PI) / 4;
    return sh('stone', [[15 + Math.cos(a) * 6.5, -7 + Math.sin(a) * 6.5], [15 + Math.cos(a) * 2.6, -7 + Math.sin(a) * 2.6]], { r: [1, 0.5], tone: 3 });
  }),
  sh('leather', [[13, 1], [15, -1]], { r: 1 }),
];
const tikkMantle: V[] = [[-31, 21], [-37, 27], [-31, 37], [-17, 43], [-7, 40], [-7, 33], [-12, 27], [-18, 21], [-24, 18]];
const tikkFringe: V[] = [[-17, 23], [-16, 31], [-11, 35], [-6, 33], [-1, 37], [5, 33], [11, 36], [16, 31], [18, 23]];
const tikk: HeroData = {
  id: 'tikk',
  name: 'Tikk Nine-Knots (Trapper)',
  ramps: {
    ...BASE,
    sig: ['#5a3404', '#b06c08', '#e4a410', '#fcc820', '#ffe668'],
    hair: ['#5a3a08', '#a8780c', '#d8aa1c', '#f4d040', '#fff08c'],
    paint: ['#c08a08', '#e8b010', '#f8c818', '#ffd83c', '#ffe668'],
    belt: ['#4a3826', '#9a8058', '#c6ab7c', '#e2cc9e', '#f4e6c2'],
    cuff: ['#4a3826', '#9a8058', '#c6ab7c', '#e2cc9e', '#f4e6c2'],
  },
  parts: {
    front: [
      ...body('front'),
      { bone: 'torso', z: Z.front.skirt + 0.5, shapes: trap },
      { bone: 'cape', z: Z.front.cape, shapes: [sh('sig', [[-24, 2], [-37, -20], [-42, -46], [-36, -54], [-26, -49], [-14, -53], [0, -47], [14, -53], [26, -49], [36, -54], [42, -46], [37, -20], [24, 2]], { jag: 3, bevel: 6 })] },
      { bone: 'torso', z: Z.front.mantle, shapes: both('sig', tikkMantle, { jag: 3.2, tex: 'fur', bevel: 10 }) },
      {
        bone: 'head',
        z: Z.front.head,
        shapes: [
          ...faceBase,
          sh('paint', [[-7.5, 34], [-7, 13]], { r: 2, tone: 2 }),
          sh('paint', [[11, 34], [11.5, 13]], { r: 2, tone: 2 }),
          ...features('hair'),
          // short beard
          sh('hair', [[-18, 19], [-18, 8], [-13, -2], [-6, -6], [2, -8.5], [9, -6], [15, -2], [19, 8], [19, 19], [16, 12], [11, 10.5], [3, 12.5], [-5, 10.5], [-13, 12]], { tex: 'hair', pivot: [1, 24], jag: 2.2, slot: 'beard' }),
          ...grin,
          sh('hair', [[2, 11.5], [-4, 11], [-10, 7.5]], { r: [2.5, 1.4], tone: 3, slot: 'tash' }),
          sh('hair', [[3, 11.5], [9, 11], [14, 7.5]], { r: [2.5, 1.4], tone: 3, slot: 'tash' }),
          // spiky mane
          sh('hair', mane(22.5, 28.5, 8, -14, 194, tikkFringe), { hard: true, tex: 'hair', pivot: [0, 22] }),
        ],
      },
    ],
    back: [
      ...body('back'),
      { bone: 'cape', z: Z.back.cape, shapes: [sh('sig', [[-26, 3], [-32, -20], [-37, -46], [-28, -55], [-18, -49], [-8, -55], [2, -48], [12, -54], [22, -48], [30, -54], [37, -45], [32, -20], [26, 3]], { jag: 3, tex: 'fur', bevel: 10 })] },
      { bone: 'torso', z: Z.back.cape + 0.5, shapes: trap },
      { bone: 'torso', z: Z.back.mantle, shapes: [sh('sig', [[-30, 18], [-37, 27], [-31, 37], [-12, 43], [12, 43], [31, 37], [37, 27], [30, 18], [16, 13], [0, 10], [-16, 13]], { jag: 3.2, tex: 'fur', bevel: 11 })] },
      {
        bone: 'head',
        z: Z.back.head,
        shapes: [sh('skin', ell(-18.5, 18, 3.5, 5)), sh('skin', ell(18.5, 18, 3.5, 5)), sh('hair', mane(22, 28, 13, -90, 250, [[0, 2]]), { hard: true, tex: 'hair', pivot: [0, 30], bevel: 12 })],
      },
    ],
  },
};

export const heroes = (build: BuildKey): Hero[] => [borr, ulf, tikk, orm].map((h) => withBuild(h, build));

// ---------- Weapons: grip at (0, 0), +y is up. Nothing here knows a Hero. ----------

export type Hold = 'one' | 'two' | 'bow';
export interface Weapon {
  id: string;
  name: string;
  hold: Hold;
  tip: [number, number]; // inner and outer reach of the weapon trail
  shapes: Shape[];
}

export const WEAPONS: Weapon[] = [
  {
    id: 'bow',
    name: 'Wooden bow',
    hold: 'bow',
    tip: [0, 0],
    shapes: [
      sh('wood', [[-9, 33], [-5, 31], [1, 23], [4, 11], [2, 0], [4, -11], [1, -23], [-5, -31], [-9, -33]], { r: 2.1, tex: 'grain' }),
      sh('leather', [[2, 4], [2, -4]], { r: 2.8 }),
      sh('bone', ell(-8, 32, 2.4, 2.4)),
      sh('bone', ell(-8, -32, 2.4, 2.4)),
    ],
  },
  {
    id: 'staff',
    name: 'Skull staff',
    hold: 'two',
    tip: [20, 56],
    shapes: [
      sh('bone', [[0, -30], [0, 38]], { r: 2.3, tex: 'grain' }),
      sh('bone', ell(-2.2, -31, 3.2, 3)),
      sh('bone', ell(2.2, -31, 3.2, 3)),
      sh('leaf', [[-1, 30], [-8, 28], [-10, 20], [-4, 22]], { bevel: 3 }),
      sh('leaf', [[1, 30], [7, 26], [8, 17], [3, 21]], { bevel: 3 }),
      sh('leaf', [[-3, 31], [3, 31]], { r: 2 }),
      sh('bone', [[-6, 34], [6, 34], [6.5, 40], [-6.5, 40]], { bevel: 4 }),
      sh('bone', ell(0, 45, 10.5, 9.5), { bevel: 9 }),
      sh('dark', ell(-3.8, 43.5, 2.9, 3), { tone: 0, faceOnly: true }),
      sh('dark', ell(4.2, 43.5, 2.9, 3), { tone: 0, faceOnly: true }),
      sh('dark', [[0.2, 41], [-1.2, 38.6], [1.6, 38.6]], { tone: 0, hard: true, faceOnly: true }),
      ...[-3, 0, 3].map((x) => sh('dark', [[x, 37], [x, 34.5]], { r: 0.45, tone: 1, faceOnly: true })),
    ],
  },
  {
    id: 'club',
    name: 'Bone club',
    hold: 'one',
    tip: [12, 40],
    shapes: [
      sh('bone', [[-2.4, -13], [-2.6, 6], [-5.4, 17], [-9.5, 28], [-7, 38], [0, 41], [7, 38], [9.5, 28], [5.4, 17], [2.6, 6], [2.4, -13]], { bevel: 8, tex: 'grain' }),
      sh('bone', ell(-2.5, -14, 3.4, 3)),
      sh('bone', ell(2.5, -14, 3.4, 3)),
      ...([[-8, 33, 4.2], [7, 36, 4], [0, 31, 3.8], [8, 25, 3.6], [-6, 22, 3.2], [0, 40, 4]] as [number, number, number][]).map(([x, y, r]) => sh('bone', ell(x, y, r, r), { bevel: r })),
    ],
  },
  {
    id: 'axe',
    name: 'Stone axe',
    hold: 'one',
    tip: [14, 36],
    shapes: [
      sh('stone', [[-8, 30], [-6, 22], [2, 23], [13, 15], [18, 24], [17, 33], [12, 38], [2, 31]], { bevel: 6, tex: 'grain' }),
      sh('wood', [[0, -14], [0, 34]], { r: 2.3, tex: 'grain' }),
      sh('leather', [[-3, 24], [3, 28]], { r: 1.3 }),
      sh('leather', [[-3, 28.5], [3, 24.5]], { r: 1.3 }),
      sh('leather', [[-2, -10], [2, -10]], { r: 2 }),
    ],
  },
  {
    id: 'hammer',
    name: 'Stone hammer',
    hold: 'one',
    tip: [14, 38],
    shapes: [
      sh('wood', [[0, -14], [0, 38]], { r: 2.5, tex: 'grain' }),
      sh('stone', [[-13, 21], [-14, 30], [-11, 36], [11, 37], [14, 31], [13, 21], [7, 19], [-7, 19]], { bevel: 7, tex: 'grain' }),
      sh('leather', [[-5, 19], [5, 36]], { r: 1.4 }),
      sh('leather', [[5, 19], [-5, 36]], { r: 1.4 }),
      sh('leather', [[-2, -10], [2, -10]], { r: 2 }),
    ],
  },
];
