// PROTOTYPE - throwaway (JK-35). Rough scenes for the abilities that are not attacks: healing, smoke, traps, bait, calls and jumps.
// The map still has the real animations as open work. The camera does not turn here. Only attacks and Daring Moves turn it.
import {
  dinoClip, dinoPicture, ell, FPS, FX_RAMPS, fxItems, glowItems, heroClip, heroPicture, HEROES, project, pt, ROOT, sh, solve, UNITS,
  type Armed, type Clip, type DinoKey, type DinoMove, type Drawn, type HeroKey, type HeroMove, type HeroPose, type Ramps, type Shape,
} from '../../src/draw/index.ts';
import type { HeroId } from '../../src/game/index.ts';
import { edge, face, fx, g, gap, type Ability, type Unit } from './game.ts';
import type { V } from './input.ts';
import { handAt } from './moves.ts';
import { DINOS, momentOf, snap, WEAPON } from './scene.ts';
import { cam, createSprite, ground, picture } from './stage.ts';

type Arm = [number, number, number];
type Pt = [number, number];
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: V, b: V, k: number): V => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });

// ---------- Key poses ----------
const crouch: HeroKey = { f: 3, ease: 'out', hip: [-3, -9], torso: 16, head: -8, footM: [-7, 0], footO: [7, 0], sx: 1.04, sy: 0.92 };
const wide = { footM: [-10, 0] as Pt, footO: [10, 0] as Pt };
const HERO = {
  /** Orm lifts the staff, and the light goes out from it */
  round: {
    start: [{ f: 0, face: 'calm' }, { ...crouch, main: [6, -12, 6], glow: 0.3 }, { f: 9, ease: 'drift', tremble: 0.5, hip: [-2, -10], torso: 14, head: -4, main: [6, -10, 6], glow: 0.8, ...wide }],
    strike: [{ f: 1, ease: 'in', hip: [0, 2], torso: -4, main: [3, 14, 4], glow: 1, sy: 1.06, sx: 0.96 }, { f: 0, ease: 'in', stomp: true, face: 'shout', hip: [0, 1], torso: -12, head: 12, main: [2, 23, 4], off: [0, 14, 20], glow: 1, ...wide }],
    recover: [{ f: 10, ease: 'drift', face: 'happy', torso: -10, head: 10, main: [2, 22, 4], off: [0, 15, 20], glow: 0.9, ...wide }, { f: 15, ease: 'out' }],
  },
  /** Orm swings the staff and throws the smoke */
  smoke: {
    start: [{ f: 0, face: 'calm' }, { ...crouch, spin: -24, main: [-6, 8, 12], weapon: [-40, 10], glow: 0.4 }, { f: 7, ease: 'drift', hip: [-5, -7], torso: -10, spin: -34, main: [-9, 12, 12], weapon: [-58, 12], glow: 0.9, ...wide }],
    strike: [{ f: 1, ease: 'in', hip: [4, -3], torso: 8, spin: 4, main: [8, 18, 4], weapon: [10, 4], glow: 0.9, ...wide }, { f: 0, ease: 'in', stomp: true, face: 'shout', hip: [9, -6], torso: 22, head: -10, spin: 30, main: [22, 4, 0], weapon: [66, 0], footM: [-12, 0], footO: [14, 0] }],
    recover: [{ f: 5, ease: 'drift', hip: [7, -6], torso: 16, head: -8, spin: 20, main: [18, 0, 2], weapon: [60, 0], footM: [-12, 0], footO: [12, 0] }, { f: 10, ease: 'out' }],
  },
  /** Good news: both arms up */
  cheer: {
    start: [{ f: 0, face: 'surprised' }, { ...crouch, f: 2 }],
    strike: [{ f: 0, ease: 'out', face: 'happy', rise: 12, hip: [0, 3], torso: -8, head: 8, main: [2, 18, 14], off: [2, 20, 14], footM: [-3, 6], footO: [4, 7], sy: 1.05, sx: 0.97 }],
    recover: [{ f: 3, ease: 'in', stomp: true, hip: [0, -5], main: [2, 15, 14], off: [2, 17, 14], sy: 0.94, sx: 1.04 }, { f: 7, torso: -4, main: [2, 12, 14], off: [2, 14, 14] }, { f: 11, ease: 'out' }],
  },
  throw: {
    start: [{ f: 0, face: 'calm' }, { ...crouch, off: [-4, -14, 12], spin: 16 }, { f: 7, ease: 'drift', hip: [-7, -6], torso: -16, head: 8, spin: 32, off: [-14, 12, 10], main: [8, -6, 12], ...wide }],
    strike: [{ f: 1, ease: 'in', hip: [4, -3], torso: 6, spin: -12, off: [8, 20, 2], ...wide }, { f: 0, ease: 'in', stomp: true, hip: [9, -6], torso: 24, head: -10, spin: -32, off: [24, 4, 0], main: [-8, -8, 10], footM: [-12, 0], footO: [13, 0] }],
    recover: [{ f: 5, ease: 'drift', hip: [6, -6], torso: 18, head: -8, spin: -24, off: [20, -4, 2], main: [-6, -9, 10], footM: [-11, 0], footO: [11, 0] }, { f: 10, face: 'happy', ease: 'out' }],
  },
  give: {
    start: [{ f: 0, face: 'calm' }, { ...crouch, off: [-4, -16, 8], spin: 10 }],
    strike: [{ f: 0, ease: 'in', face: 'happy', hip: [8, -4], torso: 18, head: -10, spin: -24, off: [24, 0, 0], footM: [-9, 0], footO: [10, 0] }],
    recover: [{ f: 5, ease: 'drift', face: 'happy', hip: [7, -4], torso: 16, head: -8, spin: -20, off: [22, -2, 0], footM: [-9, 0], footO: [10, 0] }, { f: 9, ease: 'out' }],
  },
  /** Borr hits the shield with the club, two times, and shouts */
  taunt: {
    start: [
      { f: 0, face: 'fierce' }, { ...crouch, main: [-8, 8, 16], off: [18, -4, -4], weapon: [-50, 10] },
      { f: 5, ease: 'in', stomp: true, hip: [2, -5], torso: 8, main: [15, 2, -4], off: [18, -4, -4], weapon: [20, -30], ...wide },
      { f: 8, ease: 'out', hip: [0, -3], torso: -6, main: [-8, 10, 16], off: [18, -4, -4], weapon: [-50, 10], ...wide },
      { f: 10, ease: 'in', stomp: true, hip: [2, -5], torso: 8, main: [15, 2, -4], off: [18, -4, -4], weapon: [20, -30], ...wide },
      { f: 13, ease: 'out', hip: [-3, -11], torso: 22, head: -10, main: [-6, -10, 12], off: [-6, -10, 12], ...wide, sx: 1.06, sy: 0.88 },
    ],
    strike: [{ f: 0, ease: 'in', stomp: true, face: 'shout', hip: [0, 2], torso: -18, head: 18, main: [-2, 12, 24], off: [-2, 12, 24], weapon: [-20, 40], ...wide, sx: 1.02, sy: 1.05 }],
    recover: [{ f: 10, ease: 'drift', tremble: 1, face: 'shout', hip: [0, 1], torso: -18, head: 18, main: [-2, 12, 24], off: [-2, 12, 24], weapon: [-20, 40], ...wide }, { f: 15, face: 'fierce', ease: 'out' }],
  },
  stepin: {
    start: [{ f: 0, face: 'fierce' }, { ...crouch, off: [-4, -6, 10], main: [-6, -8, 12] }],
    strike: [{ f: 0, ease: 'in', stomp: true, face: 'fierce', hip: [6, -10], torso: 14, head: -10, off: [20, 6, -4], main: [-10, 4, 14], weapon: [-50, 10], footM: [-12, 0], footO: [13, 0], sx: 1.05, sy: 0.92 }],
    recover: [{ f: 8, ease: 'drift', face: 'fierce', hip: [5, -9], torso: 12, head: -9, off: [20, 7, -4], main: [-10, 4, 14], weapon: [-50, 10], footM: [-12, 0], footO: [13, 0] }, { f: 12, ease: 'out' }],
  },
  shove: {
    start: [{ f: 0, face: 'fierce' }, { ...crouch, f: 4, hip: [-8, -9], torso: 8, main: [4, -6, 4], off: [4, -6, 4], weapon: [0, 30] }],
    strike: [{ f: 1, ease: 'in', hip: [6, -6], torso: 24, main: [14, 0, 2], off: [14, 0, 2], footM: [-12, 0], footO: [10, 0], weapon: [-20, 50] }, { f: 0, ease: 'in', stomp: true, face: 'shout', hip: [13, -7], torso: 34, head: -20, main: [23, 4, -2], off: [23, 4, -2], weapon: [-20, 50], footM: [-15, 0], footO: [14, 0], sx: 1.05, sy: 0.96 }],
    recover: [{ f: 5, ease: 'drift', face: 'fierce', hip: [12, -7], torso: 32, head: -18, main: [22, 3, -2], off: [22, 3, -2], weapon: [-20, 50], footM: [-15, 0], footO: [13, 0] }, { f: 10, ease: 'out' }],
  },
  help: {
    start: [{ f: 0, face: 'worried' }, { f: 5, ease: 'out', hip: [6, -15], torso: 42, head: -14, off: [16, -18, 0], main: [-4, -10, 12], footM: [-9, 0], footO: [11, 0] }, { f: 8, ease: 'drift', tremble: 0.4, hip: [6, -16], torso: 44, head: -14, off: [17, -18, 0], main: [-4, -10, 12], footM: [-9, 0], footO: [11, 0] }],
    strike: [{ f: 0, ease: 'in', face: 'fierce', hip: [-2, -7], torso: 4, off: [22, -4, 0], main: [-6, -8, 12], ...wide }],
    recover: [{ f: 6, ease: 'drift', face: 'happy', hip: [-4, -4], torso: -10, off: [20, 4, 0], main: [-4, -8, 12], ...wide }, { f: 12, ease: 'out' }],
  },
  getup: {
    start: [{ f: 0, face: 'hurt', flip: -270, sink: -19, weapon: [70, 40] }, { f: 2, face: 'hurt', flip: -272, sink: -19, weapon: [70, 40] }],
    strike: [{ f: 4, ease: 'both', face: 'hurt', flip: -330, sink: -9, hip: [0, -12], torso: 20, off: [16, 2, 6] }, { f: 0, ease: 'out', stomp: true, face: 'hurt', flip: -360, hip: [0, -14], torso: 26, off: [14, 4, 4] }],
    recover: [{ f: 5, flip: -360, face: 'happy', hip: [0, 1], torso: -6, off: [4, 12, 12] }, { f: 9, ease: 'out', flip: -360 }],
  },
  dash: {
    start: [{ f: 0, face: 'fierce' }, { ...crouch, f: 4, stomp: true, hip: [-6, -12], torso: 30, head: -20, main: [-14, -6, 8], off: [10, -8, 8], sx: 1.08, sy: 0.86 }],
    strike: [{ f: 0, ease: 'in', stomp: true, face: 'shout', rise: 10, hip: [6, 2], torso: 26, head: -16, main: [14, -2, 8], off: [-14, -4, 8], footM: [-14, 8], footO: [14, 6], sx: 0.96, sy: 1.06 }],
    recover: [{ f: 3, ease: 'in', stomp: true, hip: [2, -7], torso: 20, head: -12, ...wide }, { f: 8, ease: 'out' }],
  },
  hop: {
    start: [{ f: 0, face: 'worried' }, { ...crouch, stomp: true, hip: [3, -12], torso: 24, head: -12 }],
    strike: [{ f: 0, ease: 'in', hip: [-4, 3], torso: 14, head: -8, main: [10, 10, 14], off: [16, 8, 10], footM: [14, 2], footO: [10, 0], sx: 0.94, sy: 1.1 }],
    recover: [{ f: 3, ease: 'out', hip: [-3, 0], torso: 20, head: -14, main: [10, 14, 14], off: [14, 14, 12], footM: [10, 18], footO: [13, 21] }, { f: 5, ease: 'in', hip: [0, 0], torso: 6, main: [8, 12, 14], off: [12, 10, 10], footM: [6, 2], footO: [-4, 0] }, { f: 6, ease: 'in', stomp: true, hip: [2, -12], torso: 24, ...wide, sx: 1.06, sy: 0.88 }, { f: 10, face: 'fierce', ease: 'out' }],
  },
} satisfies Record<string, HeroMove>;
/** The free hand takes the food to the mouth */
const eat = (arm: 'main' | 'off'): HeroMove => {
  const k = (v: Arm): Partial<HeroPose> => (arm === 'main' ? { main: v } : { off: v });
  const bite = (f: number, open: boolean): HeroKey => ({ f, face: open ? 'shout' : 'happy', torso: open ? -4 : 3, head: open ? -4 : 8, ...k([12, open ? 7 : 9, -9]) });
  return { start: [{ f: 0, face: 'happy' }, { f: 3, ease: 'out', torso: 6, ...k([3, -18, 6]) }, { f: 6, ease: 'out', face: 'happy', torso: -2, ...k([18, 0, 0]) }], strike: [{ ...bite(0, true), ease: 'in' }], recover: [bite(2, false), bite(4, true), bite(6, false), { f: 9, face: 'happy', torso: -4, ...k([6, -14, 8]) }, { f: 12, ease: 'out' }] };
};
const MOVES: Record<string, HeroMove> = { ...HERO, eatMain: eat('main'), eatOff: eat('off') };

const roar = (f: number, k = 1): DinoKey => ({ f, ease: 'drift', tremble: 0.8, 'hips.p': 9 * k, 'neck.p': 22 * k, 'head.p': 8, 'jaw.p': -44 * k, 'tail1.p': -10, 'armL.p': -26, 'armR.p': -26 });
const munch = (f: number, open: boolean): DinoKey => ({ f, 'hips.y': -9, 'hips.p': -16, 'neck.p': -40, 'head.p': open ? 2 : -12, 'jaw.p': open ? -40 : 0, 'tail1.p': 16, 'FL.x': 6, 'FR.x': 8 });
const DINO: Record<string, DinoMove> = {
  roar: { start: [{ f: 0 }, { f: 3, ease: 'out', 'hips.y': -7, 'neck.p': -18, 'jaw.p': -6 }], strike: [{ ...roar(0), ease: 'in' }], recover: [roar(8), { f: 12, ease: 'out' }] },
  munch: { start: [{ f: 0 }, { ...munch(4, true), ease: 'out' }], strike: [{ ...munch(0, false), ease: 'in' }], recover: [munch(3, true), munch(5, false), munch(8, true), munch(10, false), { f: 14, 'neck.p': 12, 'head.p': 10 }, { f: 17, ease: 'out' }] },
  /** The feet slide, and the body stays behind */
  shoved: { start: [{ f: 0 }, { f: 1 }], strike: [{ f: 0, ease: 'in', 'hips.x': -8, 'hips.y': -9, 'hips.p': 16, 'neck.p': 18, 'head.p': -14, 'jaw.p': -34, 'L.x': 18, 'R.x': 14, 'FL.x': 12, 'FR.x': 10, 'BL.x': 8, 'BR.x': 10, 'armL.p': -40, 'armR.p': -40 }], recover: [{ f: 5, ease: 'drift', 'hips.x': -8, 'hips.y': -10, 'hips.p': 14, 'neck.p': 14, 'jaw.p': -28, 'L.x': 18, 'R.x': 14, 'FL.x': 12, 'FR.x': 10 }, { f: 10, ease: 'out' }] },
  /** It leans against the Hero */
  holds: { start: [{ f: 0 }, { f: 1 }], strike: [{ f: 0, ease: 'in', stomp: true, 'hips.x': 5, 'hips.y': -11, 'hips.p': -10, 'neck.p': -16, 'jaw.p': -8, 'L.x': -12, 'R.x': -8, 'BL.x': -8, 'BR.x': -6 }], recover: [{ f: 5, ease: 'drift', tremble: 0.8, 'hips.x': 6, 'hips.y': -11, 'hips.p': -10, 'neck.p': -16, 'L.x': -12, 'R.x': -8 }, { f: 10, ease: 'out' }] },
};

// ---------- A beaten Dino falls on its back and stays there ----------
const legsUp = (k: number, limp = 0): Omit<DinoKey, 'f'> => ({ flip: 180, 'hips.y': 11, 'hips.p': -4, 'neck.p': 14, 'head.p': 14, 'jaw.p': -34 + limp * 6, 'tail1.p': 6, 'L.x': k ? 14 : 2, 'L.y': 30 - k * 8 - limp * 4, 'R.x': k ? -4 : 10, 'R.y': 22 + k * 8 - limp * 4, 'FL.y': 28 - k * 6 - limp * 4, 'FR.y': 22 + k * 6 - limp * 4, 'BL.y': 22 + k * 8 - limp * 4, 'BR.y': 30 - k * 8 - limp * 4, 'armL.p': k ? -45 : 10, 'armR.p': k ? 10 : -45 });
const rest: DinoKey[] = [{ f: 10, ease: 'in', stomp: true, ...legsUp(0), sx: 1.12, sy: 0.86 }, { f: 12, ease: 'out', ...legsUp(1), rise: 5 }, { f: 14, ease: 'in', ...legsUp(0) }, { f: 17, ...legsUp(1) }, { f: 22, ease: 'drift', ...legsUp(0, 1) }];
const over: DinoKey[] = [{ f: 5, ease: 'out', rise: 20, flip: 70, 'hips.p': 8, 'neck.p': 20, 'jaw.p': -46, 'L.x': 14, 'L.y': 14, 'R.x': 8, 'R.y': 10, 'FL.y': 18, 'FR.y': 14, 'armL.p': -45, 'armR.p': -45 }, { f: 8, ease: 'drift', rise: 14, flip: 140, 'hips.y': 6, 'neck.p': 12, 'jaw.p': -42, 'L.y': 22, 'R.y': 18, 'FL.y': 24, 'FR.y': 20, 'BL.y': 20, 'BR.y': 24, 'armL.p': -45, 'armR.p': -45 }];
const FALLS: Record<'stands' | 'belly' | 'back', DinoMove> = {
  stands: { start: [{ f: 0 }, { f: 1 }], strike: [{ f: 0, 'hips.y': -12, 'hips.p': -6, 'neck.p': -20, 'neck.w': 16, 'jaw.p': -20, 'L.x': 10, 'R.x': -8 }], recover: [{ f: 2, ease: 'out', 'hips.y': -8, 'hips.p': 22, 'neck.p': 24, 'neck.w': -14, 'jaw.p': -48, 'L.x': 14, 'R.x': 8, 'FL.y': 12, 'FR.y': 6, 'armL.p': -40, 'armR.p': -40 }, ...over, ...rest] },
  belly: { start: [{ f: 0, 'hips.y': -26, 'neck.p': -36, 'jaw.p': -12, 'L.x': 22, 'R.x': 17 }, { f: 1, 'hips.y': -26, 'neck.p': -36, 'jaw.p': -12, 'L.x': 22, 'R.x': 17 }], strike: [{ f: 0, 'hips.y': -24, 'neck.p': -20, 'jaw.p': -24, 'L.x': 20, 'R.x': 16 }], recover: [...over, ...rest] },
  back: { start: [{ f: 0, ...legsUp(0) }, { f: 1, ...legsUp(0) }], strike: [{ f: 0, ...legsUp(1) }], recover: [{ f: 3, ...legsUp(0) }, { f: 8, ease: 'drift', ...legsUp(0, 1) }] },
};
type DinoPose = Parameters<typeof solve>[1];
/** How does a Dino lie in this pose? */
export const liesOn = (p: DinoPose) => ((p.rise ?? 0) > 3 ? 'stands' : Math.abs(((p.flip ?? 0) % 360) - 180) < 20 ? 'back' : (p['hips.y'] ?? 0) < -18 ? 'belly' : 'stands') as keyof typeof FALLS;
/** The picture of a beaten Dino, `s` seconds after it started to fall */
export function beaten(u: Unit, s: number): { name: string; lift: number; make: (yaw: number) => Drawn } {
  const look = DINOS[u.id], from = u.fell ?? 'stands', c = clipOf(`${u.id},fall,${from}`, () => dinoClip(look, FALLS[from], { hits: false })), { i, rise } = momentOf(c, Math.min(s, c.dur));
  return { name: `${u.id},fall,${from},${i}`, lift: rise / UNITS, make: (yaw) => { const d = dinoPicture(look, c.drawings[i], i, yaw); return { ...d, items: d.items.map((q) => (q.shape.mat === 'eye' ? { ...q, shape: { ...q.shape, tone: 0 } } : q)) }; } };
}

// ---------- Player ----------
const clips = new Map<string, Clip<unknown>>();
const clipOf = <T>(key: string, make: () => T): T => { if (!clips.has(key)) clips.set(key, make() as Clip<unknown>); return clips.get(key) as T; };
const armed = (u: Unit): Armed => ({ hero: HEROES[u.id as HeroId], weapon: WEAPON[u.id as HeroId] });
const jawsOf = (u: Unit, pose: Parameters<typeof solve>[1], yaw: number): [number, number, number] => { const look = DINOS[u.id], [x, y] = project({ yaw, scale: look.scale })(pt(solve(look.skeleton, pose).head, [14, -7, 0])); return [x / UNITS, y / UNITS, 9]; };
type Hand = { x: number; y: number; push: number };
/** Plays one move on the spot. `each` gets the seconds to the hit, and where the free hand is on the picture. */
async function gesture(u: Unit, name: string, onHit?: () => void, each?: (left: number, hand: Hand) => void) {
  const who = u.side === 'hero' ? armed(u) : undefined;
  const ours = who && clipOf(`${u.id},${name}`, () => heroClip(who.hero, who.weapon.hold, MOVES[name], { hits: false }));
  const theirs = who ? undefined : clipOf(`${u.id},${name}`, () => dinoClip(DINOS[u.id], DINO[name], { hits: false }));
  const c = (ours ?? theirs)!, arm = who?.weapon.hold === 'bow' ? 'paM' : 'paO';
  let hit = false;
  for (let s = 0; s < c.dur; s += await fx.frame()) {
    const { i, rise } = momentOf(c, s);
    u.act = { key: (y) => ['g', u.id, name, i, y].join(), yaw: u.heading, make: (y) => (who ? heroPicture(who, ours!.drawings[i], i, y) : dinoPicture(DINOS[u.id], theirs!.drawings[i], i, y)) };
    if (name !== 'hop') u.lift = rise / UNITS;
    if (!hit && s >= c.hit) { hit = true; onHit?.(); }
    if (each) { const yaw = snap(u.heading + cam.turn), h = who ? handAt(who, ours!.drawings[i].pose, yaw, arm) : jawsOf(u, theirs!.drawings[i].pose, yaw); each(c.hit - s, { x: h[0], y: h[1] + u.lift, push: h[2] > -2 ? 1.6 : -0.3 }); }
  }
  Object.assign(u, { act: undefined, lift: 0 });
}

// ---------- Things in the world. A thing that nobody shows any more goes away. ----------
const things = new Map<string, { sprite: ReturnType<typeof createSprite>; idle: number }>();
const thing = (id: string, key: string, make: () => Drawn, at: V, o: Parameters<ReturnType<typeof createSprite>['show']>[3] = {}) => {
  let t = things.get(id);
  if (!t) things.set(id, (t = { sprite: createSprite(false, /^(heal|orb)/.test(id)), idle: 0 }));
  t.idle = 0;
  t.sprite.show(key, make, at, o);
};
let rings: { at: V; r: number; color: string; width: number }[] = [];
const RAMPS: Ramps = {
  ...FX_RAMPS,
  heal: ['#1c5a20', '#2f9a3a', '#62dc62', '#c0ffa8', '#ffffff'], ghost: ['#1c5a20', '#2f9a3a', '#62dc62', '#d8ffb8', '#ffffff'],
  smoke: ['#3c3a4c', '#5c5a70', '#8886a0', '#b4b2c8', '#dcdaea'],
  meat: ['#3a1410', '#6e2a1c', '#a8482c', '#d07848', '#f0b080'], bone: ['#4a4034', '#a09078', '#d8ccb0', '#f4ecd8', '#ffffff'],
  wood: ['#2a1a0e', '#4a3018', '#7a5430', '#a07a48', '#c8a468'], spike: ['#2c2620', '#8a7c66', '#c8bca0', '#efe6d0', '#ffffff'],
};
const drawn = (shapes: Shape[]): Drawn => ({ ramps: RAMPS, items: shapes.map((shape, i) => ({ shape, bone: ROOT, z: i * 0.01 })) });
const meat = (y = 0) => drawn([sh('bone', [[-15, y + 9], [13, y + 5]], { r: 2.6 }), sh('bone', ell(-16, y + 11, 3.4, 3)), sh('bone', ell(-16, y + 6.5, 3.2, 3)), sh('meat', ell(5, y + 7, 11, 8.5))]);
/** open 0 = a bundle in the hand, 1 = on the ground, 2 = it snaps */
const trap = (open: 0 | 1 | 2) => drawn(open === 0
  ? [sh('wood', ell(0, 0, 11, 8)), ...[-7, 0, 7].map((x) => sh('spike', [[x - 3, 2], [x, 14], [x + 3, 2]], { hard: true }))]
  : [sh('wood', ell(0, 2, 25, 9, 14)), ...[-20, -12, -4, 4, 12, 20].map((x, i) => { const h = open === 2 ? 46 : 17 + (i % 2) * 4, low = i % 2 ? -1 : 4; return sh('spike', [[x - 4, low], [x * (open === 2 ? 0.5 : 1.05), low + h], [x + 4, low]], { hard: true }); })]);
const rnd = (i: number, s: number) => Math.abs(Math.sin(i * 12.9 + s * 78.2) * 43758.5) % 1;
const SMOKE = 12; // drawings of the loop
/** Smoke around a Hero. size 1..4. The front part stays low, so the player still sees the Hero. */
const cloud = (front: boolean, k: number, size: number) => drawn(Array.from({ length: front ? 6 : 12 }, (_, i): Shape[] => {
  const all = front ? 6 : 12, n = front ? i + 20 : i, q = (k / SMOKE + i / all + rnd(n, 3) * 0.1) % 1, side = ((((i * 5) % all) + 0.5) / all) * 2 - 1;
  const r = (front ? 9 : 17) * Math.sin(Math.PI * Math.min(1, q * 0.85 + 0.15)) ** 0.6 * (size / 4), x = (side * (front ? 30 : 34) * (1 - q * 0.35) + Math.sin(q * 5 + n) * 6) * (0.5 + size / 8), y = 4 + q * (front ? 16 : 96) * (size / 4);
  // each puff is a lump of four, so it does not look like a ball
  return [[0, 0, 1], [-0.95, -0.15, 0.65], [0.9, -0.25, 0.7], [0.25, 0.75, 0.6]].map(([dx, dy, m]) => sh('smoke', ell(x + dx * r, y + dy * r * 0.8, r * m, r * m * 0.85, 9), { bevel: r * 0.7, line: false }));
}).flat().filter((x) => x.pts[0][0] - x.pts[5][0] > 2));
const plusses = (k: number, n: number) => drawn(Array.from({ length: 6 }, (_, i): Shape[] => {
  const q = (k + 1) / 12 - i * 0.07, r = 6.5 * Math.sin(Math.PI * clamp(q * 1.2)), x = (i % 2 ? 1 : -1) * (10 + rnd(i, n) * 22), y = 22 + q * 74 + rnd(i, 5) * 12;
  return q <= 0 || r < 1.5 ? [] : [sh('heal', [[x - r, y], [x + r, y]], { r: 2.4, tone: 2, hard: true }), sh('heal', [[x, y - r], [x, y + r]], { r: 2.4, tone: 2, hard: true }), sh('heal', ell(x, y, 1.6, 1.6, 6), { tone: 4, line: false })];
}).flat());

/** Plays something for some seconds, next to the rest of the scene */
async function during(time: number, each: (k: number, s: number) => void) { for (let s = 0; s < time; s += await fx.frame()) each(s / time, s); }
let count = 0;
const glad = (t: Unit) => { const id = `heal${count++ % 6}`; void during(1, (k) => { const i = Math.floor(k * 12); thing(id, `heal,${i}`, () => plusses(i, 2), { x: t.x + t.off.x, z: t.z + t.off.z }, { push: 1.4, y: t.lift }); }); };
const burst = (at: V) => { const p = { ...at }; void during(0.5, (k) => { const i = Math.floor(k * 6); thing('burst', `burst,${i}`, () => ({ items: fxItems('hit', i, 1, { hit: [0, 34], feet: [[-14, 0], [14, 0]] }, false), ramps: FX_RAMPS }), p, { push: 1.6 }); thing('snap', 'trap2', () => trap(2), p, { push: k < 0.6 ? 0.8 : 0.4 }); }); };
/** From the hand to a place on the ground. end = height there, in meters */
const fly = (id: string, key: (k: number) => string, make: (k: number) => Drawn, a: V, hand: Hand, b: V, end: number, time: number, high: number) =>
  during(time, (q, s) => { const k = Math.floor(s * FPS); thing(id, key(k), () => make(k), mix(a, b, q), { push: 1.6, plane: [hand.x * (1 - q), hand.y * (1 - q) + end * q + Math.sin(q * Math.PI) * high] }); });
const orb = (k: number) => ({ items: glowItems([0, 0], 0.42, k % 4), ramps: RAMPS });
const puffs = (k: number) => drawn(Array.from({ length: 5 }, (_, i) => sh('smoke', ell(Math.cos(i * 1.3 + k) * 7, Math.sin(i * 1.3 + k) * 7, 8, 7, 9), { bevel: 8, line: false })));

// ---------- The abilities ----------
export interface Goal { to: Unit[]; at?: V; ok?: boolean }
export async function act(u: Unit, a: Ability, { to, at, ok }: Goal, effect: (t: Unit) => void | Promise<void>) {
  const t = to[0], all: Promise<unknown>[] = [];
  const also = (p: Promise<unknown> | void) => { if (p) all.push(p); };
  if (a.id === 'smoke') for (let k = 0; k < SMOKE; k++) for (const f of [true, false]) picture(`smoke,${f ? 'f' : 'b'},${k},4`, () => cloud(f, k, 4)); // ready when it lands
  let hand: Hand = { x: 0, y: 1, push: 1.6 };
  if (a.id === 'round') await gesture(u, 'round', () => {
    for (const h of to) also((async () => { if (h !== u) { await fly(`orb${h.id}`, (k) => `orb,${k % 4}`, orb, u, { x: 0, y: 2.3, push: 1.6 }, h, 1.1, 0.35 + gap(u, h) * 0.03, 0.9); void effect(h); await gesture(h, 'cheer'); } else void effect(h); })());
  });
  else if (a.id === 'snack') {
    const eats = (x: Unit) => gesture(x, WEAPON[x.id as HeroId].hold === 'bow' ? 'eatMain' : 'eatOff', () => { void effect(x); }, (left, h) => { if (left < 0.3 && left > -0.5) thing('meat', `meat,-9`, () => meat(-9), x, { push: h.push, plane: [h.x, h.y] }); });
    if (t !== u) { face(t, u); await gesture(u, 'give', () => also(eats(t)), (left, h) => { if (left > 0 && left < 0.25) thing('meat', `meat,-9`, () => meat(-9), u, { push: h.push, plane: [h.x, h.y] }); }); }
    else await eats(u);
  } else if (a.id === 'smoke') await gesture(u, 'smoke', () => also((async () => { if (t !== u) await fly('puff', (k) => `puff,${k % 6}`, puffs, u, { x: Math.cos((u.heading * Math.PI) / 180) * 0.9, y: 1.3, push: 1.6 }, t, 0.7, 0.3 + gap(u, t) * 0.03, 0.7); await effect(t); })()));
  else if (a.id === 'trap' || a.id === 'bait') {
    const [pic, key] = a.id === 'trap' ? [() => trap(0), 'trap0'] : [() => meat(-9), 'meat,-9'];
    await gesture(u, 'throw', () => also(fly('thrown', () => key, pic, u, hand, at!, 0.1, 0.3 + gap(u, at!) * 0.03, 1.1).then(() => effect(t)).then(() => (t ? gesture(t, 'roar') : undefined))), (left, h) => { hand = h; if (left > 0 && left < 0.6) thing('thrown', key, pic, u, { push: h.push, plane: [h.x, h.y] }); });
  } else if (a.id === 'taunt') await gesture(u, 'taunt', () => {
    also(during(0.7, (k) => { for (const d of [0, 0.18, 0.36]) if (k > d) rings.push({ at: u, r: (k - d) * a.range * 1.5, color: `rgba(255,96,80,${1 - k})`, width: 0.18 }); }));
    for (const e of to) also((async () => { await during(0.05 + edge(u, e) * 0.04, () => {}); void effect(e); await gesture(e, 'roar'); })());
  });
  else if (a.id === 'stepin') await gesture(u, 'stepin', () => { void effect(t); also(during(0.7, (k) => { for (const d of [0, 0.3]) if (k > d) rings.push({ at: t, r: t.r + 0.9 * (1 - (k - d)), color: `rgba(255,208,112,${1 - k * 0.7})`, width: 0.14 }); })); });
  else if (a.id === 'help') await gesture(u, 'help', () => { void effect(t); also(gesture(t, 'getup')); });
  else if (a.id === 'dash') await gesture(u, 'dash', () => { void effect(u); const p = { x: u.x, z: u.z }; also(during(0.5, (k) => { const i = Math.floor(k * 6); thing('dust', `dashdust,${i}`, () => ({ items: fxItems('stomp', i, 1, { hit: [0, 0], feet: [[-12, 0], [12, 0]] }, false), ramps: FX_RAMPS }), p, { push: 0.3 }); })); });
  else if (a.id === 'shove') {
    const l = gap(u, t) || 1, near = Math.max(0, l - (t.heavy ? 2.1 : 1.6)), way = { x: (t.x - u.x) / l, z: (t.z - u.z) / l };
    await gesture(u, 'shove', () => { also(gesture(t, ok ? 'shoved' : 'holds')); also(effect(t)); }, (left) => { const k = left > 0 ? clamp(1 - left / 0.15) : clamp(1 - (-left - 0.35) / 0.35); Object.assign(u, { off: { x: way.x * near * k, z: way.z * near * k }, push: 1.2 }); });
    Object.assign(u, { off: { x: 0, z: 0 }, push: 0 });
  } else if (a.id === 'hop') {
    const s = { x: u.x, z: u.z }, foe = g.units.filter((x) => x.side === 'dino' && x.hp > 0).sort((p, q) => gap(u, p) - gap(u, q))[0];
    if (foe) face(u, foe); // it jumps away, and looks at the Dino
    await gesture(u, 'hop', undefined, (left) => { const k = clamp(-left / 0.45); Object.assign(u, mix(s, at!, k)); u.lift = Math.sin(k * Math.PI) * 1.2; });
    Object.assign(u, at!);
  }
  await Promise.all(all);
}

// ---------- What stays in the world ----------
const smoke = new Map<string, number>(); // 0..1
/** Call this in each frame, before the picture. */
export function showThings(time: number, dt: number) {
  g.traps.forEach((p, i) => { ground.ring(p, 0.5, '#ffb040', 0.06, [0.12, 0.1], '#00000050'); thing(`trap${i}`, 'trap1', () => trap(1), p); });
  for (const u of g.units) {
    if (u.st.bait) thing(`bait${u.id}`, 'meat,0', () => meat(), u.st.bait);
    const v = clamp((smoke.get(u.id) ?? 0) + (u.st.smoke && u.hp ? dt : -dt) * 2.5);
    smoke.set(u.id, v);
    if (!v) continue;
    const k = Math.floor(time * 9) % SMOKE, size = Math.ceil(v * 2) * 2, at = { x: u.x + u.off.x, z: u.z + u.off.z };
    thing(`back${u.id}`, `smoke,b,${k},${size}`, () => cloud(false, k, size), at, { push: -0.35 });
    thing(`front${u.id}`, `smoke,f,${k},${size}`, () => cloud(true, k, size), at, { push: u.push + 0.35 });
  }
  for (const r of rings) ground.ring(r.at, Math.max(0.01, r.r), r.color, r.width);
  rings = [];
  for (const t of things.values()) if (t.idle++ > 1) t.sprite.hide();
}
fx.act = act; fx.glad = glad; fx.burst = burst; fx.munch = (u) => gesture(u, 'munch', undefined, (left, h) => { if (left > -0.75) thing('meat', 'meat,-9', () => meat(-9), u, { push: 1.6, plane: [h.x, h.y] }); });
