// PROTOTYPE - throwaway (JK-37). What each person looks like and does. The Guests are stand-ins: JK-41 decides their look.
import { ell, GUESTS, HERO_ANIMS, HEROES, heroPoseAt, placeHero, sh, WEAPONS, type Drawn, type Expr, type Weapon } from '../../src/draw/index.ts';
import type { GuestName, Who } from './rooms.ts';

const NONE: Weapon = { hold: 'one', tip: [0, 0], shapes: [] };
const LADLE: Weapon = { hold: 'one', tip: [0, 0], shapes: [sh('wood', [[0, -6], [0, 22]], { r: 1.7 }), sh('wood', ell(0, 26, 5, 5), { bevel: 3 })] };
const MUG: Weapon = { hold: 'one', tip: [0, 0], shapes: [sh('wood', [[-6, -5], [-6, 9], [6, 9], [6, -5]], { bevel: 4 }), sh('white', ell(0, 9.5, 6, 2.6), { tone: 2 })] };
type Body = typeof HEROES.borr;
const GREY = ['#5a5650', '#8c8880', '#b8b4aa', '#d8d4ca', '#f0ece4'];
const dye = (base: Body, sig: string[], hair?: string[], all?: string): Body => {
  const ramps = { ...base.ramps, sig, ...(hair && { hair }) };
  return { ...base, ramps: all ? Object.fromEntries(Object.entries(ramps).map(([k, r]) => [k, r.map((c) => blend(c, all))])) : ramps };
};
const blend = (a: string, b: string) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * 0.35 + parseInt(b.slice(i, i + 2), 16) * 0.65 * (0.35 + parseInt(a.slice(i, i + 2), 16) / 255))).map((v) => Math.min(255, v).toString(16).padStart(2, '0')).join('');
const { braid, innkeep, child } = GUESTS;
const BODY: Record<Who, Body> = {
  borr: { ...HEROES.borr, offhand: undefined }, ulf: HEROES.ulf, tikk: HEROES.tikk, orm: HEROES.orm,
  ash: dye(braid, ['#3a2410', '#7a5220', '#a87a34', '#c89a50', '#e4c07c'], GREY),
  pebble: dye(innkeep, ['#24262c', '#454a54', '#666c78', '#8a909c', '#b4bac4'], ['#1c1410', '#3a2a20', '#5a4434', '#7a6048', '#9c8064']),
  pip: child,
  sella: dye(braid, ['#0e2a3c', '#1c5470', '#2f7c9c', '#58a8c0', '#98d4dc'], ['#4a2408', '#8c4c14', '#c0742a', '#dc9a48', '#f4c47c']),
  mulch: dye(innkeep, ['#1c3c2c', '#3c7c5c', '#64b48c', '#94dcb4', '#d0fce4'], GREY, '#9cf4c4'),
  flint: dye(innkeep, ['#2c1410', '#5c2c20', '#8c4630', '#b46a48', '#d89a74'], ['#141210', '#2c2824', '#48423c', '#686058', '#8c8478']),
  merle: dye(braid, ['#0c3430', '#186460', '#2c908a', '#5cbcb0', '#a0e4d8'], ['#140c08', '#2c1c14', '#4a3020', '#6a4630', '#8c6044']),
  stranger: dye(braid, ['#2a2628', '#58525a', '#8a828c', '#b8b0b8', '#e4dee4'], ['#1a161c', '#34303a', '#504a58', '#706a78', '#96909c']),
  nettle: dye(braid, ['#16280e', '#2e5420', '#4a7c32', '#70a44e', '#a4cc7c'], ['#2a1a10', '#543420', '#7c5234', '#a0744e', '#c49c74']),
  dash: dye(child, ['#4a0e14', '#8c1e28', '#c03a3e', '#dc6a60', '#f4a894'], ['#3a2008', '#704010', '#a86820', '#d09038', '#f0c068']),
};
const HELD: Record<Who, Weapon> = { borr: LADLE, ulf: MUG, tikk: WEAPONS.hammer, orm: NONE, ...(Object.fromEntries((['ash', 'pebble', 'pip', 'sella', 'mulch', 'flint', 'merle', 'stranger', 'nettle', 'dash'] as GuestName[]).map((g) => [g, NONE])) as Record<GuestName, Weapon>) };
export const NAME: Record<Who, string> = { borr: 'Borr', ulf: 'Ulf', tikk: 'Tikk', orm: 'Orm', ash: 'Granny Ash', pebble: 'Pebble', pip: 'Pip', sella: 'Sella', mulch: 'Mulch', flint: 'Flint', merle: 'Merle', stranger: 'The Stranger', nettle: 'Nettle', dash: 'Dash' };

type Anim = typeof HERO_ANIMS.idle;
const WORK: Anim = { dur: 1.2, keys: [{ t: 0, main: [5, -12, 8], weapon: [70, -10] }, { t: 0.5, main: [9, -10, 2], weapon: [55, 20], squash: 0.97 }, { t: 1, main: [5, -12, 8], weapon: [70, -10] }] }; // Borr stirs, Tikk knocks
const low = { hip: [-3, -13] as [number, number], footM: [9, 0] as [number, number], footO: [8, 0] as [number, number], off: [7, -13, 2] as [number, number, number], main: [7, -13, 2] as [number, number, number] };
const SIT: Anim = { dur: 1.8, keys: [{ t: 0, ...low }, { t: 0.5, ...low, squash: 0.955, head: 2 }, { t: 1, ...low }] };
const EAT: Anim = { dur: 1.8, keys: [{ t: 0, ...low }, { t: 0.3, ...low, off: [9, -2, -6], main: [9, -2, -6], head: 6 }, { t: 0.55, ...low, off: [9, -2, -6], main: [9, -2, -6], head: 3 }, { t: 1, ...low }] };
const ARGUE: Anim = { dur: 1.2, keys: [{ t: 0, off: [12, -4, 6], main: [4, -14, 6], torso: 6 }, { t: 0.5, off: [6, -12, 6], main: [13, 2, 4], torso: 2, head: -4 }, { t: 1, off: [12, -4, 6], main: [4, -14, 6], torso: 6 }] };
const ANIMS = { idle: HERO_ANIMS.idle, walk: HERO_ANIMS.walk, work: WORK, sit: SIT, eat: EAT, argue: ARGUE };
export type Does = keyof typeof ANIMS;

/** A key for the picture, and how to draw it */
export function drawing(who: Who, does: Does, yaw: number, time: number, expr: Expr, blink: boolean): [string, () => Drawn] {
  const anim = ANIMS[does], fps = does === 'walk' ? 12 : 5, n = Math.round(anim.dur * fps), i = Math.floor(time * fps) % n;
  const back = yaw > 180 && yaw < 360; // no face to draw
  const face = back ? { expr: 'calm' as Expr } : { expr, blink };
  return [[who, does, yaw, i, face.expr, face.blink].join(), () => ({ items: placeHero(BODY[who], HELD[who], yaw, heroPoseAt(anim, HELD[who].hold, i / n), face).items, ramps: BODY[who].ramps })];
}
