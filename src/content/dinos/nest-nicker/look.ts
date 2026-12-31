import type { DinoAttack, DinoDrawing, DinoKey, DinoLook, DinoMove, HeroMove, V } from '../../../draw/index.ts';
import { BRACES, DINO_RAMPS, LEAP, STAGGER, blade, cut, ell, eye, eyeEnd, fangs, pair, sh, sym, times, twoLegs } from '../../../draw/index.ts';

const YANK = 9; // frames after the hit: the Nest-Nicker pulls the leg away

// Nest-Nicker: two quick hops, and a bite in the shin.
const hop3 = (f: number, from: number, to: number): DinoKey[] => [
  { f, ease: 'out', move: (from + to) / 2, rise: 26, 'hips.y': 3, 'hips.p': 10, 'neck.p': 4, 'jaw.p': -18, 'L.x': 8, 'L.y': 11, 'R.x': 2, 'R.y': 14, 'armL.p': -40, 'armR.p': -40, 'tail1.p': 8, sx: 0.95, sy: 1.07 },
  { f: f + 1, ease: 'in', stomp: true, move: to, 'hips.y': -10, 'hips.p': -8, 'neck.p': -14, 'head.p': 12, 'L.x': 6, 'R.x': -5, 'armL.p': 18, 'armR.p': 18, 'tail1.p': -8, sx: 1.07, sy: 0.9 },
];
const NIP: Pick<DinoMove, 'start' | 'strike'> = {
  start: [
    { f: 0, move: -148 },
    { f: 1, ease: 'out', move: -150, 'hips.y': -10, 'neck.p': -14, 'head.p': 8, sx: 1.05, sy: 0.92 },
    ...hop3(3, -150, -94),
    ...hop3(6, -94, -40),
    // Ducks, and shows the teeth
    { f: 9, ease: 'out', move: -44, 'hips.x': -9, 'hips.y': -11, 'hips.p': 10, 'neck.p': 22, 'head.p': -26, 'jaw.p': -40, 'R.x': 8, 'L.x': -4, 'armL.p': 30, 'armR.p': 30, sx: 1.04, sy: 0.94 },
    { f: 12, ease: 'drift', tremble: 1, move: -44, 'hips.x': -12, 'hips.y': -13, 'hips.p': 12, 'neck.p': 26, 'head.p': -30, 'jaw.p': -48, 'R.x': 9, 'L.x': -5, 'armL.p': 34, 'armR.p': 34, sx: 1.05, sy: 0.93 },
  ],
  strike: [
    { f: 1, ease: 'in', move: -18, rise: 6, 'hips.x': 4, 'hips.p': -20, 'neck.p': -38, 'head.p': 26, 'jaw.p': -52, 'R.x': 18, 'R.y': 8, 'L.x': -16, 'L.y': 8, 'armL.p': -30, 'armR.p': -30, 'tail1.p': 6, sx: 1.12, sy: 0.94 },
    { f: 0, ease: 'in', stomp: true, move: 0, 'hips.x': 8, 'hips.y': -9, 'hips.p': -24, 'neck.p': -46, 'head.p': 30, 'jaw.p': 2, 'R.x': 16, 'L.x': -12, 'armL.p': 20, 'armR.p': 20, 'tail1.p': -14, sx: 1.05, sy: 0.93 },
  ],
};
const NIP_OFF: DinoKey[] = [
  { f: 1, move: 0, 'hips.x': 7, 'hips.y': -9, 'hips.p': -24, 'neck.p': -44, 'neck.w': 12, 'head.p': 28, 'head.w': 14, 'jaw.p': 2, 'R.x': 16, 'L.x': -12 },
  { f: 2, move: 0, 'hips.x': 6, 'hips.y': -9, 'hips.p': -22, 'neck.p': -42, 'neck.w': -12, 'head.p': 28, 'head.w': -14, 'jaw.p': 2, 'R.x': 16, 'L.x': -12 },
  ...hop3(4, 0, -58),
  { f: 8, ease: 'out', move: -58, 'hips.p': 10, 'neck.p': 16, 'head.p': -6, 'jaw.p': -34, 'armL.p': -24, 'armR.p': -24, sx: 0.97, sy: 1.04 },
  { f: 11, ease: 'out', move: -58 },
];
// A natural 20: too small to lift the target. It holds the leg, pulls two times, and pulls the target off its feet.
const pull = (f: number, move: number, back: number): DinoKey => ({ f, ease: 'out', stomp: true, move, 'hips.x': -10 * back, 'hips.y': -12, 'hips.p': -12 + 14 * back, 'neck.p': -40, 'head.p': 26 + 10 * back, 'jaw.p': 2, 'R.x': 14, 'L.x': 8 * back, 'armL.p': 24, 'armR.p': 24, 'tail1.p': 10, sx: 1.1, sy: 0.93 });
const TUG: DinoKey[] = [
  pull(2, -12, 1),
  { ...pull(4, -4, 0), ease: 'both' },
  pull(6, -18, 1.1),
  { ...pull(8, -8, 0), ease: 'both' },
  { f: YANK, ease: 'in', stomp: true, move: -46, 'hips.x': -12, 'hips.y': -4, 'hips.p': 20, 'neck.p': 14, 'head.p': 0, 'jaw.p': 0, 'R.x': 16, 'L.x': 6, 'armL.p': -30, 'armR.p': -30, sx: 1.08, sy: 0.96 },
  { f: YANK + 2, ease: 'out', stomp: true, move: -92, 'hips.x': -6, 'hips.y': -12, 'hips.p': 14, 'neck.p': 6, 'jaw.p': -26, 'R.x': 12, 'L.x': 4, sx: 1.05, sy: 0.93 },
  // Hops for joy
  { ...hop3(YANK + 5, -92, -92)[0] },
  { ...hop3(YANK + 5, -92, -92)[1], f: YANK + 7 },
  { ...hop3(YANK + 5, -92, -92)[0], f: YANK + 9 },
  { ...hop3(YANK + 5, -92, -92)[1], f: YANK + 11 },
  { f: YANK + 14, ease: 'out', move: -92 },
];

// The leg is in the mouth of the Nest-Nicker. The other leg hops along, the arms look for balance, and then the Hero falls on the back.
const TRIP: HeroMove = {
  start: BRACES,
  strike: [{ f: 0, ease: 'in', face: 'hurt', hip: [-4, -5], torso: 24, head: -10, main: [12, 2, 13], off: [14, 6, 11], weapon: [30, 30], footM: [-3, 0], footO: [9, 3], sx: 1.05, sy: 0.93 }],
  recover: [
    { f: 2, ease: 'out', aside: 1, face: 'surprised', move: 10, rise: 6, hip: [-7, -4], torso: -24, head: 14, main: [-12, 15, 15], off: [12, 18, 13], weapon: [-30, 40], footM: [-6, 0], footO: [16, 7] },
    { f: 4, ease: 'in', aside: 1, stomp: true, move: 4, hip: [-3, -7], torso: 16, head: -8, main: [13, 12, 14], off: [-10, 12, 13], weapon: [36, 36], footM: [-5, 0], footO: [12, 4] },
    { f: 6, ease: 'out', aside: 1, move: 16, rise: 8, hip: [-8, -4], torso: -28, head: 16, main: [-13, 16, 15], off: [13, 19, 13], weapon: [-36, 40], footM: [-7, 0], footO: [17, 9] },
    { f: 8, ease: 'in', aside: 1, stomp: true, move: 9, hip: [-4, -7], torso: 12, head: -6, main: [12, 14, 14], off: [-10, 14, 13], weapon: [30, 36], footM: [-5, 0], footO: [13, 5] },
    { f: YANK, ease: 'drift', aside: 2, face: 'shout', move: 26, rise: 26, flip: 44, hip: [0, 0], torso: -16, head: 12, main: [-8, 18, 16], off: [10, 18, 15], weapon: [-20, 40], footM: [12, 9], footO: [17, 12], sx: 0.98, sy: 1.05 },
    { f: YANK + 2, ease: 'in', aside: 2, stomp: true, face: 'hurt', move: 34, flip: 90, sink: -19, main: [10, 14, 16], off: [12, 12, 16], weapon: [70, 40], footM: [14, 14], footO: [16, 18], sx: 1.06, sy: 0.87 },
    { f: YANK + 3, ease: 'out', aside: 2, move: 34, rise: 12, flip: 80, sink: -19, main: [11, 13, 15], off: [12, 11, 15], weapon: [70, 40], footM: [12, 11], footO: [14, 15] },
    { f: YANK + 5, ease: 'in', aside: 2, stomp: true, move: 34, flip: 90, sink: -19, main: [-4, 14, 17], off: [4, 16, 17], weapon: [70, 40], footM: [8, 8], footO: [10, 12], sx: 1.03, sy: 0.93 },
    { f: YANK + 8, ease: 'out', aside: 2, face: 'out', move: 34, flip: 90, sink: -19, main: [-3, 12, 18], off: [3, 14, 18], weapon: [70, 40], footM: [3, 0], footO: [4, 2] },
    { f: YANK + 11, aside: 2, face: 'hurt', move: 34, flip: 8, sink: 0, hip: [0, -19], torso: 10, head: 14, main: [-7, -14, 14], off: [-6, -15, 12], footM: [15, 0], footO: [16, 3] },
    { f: YANK + 13, aside: 2, move: 34, flip: 0, hip: [0, -19], torso: 14, head: -14, main: [-7, -14, 14], off: [-6, -15, 12], footM: [15, 0], footO: [16, 1] },
    { f: YANK + 15, aside: 2, move: 34, flip: 0, hip: [0, -19], torso: 12, head: 8, main: [-7, -14, 14], off: [-6, -15, 12], footM: [15, 0], footO: [16, 1] },
  ],
};

const nip: DinoAttack = {
  reach: 76,
  impact: 18,
  ...NIP,
  recover: { hit: NIP_OFF, natural20: TUG },
  target: { miss: LEAP, hit: times(STAGGER, 0.45), natural20: TRIP },
};

export const look: DinoLook = {
  body: 'two',
  scale: 1,
  tempo: 0.8,
  dust: 1,
  skeleton: twoLegs({ hip: 33, body: [14, 6], neck: [5, 6], head: [6, 14], headSize: 1.05, tail: [13, 13, 12], tailUp: 14, width: 7, l: [14, 14], ankle: [-6, 11], arm: [6, -4, 8] }, {
    egg: { parent: 'chest', at: [20, -8, 0], pitch: -12 },
  }),
  ramps: {
    ...DINO_RAMPS,
    hide: ['#3a1408', '#8f3a14', '#cc5e1e', '#ee8a34', '#ffb860'],
    belly: ['#6a4a2c', '#c49a64', '#ecca94', '#fbe6bc', '#fff6de'],
    bar: ['#1c0c0a', '#4a1c10', '#6e2c18', '#8c3e20', '#a8522c'],
    plume: ['#0c2a38', '#125468', '#1a8494', '#38b4b4', '#84e0d0'],
    egg: ['#5c5340', '#b8ab8c', '#e6dcc0', '#f8f2de', '#ffffff'],
  },
  spine: [['tip', 2, 2], ['tail3', 4.4, 4], ['tail2', 6.6, 6], ['tail1', 10.5, 10], ['hips', 14, 14.5], ['chest', 13, 15.5], ['neck', 9, 10], ['head', 8.5, 8]],
  legs: [9.5, 5.6, 3, 0.8],
  arms: {
    r: 3.6,
    hand: (d, _arm, side) => d.at('egg', [1, -3, side * 6.4]), // both hands hold the egg
    extras: feathersOf,
  },
  feathered: true,
  stripesLow: 0.1,
  head: {
    jawAt: [0, -4],
    jaw: [sh('belly', [[-6, 2], [6, 1], [17, 1.4], [24, 0.6], [22, -2.4], [12, -4.4], [0, -5], [-6, -3]], { bevel: 4 }), ...fangs([13, 1], [21, 1], 3, 2.6, 1), cut('belly', [[2, -2.4], [12, -2.2]], 0.4, 1)],
    under: [sh('mouth', [[2, -3], [22, -3], [20, -7], [4, -7]], { tone: 1 })],
    skull: (front) => [
      ...([[[-8, 14], [-27, 21], 4], [[-7, 16], [-22, 31], 4.2], [[-3, 17], [-11, 37], 4], [[2, 17], [0, 33], 3.2]] as [V, V, number][]).flatMap(([a, b, w]) => blade('plume', a, b, w)),
      sh('hide', [[-14, 4], [-13, 14], [-4, 19.5], [6, 18], [13, 12.5], [21, 8], [28, 4.4], [29.4, 0], [26, -3], [14, -4], [2, -5.6], [-10, -5]], { bevel: 9, tex: 'fur' }),
      sh('belly', [[-12, -4.6], [-7, 1.6], [2, 2.4], [12, 0.8], [22, 0.6], [28.6, -1], [26, -3], [14, -4.2], [2, -5.8]], { line: false, bevel: 4 }),
      sh('bar', [[-13, 12], [-4, 11.6], [2, 9], [2, 5.4], [-5, 6.4], [-13.4, 5]], { line: false, bevel: 6 }), // eye stripe
      ...fangs([13, -2.6], [26, -2.2], 5, 3.4, -1),
      cut('hide', [[2, -3], [13, -2.4], [27.6, -1.6]]),
      cut('dark', [[24.6, 4], [26.6, 3.2]], 0.8),
      cut('hide', [[13, 9.6], [18, 7]], 0.45, 1), cut('hide', [[15, 6.4], [21, 4.4]], 0.45, 3),
      ...eye(7.4, 8.6, 4.5, 'bar'),
      ...(front ? [cut('bar', [[13.6, 13.4], [17.4, 11.2]], 1.4), sh('eye', ell(16, 9.8, 1.5, 1.3, 8), { tone: 2 })] : []),
    ],
  },
  headEnd: {
    at: [[0, 8], [22, 1], [18, -4]],
    skull: [
      ...[-1.05, 1.05, -0.55, 0.55, 0].flatMap((a) => blade('plume', [Math.sin(a) * 7, 8], [Math.sin(a) * 25, 10 + Math.cos(a) * 19], 4)),
      sym('hide', [[0, 12], [8, 10], [13, 4], [13, -4], [8, -11], [0, -13]], { bevel: 8, tex: 'fur' }),
      ...pair([sh('bar', [[-13, 5], [-4, 3.4], [-3, -2], [-13, -3]], { line: false, bevel: 5 })]),
      ...eyeEnd(6.6, 1.4, 4, 'bar'),
    ],
    snout: [
      sym('hide', [[0, 8], [4.6, 6], [6.6, 0], [6, -4], [0, -5]], { bevel: 5, tex: 'fur' }),
      sym('belly', [[0, -1], [6, -1], [5.6, -4.4], [0, -5.4]], { line: false, bevel: 3 }),
      ...pair([cut('dark', [[-2.8, 2.6], [-2, 1.6]], 0.8)]),
      ...fangs([-4.6, -4], [4.6, -4], 4, 3, -1),
    ],
    jaw: [sym('belly', [[0, 2], [5, 2], [5, -2], [0, -4]], { bevel: 3 })],
    back: [
      sym('hide', [[0, 12], [8, 10], [13, 4], [13, -4], [8, -11], [0, -13]], { bevel: 9, tex: 'fur' }),
      ...[-1.05, 1.05, -0.55, 0.55, 0].flatMap((a) => blade('plume', [Math.sin(a) * 4, 2], [Math.sin(a) * 25, 8 + Math.cos(a) * 20], 4)),
      ...pair([sh('bar', [[-13, 4], [-9, 3], [-9, -2], [-13, -3]], { line: false, bevel: 5 })]),
    ],
  },
  extras,
  attacks: { nip },
};

function extras(d: DinoDrawing) {
  const { add, body, end, toCam, front } = d;
  const tail = d.at('tail3');
  const tip = d.at('tip');
  const dir = end ? Math.atan2(tip[1] - tail[1], tip[0] - tail[0]) : body.angle(0.1) + Math.PI;
  for (const [i, a] of [-0.75, 0.75, -0.38, 0.38, 0].entries()) add((end ? (toCam ? 0.5 : 4.3) : 2.6) + i * 0.05, blade(i % 2 || i === 4 ? 'plume' : 'hide', tail, [tail[0] + Math.cos(dir + a) * (27 - Math.abs(a) * 5), tail[1] + Math.sin(dir + a) * (27 - Math.abs(a) * 5)], 4.4));
  const e = d.at('egg');
  if (front || !end) add(5.5, [
    sh('egg', [[-7.2, -2.4], [-5.8, 4.4], [0, 9.4], [5.8, 4.4], [7.2, -2.4], [4.4, -8], [0, -9.4], [-4.4, -8]].map(([x, y]) => [e[0] + x, e[1] + y] as V), { bevel: 8 }),
    ...([[-3, 3, 1.4], [2.4, 5, 1], [3.6, -1, 1.5], [-1, -3.6, 1.7], [-4.6, -2, 0.9], [2, -6, 1]] as number[][]).map(([x, y, r]) => sh('bar', ell(e[0] + x, e[1] + y, r, r, 7), { tone: 3 })),
  ]);
  if (!end) add(6.2, [sh('claw', [[e[0] - 4, e[1] - 2], [e[0] + 1, e[1] - 3.4]], { r: [1.2, 0.5], tone: 3 }), sh('claw', [[e[0] - 4, e[1] + 1], [e[0] + 1.6, e[1] + 0.4]], { r: [1.2, 0.5], tone: 3 })]);
}

function feathersOf(d: DinoDrawing, arm: string, side: 1 | -1, z: number) {
  const a = d.at(arm, [1, 0, side * 2]);
  d.add(z + 0.05, ([[-15, -5, 'hide'], [-14, -10, 'plume'], [-10, -15, 'plume'], [-4, -17, 'plume']] as [number, number, string][]).flatMap(([x, y, m], i) => {
    const o = d.end && side > 0 !== d.toCam ? -1 : 1; // feathers point away from the body
    return blade(m, [a[0] + i * 2 * o, a[1] - i], [a[0] + (x + i * 2) * o, a[1] + y], 3.4);
  }));
}
