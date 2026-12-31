import type { DinoAttack, DinoKey, DinoLook, DinoMove } from '../../../draw/index.ts';
import { DINO_RAMPS, LEAP, STAGGER, cut, ell, eye, eyeEnd, flung, mushroom, pair, sh, sym, twoLegs } from '../../../draw/index.ts';

// Capskull: roars, drops its head, paws the ground twice, and runs. The head stays down all the way: this line is the warning.
const paw = (up: boolean) => ({ 'hips.x': -10, 'hips.y': up ? -8 : -11, 'hips.p': -5, 'neck.p': -46, 'head.p': -14, 'tail1.p': -14, 'R.x': up ? 10 : -13, 'R.y': up ? 8 : 0, 'L.x': 3, sx: 1.03, sy: 0.96 });
const gallop = (front: 'L' | 'R', f: number, move: number, far: number): DinoKey[] => {
  const back = front === 'L' ? 'R' : 'L';
  return [
    { f, ease: 'drift', stomp: true, move, 'hips.y': -8, 'hips.p': -10, 'neck.p': -38, 'head.p': -14, 'tail1.p': -8, [front + '.x']: 17, [back + '.x']: -17, [back + '.y']: 4, sx: 1.04, sy: 0.95 },
    { f: f + 1, ease: 'drift', move: move + far, rise: 5, 'hips.y': 2, 'hips.p': -6, 'neck.p': -40, 'head.p': -14, 'tail1.p': 2, [front + '.x']: -2, [back + '.x']: 4, [back + '.y']: 12, sx: 0.98, sy: 1.03 },
  ];
};
const RAM: Pick<DinoMove, 'start' | 'strike'> = {
  start: [
    { f: 0, move: -222 },
    { f: 2, ease: 'out', move: -226, 'hips.x': -5, 'hips.y': 1, 'hips.p': 18, 'neck.p': 16, 'head.p': 0, 'jaw.p': -36, 'armL.p': -24, 'armR.p': -24, sx: 0.96, sy: 1.05 },
    { f: 4, ease: 'out', move: -230, ...paw(true) },
    { f: 5, ease: 'in', stomp: true, move: -230, ...paw(false) },
    { f: 6, ease: 'out', move: -230, ...paw(true) },
    { f: 7, ease: 'in', stomp: true, move: -230, ...paw(false) },
    ...gallop('L', 9, -198, 30),
    ...gallop('R', 11, -134, 34),
    ...gallop('L', 13, -64, 34),
  ],
  strike: [
    // The last step is a jump, with the dome in front
    { f: 1, ease: 'drift', move: -14, rise: 6, 'hips.x': 2, 'hips.y': -4, 'hips.p': -12, 'neck.p': -40, 'head.p': -12, 'tail1.p': 0, 'R.x': 18, 'R.y': 8, 'L.x': -18, 'L.y': 4, sx: 1.06, sy: 0.96 },
    { f: 0, ease: 'in', stomp: true, move: 0, 'hips.x': 10, 'hips.y': -5, 'hips.p': -8, 'neck.p': -34, 'head.p': -14, 'tail1.p': -10, 'R.x': 17, 'L.x': -17, sx: 0.94, sy: 1.04 },
  ],
};
// A hit stops it. It bounces back and shakes its head.
const BUMP: DinoKey[] = [
  { f: 1, ease: 'out', move: -8, rise: 6, 'hips.x': -4, 'hips.p': 12, 'neck.p': 8, 'head.p': 8, 'jaw.p': -20, 'R.x': 12, 'L.x': -4, sx: 1.03, sy: 0.98 },
  { f: 3, stomp: true, move: -22, 'hips.x': -6, 'hips.y': -10, 'hips.p': 4, 'neck.p': -14, 'head.p': 4, 'head.w': 18, 'jaw.p': -12, 'R.x': 10, 'L.x': -8, sx: 1.03, sy: 0.95 },
  { f: 5, move: -22, 'hips.y': -7, 'neck.p': -10, 'neck.w': 8, 'head.w': -24, 'jaw.p': -14, 'R.x': 8, 'L.x': -6 },
  { f: 7, move: -22, 'hips.y': -4, 'neck.p': -4, 'neck.w': -6, 'head.w': 18, 'jaw.p': -8, 'R.x': 5, 'L.x': -4 },
  { f: 10, ease: 'out', move: -22 },
];
// A natural 20: the head goes up under the target and throws it high into the air. Then it roars.
const BUCK: DinoKey[] = [
  { f: 1, ease: 'out', stomp: true, move: 12, 'hips.x': 8, 'hips.y': 5, 'hips.p': 26, 'chest.p': 4, 'neck.p': 34, 'head.p': 8, 'jaw.p': -6, 'tail1.p': -14, 'R.x': 14, 'L.x': -10, 'armL.p': -40, 'armR.p': -40, sx: 0.94, sy: 1.09 },
  { f: 5, ease: 'drift', move: 13, 'hips.x': 4, 'hips.y': 3, 'hips.p': 24, 'neck.p': 34, 'head.p': 4, 'jaw.p': -18, 'tail1.p': -10, 'R.x': 14, 'L.x': -10, 'armL.p': -34, 'armR.p': -34, sx: 0.98, sy: 1.04 },
  { f: 8, stomp: true, move: 13, 'hips.y': -10, 'hips.p': 2, 'neck.p': -8, 'jaw.p': -16, 'R.x': 12, 'L.x': -8, sx: 1.04, sy: 0.94 },
  { f: 11, ease: 'out', move: 13, 'hips.x': 4, 'hips.y': -5, 'hips.p': 8, 'neck.p': 12, 'head.p': -4, 'jaw.p': -44, 'R.x': 12, 'L.x': -8, 'armL.p': -26, 'armR.p': -26 },
  { f: 17, ease: 'drift', tremble: 1, move: 13, 'hips.x': 5, 'hips.y': -5, 'hips.p': 8, 'neck.p': 13, 'head.p': -5, 'jaw.p': -48, 'R.x': 12, 'L.x': -8, 'armL.p': -30, 'armR.p': -30 },
  { f: 21, ease: 'out', move: 13 },
];
// A miss: it cannot stop. It runs through the place of the target, brakes, and looks for the target.
const PAST: DinoKey[] = [
  { f: 1, ease: 'drift', move: 34, rise: 4, 'hips.y': 1, 'hips.p': -8, 'neck.p': -38, 'head.p': -14, 'R.x': -2, 'L.x': 4, 'L.y': 12 },
  { f: 2, ease: 'drift', stomp: true, move: 66, 'hips.y': -8, 'hips.p': -10, 'neck.p': -34, 'head.p': -10, 'L.x': 17, 'R.x': -17, sx: 1.04, sy: 0.95 },
  { f: 4, ease: 'out', stomp: true, move: 104, 'hips.x': -11, 'hips.y': -13, 'hips.p': 20, 'neck.p': 10, 'head.p': -8, 'jaw.p': -26, 'tail1.p': 12, 'L.x': 18, 'R.x': 13, 'armL.p': -40, 'armR.p': -40, sx: 0.98, sy: 0.98 },
  { f: 6, ease: 'out', move: 116, 'hips.x': -5, 'hips.y': -8, 'hips.p': 8, 'neck.p': -4, 'jaw.p': -14, 'L.x': 12, 'R.x': 2 },
  { f: 8, move: 116, 'hips.y': -3, 'neck.w': 18, 'head.w': 32, 'jaw.p': -8, 'L.x': 6 },
  { f: 11, move: 116, 'hips.y': -3, 'neck.w': -18, 'head.w': -32, 'jaw.p': -8, 'L.x': 6 },
  { f: 14, ease: 'out', move: 116 },
];

const headbutt: DinoAttack = {
  reach: 98,
  impact: 50,
  ...RAM,
  recover: { hit: BUMP, miss: PAST, natural20: BUCK },
  target: { miss: LEAP, hit: STAGGER, natural20: flung({ move: -20, rise: 34 }, 1, 170, 11, 150) }, // throws high
};

export const look: DinoLook = {
  body: 'two',
  scale: 1.05,
  tempo: 1,
  dust: 1,
  skeleton: twoLegs({ hip: 40, body: [17, 9], neck: [6, 7], head: [7, 12], headSize: 1.15, tail: [18, 16, 14], tailUp: 5, width: 11, l: [18, 17], ankle: [-6, 12], arm: [8, -7, 11] }),
  ramps: {
    ...DINO_RAMPS,
    hide: ['#141c34', '#2c4066', '#466594', '#6a8fba', '#98bcd8'],
    belly: ['#4a4438', '#a0967c', '#d0c4a2', '#ece2c4', '#fbf6e2'],
    bar: ['#0e1428', '#1c2a4a', '#2a3e66', '#3a527e', '#4c6892'],
    dome: ['#3c2414', '#8a5c34', '#c08c52', '#e2b67a', '#f8dcac'],
    stem: ['#6a5a44', '#c8b896', '#ecdfc0', '#fbf4de', '#ffffff'],
    cap: ['#3c0a10', '#8c1a1e', '#cc3428', '#ee5c3c', '#ff9468'],
  },
  spine: [['tip', 1.6, 1.6], ['tail3', 5.2, 5], ['tail2', 9.4, 8.4], ['tail1', 14.5, 13], ['hips', 19, 18], ['chest', 18, 20.5], ['neck', 13, 13.5], ['head', 11, 10]],
  legs: [14, 8.6, 5, 1.12],
  arms: { r: 4.6, hand: (d, arm, side) => d.at(arm, [13, 3, side]) },
  stripesLow: 0.1,
  head: {
    jawAt: [0, -5],
    jaw: [sh('belly', [[-7, 2], [6, 1], [20, 0.6], [22, -2], [16, -5], [2, -6.6], [-7, -4]], { bevel: 5 }), cut('belly', [[0, -3], [13, -3]], 0.4, 1)],
    under: [sh('mouth', [[2, -4], [20, -4], [18, -7], [4, -7]], { tone: 1 })],
    skull: (front) => [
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
      ...(front ? [cut('dark', [[14.6, 8.6], [17.4, 6.6]], 1.2), sh('eye', ell(16.2, 5.2, 1.3, 1.2, 8), { tone: 2 })] : []),
      ...mushroom(-13, 24.5, 0.85, -0.22), ...mushroom(8, 26, 0.72, 0.2), ...mushroom(-2.4, 28, 1.25, 0.02), ...mushroom(-19, 16, 0.55, -0.6),
    ],
  },
  headEnd: {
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
  attacks: { headbutt },
};
