// PROTOTYPE - throwaway (JK-41). The ten Guests of the slice as data on the shared skeleton.
import { ell, mirror, sh, type Ramps, type Shape, type V } from '../../src/draw/shapes.ts';
import { BASE, body, BUILDS, mane, withBuild, Z, type Build, type Hero, type Part, type Solid, type View } from '../../src/draw/heroes/body.ts';

// ---------- Colors. Each Tribe has the color of its Hero, but duller ----------
const TRIBE = {
  mountain: ['#2a1010', '#58241e', '#80382e', '#a05242', '#c07a62'],
  coast: ['#121c2a', '#28405a', '#426484', '#6488a4', '#94b4c6'],
  steppe: ['#382408', '#70501c', '#a07a30', '#c49c48', '#e0c27a'],
  forest: ['#141e12', '#2e4428', '#4a663c', '#6c8a54', '#9ab07a'],
};
const TAN = ['#2c1a10', '#5e3e26', '#8a6240', '#ae8458', '#ceaa7c'];
const DARKFUR = ['#16100e', '#30241e', '#4c3a30', '#685244', '#8a705c'];
const SKIN = {
  tan: ['#5a2a1a', '#9c5636', '#c67e54', '#dea274', '#f0c298'],
  brown: ['#3a1c14', '#6e3c28', '#945a3c', '#b47a54', '#d09c74'],
  pale: ['#6e3e34', '#b87c64', '#dca88c', '#f0c8ac', '#fce2cc'],
};

// ---------- Helpers ----------
const both = (pts: V[]): V[] => [...pts, ...mirror(pts).reverse()]; // from the lower middle up the left side
const stroke = (mat: string, pts: V[], r: number | [number, number], tone?: number): Shape => sh(mat, pts, { r, tone });
/** A hem with cut strips: a strip every `w` units, `len` long */
function fringe(mat: string, hem: V[], len: number, w = 2.6, tone?: number): Shape {
  const pts: V[] = [];
  for (let i = 0; i < hem.length - 1; i++) {
    const [a, b] = [hem[i], hem[i + 1]];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / w));
    for (let k = 0; k < n; k++) {
      const p = (t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const [u, v] = [p(k / n), p((k + 0.7) / n)];
      const l = len * (0.8 + 0.35 * ((k * 7 + i * 3) % 3) / 2);
      pts.push(u, [u[0] * 1.03, u[1] - l], [v[0] * 1.03, v[1] - l], v);
    }
  }
  return sh(mat, [...pts, ...[...hem].reverse().map(([x, y]): V => [x * 0.97, y + 2])], { hard: true, bevel: 2, tone });
}
interface Limbs { upper?: string; fore?: string; cuff?: string | false; thigh?: string; shin?: string; wrap?: string | false; foot?: string; noOff?: boolean; chest?: string }
/** The shared body without the clothes of the Heroes */
function bare(view: View, o: Limbs = {}): Part[] {
  return body(view)
    .filter((p) => (p.bone !== 'torso' || p.z === Z[view].torso) && !(o.noOff && /^(upper|fore|hand)O/.test(p.bone)))
    .map((p) => {
      if (p.bone === 'torso') return { ...p, shapes: p.shapes.slice(0, 1).map((s) => ({ ...s, mat: o.chest ?? 'sig' })) };
      const own = { upper: o.upper, fore: o.fore, thigh: o.thigh, shin: o.shin, foot: undefined, hand: undefined }[p.bone.slice(0, -1)];
      return {
        ...p,
        shapes: p.shapes.flatMap((s): Shape[] => {
          if (s.mat === 'cuff') return o.cuff === false ? [] : [{ ...s, mat: o.cuff ?? 'cuff' }];
          if (s.mat === 'wrap') return o.wrap === false ? [] : [{ ...s, mat: o.wrap ?? 'wrap' }];
          if (s.mat === 'leather') return o.foot && s.r ? [stroke('skin', [[3, -2], [3.4, -5.6]], 0.5, 1), stroke('skin', [[6.6, -1.6], [7, -5.4]], 0.5, 1), stroke('skin', [[9.8, -1.6], [10.4, -4.6]], 0.5, 1)] : [{ ...s, mat: o.foot ?? 'leather' }];
          return [{ ...s, mat: own && !s.detail ? own : s.mat }];
        }),
      };
    });
}
const on = (bone: string, z: number, shapes: Shape[]): Part => ({ bone, z, shapes });

/** A feather that leans by `lean` units at its tip */
const feather = (mat: string, len: number, lean: number, w = 3.6): Shape[] => [
  sh(mat, [[-1, 0], [lean * 0.3 - w, len * 0.35], [lean * 0.7 - w, len * 0.72], [lean, len], [lean * 0.75 + w, len * 0.68], [lean * 0.3 + w * 0.8, len * 0.3], [1, 0]], { bevel: 3 }),
  stroke('quill', [[0, -3], [lean * 0.35, len * 0.4], [lean * 0.85, len * 0.86]], 0.55, 1),
];
interface FaceOptions { brow?: [mat: string, r: number | [number, number], tone: number]; nose?: 'small' | 'big' | 'long'; jaw?: 'soft' | 'wide' | 'thin' | 'bald'; old?: number; paint?: Shape[]; cheeks?: boolean }
const JAWS: Record<string, V[]> = {
  soft: [[-15.6, 30], [-16.4, 18], [-12.4, 8.6], [-4, 3.6], [5.4, 3.6], [13.4, 8.6], [17.4, 18], [16.4, 30], [10, 38], [-9, 38]],
  wide: [[-16, 30], [-17.6, 18], [-16, 6], [-6, 1.6], [8, 1.6], [17, 6], [18.6, 18], [17, 30], [10, 38], [-9, 38]],
  thin: [[-14.6, 30], [-15, 18], [-12, 7], [-5, 1.6], [7, 1.6], [13.4, 7], [16, 18], [15.6, 30], [10, 38], [-9, 38]],
  bald: [[-15, 30], [-15.6, 18], [-12, 7], [-5, 1.6], [7, 1.6], [13.4, 7], [16.4, 18], [16, 30], [13, 39], [5, 44.4], [-4, 44.4], [-12, 39]],
};
function face({ brow = ['hair', 1.4, 1], nose = 'small', jaw = 'soft', old = 0, paint = [], cheeks }: FaceOptions): Shape[] {
  const line = (pts: V[], r = 0.5) => stroke('skin', pts, r, 1);
  return [
    sh('skin', ell(-16.6, 19, 3.8, 5), { bevel: 4 }),
    sh('skin', ell(18.4, 19, 3, 5), { bevel: 4 }),
    sh('skin', JAWS[jaw], { bevel: 9 }),
    ...(cheeks ? [sh('blush', ell(-8.6, 14, 3.4, 2.2), { tone: 2, line: false }), sh('blush', ell(12.4, 14, 3.2, 2.2), { tone: 2, line: false })] : []),
    ...paint,
    sh('white', ell(-6, 21.2, 4, 2.2), { tone: 2, slot: 'eyes' }),
    ...(old > 0 ? [line([[-9.6, 17.2], [-6, 16], [-2.6, 17]]), line([[6.6, 17], [10, 16], [13.6, 17.2]])] : []),
    ...(old > 1 ? [line([[-8, 31.6], [1, 30.4], [11, 31.6]]), line([[-6.4, 12], [-8.2, 7.4]]), line([[10.6, 12], [12.4, 7.4]])] : []),
    ...(nose === 'small'
      ? [sh('skin', [[0.6, 21], [-0.6, 16.4], [2.5, 14], [6, 16.4], [4.6, 21]], { bevel: 4, line: false }), stroke('skin', [[0, 15], [2.5, 13.8], [5.4, 15]], 0.7, 0)]
      : nose === 'big'
        ? [sh('skin', [[0, 22.6], [-3, 16], [-1.6, 12.4], [2.5, 12.2], [7, 12.4], [8.4, 16], [5, 22.6]], { bevel: 4 })]
        : [sh('skin', [[0.4, 22.8], [-1.4, 15], [1.4, 12.1], [5, 12.1], [6.6, 15], [4.8, 22.8]], { bevel: 3 })]),
    sh(brow[0], [[-11, 26], [-6, 27.6], [-1, 26]], { r: brow[1], tone: brow[2], slot: 'brows' }),
    sh('mouth', [[-2, 8], [2.6, 7], [7, 8]], { r: 1, tone: 1, slot: 'mouth' }),
  ];
}
const backEars = [sh('skin', ell(-16.6, 18, 3.4, 5)), sh('skin', ell(16.6, 18, 3.4, 5))];

const SIDE: V[] = [[-26, 13], [-8, 11], [4, 9.6], [14, 11.4], [24, 9.6], [30, 7], [36, 5]];
const thick = (k: number, belly = 0): V[] => SIDE.map(([y, d]) => [y, d * k + belly * Math.max(0, 1 - Math.abs(y - 8) / 16)]);

interface Person { name: string; ramps: Ramps; build: Build; front: Part[]; back: Part[]; solids?: Solid[] }
function person(id: string, p: Person): Hero {
  BUILDS[id] = p.build;
  return { ...withBuild({ id, name: p.name, ramps: { ...BASE, quill: ['#1c2836', '#2c3c50', '#48586c', '#68788a', '#98a4b0'], blush: ['#b04a3a', '#c86450', '#e08468', '#eaa084', '#f4b89c'], ...p.ramps }, parts: { front: p.front, back: p.back } }, id), solids: p.solids };
}
const ball = (mat: string, r: number, o: Partial<Shape> = {}, n = 10): Shape[] => [sh(mat, ell(0, 0, r, r, n), { bevel: r, ...o })];

// ---------- Granny Ash: Steppe. Small, bent, a stick, and her whole tent on her back ----------
const ashHem: V[] = [[-31, 8], [-17, -3], [0, -9], [17, -3], [31, 8]];
const ashPoncho = (back: boolean): Shape[] => [
  fringe('sig', ashHem, 8, 2.8),
  sh('sig', [[-6, 38], [-16, 35], [-27, 27], [-32, 16], ...ashHem, [32, 16], [27, 27], [16, 35], [6, 38]], { bevel: 6, tex: 'hide' }),
  stroke('roll', [[-29, 15], [-16, 5], [0, 0], [16, 5], [29, 15]], 2.2),
  stroke('wrap', [[-29, 18.4], [-16, 8.6], [0, 3.6], [16, 8.6], [29, 18.4]], 0.7),
  sh('wrap', [[-8, 39], [-17, 35], [-14, 30], [0, back ? 29 : 27], [14, 30], [17, 35], [8, 39]], { bevel: 4 }), stroke('wrap', [[-15, 33], [0, back ? 32 : 30], [15, 33]], 0.5, 1),
  ...(back ? [] : [-16, -8, 0, 8, 16].map((x) => sh('bone', ell(x, Math.abs(x) * 0.45 - 1.6, 1.5, 2), { bevel: 1.5 }))),
];
const ashSkirt = [sh('under', [[-13, 4], [-17, -12], [-18, -22], [-9, -24], [0, -22], [9, -24], [18, -22], [17, -12], [13, 4]], { bevel: 8, tex: 'hide' }), stroke('under', [[-5, -6], [-7, -21]], 0.6, 1), stroke('under', [[6, -6], [8, -21]], 0.6, 1)];
const ash = person('ash', {
  name: 'Granny Ash',
  ramps: { sig: TRIBE.steppe, under: TAN, skin: SKIN.tan, hair: ['#5e5a54', '#918c84', '#bab6ac', '#dcd8ce', '#f6f2e8'], cuff: BASE.wrap, roll: DARKFUR, roll2: TRIBE.steppe },
  build: { limb: 0.6, arm: 0.5, hand: 0.68, leg: 0.66, torso: 0.78, shoulder: 15, head: 0.94, muscles: false, height: 0.8, neck: -4, side: thick(1) },
  front: [
    ...bare('front', { cuff: 'cuff' }),
    on('torso', 7, ashSkirt),
    on('torso', 9.5, ashPoncho(false)),
    on('head', 10, [
      ...face({ jaw: 'soft', old: 2, nose: 'big', brow: ['hair', 1.5, 2], paint: [stroke('sig', [[2.5, 36], [2.5, 29]], 1.4, 2)] }),
      stroke('skin', [[-1.4, 5.4], [2.6, 4.8], [6.4, 5.4]], 0.5, 1),
      sh('hair', [[-17, 19], [-19, 31], [-13, 41], [0, 44], [14, 41], [20, 31], [18.6, 19], [16, 29], [9, 35], [2, 37.6], [-6, 35], [-14, 29]], { tex: 'hair', pivot: [1, 50] }),
    ]),
  ],
  back: [
    ...bare('back'),
    on('torso', 6, ashSkirt),
    on('torso', 8.7, ashPoncho(true)),
    on('head', 10, [...backEars, sh('hair', [[-16, 11], [-19, 28], [-13, 41], [0, 44], [13, 41], [19, 28], [16, 11], [7, 7], [-7, 7]], { tex: 'hair', pivot: [0, 48], bevel: 12 })]),
  ],
  solids: [
    { on: 'head', pts: [[-7, 46, 0]], shapes: [...ball('hair', 9.5, { tex: 'hair', pivot: [0, 3] })], z: 10.4 },
    { on: 'head', pts: [[-7, 42, -17], [-7, 51, 17]], mat: 'bone', r: [1.9, 1], z: 10.7 },
    // The rolled tent: hides around poles, with a pot
    { on: 'torso', pts: [[-17, 20, 36], [-17, 23, -38]], mat: 'wood', r: 1.5, z: 10.5 },
    {
      on: 'torso', pts: [[-19, 23, 0]], flat: 0.5, z: 10.8,
      shapes: [
        sh('roll', [[-28, -7], [-30, 2], [-27, 10], [-10, 12.6], [10, 12.6], [27, 10], [30, 2], [28, -7], [10, -10.6], [-10, -10.6]], { bevel: 11, tex: 'fur', jag: 1.8 }),
        sh('roll2', [[-20, -9.6], [-21, 2], [-19, 11.6], [-9, 12.8], [-10, 2], [-9, -10.8]], { bevel: 9, tex: 'hide' }),
        ...[-15, 14].map((x) => stroke('wrap', [[x, 12.6], [x + 1.6, 1], [x, -11]], 1.3)),
      ].map((q) => ({ ...q, pts: q.pts.map(([x, y]): V => [x * 1.16, y * 1.16]) })),
    },
    { on: 'torso', pts: [[-20, 2, 15]], flat: 0.9, z: 10.9, shapes: [stroke('wrap', [[0, 8], [0, 3]], 0.7), sh('stone', [[-6, 3.6], [-7.4, -3], [-4, -8], [4, -8], [7.4, -3], [6, 3.6]], { bevel: 6 }), stroke('stone', [[-6.6, 3.6], [6.6, 3.6]], 1.3, 3)] },
  ],
});

// ---------- Pebble: Mountain. A giant with a small head, long arms and round shoulders ----------
const pebbleHide = (back: boolean): Shape[] => [
  sh('sig', back
    ? [[0, -19], [-9, -16], [-18, -20], [-21, -8], [-18, 6], [-23, 16], [-27, 26], [-20, 34], [-8, 36], [8, 34], [18, 24], [22, 14], [18, 4], [20, -8], [18, -18], [9, -15]]
    : [[0, -16], [-9, -20], [-18, -17], [-20, -6], [-17, 5], [-20, 14], [-15, 22], [-4, 29], [8, 36], [20, 34], [27, 26], [23, 15], [18, 5], [21, -8], [18, -19], [9, -16]], { bevel: 12, tex: 'fur', jag: 3 }),
];
const pebbleRope = (back: boolean): Shape[] => [
  ...[0, 3.4].map((d) => stroke('wrap', back ? [[22, 29 - d], [4, 15 - d], [-18, 1 - d]] : [[-22, 29 - d], [-4, 15 - d], [18, 1 - d]], 1.7)),
  stroke('leather', [[-19, 0], [0, -2], [19, 0]], 2.2),
];
const pebble = person('pebble', {
  name: 'Pebble',
  ramps: { sig: TRIBE.mountain, skin: BASE.skin, hair: ['#120c0c', '#241a18', '#3a2c28', '#54423a', '#746054'], cuff: BASE.wrap },
  build: { limb: 1, arm: 1.12, hand: 1.18, leg: 1.02, torso: 1.2, shoulder: 28, head: 0.74, muscles: false, height: 1.24, neck: -7, side: thick(1.35, 4) },
  front: [
    ...bare('front', { cuff: 'cuff', chest: 'skin' }),
    on('torso', 7, pebbleHide(false)),
    on('torso', 7.3, pebbleRope(false)),
    on('head', 10, [
      ...face({ jaw: 'wide', cheeks: true, brow: ['hair', 1.7, 1] }),
      // a bowl cut, nearly over the eyes
      sh('hair', [[-18, 15], [-21, 27], [-16, 39], [0, 45], [16, 39], [22, 27], [19, 15], [16.6, 26], [12, 29], [7, 27.4], [2, 29.6], [-3, 27.4], [-8, 29.4], [-14, 26]], { tex: 'hair', pivot: [1, 46], jag: 0.8 }),
    ]),
  ],
  back: [
    ...bare('back', { chest: 'skin' }),
    on('torso', 6, pebbleHide(true)),
    on('torso', 6.3, pebbleRope(true)),
    on('head', 10, [...backEars, sh('hair', [[-18, 12], [-21, 27], [-15, 40], [0, 45], [15, 40], [21, 27], [18, 12], [6, 9], [-6, 9]], { tex: 'hair', pivot: [0, 42], bevel: 12, jag: 1 })]),
  ],
  solids: [
    // a collar of fur around the back of the neck, and a roped stone at the hip
    { on: 'torso', pts: [[-7, 31, 0]], flat: 0.7, z: 9.4, shapes: [sh('sig', [[-24, -7], [-25, 3], [-14, 8], [0, 9], [14, 8], [25, 3], [24, -7], [10, -9], [-10, -9]], { jag: 3, tex: 'fur', bevel: 8 })] },
    { on: 'torso', pts: [[2, -8, 19]], flat: 0.9, z: 7.8, shapes: [sh('stone', [[-6, 4], [-7, -3], [-2, -8], [5, -6], [7, 1], [3, 6]], { bevel: 6, tex: 'grain' }), stroke('wrap', [[-6, 1], [0, -1.6], [6.6, -1]], 1), stroke('wrap', [[0, 6], [0.6, -1], [1, -7.4]], 1)] },
  ],
});

// ---------- Sella: Coast. Slender, hair to the hips, a net with shells ----------
const sellaHair: Shape = sh('hair', [[-16, 32], [-21, 16], [-20, 0], [-23, -16], [-18, -32], [-8, -40], [0, -36], [9, -41], [18, -31], [22, -15], [19, 2], [21, 16], [17, 32]], { tex: 'hair', pivot: [0, 70], bevel: 12 });
const sellaSkirt = (back: boolean): Shape[] => [
  sh('sig', back ? [[-13, 5], [-18, -8], [-20, -23], [-8, -25], [6, -24], [20, -21], [18, -8], [13, 5]] : [[-13, 5], [-17, -8], [-20, -24], [-9, -26], [2, -21], [10, -11], [18, -7], [15, 5]], { bevel: 9, tex: 'hide' }),
  ...(back ? [] : [fringe('wrap', [[-19.6, -23], [-9, -25.4], [2, -20.6], [10, -10.8], [17.6, -7]], 3, 2.4)]),
  stroke('wrap', [[-13.6, 4], [0, 2.4], [13.6, 4]], 2),
];
const sellaNet = (back: boolean): Shape[] => {
  const hem: V[] = back ? [[-23, 14], [-10, 8], [6, 2], [22, 12]] : [[-23, 12], [-12, 4], [2, 9], [22, 16]];
  return [
    sh('net', [[-5, 36], [-16, 33], [-25, 24], ...hem, [25, 25], [16, 33], [5, 36]], { bevel: 9, tex: 'net' }),
    ...hem.slice(0, -1).flatMap((a, i) => [0.1, 0.6].map((t): V => [a[0] + (hem[i + 1][0] - a[0]) * t, a[1] + (hem[i + 1][1] - a[1]) * t - 1.6])).map(([x, y]) => sh('bone', [[x - 2, y + 1], [x, y + 2], [x + 2, y + 1], [x + 1, y - 2.2], [x - 1, y - 2.2]], { bevel: 2 })),
  ];
};
const sella = person('sella', {
  name: 'Sella',
  ramps: { sig: TRIBE.coast, net: ['#1a3040', '#3a6272', '#6a98a0', '#9cc0bc', '#c8dcd0'], skin: SKIN.brown, hair: ['#0e0a10', '#1e1620', '#322630', '#4c3c46', '#6e5c64'] },
  build: { limb: 0.6, arm: 0.5, hand: 0.58, leg: 0.6, torso: 0.72, shoulder: 15.5, head: 0.86, muscles: false, height: 0.98, neck: -3, side: thick(0.92) },
  front: [
    ...bare('front', { cuff: 'bone', wrap: false, foot: 'skin' }),
    on('torso', 6.5, [sh('sig', [[-14, -2], [-15, 8], [-20, 18], [-20, 28], [20, 28], [20, 18], [15, 8], [14, -2]], { bevel: 9, tex: 'hide' })]),
    on('torso', 7, sellaSkirt(false)),
    on('torso', 9.5, sellaNet(false)),
    on('head', 1, [sellaHair]),
    on('head', 10, [
      ...face({ jaw: 'soft', brow: ['hair', 1, 1], paint: [-1, 1].map((k) => sh('net', ell(2 + k * 10, 14.6, 1.1, 1.1), { tone: 3 })) }),
      sh('hair', [[-17, 12], [-20, 30], [-13, 41], [0, 45], [14, 41], [21, 30], [19, 8], [17, 20], [13, 31], [5, 37], [-3, 35], [-11, 30], [-15, 22]], { tex: 'hair', pivot: [6, 48] }),
      // one lock in front of the shoulder
      sh('hair', [[15, 20], [20, 10], [17, -4], [21, -18], [16, -28], [11, -16], [12, -2], [14, 10]], { tex: 'hair', pivot: [16, 60], bevel: 6 }),
    ]),
  ],
  back: [
    ...bare('back', { cuff: 'bone', wrap: false, foot: 'skin' }),
    on('torso', 5.5, [sh('sig', [[-14, -2], [-15, 8], [-20, 18], [-20, 28], [20, 28], [20, 18], [15, 8], [14, -2]], { bevel: 9, tex: 'hide' })]),
    on('torso', 6, sellaSkirt(true)),
    on('torso', 8.7, sellaNet(true)),
    on('head', 10, [...backEars, sellaHair, sh('hair', [[-18, 14], [-20, 30], [-13, 41], [0, 45], [13, 41], [20, 30], [18, 14], [0, 8]], { tex: 'hair', pivot: [0, 46], line: false, bevel: 12 })]),
  ],
  solids: [
    { on: 'head', pts: [[-3, 33, 17]], flat: 0.9, z: 10.8, shapes: [sh('bone', [[-5, -3], [-5.6, 3], [0, 6.4], [5.6, 3], [5, -3], [0, -5]], { bevel: 4 }), ...[-2.6, 0, 2.6].map((x) => stroke('bone', [[x * 0.4, -4], [x, 4.6]], 0.45, 1))] },
  ],
});

// ---------- Mulch: a Spirit of the Forest. Old, thin, with a long beard and mushrooms ----------
const mulchCoat = (back: boolean): Shape[] => [
  sh('sig', [[-5, 37], [-17, 33], [-27, 23], [-24, 8], [-22, -8], [-26, -24], [-14, -20], [-4, -27], [6, -21], [17, -27], [25, -19], [21, -6], [23, 8], [27, 23], [17, 33], [5, 37]], { bevel: 11, tex: 'leaves', jag: 2.4 }),
  ...(back ? [] : [sh('under', [[-3, 30], [-5, 8], [-8, -18], [0, -22], [8, -17], [5, 8], [3, 30]], { bevel: 6, tex: 'grass' })]),
];
const shroom = (k: number): Shape[] => [sh('bone', [[-1.8 * k, -4 * k], [-1.4 * k, 2 * k], [1.4 * k, 2 * k], [1.8 * k, -4 * k]], { bevel: 2 }), sh('wrap', [[-6 * k, 1 * k], [-4.4 * k, 5 * k], [0, 6.6 * k], [4.4 * k, 5 * k], [6 * k, 1 * k], [0, 0.2 * k]], { bevel: 4 })];
const mulch = person('mulch', {
  name: 'Mulch',
  ramps: { sig: TRIBE.forest, under: TAN, hair: ['#5a6a5a', '#8ca08c', '#b8c8b4', '#d8e4d0', '#f4faec'], skin: SKIN.pale },
  build: { limb: 0.6, arm: 0.5, hand: 0.74, leg: 0.6, torso: 0.74, shoulder: 15.5, head: 0.96, muscles: false, height: 0.94, neck: -4, side: thick(0.95) },
  front: [
    ...bare('front', { upper: 'sig', cuff: false, wrap: false }),
    on('torso', 7, mulchCoat(false)),
    on('head', 10, [
      ...face({ jaw: 'bald', old: 2, nose: 'long', brow: ['hair', [2.6, 1.5], 3] }),
      sh('hair', [[-16, 14], [-14, 4], [-9, -4], [-4, -18], [-1, -30], [3, -38], [5, -28], [8, -16], [12, -4], [16, 4], [17, 14], [12, 9.6], [3, 11.5], [-6, 9.6]], { tex: 'hair', pivot: [2, 50], jag: 1, slot: 'beard' }),
      sh('mouth', [[-2, 8], [2.6, 7], [7, 8]], { r: 1, tone: 1, slot: 'mouth' }),
      // hair only at the sides, and a bald top
      sh('hair', [[-15, 32], [-20, 33], [-25, 24], [-24, 12], [-19, 6], [-16, 14], [-16.4, 24]], { tex: 'hair', pivot: [-10, 40], jag: 1.6 }),
      sh('hair', [[16.4, 32], [21, 33], [26, 24], [25, 12], [20, 6], [17.4, 14], [17.6, 24]], { tex: 'hair', pivot: [12, 40], jag: 1.6 }),
    ]),
  ],
  back: [
    ...bare('back', { upper: 'sig', cuff: false, wrap: false }),
    on('torso', 6, mulchCoat(true)),
    on('head', 10, [
      ...backEars,
      sh('skin', both([[0, 20], [-14, 24], [-15, 35], [-8, 43], [-2, 44.4]]), { bevel: 10 }),
      sh('hair', [[-17, 33], [-25, 24], [-24, 8], [-12, 0], [0, -3], [12, 0], [24, 8], [25, 24], [17, 33], [0, 29]], { tex: 'hair', pivot: [0, 46], jag: 1.6, bevel: 10 }),
    ]),
  ],
  solids: [
    { on: 'torso', pts: [[-2, 33, 21]], shapes: shroom(1.25), z: 9.3 },
    { on: 'torso', pts: [[3, 32, 14]], shapes: shroom(0.8), z: 9.5 },
    { on: 'torso', pts: [[-4, 31, -20]], shapes: shroom(0.95), z: 9.3 },
  ],
});

// ---------- The Stranger: no Tribe. A cape of pale grass in three steps, and no arms visible ----------
const tier = (w0: number, y0: number, w1: number, y1: number): Shape[] => [
  fringe('sig', [[-w1, y1 + 3], [-w1 * 0.5, y1], [0, y1 - 1], [w1 * 0.5, y1], [w1, y1 + 3]], 4.4, 2.2),
  sh('sig', [[-w0, y0], [-(w0 + w1) * 0.53, (y0 + y1) / 2], [-w1, y1 + 3], [-w1 * 0.5, y1], [0, y1 - 1], [w1 * 0.5, y1], [w1, y1 + 3], [(w0 + w1) * 0.53, (y0 + y1) / 2], [w0, y0]], { bevel: 9, tex: 'grass' }),
];
const strangerCape = [...tier(25, 8, 33, -21), ...tier(25, 24, 33, 0), ...tier(12, 38, 31, 17)];
// A cord with one small sign of each Tribe: bone, shell, knot and leaf
const signs: Shape[] = [
  stroke('leather', [[-15, 28], [-8, 22], [0, 20], [8, 22], [15, 28]], 0.9, 1),
  sh('bone', [[-11, 25], [-8.6, 25], [-9.4, 18]], { hard: true, bevel: 2 }),
  sh('shell', [[-5, 22], [-3, 23], [-1, 22], [-2, 18.4], [-4, 18.4]], { bevel: 2 }),
  sh('knot', ell(3, 20, 2, 2.2), { bevel: 2 }),
  sh('leaf', [[8, 23], [10.6, 20], [9.4, 16], [6.8, 19]], { bevel: 2 }),
];
const stranger = person('stranger', {
  name: 'The Stranger',
  ramps: { sig: ['#38343a', '#77716f', '#a8a198', '#cec7b8', '#ece6d6'], skin: SKIN.tan, hair: ['#1c100e', '#3a221c', '#58362a', '#7a4e3c', '#a07058'], streak: ['#8c8884', '#c4beb6', '#e6e0d6', '#f6f2ea', '#ffffff'], shell: TRIBE.coast, knot: TRIBE.steppe, under: TAN },
  build: { limb: 0.62, arm: 0.54, hand: 0.68, leg: 0.68, torso: 0.86, shoulder: 17, head: 0.87, muscles: false, height: 1, neck: -3, side: thick(1.15) },
  front: [
    ...bare('front', { upper: 'sig', cuff: false, wrap: 'under', noOff: true }),
    on('torso', 9.5, strangerCape),
    on('torso', 9.7, signs),
    on('head', 10, [
      ...face({ jaw: 'soft', brow: ['hair', 1.3, 1] }),
      // rough hair to the jaw, parted at the side, with one white lock
      sh('hair', [[-15, 7], [-19, 4], [-20, 9], [-24, 10], [-22, 17], [-23, 30], [-16, 41], [-4, 46], [9, 45], [19, 38], [24, 27], [22.6, 16], [25, 9], [20.6, 9], [19, 4], [16, 8], [17, 20], [14, 29], [7, 33], [-3, 38], [-9, 31], [-14.6, 26]], { tex: 'hair', pivot: [-4, 44] }),
      sh('streak', [[-3, 45], [5, 42], [13, 36], [18, 26], [18.6, 14], [16.4, 9], [17, 20], [14, 29], [7, 33.6], [-3, 38.6]], { tex: 'hair', pivot: [-4, 44], bevel: 4 }),
    ]),
  ],
  back: [
    ...bare('back', { upper: 'sig', cuff: false, wrap: 'under', noOff: true }),
    on('torso', 8.7, strangerCape),
    on('head', 10, [...backEars, sh('hair', [[-19, 5], [-24, 9], [-22, 28], [-15, 41], [0, 45.5], [15, 41], [22, 28], [24, 9], [19, 5], [15, 7], [10, 1], [5, 5], [0, 0], [-5, 5], [-10, 1], [-15, 7]], { tex: 'hair', pivot: [0, 42], bevel: 12 })]),
  ],
});

// ---------- Dash: Steppe. Always in front of their own hair ----------
const dashTunic = (back: boolean): Shape[] => [
  fringe('sig', [[-18, -4], [-9, -7], [0, -8], [9, -7], [18, -4]], 7, 2.8),
  sh('sig', [[-5, 36], [-15, 33], [-22, 27], [-18, 14], [-14, 4], [-18, -4], [-9, -7], [0, -8], [9, -7], [18, -4], [14, 4], [18, 14], [22, 27], [15, 33], [5, 36]], { bevel: 9, tex: 'hide' }),
  ...(back ? [] : [stroke('wrap', [[-5, 34], [0, 24], [5, 34]], 0.9, 1), stroke('skin', [[0, 33], [0, 28]], [2.6, 0.8])]),
  stroke('wrap', [[-14.4, 4], [0, 2.4], [14.4, 4]], 1.9),
  stroke('leather', back ? [[18, 30], [0, 16], [-15, 5]] : [[-18, 30], [0, 16], [15, 5]], 1.5),
];
const dash = person('dash', {
  name: 'Dash',
  ramps: { sig: TRIBE.steppe, skin: SKIN.tan, hair: ['#2a1008', '#54240e', '#803c18', '#a85a28', '#cc8244'], band: TRIBE.mountain.map((_, i) => ['#5a2408', '#98481a', '#c86c2c', '#e4924a', '#f8bc7c'][i]) },
  build: { limb: 0.6, arm: 0.52, hand: 0.6, leg: 0.74, torso: 0.72, shoulder: 15.5, head: 0.85, muscles: false, height: 0.95, neck: -3, side: thick(0.85) },
  front: [
    ...bare('front', { wrap: 'wrap' }),
    on('torso', 7, dashTunic(false)),
    on('head', 10, [
      ...face({ jaw: 'thin', brow: ['hair', 1.3, 1], paint: [stroke('band', [[-13, 15], [-5, 13.6]], 1, 2), stroke('band', [[16, 15], [9.6, 13.6]], 1, 2)] }),
      sh('hair', [[-16, 20], [-19, 31], [-13, 41], [0, 44], [14, 41], [20, 31], [18, 20], [16, 30], [8, 34], [-1, 33], [-9, 34], [-14, 29]], { tex: 'hair', pivot: [0, 20] }),
      stroke('band', [[-17.4, 31], [-8, 34], [2, 35], [11, 34], [18.4, 31]], 1.9),
    ]),
  ],
  back: [
    ...bare('back'),
    on('torso', 6, dashTunic(true)),
    on('head', 10, [...backEars, sh('hair', [[-16, 12], [-19, 28], [-13, 41], [0, 44], [13, 41], [19, 28], [16, 12], [0, 7]], { tex: 'hair', pivot: [0, 32], bevel: 12 }), stroke('band', [[-18, 31], [-8, 33], [8, 33], [18, 31]], 1.9)]),
  ],
  solids: [
    { on: 'head', pts: [[-15, 34, 0], [-26, 39, 1], [-38, 36, -1], [-52, 40, 1]], mat: 'hair', r: [6.4, 1.4], sway: true },
    { on: 'head', pts: [[-17, 32, 3], [-30, 28, 7], [-42, 30, 5], [-54, 25, 8]], mat: 'band', r: [1.7, 1.2], sway: true },
    { on: 'head', pts: [[-17, 31, -3], [-28, 24, -7], [-40, 24, -6], [-50, 18, -9]], mat: 'band', r: [1.7, 1.2], sway: true },
    { on: 'torso', pts: [[-6, 1, -16]], flat: 0.9, z: 7.8, shapes: [sh('leather', [[-7, 5], [-8, -5], [-4, -9], [4, -9], [8, -5], [7, 5]], { bevel: 6, tex: 'hide' }), sh('leather', [[-7.6, 5.6], [-6, -1], [0, -3.4], [6, -1], [7.6, 5.6]], { bevel: 4 }), sh('bone', ell(0, -2.6, 1.5, 1.5), { bevel: 1.5 })] },
  ],
});

// ---------- Pip: Steppe. A child in clothes that are much too big, painted like Ulf ----------
const pipHem: V[] = [[-25, -14], [-13, -19], [0, -21], [13, -19], [25, -14]];
const pipPoncho = (back: boolean): Shape[] => [
  fringe('sig', pipHem, 4.4, 3.2),
  sh('sig', [[-7, 37], [-17, 34], [-24, 24], [-24, 6], ...pipHem, [24, 6], [24, 24], [17, 34], [7, 37]], { bevel: 10, tex: 'hide' }),
  sh('fur2', [[-10, 39], [-21, 35], [-27, 27], [-15, 22], [0, back ? 16 : 20], [15, 22], [27, 27], [21, 35], [10, 39]], { bevel: 8, tex: 'fur', jag: 2.6 }),
  ...(back ? [] : [sh('wrap', [[4, 6], [5, -3], [14, -2], [13, 7]], { bevel: 5, hard: true }), ...([[3, 4, 6, 4.4], [12, 7.6, 12.4, 4.8], [4, -1, 7, -1]] as number[][]).map(([a, b, c, d]) => stroke('leather', [[a, b], [c, d]], 0.6, 0))]),
];
const pip = person('pip', {
  name: 'Pip',
  ramps: { white2: ['#4a525c', '#98a2aa', '#c8ced0', '#e6eae8', '#ffffff'], sig: TRIBE.steppe, fur2: TAN, skin: SKIN.tan, hair: ['#3a2008', '#6c4414', '#9a6a26', '#c09040', '#e0b868'], paint: ['#1f4a78', '#2f6ea6', '#3f86c0', '#5aa0d4', '#86c0e4'] },
  build: { limb: 0.66, arm: 0.6, hand: 0.74, leg: 0.72, torso: 0.8, shoulder: 15, head: 1.1, muscles: false, height: 0.64, neck: -4, side: thick(1.1) },
  front: [
    ...bare('front', { upper: 'sig', cuff: 'fur2' }),
    on('torso', 7, pipPoncho(false)),
    on('head', 10, [
      ...face({ jaw: 'soft', brow: ['hair', 1.5, 1], paint: [sh('paint', [[-13, 18], [-4, 16.6], [-7, 12.6], [-11, 10.4]], { tone: 2 }), sh('paint', [[7, 17], [15.6, 17.6], [14, 11.4], [10, 9.6]], { tone: 2 }), stroke('paint', [[4, 37], [6, 29]], [2.2, 1.2], 2)] }),
      sh('hair', mane(20, 24, 8, 2, 178, [[-16, 24], [-13, 31], [-8, 29], [-3, 33], [2, 30], [7, 34], [12, 30], [17, 24]]), { hard: true, tex: 'hair', pivot: [0, 30] }),
    ]),
  ],
  back: [
    ...bare('back', { upper: 'sig', cuff: 'fur2' }),
    on('torso', 8.7, pipPoncho(true)),
    on('head', 10, [...backEars, sh('hair', mane(20, 24, 12, -70, 250, [[0, 6]]), { hard: true, tex: 'hair', pivot: [0, 34], bevel: 12 })]),
  ],
  solids: [
    // a tuft like a small palm tree, and one large feather
    { on: 'head', pts: [[-2, 43, 0]], z: 10.7, shapes: [sh('hair', [[-3, 0], [-8, 9], [-14, 9], [-7, 15], [-5, 20], [0, 15], [5, 21], [7, 14], [14, 10], [8, 8], [3, 0]], { hard: true, tex: 'hair', pivot: [0, -4], bevel: 5 }), stroke('wrap', [[-3, 1.4], [3, 1.4]], 1.8)] },
    { on: 'head', pts: [[-8, 34, -13]], flat: 0.7, z: 10.5, shapes: feather('white2', 26, 12, 4) },
  ],
});

// ---------- Flint: Mountain. Short and wide, under the head of a bear ----------
const flintCoat = (back: boolean): Shape[] => [
  sh('fur2', both([[0, back ? -18 : -14], [-9, -20], [-20, -18], [-25, -6], [-25, 8], [-29, 20], [-26, 31], [-12, 37]]), { bevel: 13, tex: 'fur', jag: 3.2 }),
  ...(back ? [] : [sh('sig', both([[0, -15], [-8, -17], [-11, -6], [-11, 10], [-9, 24], [-4, 30]]), { bevel: 9, tex: 'hide' }), ...[16, 8, 0].map((y) => stroke('bone', [[-5, y + 0.6], [5, y - 0.6]], 1.6))]),
  stroke('leather', [[-25, 0], [-12, -2.4], [0, -3], [12, -2.4], [25, 0]], 2.4),
  ...(back ? [] : [sh('bone', ell(0, -3, 4.4, 3.8), { bevel: 3 })]),
];
const flint = person('flint', {
  name: 'Flint',
  ramps: { sig: TRIBE.mountain, fur2: DARKFUR, skin: BASE.skin, hair: ['#2e2c30', '#56545a', '#807e84', '#a8a6aa', '#d0ced0'], cuff: TRIBE.mountain },
  build: { limb: 0.95, arm: 1, hand: 1.06, leg: 0.92, torso: 1.1, shoulder: 23, head: 0.95, muscles: false, height: 0.8, neck: -8, side: thick(1.35, 3) },
  front: [
    ...bare('front', { upper: 'skin', cuff: 'cuff' }),
    on('torso', 7, flintCoat(false)),
    on('head', 10, [
      ...face({ jaw: 'wide', old: 1, nose: 'big', brow: ['hair', [2.4, 3], 1] }),
      sh('hair', [[2.6, 11], [-5, 11], [-12, 6], [-15, -3], [-11, -9], [-8, -1], [-2, 5.4]], { tex: 'hair', pivot: [2, 20], bevel: 5, slot: 'tash' }),
      sh('hair', [[2.6, 11], [10, 11], [17, 6], [20, -3], [16, -9], [13, -1], [7, 5.4]], { tex: 'hair', pivot: [2, 20], bevel: 5, slot: 'tash' }),
      // the hood, with the nose of the bear over the forehead
      sh('fur2', [[-17, 4], [-23, 12], [-23, 32], [-14, 44], [0, 48], [15, 44], [24, 32], [24, 12], [18, 4], [17, 22], [12, 30], [2, 32], [-8, 30], [-15.6, 22]], { tex: 'fur', jag: 2.2, bevel: 9 }),
      sh('fur2', [[-7, 40], [-7, 32], [1, 28.4], [9, 32], [9, 40], [1, 43]], { bevel: 7, tex: 'fur' }),
      sh('dark', ell(1, 31.4, 3.2, 2), { tone: 1 }),
      sh('dark', ell(-9, 40, 1.3, 1.5), { tone: 0 }),
      sh('dark', ell(11, 40, 1.3, 1.5), { tone: 0 }),
    ]),
  ],
  back: [
    ...bare('back', { cuff: 'cuff' }),
    on('torso', 8.7, flintCoat(true)),
    on('head', 10, [...backEars, sh('fur2', [[-20, 2], [-24, 20], [-22, 34], [-14, 44], [0, 48], [14, 44], [22, 34], [24, 20], [20, 2], [8, -3], [-8, -3]], { tex: 'fur', jag: 2.4, bevel: 13 })]),
  ],
  solids: [-1, 1].map((k): Solid => ({ on: 'head', pts: [[-2, 46, 16 * k]], z: 10.5, shapes: [...ball('fur2', 6.6, { tex: 'fur', jag: 1.2 }), sh('sig', ell(0, -0.6, 3, 3), { tone: 1 })] })),
});

// ---------- Merle: Coast. Long and thin, with feathers like a cheeky bird ----------
const merleSkirt = (back: boolean): Shape[] => [
  ...[-17, -8.5, 0, 8.5, 17].map((x, i) => sh(i % 2 ? 'sig' : 'white2', [[x * 0.7 - 4.4, 4], [x - 5.6, -8], [x * 1.08, -18 + Math.abs(x) * 0.18], [x + 5.6, -8], [x * 0.7 + 4.4, 4]], { bevel: 5 })),
  ...[-17, -8.5, 0, 8.5, 17].map((x) => stroke('sig', [[x * 0.75, 2], [x * 1.05, -14]], 0.45, 0)),
  stroke('wrap', [[-13.6, 4], [0, 2.6], [13.6, 4]], 2),
  ...(back ? [] : [sh('bone', ell(5, 2.6, 2.6, 3), { bevel: 2 })]),
];
const merleTop = sh('sig', [[-4, 34], [-14, 32], [-20, 26], [-17, 14], [-13, 3], [13, 3], [17, 14], [20, 26], [14, 32], [4, 34]], { bevel: 8, tex: 'hide' });
const merle = person('merle', {
  name: 'Merle',
  ramps: { sig: TRIBE.coast, net: ['#1a3040', '#3a6272', '#6a98a0', '#9cc0bc', '#c8dcd0'], white2: ['#4a525c', '#98a2aa', '#c8ced0', '#e6eae8', '#ffffff'], skin: SKIN.pale, hair: ['#0a0e16', '#18222e', '#283848', '#405668', '#647e90'] },
  build: { limb: 0.55, arm: 0.44, hand: 0.58, leg: 0.56, torso: 0.68, shoulder: 14.5, head: 0.82, muscles: false, height: 1.06, neck: -2, side: thick(0.8) },
  front: [
    ...bare('front', { cuff: 'net', wrap: false, foot: 'skin' }),
    on('torso', 7, [merleTop, ...merleSkirt(false)]),
    // the net as a scarf, with a long end
    on('torso', 9.5, [sh('net', [[13, 30], [17, 16], [15, 0], [8, 1], [9, 16], [4, 28]], { bevel: 5, tex: 'net' }), sh('net', [[-8, 38], [-18, 34], [-19, 28], [-8, 23], [4, 22], [16, 26], [19, 32], [12, 38]], { bevel: 6, tex: 'net' })]),
    on('head', 10, [
      ...face({ jaw: 'thin', brow: ['hair', 1.3, 1], cheeks: true, paint: [sh('net', ell(-9, 11, 1, 1), { tone: 3 }), sh('net', ell(13, 11, 1, 1), { tone: 3 })] }),
      sh('hair', mane(20, 27, 7, 4, 176, [[-16, 20], [-14, 29], [-8, 33], [-1, 28], [3, 33], [10, 29], [15, 31], [17.6, 20]]), { hard: true, tex: 'hair', pivot: [0, 22] }),
    ]),
  ],
  back: [
    ...bare('back', { cuff: 'net', wrap: false, foot: 'skin' }),
    on('torso', 6, [merleTop, ...merleSkirt(true)]),
    on('torso', 9.5, [sh('net', [[-10, 38], [-19, 33], [-18, 26], [-6, 22], [6, 22], [18, 26], [19, 33], [10, 38]], { bevel: 6, tex: 'net' })]),
    on('head', 10, [...backEars, sh('hair', mane(20, 26.5, 10, -50, 230, [[0, 8]]), { hard: true, tex: 'hair', pivot: [0, 26], bevel: 12 })]),
  ],
  solids: [
    { on: 'head', pts: [[-9, 37, 0]], flat: 0.75, z: 10.4, shapes: feather('sig', 24, 2, 4) },
    { on: 'head', pts: [[-7, 36, 8]], flat: 0.75, z: 10.5, shapes: feather('white2', 21, -10) },
    { on: 'head', pts: [[-7, 36, -8]], flat: 0.75, z: 10.5, shapes: feather('white2', 17, 12) },
    ...[-1, 1].map((k): Solid => ({ on: 'head', pts: [[0, 9, 18 * k]], z: 10.7, shapes: [sh('bone', [[-3, 3], [0, 4.4], [3, 3], [2, -3.4], [-2, -3.4]], { bevel: 2 })] })),
  ],
});

// ---------- Nettle: Forest. Tall and narrow, a coat of bark and a crown of branches ----------
const nettleCoat = (back: boolean): Shape[] => {
  const strips = [-17, -10, -3.4, 3.4, 10, 17];
  return [
    sh('bark', both([[0, -26], [-10, -27], [-20, -25], [-18, -8], [-15, 6], [-18, 18], [-21, 27], [-12, 35], [-4, 37]]), { bevel: 9, tex: 'grain' }),
    ...strips.map((x, i) => sh('bark', [[x * 0.72 - 3, 12], [x - 4, -10], [x * 1.1 - 3.6, -27 + (i % 3) * 2.6], [x * 1.1 + 3.6, -25 + (i % 2) * 3], [x + 4, -10], [x * 0.72 + 3, 12]], { bevel: 4, tex: 'grain' })),
    stroke('sig', [[-15.4, 7], [0, 5], [15.4, 7]], 2),
    ...(back ? [] : [stroke('sig', [[4, 5], [6, -10]], 1.3), stroke('sig', [[2, 5], [0, -7]], 1.3)]),
  ];
};
const leafRing = (back: boolean): Shape[] => {
  const n = 9;
  return Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(b - 4) - Math.abs(a - 4)).map((i) => {
    const x = (i / (n - 1)) * 2 - 1;
    const [cx, top] = [x * 15, 35 - (1 - x * x) * (back ? 4 : 7)];
    const [tx, ty] = [x * 29, top - 15 + Math.abs(x) * 7];
    return sh('sig', [[cx - 3, top], [(cx + tx) / 2 - 5, (top + ty) / 2], [tx, ty], [(cx + tx) / 2 + 5, (top + ty) / 2 - 1], [cx + 3, top]], { bevel: 5 });
  });
};
const branch = (k: number): Solid[] => [
  { on: 'head', pts: [[-2, 38, 9 * k], [-3, 47, 15 * k], [-5, 54, 25 * k], [-4, 62, 29 * k]], mat: 'bark', r: [2.3, 1], z: 10.5 },
  { on: 'head', pts: [[-3, 48, 16 * k], [-2, 57, 14 * k], [-4, 63, 18 * k]], mat: 'bark', r: [1.7, 0.9], z: 10.5 },
  { on: 'head', pts: [[-5, 53, 23 * k], [-6, 54, 33 * k]], mat: 'bark', r: [1.4, 0.8], z: 10.5 },
  ...([[-4, 62, 29], [-6, 55, 33], [-4, 62, 18]] as [number, number, number][]).map(([f, u, s], i): Solid => ({ on: 'head', pts: [[f, u, s * k]], z: 10.55, flat: 0.8, shapes: [sh('leaf2', [[-3.4, -1], [-1.6 + i * 0.4, 3], [0.4, 5.4], [2.8, 2], [3.2, -1.6], [0, -3]], { bevel: 3 })] })),
];
const nettle = person('nettle', {
  name: 'Nettle',
  ramps: { sig: TRIBE.forest, leaf2: ['#1c2c12', '#44602a', '#6e8c40', '#98b25c', '#c2d088'], bark: ['#1a1410', '#3c3028', '#5c4c3e', '#7c6a58', '#a09078'], skin: SKIN.pale, hair: ['#4e5048', '#7e8276', '#a8ac9e', '#ccd0c2', '#eceee2'] },
  build: { limb: 0.58, arm: 0.5, hand: 0.68, leg: 0.6, torso: 0.74, shoulder: 15.5, head: 0.82, muscles: false, height: 1.1, neck: -1, side: thick(0.9) },
  front: [
    ...bare('front', { upper: 'bark', fore: 'bark', cuff: 'sig', chest: 'bark', thigh: 'bark', shin: 'bark', wrap: 'sig' }),
    on('torso', 7, nettleCoat(false)),
    on('torso', 9.5, leafRing(false)),
    on('head', 1, [sh('hair', [[-15, 32], [-19, 10], [-18, -14], [-10, -18], [10, -18], [18, -14], [19, 10], [15, 32]], { tex: 'hair', pivot: [0, 90], bevel: 8 })]),
    on('head', 10, [
      ...face({ jaw: 'thin', old: 2, nose: 'long', brow: ['hair', [1, 1.8], 1], paint: [stroke('sig', [[2.5, 9.6], [2.5, 2]], 1.5, 3)] }),
      // straight hair with a parting in the middle
      sh('hair', [[2, 42], [-10, 42], [-18, 34], [-21, 18], [-20, -8], [-14, -12], [-13, 6], [-14.6, 20], [-10, 31]], { tex: 'hair', pivot: [0, 70], bevel: 6 }),
      sh('hair', [[2, 42], [12, 42], [19, 34], [22, 18], [21, -8], [15, -12], [14, 6], [15.8, 20], [12, 31]], { tex: 'hair', pivot: [3, 70], bevel: 6 }),
      stroke('bark', [[-16, 33], [-7, 37], [2, 38], [11, 37], [17.4, 33]], 2),
    ]),
  ],
  back: [
    ...bare('back', { upper: 'bark', fore: 'bark', cuff: 'sig', chest: 'bark', thigh: 'bark', shin: 'bark', wrap: 'sig' }),
    on('torso', 8.6, nettleCoat(true)),
    on('torso', 9.5, leafRing(true)),
    on('head', 10, [...backEars, sh('hair', [[-20, -12], [-21, 18], [-18, 34], [-10, 42], [0, 43.4], [10, 42], [18, 34], [21, 18], [20, -12], [7, -18], [-7, -18]], { tex: 'hair', pivot: [0, 80], bevel: 9 }), stroke('bark', [[-17, 33], [-7, 36], [7, 36], [17, 33]], 2)]),
  ],
  solids: [...branch(1), ...branch(-1)],
});

export const PEOPLE = { ash, pebble, sella, mulch, stranger, dash, pip, flint, merle, nettle };
