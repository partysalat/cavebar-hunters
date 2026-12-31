// The four Heroes as data on the shared body.
import { ell, mirror, sh, type Shape, type V } from '../shapes.ts';
import { BASE, body, faceBase, features, grin, mane, withBuild, Z, type HeroData } from './body.ts';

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
          ...([[[-21, 17], [-12, 12.5], [-2, 13.5]], [[21, 17], [12, 12.5], [2, 13.5]]] as V[][]).map((p) => sh('sig', p, { r: 0.55, tone: 1, detail: true })),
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

export const HEROES = {
  borr: withBuild(borr, 'hero'),
  ulf: withBuild(ulf, 'hero'),
  tikk: withBuild(tikk, 'hero'),
  orm: withBuild(orm, 'hero'),
};
