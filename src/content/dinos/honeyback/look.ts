import type { Bone, DinoAttack, DinoDrawing, DinoKey, DinoLook, DinoMove, Shape, V } from '../../../draw/index.ts';
import { DINO_RAMPS, HOP, STAGGER, big, claw, cut, ell, eye, eyeEnd, flung, fourLegs, hash, pair, sh, sym } from '../../../draw/index.ts';

// Honeyback turns its back to the target. Three signs tell the player what comes: the turned back,
// the tail with the spikes that stands up, and the tail that shakes two times. (A flat head cannot look back over the shoulder: it folds.) `turn` = degrees that the whole Dino has turned.
const pace4 = (a: 'L' | 'R', f: number, move: number): DinoKey[] => {
  const b = a === 'L' ? 'R' : 'L';
  return [
    { f, ease: 'in', stomp: true, move, 'hips.y': -5, 'neck.p': -10, 'head.p': 6, [`F${a}.x`]: 10, [`B${b}.x`]: 10, [`F${b}.x`]: -8, [`B${a}.x`]: -8, sx: 1.03, sy: 0.96 },
    { f: f + 1, ease: 'out', move: move + 12, 'hips.y': 1, 'neck.p': -4, [`F${b}.y`]: 9, [`B${a}.y`]: 9, sx: 0.99, sy: 1.02 },
  ];
};
const looksBack = { 'neck.w': -10, 'head.w': -8, 'neck.p': 8, 'head.p': 2 };
const tailUp = (w: number) => ({ 'tail1.p': -34, 'tail2.p': -20, 'tail3.p': -8, 'tail1.w': -22, 'tail2.w': -16 + w * 0.4, 'tail3.w': -12 + w });
const SWING: DinoMove = {
  start: [
    { f: 0, move: -104 },
    ...pace4('L', 2, -76),
    ...pace4('R', 4, -44),
    { f: 6, ease: 'out', move: -14, turn: 62, 'hips.y': 2, 'neck.w': 10, 'tail1.w': 14, 'FL.y': 12, 'FR.y': 8, 'BL.x': 4, 'tail1.p': -10, sx: 0.98, sy: 1.04 },
    { f: 8, ease: 'in', stomp: true, move: 0, turn: 138, 'hips.y': -9, ...looksBack, ...tailUp(0), 'tail1.w': 6, sx: 1.05, sy: 0.92 },
    { f: 10, ease: 'out', move: 0, turn: 134, 'hips.y': -5, 'hips.p': 4, ...looksBack, ...tailUp(-24) },
    { f: 11, move: 0, turn: 134, 'hips.y': -5, 'hips.p': 4, ...looksBack, ...tailUp(24) },
    { f: 12, move: 0, turn: 133, 'hips.y': -5, 'hips.p': 4, ...looksBack, ...tailUp(-24) },
    { f: 13, move: 0, turn: 132, 'hips.y': -6, 'hips.p': 4, ...looksBack, ...tailUp(20) },
    { f: 15, ease: 'out', tremble: 0.6, move: 0, turn: 122, 'hips.y': -9, 'hips.p': 2, ...looksBack, 'tail1.p': -26, 'tail2.p': -14, 'tail1.w': -34, 'tail2.w': -26, 'tail3.w': -18, sx: 1.04, sy: 0.95 },
  ],
  strike: [
    // The body turns first. The tail is still behind, and comes down.
    { f: 1, ease: 'in', turn: 158, 'hips.y': -4, 'neck.w': 8, 'tail1.p': 2, 'tail2.p': 2, 'tail1.w': -38, 'tail2.w': -30, 'tail3.w': -24, 'FL.y': 7, 'BR.y': 5, sx: 1.05, sy: 0.97 },
    { f: 0, ease: 'in', stomp: true, turn: 190, 'hips.y': -7, 'neck.w': 16, 'tail1.p': 16, 'tail2.p': 10, 'tail3.p': 6, 'tail1.w': -6, 'tail2.w': -8, 'tail3.w': -10, 'FL.y': 3, sx: 1.08, sy: 0.94 },
  ],
  recover: [
    { f: 1, ease: 'out', turn: 226, 'hips.y': -7, 'neck.w': 18, 'tail1.p': 12, 'tail2.p': 6, 'tail1.w': 18, 'tail2.w': 22, 'tail3.w': 20, 'FR.y': 6, sx: 1.05, sy: 0.96 },
    { f: 3, ease: 'out', stomp: true, turn: 244, 'hips.y': -10, 'neck.w': 14, 'tail1.p': 2, 'tail1.w': 30, 'tail2.w': 26, 'tail3.w': 18, sx: 1.04, sy: 0.94 },
    { f: 6, ease: 'drift', turn: 246, 'hips.y': -6, 'neck.w': 10, 'tail1.w': 16, 'tail2.w': 10 },
    { f: 9, turn: 300, 'hips.y': 1, 'neck.w': 14, 'FL.y': 10, 'BR.y': 8, 'tail1.w': -10 },
    { f: 12, stomp: true, turn: 356, 'hips.y': -7, 'neck.p': -6, 'jaw.p': -10, sx: 1.03, sy: 0.96 },
    { f: 15, ease: 'out', turn: 360 },
  ],
};

const tailSwing: DinoAttack = {
  reach: 122,
  impact: 36,
  springs: 0.2, // here the tail is the weapon, so the key poses set it. With full springs it comes too late for the hit.
  start: SWING.start,
  strike: SWING.strike,
  recover: { hit: SWING.recover },
  target: { miss: HOP, hit: STAGGER, natural20: flung({ move: -26, rise: 20 }, 1, 250, 8, 46, 1) }, // throws far and flat, with more turns
};

export const look: DinoLook = {
  body: 'four',
  scale: 1.25,
  tempo: 1.35,
  dust: 1.5,
  skeleton: fourLegs({ nest: { parent: 'hips', at: [22, 17, 0] } }),
  ramps: {
    ...DINO_RAMPS,
    hide: ['#16240f', '#38541f', '#58792e', '#80a044', '#aec86c'],
    belly: ['#4c4228', '#a08e5a', '#ccba80', '#e8dba6', '#faf2cc'],
    bar: ['#101a0c', '#243c18', '#365622', '#4a6e2c', '#5e8638'],
    plate: ['#3c1a10', '#87401e', '#bc642c', '#dc8c44', '#f4b872'],
    glow: ['#87401e', '#a8541e', '#dc8430', '#f4ac4c', '#ffd488'],
    nest: ['#4a2a08', '#8a4c0a', '#b86c10', '#d88c1c', '#f0ac34'],
    comb: ['#2c1604', '#4a2606', '#64380a', '#7c4a0c', '#94600f'],
    honey: ['#a85c04', '#e08c0c', '#ffb41c', '#ffd458', '#fff4b8'],
  },
  spine: [['tip', 3, 3], ['tail3', 7, 6], ['tail2', 11, 9.4], ['tail1', 18, 15.5], ['hips', 28, 24], ['chest', 23, 22.5], ['neck', 13, 13.5], ['head', 10, 9]],
  legs: [15.5, 11, 7.4, 1.15],
  stripesLow: 0.45,
  head: {
    jawAt: [0, -4],
    jaw: [sh('belly', [[-7, 1], [6, 0.6], [19, 0], [20, -2.4], [12, -5], [0, -6], [-7, -4]], { bevel: 5 }), cut('belly', [[0, -3], [12, -2.8]], 0.4, 1)],
    under: [sh('mouth', [[2, -3], [18, -3], [16, -6], [4, -6]], { tone: 1 })],
    skull: (front) => [
      sh('hide', [[-13, -3], [-13, 7], [-5, 12.6], [6, 11.6], [14, 7.4], [21, 2.6], [22, -4], [12, -5], [0, -6], [-10, -6]], { bevel: 9 }),
      sh('belly', [[-11, -5.6], [-4, -1], [8, -1], [18, -2.4], [12, -5], [0, -6.2]], { line: false, bevel: 4 }),
      sh('claw', [[15, 6.4], [20, 4.4], [25, -1], [25.6, -5.6], [22, -5], [17.4, -3.6], [15, 1]], { bevel: 5 }),
      cut('claw', [[21, 1], [22.6, 0]], 0.7),
      cut('hide', [[1, -3], [10, -2.6], [17, -3.2]]),
      cut('hide', [[0, 1.4], [6, 0.2], [11, 1.4]], 0.5, 1), cut('hide', [[-7, 9], [-9, 4]], 0.5, 1), cut('hide', [[-5, 9.6], [-7, 5]], 0.5, 1),
      ...([[12, 6.6], [14, 4], [-9, 0], [-6, -2], [-3, 10.6]] as V[]).map(([x, y]) => cut('hide', [[x - 1, y], [x, y - 0.8], [x + 1, y]], 0.4, 1)),
      ...eye(5.6, 5.4, 3.7, 'bar', 0.55),
      ...(front ? [cut('bar', [[11.4, 9.4], [14.4, 7.6]], 1.2)] : []),
    ],
  },
  headEnd: {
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
  extras,
  attacks: { tailSwing },
};

function extras(d: DinoDrawing) {
  const { add, top, w, scale, body, t, end, toCam } = d;
  const plate = (u: number, s: number, z: number, side: number) => {
    const [x, y] = top(u);
    const b: Bone = end ? { x: x + Math.sign(side) * w((toCam ? 6 : 13) * s), y, rot: Math.sign(side) * (toCam ? 0.25 : 0.5) } : { x: x + side * w(3), y: y - (side > 0 ? w(3.4) : 0), rot: -(body.angle(u) + 0.12) };
    add(z, [
      sh('plate', [[-5, -5], [-9.6, 5], [-7, 14], [-1, 23], [6, 15], [9, 5], [5, -5]], { bevel: 7 }),
      sh('plate', [[-3, 0], [-1, 9], [-1, 19]], { r: 0.6, tone: 1 }),
      sh('plate', [[-1.4, 7], [-5.6, 11]], { r: 0.5, tone: 1 }), sh('plate', [[-1, 10], [3.6, 14]], { r: 0.5, tone: 1 }), sh('plate', [[-2, 3], [4.4, 7]], { r: 0.5, tone: 1 }),
      sh('glow', [[-6.6, 5], [-5, 12], [-2, 18]], { r: 0.7, tone: 4 }),
    ].map((q) => big(q, s * scale)), b);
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
  add(zc, [sh('nest', [[-23, -7], [-22, 3], [-17, 13], [-8, 20], [2, 21], [12, 18], [20, 9], [23, -2], [21, -8], [8, -10], [-8, -10]], { tone: 0 }), ...cells].map((q) => big(q, scale)), cb);
  add(zc + 0.15, ([[-15, 17, 2.6], [-8, 9, 1.9], [-1, 24, 3], [7, 12, 2.1], [14, 19, 2.5]] as number[][]).flatMap(([x, len, r]) => [
    sh('honey', [[x, -4], [x + 0.6, -5 - len * 0.5], [x, -5 - len]], { r: [r * 0.85, r * 1.25], bevel: 2.6 }),
    sh('honey', [[x - r * 0.4, -7 - len * 0.4], [x - r * 0.4, -5 - len]], { r: 0.5, tone: 4 }),
  ]).map((q) => big(q, scale)), cb);
  // Tail spikes
  const [t3, tp] = [d.at('tail3', [-8, 0, 0]), d.at('tip')];
  if (end) add(toCam ? 0.7 : 4.5, [-1, 1].flatMap((q) => [claw([tp[0], tp[1]], [tp[0] + q * w(17), tp[1] + w(9)], w(2.2)), claw([t3[0], t3[1]], [t3[0] + q * w(17), t3[1] + w(4)], w(2.4))]));
  else add(3.6, [claw([t3[0], t3[1]], [t3[0] - w(5), t3[1] + w(17)], w(2.4)), claw([tp[0], tp[1]], [tp[0] - w(9), tp[1] + w(15)], w(2.2)), claw([t3[0] + w(2), t3[1]], [t3[0] + w(9), t3[1] - w(12)], w(2)), claw([tp[0], tp[1]], [tp[0] - w(13), tp[1] - w(6)], w(2))]);
  for (let i = 0; i < 4; i++) {
    const a = (t + i / 4) * 2 * Math.PI;
    const [x, y] = [cx + w(Math.cos(a) * 25), cy + w(16 + Math.sin(a * 2 + i) * 9)];
    add(Math.sin(a) > 0 ? 9 : 2, [sh('white', ell(x - 1, y + 3, 1.8, 2.4, 8), { tone: 1 }), sh('white', ell(x + 1.6, y + 3, 1.6, 2.2, 8), { tone: 2 }), sh('honey', ell(x, y, 3.4, 2.4, 8), { bevel: 2 }), sh('dark', [[x - 0.8, y + 2], [x - 0.8, y - 2]], { r: 0.6, tone: 0 }), sh('dark', [[x + 1.4, y + 1.6], [x + 1.4, y - 1.6]], { r: 0.6, tone: 0 })]);
  }
}
