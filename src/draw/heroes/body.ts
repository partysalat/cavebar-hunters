// The body that every Hero and Guest shares, and the pieces of a face.
import { ell, mirror, scale, sh, type Ramps, type Shape, type V } from '../shapes.ts';

export type View = 'front' | 'back';
export interface Part {
  bone: string;
  z: number;
  shapes: Shape[];
}

// ---------- Colors: [line, dark, mid, light, highlight] ----------

export const BASE: Ramps = {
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

// Something with a real place in 3D on the head or the torso: [forward, up, to the main hand].
export interface Solid {
  on: 'head' | 'torso';
  pts: [number, number, number][]; // a stroke through these points, or the place of `shapes`
  mat?: string;
  r?: number | [number, number];
  tone?: number;
  shapes?: Shape[]; // keep their form and sit at the first point
  flat?: number; // width of `shapes` from the side, 1 = round
  sway?: boolean; // the far end follows the hair of the pose
  z?: number; // draw order when it is on the near side
}
export interface Hero {
  id: string;
  name: string;
  ramps: Ramps;
  parts: Record<View, Part[]>;
  build: BuildKey;
  solids?: Solid[];
  offhand?: Shape[]; // in the free hand, but only with a one-handed weapon
}

// ---------- Shared body: every Hero uses it ----------

const muscle = (pts: V[], bevel: number): Shape => sh('skin', pts, { bevel, line: false }); // shading only, no outline
const line = (pts: V[], r = 0.55, tone = 0): Shape => sh('skin', pts, { r, tone });
// Dark line between muscles
const cut = (pts: V[], r = 0.55): Shape => ({ ...line(pts, r), detail: true });

const upper: Shape[] = [
  sh('skin', [[-7, 3], [-9.5, -5], [-9, -12], [-5, -18], [5, -18], [9, -12], [9.5, -5], [7, 3]], { bevel: 8 }),
  muscle(ell(-1, 1.5, 10, 9), 9), // shoulder
  cut([[-8.5, -2.5], [-1, -7.8], [8, -2.5]]),
];
const fore: Shape[] = [
  sh('skin', [[-6.5, 3], [-9.4, -3], [-8.4, -9], [-6, -14], [6, -14], [8.4, -9], [9.4, -3], [6.5, 3]], { bevel: 8 }),
  muscle(ell(0, 1.5, 6.6, 5), 8), // hides the outline at the elbow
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
export const fist = (build: BuildKey, inside: boolean, side: number): Shape[] => {
  const k = BUILDS[build].hand ?? BUILDS[build].limb;
  return (inside ? fingers : knuckles).map((s) => scale(s, k * side, k));
};
const thigh: Shape[] = [
  sh('skin', [[-8, 4], [-10, -4], [-7.5, -15], [7.5, -15], [10, -4], [8, 4]], { bevel: 8 }),
];
const shin: Shape[] = [
  sh('skin', [[-6.5, 3], [-8.4, -4], [-6.4, -12], [6.4, -12], [8.4, -4], [6.5, 3]], { bevel: 7 }),
  muscle(ell(0, 1.5, 6.4, 5), 7), // knee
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
  cut([[0, 13], [0, 0]], 0.5),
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
  front: { cape: 0, hairBack: 1, quiver: 2, legs: 4, torso: 6, skirt: 7, necklace: 8, upperO: 8.5, upperM: 8.6, mantle: 9, head: 10, foreO: 12.3, foreM: 12.4, hand: 13 },
  back: { foreO: 1, foreM: 1.1, hand: 1.2, upperO: 2, upperM: 2.1, legs: 4, torso: 5, skirt: 6, necklace: 6, cape: 7, quiver: 8, mantle: 9, head: 10, hairBack: 11 },
};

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

export interface Build {
  limb: number; // width of arms, legs and hands
  torso: number; // width of the torso, fur and cape
  shoulder: number;
  head: number;
  muscles: boolean; // draw the muscle lines
  arm?: number; // width of the arms, hands and legs, if not `limb`
  hand?: number;
  leg?: number;
  neck?: number; // moves the head up or down, so it sits between the shoulders
  side?: V[]; // [height, half depth] of the torso from the side. Without it, the depth follows the width, and only fur hides the shoulders.
  height: number; // the whole body, 1 = a Hero. The pixel size stays the same.
}
export type BuildKey = string;
export const BUILDS: Record<BuildKey, Build> = {
  hero: { limb: 0.87, torso: 0.91, shoulder: 22.5, head: 0.88, muscles: true, height: 1 },
  slim: { limb: 0.68, torso: 0.72, shoulder: 17, head: 0.86, muscles: false, height: 1 },
  big: { limb: 0.92, torso: 1.04, shoulder: 24.5, head: 0.88, muscles: false, height: 1 },
  child: { limb: 0.74, torso: 0.74, shoulder: 17.5, head: 1.08, muscles: false, height: 0.68 },
};
export const withBuild = (h: HeroData, key: BuildKey): Hero => {
  const b = BUILDS[key];
  const fit = (p: Part): Part => {
    const [kx, ky] = p.bone === 'head' ? [b.head, b.head] : p.bone === 'torso' || p.bone === 'cape' ? [b.torso, 1] : p.bone.startsWith('foot') ? [b.leg ? 0.6 + b.leg * 0.4 : 1, b.leg ? 0.8 + b.leg * 0.2 : 1] : p.bone.startsWith('hand') ? [b.hand ?? b.limb, b.hand ?? 1] : [(/^(upper|fore)/.test(p.bone) ? b.arm : b.leg) ?? b.limb, 1];
    return { ...p, shapes: p.shapes.filter((s) => b.muscles || !s.detail).map((s) => scale(s, kx, ky)) };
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
export const features = (browMat: string): Shape[] => [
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
