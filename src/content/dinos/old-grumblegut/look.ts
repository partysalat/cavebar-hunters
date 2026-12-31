import type { DinoAttack, DinoDrawing, DinoKey, DinoLook, DinoMove, V } from '../../../draw/index.ts';
import { DINO_RAMPS, LEAP, STAGGER, along, big, blade, cut, ell, eye, eyeEnd, fangs, fernLeaf, flung, pair, sh, sym, twoLegs } from '../../../draw/index.ts';

// It runs in with three heavy steps and bites. `move` ends at 0. The jaws are then at the waist of the target, not at the ground.
const step3 = (front: 'L' | 'R', f: number, move: number, jaw: number): DinoKey[] => {
  const back = front === 'L' ? 'R' : 'L';
  return [
    // The foot falls down fast, and the body goes up slowly over it
    { f, ease: 'in', stomp: true, move, 'hips.y': -10, 'hips.p': -9, 'neck.p': -12, 'head.p': 14, 'jaw.p': jaw, [front + '.x']: 13, [back + '.x']: -13, sx: 1.03, sy: 0.96 },
    { f: f + 1, ease: 'out', move: move + 13, 'hips.y': 1, 'hips.p': -3, 'neck.p': -5, 'head.p': 8, 'jaw.p': jaw - 4, [front + '.x']: 2, [back + '.x']: -2, [back + '.y']: 11, sx: 0.98, sy: 1.03 },
  ];
};
const RUSH: Pick<DinoMove, 'start' | 'strike'> = {
  start: [
    { f: 0, move: -122, 'neck.p': 4 },
    { f: 1, ease: 'out', move: -120, 'hips.y': -8, 'hips.p': -6, 'neck.p': -12, 'head.p': 8, 'jaw.p': -8, 'R.x': -4 },
    ...step3('L', 3, -94, -12),
    ...step3('R', 6, -64, -16),
    ...step3('L', 9, -36, -20),
    // Loads the neck, with the jaws wide open
    { f: 11, ease: 'out', move: -28, 'hips.x': -10, 'hips.y': -13, 'hips.p': 10, 'chest.p': 5, 'neck.p': 36, 'head.p': -32, 'jaw.p': -40, 'L.x': -4, 'R.x': 12, 'armL.p': 26, 'armR.p': 26, sx: 1.04, sy: 0.95 },
    { f: 13, ease: 'drift', tremble: 1, move: -26, 'hips.x': -14, 'hips.y': -15, 'hips.p': 13, 'chest.p': 6, 'neck.p': 42, 'head.p': -36, 'jaw.p': -50, 'L.x': -5, 'R.x': 13, 'armL.p': 30, 'armR.p': 30, sx: 1.04, sy: 0.95 },
  ],
  strike: [
    { f: 1, ease: 'in', move: -10, 'hips.x': 4, 'hips.y': 2, 'hips.p': -2, 'chest.p': -3, 'chest.x': 3, 'neck.p': -4, 'neck.x': 3, 'head.p': 8, 'head.x': 6, 'jaw.p': -56, 'R.x': 22, 'R.y': 10, 'L.x': -18, 'L.y': 8, 'armL.p': -30, 'armR.p': -30, sx: 1.05, sy: 0.98 },
    { f: 0, ease: 'in', stomp: true, move: 0, 'hips.x': 10, 'hips.y': -11, 'hips.p': -9, 'chest.p': -4, 'neck.p': -14, 'head.p': 14, 'head.x': 2, 'jaw.p': -4, 'tail1.p': -8, 'R.x': 22, 'L.x': -12, 'armL.p': 20, 'armR.p': 20, sx: 1.06, sy: 0.94 },
  ],
};
// A normal hit: the snout pushes the target away. It looks after it and growls.
const SNAP: DinoKey[] = [
  { f: 1, ease: 'out', move: 5, 'hips.x': 12, 'hips.y': -13, 'hips.p': -11, 'neck.p': -15, 'head.p': 12, 'jaw.p': 4, 'tail1.p': -8, 'R.x': 20, 'L.x': -14 },
  { f: 3, move: 6, 'hips.x': 9, 'hips.y': -11, 'hips.p': -8, 'neck.p': -12, 'neck.w': 9, 'head.p': 10, 'head.w': 10, 'jaw.p': 3, 'R.x': 20, 'L.x': -14 },
  { f: 6, move: 2, 'hips.x': 0, 'hips.y': -4, 'hips.p': 8, 'neck.p': 16, 'head.p': -14, 'jaw.p': -28, 'R.x': 14, 'L.x': -8, 'armL.p': -16, 'armR.p': -16 },
  { f: 10, ease: 'drift', tremble: 0.7, move: 2, 'hips.x': -2, 'hips.y': -5, 'hips.p': 10, 'neck.p': 19, 'head.p': -16, 'jaw.p': -32, 'R.x': 14, 'L.x': -8, 'armL.p': -20, 'armR.p': -20 },
  { f: 13, ease: 'out', move: 2, 'hips.y': -2, 'jaw.p': -6, 'R.x': 6, 'L.x': -4 },
];
// A natural 20: it lifts the target by the legs, shakes it, takes a swing from below, and throws it away.
// hang = where the body of the target points: 0 = away from the Dino, -90 = down. hang.w = sideways. The body is late, like everything soft.
const RELEASE = 14; // frames after the hit
const HURL: DinoKey[] = [
  { f: 1, ease: 'out', move: 3, 'hips.x': 11, 'hips.y': -14, 'hips.p': -11, 'neck.p': -16, 'head.p': 12, 'tail1.p': -8, 'R.x': 21, 'L.x': -13, hang: 12, sx: 1.04, sy: 0.95 },
  { f: 4, move: 0, 'hips.x': -4, 'hips.y': 0, 'hips.p': 15, 'chest.p': 4, 'neck.p': 24, 'head.p': -20, 'R.x': 13, 'L.x': -9, 'armL.p': 20, 'armR.p': 20, hang: -70, sx: 0.97, sy: 1.05 },
  { f: 6, stomp: true, move: 0, 'hips.x': -2, 'hips.y': -5, 'hips.p': 9, 'chest.w': 2, 'neck.p': 12, 'neck.w': 8, 'head.p': -2, 'head.w': 6, 'R.x': 13, 'L.x': -9, hang: -125, 'hang.w': -35 },
  { f: 8, move: 0, 'hips.x': -2, 'hips.y': -4, 'hips.p': 14, 'chest.w': -2, 'neck.p': 24, 'neck.w': -8, 'head.p': -20, 'head.w': -6, 'R.x': 13, 'L.x': -9, hang: -45, 'hang.w': 35 },
  { f: 10, stomp: true, move: 0, 'hips.x': -2, 'hips.y': -5, 'hips.p': 9, 'chest.w': 2, 'neck.p': 12, 'neck.w': 8, 'head.p': -2, 'head.w': 6, 'R.x': 13, 'L.x': -9, hang: -125, 'hang.w': -35 },
  { f: 12, ease: 'out', move: -5, 'hips.x': -10, 'hips.y': -14, 'hips.p': -4, 'chest.p': -3, 'neck.p': -14, 'head.p': 2, 'tail1.p': 6, 'R.x': 16, 'L.x': -6, hang: -40, sx: 1.05, sy: 0.94 },
  { f: 13, ease: 'in', move: 0, 'hips.x': 0, 'hips.y': -7, 'hips.p': 4, 'neck.p': -2, 'head.p': -2, 'R.x': 17, 'L.x': -10, hang: -120 },
  { f: RELEASE, ease: 'out', stomp: true, move: 6, hang: -20, 'hips.x': 9, 'hips.y': 1, 'hips.p': 13, 'chest.p': 4, 'neck.p': 12, 'neck.x': 3, 'head.p': -6, 'head.x': 4, 'jaw.p': -40, 'tail1.p': -10, 'R.x': 18, 'L.x': -14, 'armL.p': -34, 'armR.p': -34, sx: 0.96, sy: 1.07 },
  { f: RELEASE + 2, ease: 'out', move: 7, 'hips.x': 6, 'hips.y': 0, 'hips.p': 19, 'chest.p': 6, 'neck.p': 22, 'head.p': -10, 'jaw.p': -50, 'tail1.p': -4, 'R.x': 17, 'L.x': -15, 'armL.p': -40, 'armR.p': -40, sx: 0.98, sy: 1.03 },
  // Looks after it, and roars
  { f: RELEASE + 6, move: 6, 'hips.x': 2, 'hips.y': -7, 'hips.p': 4, 'neck.p': 6, 'head.p': -4, 'jaw.p': -30, 'R.x': 16, 'L.x': -12 },
  { f: RELEASE + 8, ease: 'out', move: 6, 'hips.x': 6, 'hips.y': -9, 'hips.p': 0, 'neck.p': 4, 'head.p': -2, 'jaw.p': -48, 'R.x': 16, 'L.x': -12, 'armL.p': -30, 'armR.p': -30, sx: 1.03, sy: 0.97 },
  { f: RELEASE + 14, ease: 'drift', tremble: 1, move: 6, 'hips.x': 7, 'hips.y': -9, 'hips.p': 0, 'neck.p': 5, 'head.p': -3, 'jaw.p': -52, 'R.x': 16, 'L.x': -12, 'armL.p': -34, 'armR.p': -34, sx: 1.03, sy: 0.97 },
  { f: RELEASE + 18, ease: 'out', move: 6, 'hips.y': -2, 'jaw.p': -6, 'R.x': 10, 'L.x': -6 },
];

const bite: DinoAttack = {
  ...RUSH,
  recover: { hit: SNAP, natural20: HURL },
  grip: { at: [26, -4, 0], release: RELEASE },
  target: { miss: LEAP, hit: STAGGER, natural20: (from) => ({ ...flung(from, RELEASE, 215, 8, 62), rest: { grip: 0 } }) },
};

export const look: DinoLook = {
  body: 'two',
  scale: 2.7,
  tempo: 1.7,
  dust: 2.4,
  skeleton: twoLegs({ hip: 46, body: [21, 7], neck: [10, 9], head: [11, 9], headSize: 1.2, tail: [22, 20, 17], tailUp: 4, width: 15, l: [21, 19], ankle: [-6, 12], arm: [11, -9, 13] }, {
    belly: { parent: 'hips', at: [13, -5, 0] },
  }),
  ramps: {
    ...DINO_RAMPS,
    hide: ['#1c0e10', '#46242a', '#6c3a3c', '#925852', '#ba8270'],
    belly: ['#4a3620', '#98764a', '#c49e68', '#e2c48e', '#f6e2b8'],
    bar: ['#120a0c', '#2e161c', '#462428', '#5c3436', '#744644'],
    scar: ['#7a3c34', '#c88878', '#e8b4a0', '#f4ccbc', '#ffe4d8'],
  },
  spine: [['tip', 1.8, 1.8], ['tail3', 6, 5.4], ['tail2', 11, 9.4], ['tail1', 17.5, 15.5], ['hips', 22, 24.5], ['chest', 21, 27], ['neck', 17, 17], ['head', 13.5, 11]],
  legs: [17.5, 11, 6, 1.35],
  arms: { r: 4.3, hand: (d, arm, side) => d.at(arm, [13, 3, side]) },
  stripesLow: 0.1,
  head: {
    jawAt: [-2, -4],
    under: [sh('mouth', [[2, -1], [31, -1], [29, -9], [6, -10]], { tone: 1 }), sh('mouth', [[8, -6], [18, -4.6], [27, -7], [20, -9], [9, -9]], { tone: 3 })],
    jaw: [
      ...fangs([14, 1], [32, 1.4], 6, 4.6, 1),
      sh('hide', [[-10, 3], [2, 1.4], [16, 0.4], [33, 1], [35, -2.6], [30, -7.4], [16, -10], [0, -10.6], [-10, -6]], { bevel: 8 }),
      sh('belly', [[-9, -5.6], [4, -5], [18, -5.4], [32, -4.6], [29, -7.6], [16, -10.2], [0, -10.8]], { line: false, bevel: 4 }),
      ...[4, 10, 16, 22].map((x) => cut('belly', [[x, -5.6], [x - 1.4, -9.8]], 0.4, 1)),
      cut('hide', [[2, -1.6], [14, -2.6], [28, -2]], 0.5, 1),
    ],
    skull: (front) => [
      ...(front ? [sh('bar', [[17, 17], [22, 18.4], [25, 13.6], [19, 12.6]], { bevel: 3 })] : []),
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
  headEnd: {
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
  extras,
  attacks: { bite },
};

function extras(d: DinoDrawing) {
  const { add, top, w, scale, body, bones, end, toCam, front, cos } = d;
  // The gut hangs over the legs
  const g = d.at('belly', [4, -2, 6]);
  const gs = bones.belly.s * scale;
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
    else add(i % 2 ? 3.6 : 2.7, fernLeaf(a, [a[0] + w(x + (d.pose['fern.x'] ?? 0) * Math.sign(cos)), a[1] + w(y + (d.pose['fern.y'] ?? 0))], w(ww), m));
  });
  if (!end) for (const [u0, u1, sag] of [[0.46, 0.62, 0.15], [0.62, 0.8, -0.05]]) {
    const vine = along(body, [[u0, 0.75], [u0 + (u1 - u0) * 0.3, sag + 0.1], [u0 + (u1 - u0) * 0.6, sag], [u1, 0.7]]);
    add(3.65, [sh('leaf', vine, { r: w(0.9), tone: 1 }), ...[0.3, 0.45, 0.6, 0.75].flatMap((q) => {
      const p = body.at(u0 + (u1 - u0) * q, sag + 0.12);
      return blade('leaf', p, [p[0] + w(q > 0.5 ? 3 : -3), p[1] - w(7)], w(2.2), 0);
    })]);
  }
}
