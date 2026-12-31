// The Guests: the shared body, without fur and necklace, with their own clothes, hair and build.
import { ell, mirror, sh, type Shape, type V } from '../shapes.ts';
import { BASE, body, faceBase, mane, withBuild, Z, type HeroData, type Part, type View } from './body.ts';

function braid(x: number): Shape[] {
  return [
    ...[6, -1.5, -9, -16].map((y, i) => sh('hair', ell(x + (i % 2) * 1.2, y, 4.6 - i * 0.3, 5), { bevel: 4, tex: 'hair', pivot: [x, y + 8] })),
    sh('sig', [[x - 2, -20.5], [x + 3, -20.5]], { r: 1.6 }),
    sh('hair', [[x + 0.4, -22], [x + 0.6, -27]], { r: [2.6, 1] }),
  ];
}
const both = (pts: V[]): V[] => [...pts, ...mirror(pts).reverse()]; // from the lower middle up the left side
const eyes = (brow: Shape[]): Shape[] => [
  sh('white', ell(-6, 21.2, 4, 2.4), { tone: 2, slot: 'eyes' }),
  sh('white', ell(10, 21.2, 3.8, 2.4), { tone: 2, slot: 'eyes' }),
  sh('dark', ell(-4.8, 21.4, 1.8, 2.5), { tone: 0, slot: 'eyes' }),
  sh('dark', ell(10.8, 21.4, 1.8, 2.5), { tone: 0, slot: 'eyes' }),
  sh('skin', [[0, 22], [-1.5, 16], [2.5, 13.2], [7, 16], [5, 22]], { bevel: 4, line: false }),
  sh('skin', [[-0.8, 14.6], [2.5, 13], [6.4, 14.6]], { r: 0.8, tone: 0 }),
  ...brow,
];
const brows = (r: number, tone: number, up = 0): Shape[] => [
  sh('hair', [[-11.5, 26 + up], [-6, 28 + up], [-1, 26.4 + up]], { r, tone, slot: 'brows' }),
  sh('hair', [[15.5, 26 + up], [11, 28 + up], [6, 26.4 + up]], { r, tone, slot: 'brows' }),
];
// Sleeves and trousers are the skin of the limb in another color.
const dressed = (view: View, limbs: Record<string, string>): Part[] =>
  body(view)
    .filter((p) => p.bone !== 'torso' || p.z === Z[view].torso)
    .map((p) => ({ ...p, shapes: p.shapes.map((s) => ({ ...s, mat: s.mat === 'skin' ? limbs[p.bone.slice(0, -1)] ?? 'skin' : s.mat })) }));
const torso = (z: number, shapes: Shape[]): Part => ({ bone: 'torso', z, shapes });
const head = (shapes: Shape[], z = 10): Part => ({ bone: 'head', z, shapes });
const ears: Shape[] = [sh('skin', ell(-18.5, 18, 3.5, 5)), sh('skin', ell(18.5, 18, 3.5, 5))];

const dress = sh('sig', both([[0, -23.5], [-13, -24], [-27, -21], [-23, -8], [-15, 4], [-19, 15], [-25, 25], [-17, 34], [-8, 31]]), { bevel: 11 });
const woman: HeroData = {
  id: 'braid',
  name: 'woman with braids',
  ramps: { ...BASE, sig: ['#2c1230', '#56285c', '#7c3f80', '#a05ca0', '#c88cc4'], hair: ['#3a3c44', '#7c808c', '#a8acb6', '#ccd0d6', '#f0f2f4'], cuff: BASE.wrap },
  parts: {
    front: [
      ...dressed('front', { upper: 'sig' }),
      torso(7, [
        dress,
        sh('sig', ell(-9, 20, 9, 7.6), { bevel: 7, line: false }), sh('sig', ell(9, 20, 9, 7.6), { bevel: 7, line: false }),
        ...[-16, -5, 7, 17].map((x) => sh('sig', [[x * 0.6, -4], [x, -20]], { r: 0.6, tone: 1 })),
      ]),
      torso(7.2, [sh('wrap', [[-9, 2], [-13, -18], [0, -19.5], [13, -18], [9, 2]], { bevel: 5 })]),
      torso(7.3, [sh('leather', [[-15.4, 3], [0, 1.6], [15.4, 3]], { r: 1.9 })]),
      head([
        ...faceBase,
        ...eyes(brows(1.3, 1)),
        sh('mouth', [[-2, 8], [2.6, 6.8], [7.4, 8]], { r: 1.2, tone: 2, slot: 'mouth' }),
        sh('hair', [[-18, 20], [-19.5, 31], [-13, 41], [0, 44.5], [14, 41], [20, 31], [19, 20], [15, 28], [8, 33], [1, 37], [-6, 33], [-14, 28]], { tex: 'hair', pivot: [1, 46] }),
        ...braid(-12.5), ...braid(13),
      ]),
    ],
    back: [
      ...dressed('back', { upper: 'sig' }),
      torso(6, [dress, ...[-17, -6, 6, 17].map((x) => sh('sig', [[x * 0.6, -3], [x, -20]], { r: 0.6, tone: 1 }))]),
      torso(6.2, [sh('leather', [[-15.4, 3], [0, 1.6], [15.4, 3]], { r: 1.9 })]),
      head([
        ...ears,
        sh('hair', [[-17, 10], [-19.5, 28], [-13, 41], [0, 44.5], [13, 41], [19.5, 28], [17, 10], [8, 5], [-8, 5]], { tex: 'hair', pivot: [0, 34], bevel: 12 }),
        sh('hair', ell(0, 33, 8.6, 8), { tex: 'hair', pivot: [0, 33], bevel: 7 }),
      ]),
    ],
  },
};

const belly = sh('sig', both([[0, -9], [-13, -9], [-24, -5], [-29, 5], [-27.5, 15], [-27, 26], [-19, 33.5], [-8, 35]]), { bevel: 14 });
const keeper: HeroData = {
  id: 'innkeep',
  name: 'big bald man',
  ramps: { ...BASE, sig: ['#14282c', '#2a4c50', '#3e6c6e', '#5c9090', '#8cb8b4'], hair: ['#3a1c0c', '#703814', '#a0561e', '#c87830', '#e8a050'], pants: ['#1c1814', '#3a3028', '#54463a', '#6e5e4e', '#8c7a66'] },
  parts: {
    front: [
      ...dressed('front', { upper: 'sig', thigh: 'pants', shin: 'pants' }),
      torso(7, [belly]),
      torso(7.2, [sh('wrap', [[-13, 24], [-17, 8], [-16, -15], [0, -17], [16, -15], [17, 8], [13, 24], [0, 22]], { bevel: 10 }), sh('wrap', [[-6, -2], [0, -3.4], [6, -2]], { r: 0.5, tone: 1 })]),
      torso(7.3, [sh('leather', [[-27.6, 1], [-14, -2.4], [0, -3.4], [14, -2.4], [27.6, 1]], { r: 1.7 })]),
      head([
        ...faceBase.slice(0, 2),
        sh('skin', both([[0, 1], [-14, 5], [-18, 16], [-18.4, 27], [-14, 38], [-6, 43.5]]), { bevel: 10 }),
        ...eyes(brows(2, 2, -0.6)),
        sh('mouth', [[-2, 5.4], [2.6, 4.6], [7.4, 5.4]], { r: 1.1, tone: 1, slot: 'mouth' }),
        sh('hair', [[2.6, 11.4], [-5, 11], [-11, 6], [-15, 8]], { r: [3.7, 1.7], tone: 3, slot: 'tash' }),
        sh('hair', [[2.8, 11.4], [10, 11], [15, 6], [18, 8]], { r: [3.7, 1.7], tone: 3, slot: 'tash' }),
      ]),
    ],
    back: [
      ...dressed('back', { upper: 'sig', thigh: 'pants', shin: 'pants' }),
      torso(6, [belly]),
      torso(6.2, [sh('leather', [[-27.6, 1], [0, -1], [27.6, 1]], { r: 1.7 }), sh('wrap', [[0, -1], [-4, -9]], { r: 1.6 }), sh('wrap', [[0, -1], [5, -8]], { r: 1.6 })]),
      head([...ears, sh('skin', both([[0, 1], [-14, 5], [-18.6, 18], [-18.4, 28], [-13, 39], [-6, 43.5]]), { bevel: 12 })]),
    ],
  },
};

const smock = sh('sig', both([[0, -13], [-12, -13], [-21, -11], [-17, 3], [-20, 15], [-25, 25], [-17, 34], [-7, 33]]), { bevel: 9 });
const child: HeroData = {
  id: 'child',
  name: 'child',
  ramps: { ...BASE, sig: ['#4a2408', '#8c4c14', '#c0742a', '#dc9a48', '#f4c47c'], hair: ['#1e0e08', '#47230f', '#6e3a18', '#935424', '#bb7636'] },
  parts: {
    front: [
      ...dressed('front', { upper: 'sig' }),
      torso(7, [smock]),
      torso(7.3, [sh('leather', [[-17, 2], [0, 0.4], [17, 2]], { r: 1.8 })]),
      head([
        ...faceBase,
        ...eyes(brows(1.4, 1, 0.6)),
        sh('mouth', [[-3, 9.4], [2.6, 6.8], [8.4, 9.4]], { r: 1.3, tone: 1, slot: 'mouth' }),
        sh('hair', mane(21, 26, 9, -4, 184, [[-17, 26], [-13, 30], [-9, 26], [-4, 30], [1, 26], [6, 30], [11, 26], [16, 30]]), { hard: true, tex: 'hair', pivot: [0, 36] }),
      ]),
    ],
    back: [
      ...dressed('back', { upper: 'sig' }),
      torso(6, [smock]),
      torso(6.2, [sh('leather', [[-17, 2], [0, 0.4], [17, 2]], { r: 1.8 })]),
      head([...ears, sh('hair', mane(20, 25, 13, -80, 260, [[0, 5]]), { hard: true, tex: 'hair', pivot: [0, 36], bevel: 12 })]),
    ],
  },
};

export const GUESTS = {
  braid: withBuild(woman, 'slim'),
  innkeep: withBuild(keeper, 'big'),
  child: withBuild(child, 'child'),
};
