// PROTOTYPE - throwaway (JK-22). Faces as a layer on top of the body animation. No three.js in here.
// An expression is data: brows + eyes + a mouth at rest. Speech replaces only the mouth. A blink replaces only the eyes.
// Four styles: A small features. B big features. C small features, and the whole head acts. D big features, and the head acts.
import { ell, scale, sh } from './heroes.ts';
import type { Shape, V } from './rig.ts';

export const STYLES = { A: 'Same size as now', B: 'Big eyes and mouth', C: 'Same size, head and beard act', D: 'Big, head and beard act' };
export type Style = keyof typeof STYLES;
export type Expr = 'calm' | 'happy' | 'fierce' | 'shout' | 'hurt' | 'surprised' | 'worried' | 'out';
type Eyes = 'open' | 'wide' | 'narrow' | 'shut' | 'smile' | 'squeeze' | 'cross';
export type Mouth = 'closed' | 'small' | 'wide' | 'round' | 'open' | 'grin' | 'teeth' | 'shout' | 'frown' | 'slack';
export interface FaceState {
  expr: Expr;
  mouth?: Mouth; // speech
  blink?: boolean;
  style: Style;
}

interface Expression {
  name: string;
  brow: V; // how much the outer and the inner end move up
  eyes: Eyes;
  look?: V; // pupils
  mouth: Mouth;
  roll?: number; // head, in degrees. Only when the head acts.
  lift?: number;
}
export const EXPR: Record<Expr, Expression> = {
  calm: { name: 'Calm', brow: [0, 1], eyes: 'open', mouth: 'closed' },
  happy: { name: 'Happy', brow: [1, 2.4], eyes: 'smile', mouth: 'grin', roll: 4, lift: 0.6 },
  fierce: { name: 'Fierce', brow: [0.6, -3], eyes: 'narrow', mouth: 'teeth', lift: -1.6 },
  shout: { name: 'Shout', brow: [2, -2.6], eyes: 'wide', mouth: 'shout', roll: -6, lift: 1.4 },
  hurt: { name: 'Hurt', brow: [-1.6, 0], eyes: 'squeeze', mouth: 'teeth', roll: 9, lift: -2.4 },
  surprised: { name: 'Surprised', brow: [2.6, 3.6], eyes: 'wide', mouth: 'round', lift: 1.6 },
  worried: { name: 'Worried', brow: [-1.4, 3], eyes: 'open', look: [-1, -0.6], mouth: 'frown', roll: -4, lift: -1.2 },
  out: { name: 'Knocked out', brow: [0, 1.4], eyes: 'cross', mouth: 'slack', roll: 13, lift: -3 },
};
export const EXPRS = Object.keys(EXPR) as Expr[];

// How far the jaw opens. The beard moves down by this.
const JAW: Record<Mouth, number> = { closed: 0, small: 0.6, wide: 0.8, round: 2, open: 3, grin: 0.8, teeth: 0, shout: 4.4, frown: 0, slack: 1.6 };
const acts = (s: Style) => s === 'C' || s === 'D';
const mouthOf = (f: FaceState): Mouth => f.mouth ?? EXPR[f.expr].mouth;
const oval = (x: number, y: number, rx: number, ry: number, mat: string, tone: number) => sh(mat, ell(x, y, rx, ry), { tone });
const stroke = (pts: V[], r: number, mat = 'dark', tone = 0) => sh(mat, pts, { r, tone });

function eyes(kind: Eyes, big: boolean, [lx, ly]: V): Shape[] {
  const [rx, ry, r] = big ? [5.2, 3.9, 1] : [4, 2.3, 0.8];
  return ([-1, 1] as const).flatMap((side) => {
    const x = side < 0 ? (big ? -6.8 : -6) : big ? 10.8 : 10;
    const y = 21.2;
    const one = (): Shape[] => {
      if (kind === 'shut') return [stroke([[x - rx, y + 0.2], [x, y - 1.4], [x + rx, y + 0.2]], r)];
      if (kind === 'smile') return [stroke([[x - rx, y - 1.2], [x, y + ry * 0.75], [x + rx, y - 1.2]], r * 1.15)];
      if (kind === 'squeeze') return [stroke([[x + side * rx, y + ry * 0.9], [x - side * rx * 0.8, y], [x + side * rx, y - ry * 0.9]], r)].map((s) => ({ ...s, hard: true }));
      if (kind === 'cross') return [1, -1].map((k) => ({ ...stroke([[x - rx * 0.75, y + ry * k], [x + rx * 0.75, y - ry * k]], r), hard: true }));
      const h = ry * (kind === 'wide' ? 1.35 : kind === 'narrow' ? 0.72 : 1);
      const p = kind === 'wide' ? (big ? 0.75 : 0.6) : 1; // small pupils look alarmed
      const [px, pr] = [x + 0.9 + lx, (big ? 2.4 : 1.75) * p];
      return [
        oval(x, y, rx, h, 'white', 2),
        oval(px, y + ly, pr, Math.min(h, (big ? 3.3 : 2.3) * p), 'dark', 0),
        ...(big && kind !== 'wide' ? [oval(px - 0.9, y + ly + 1.3, 0.8, 0.8, 'white', 2)] : []), // a light spot
        ...(big ? [stroke([[x - rx, y + h * 0.35], [x, y + h], [x + rx, y + h * 0.35]], 0.7)] : []), // the upper lid
      ];
    };
    return one().map((s) => ({ ...s, cx: x }));
  });
}
function brows(b: V, big: boolean, like: Shape, k: number): Shape[] {
  const w = big ? 1.15 : 1;
  const gap = big ? 1.4 : 0; // thick brows must not grow together
  const r = (typeof like.r === 'number' ? [like.r, like.r] : like.r!).map((v) => (v / k) * w) as V;
  const y = big ? 27.4 : 25.8;
  const [o, i] = [y + b[0] * w, y + b[1] * w];
  const mid = (o + i) / 2 + (big ? 1.2 : 0.7);
  return [
    { ...sh(like.mat, [[-12.5, o], [-6, mid], [-0.5 - gap, i]], { r, tone: like.tone }), cx: -6.4 },
    { ...sh(like.mat, [[16.5, o], [11, mid], [5.5 + gap, i]], { r, tone: like.tone }), cx: 10.6 },
  ];
}
// The mouth hangs from (2, 8), below the moustache.
const MOUTHS: Record<Mouth, () => Shape[]> = {
  closed: () => [stroke([[-2.6, 7], [2, 6.4], [6.6, 7]], 0.8, 'mouth')],
  small: () => [oval(2, 6, 3.4, 1.7, 'mouth', 0)],
  wide: () => [sh('mouth', [[-5, 8.4], [2, 7.6], [9, 8.4], [7, 3.8], [2, 3], [-3, 3.8]], { tone: 0 }), sh('white', [[-3.8, 7.6], [2, 7], [7.8, 7.6], [6.4, 5.6], [2, 5.2], [-2.4, 5.6]], { tone: 2 })],
  round: () => [oval(2, 4.6, 3.4, 4, 'mouth', 0), oval(2, 2.8, 2, 1.5, 'mouth', 3)],
  open: () => [sh('mouth', [[-4.6, 8.4], [2, 8], [8.6, 8.4], [7.4, 1.6], [2, -0.8], [-3.4, 1.6]], { tone: 0 }), sh('white', [[-3.2, 8], [2, 7.6], [7.2, 8], [6.4, 6.2], [2, 5.8], [-2.4, 6.2]], { tone: 2 }), oval(2, 1.8, 3, 1.6, 'mouth', 3)],
  grin: () => [sh('mouth', [[-7.4, 9.6], [2, 7], [11.4, 9.6], [8.4, 3], [2, 0.8], [-4.4, 3]], { tone: 0 }), sh('white', [[-6, 8.6], [2, 6.4], [10, 8.6], [8, 5], [2, 3.4], [-4, 5]], { tone: 2 })],
  teeth: () => [
    sh('mouth', [[-6, 8.8], [2, 8], [10, 8.8], [9.4, 3], [2, 2.6], [-5.4, 3]], { tone: 0 }),
    sh('white', [[-4.8, 7.9], [2, 7.2], [8.8, 7.9], [8.2, 4], [2, 3.6], [-4.2, 4]], { tone: 2 }),
    ...[-2.2, 2, 6.2].map((x) => stroke([[x, 7.6], [x, 3.8]], 0.4, 'mouth')),
    stroke([[-4.4, 5.7], [2, 5.3], [8.4, 5.7]], 0.4, 'mouth'),
  ],
  shout: () => [sh('mouth', [[-6.4, 9], [2, 8.4], [10.4, 9], [9.6, 0], [2, -4], [-5.6, 0]], { tone: 0 }), sh('white', [[-5, 8.4], [2, 7.8], [9, 8.4], [8, 6], [2, 5.4], [-4, 6]], { tone: 2 }), oval(2, -0.8, 4.2, 2, 'mouth', 3)],
  frown: () => [stroke([[-3.6, 4.4], [2, 7], [7.6, 4.4]], 0.95, 'mouth')],
  slack: () => [oval(2.4, 5.4, 4, 2.4, 'mouth', 0), sh('mouth', [[3, 5.4], [6.6, 5.4], [6.8, 0.6], [5, -0.8], [3.2, 0.6]], { tone: 4 })], // the tongue hangs out
};

/** Replaces the movable parts of a front drawing of a head. `k` = head scale of the build. */
export function applyFace(shapes: Shape[], f: FaceState, k: number): Shape[] {
  const e = EXPR[f.expr];
  const m = mouthOf(f);
  const big = f.style === 'B' || f.style === 'D';
  const blink = f.blink && ['open', 'narrow', 'wide'].includes(e.eyes); // closed eyes do not blink
  const jaw = f.style === 'A' ? 0 : JAW[m];
  const done = new Set<string>();
  return shapes.flatMap((s) => {
    const fit = (q: Shape): Shape => ({ ...scale(q, k, k), cx: q.cx && q.cx * k, slot: s.slot });
    const move = (dy: number): Shape[] => (dy ? [{ ...s, pts: s.pts.map(([x, y]) => [x, y + dy * k]), pivot: s.pivot && [s.pivot[0], s.pivot[1] + dy * k] }] : [s]);
    if (!s.slot) return [s];
    if (s.slot === 'beard') return move(-jaw);
    if (s.slot === 'tash') return move(jaw > 1.5 ? 0.8 : 0);
    if (done.has(s.slot)) return [];
    done.add(s.slot);
    if (s.slot === 'eyes') return eyes(blink ? 'shut' : e.eyes, big, e.look ?? [0, 0]).map(fit);
    if (s.slot === 'brows') return brows(blink ? [e.brow[0] - 0.5, e.brow[1] - 0.5] : e.brow, big, s, k).map(fit);
    // A beard leaves room for a large mouth. Without one, the mouth must stay between the nose and the chin.
    const has = (slot: string) => shapes.some((q) => q.slot === slot);
    const [top, w, h] = has('beard') ? [8.6, 1, 1] : has('tash') ? [8.4, 0.9, 0.55] : [11, 0.8, 0.6];
    const [kx, ky] = big ? [1.25 * w, 1.35 * h] : [w, h];
    return MOUTHS[m]().map((q) => fit({ ...q, cx: 2, pts: q.pts.map(([x, y]) => [2 + (x - 2) * kx, top + (y - 8.6) * ky]) }));
  });
}

/** How the head moves with the face: roll in degrees, lift in units. Speech nods with the jaw. */
export function headPose(f: FaceState): { roll: number; lift: number } {
  if (!acts(f.style)) return { roll: 0, lift: 0 };
  const e = EXPR[f.expr];
  const nod = f.mouth ? JAW[f.mouth] : 0;
  return { roll: (e.roll ?? 0) + (f.mouth === 'wide' ? 2 : f.mouth === 'round' ? -2 : 0), lift: (e.lift ?? 0) + nod * 0.5 };
}

// ---------- Speech: text -> mouth, 6 mouths per second ----------

export const LINES: Record<string, string> = {
  borr: 'More meat! Who wants seconds? Nobody? Good. More for me.',
  ulf: 'I never miss. The tree moved. You all saw the tree move.',
  tikk: 'Nine knots. Not eight. With eight, we lost the goat.',
  orm: 'The smoke says rain. Or soup. The smoke is old, like me.',
  braid: 'Two bowls of stew, please. And one for the Hero.',
  innkeep: 'Hm. Good beer. Strong beer. Who moved the floor?',
  child: 'Can I ride a Dino? Just a small one? Please?',
};
const CPS = 13; // letters per second
export type Talk = 'off' | 'loop' | 'shapes';
export const said = (line: string, sec: number): number => Math.floor((sec % (line.length / CPS + 1.6)) * CPS); // letters so far
export function speech(talk: Talk, line: string, sec: number): Mouth | undefined {
  if (talk === 'off') return undefined;
  const step = Math.floor(sec * 6) / 6;
  const i = said(line, step);
  if (i >= line.length) return undefined; // pause: back to the mouth of the expression
  const near = line.slice(i, i + 2).toLowerCase();
  return talk === 'loop' && !/^[.!?,]/.test(near) ? (Math.floor(sec * 6) % 2 ? 'open' : 'closed') : shapeOf(near);
}
/** The mouth for the next two letters. */
export function shapeOf(near: string): Mouth {
  if (/^[.!?,]/.test(near)) return 'closed';
  if (/[ouw]/.test(near)) return 'round';
  if (/a/.test(near)) return 'open';
  if (/[ei]/.test(near)) return 'wide';
  return /[mbp]/.test(near) ? 'closed' : 'small';
}
/** Two frames of closed eyes every 3 to 5 seconds. `seed` keeps the characters out of step. */
export const blinks = (sec: number, seed: number): boolean => {
  const every = 3 + ((seed * 0.73) % 2);
  return (sec + seed * 1.37) % every < 2 / 12;
};
