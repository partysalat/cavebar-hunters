// PROTOTYPE - throwaway (JK-41). Everyone on the page: what they hold, how they stand and move, and how a picture of them is made.
import { draw, ell, GUESTS, HERO_ANIMS, HERO_FRAME, HEROES, heroPoseAt, placeHero, sh, SPRITE_RES, WEAPONS, type Expr, type Mouth, type Picture, type Shape, type Weapon } from '../../src/draw/index.ts';
import { BUILDS } from '../../src/draw/heroes/body.ts';
import type { Pose } from '../../src/draw/heroes/skeleton.ts';
import { PEOPLE } from './people.ts';

type Hero = typeof HEROES.borr;
type Anim = (typeof HERO_ANIMS)['idle'];
type Key = Anim['keys'][number];

// ---------- Things in the hand ----------
const thing = (shapes: Shape[]): Weapon => ({ hold: 'one', tip: [0, 0], shapes });
const HELD = {
  stick: thing([sh('wood', [[0, -36], [0.8, -18], [-0.6, 0], [0.6, 14], [-1, 23], [-6, 27], [-10, 23]], { r: [1.7, 2.3], tex: 'grain' }), sh('wrap', [[-2, 8], [2, 8]], { r: 1.6 })]),
  tally: thing([sh('bone', [[-0.5, -10], [0, 6], [-1, 22]], { r: [2.2, 2.6], bevel: 2 }), ...[6, 9, 12, 15, 18].map((y) => sh('dark', [[-2.4, y], [1.2, y + 0.4]], { r: 0.5, tone: 1 })), sh('net', [[-1, 23], [4, 27], [9, 24]], { r: 0.9 }), sh('net', [[9, 24], [10, 18]], { r: [1.6, 0.8] })]),
  bone: thing([sh('bone', [[0, -12], [0, 26]], { r: [2.4, 2.9], bevel: 3 }), sh('bone', ell(-3, 28, 4, 4)), sh('bone', ell(3.4, 28, 4, 4)), sh('bone', ell(-2.4, -13, 3, 3)), sh('bone', ell(2.6, -13, 3, 3))]),
  plum: thing([sh('wood', [[0, -8], [0, 26]], { r: 1.1 }), ...[10, 19, 28].map((y) => sh('plum', ell(0, y, 5, 4.8), { bevel: 4 }))]),
  cup: thing([sh('soup', ell(0, 12, 5.6, 1.9), { tone: 1 }), sh('wood', ell(0, 12, 7, 2.9), { tone: 3 }), sh('wood', [[-4.6, -6], [-7, 11.6], [7, 11.6], [4.6, -6]], { bevel: 5, tex: 'grain' })].reverse()),
  bowl: thing([sh('wood', [[-5, -4], [-10, 2], [-11, 7], [11, 7], [10, 2], [5, -4]], { bevel: 5, tex: 'grain' }), sh('wood', ell(0, 7, 11.4, 3.8), { tone: 3 }), sh('soup', ell(0, 7, 9.6, 2.5), { tone: 2 })]),
  spoon: thing([sh('wood', [[0, -5], [0, 12]], { r: 1.2 }), sh('wood', ell(0, 15, 3.4, 4), { bevel: 3 })]),
  none: WEAPONS.none,
};
const MORE = { plum: ['#2c0c18', '#6a1c34', '#9c3050', '#c85070', '#ec90a0'], soup: ['#5a2c10', '#9a5420', '#c87c34', '#e0a050', '#f4cc84'], net: ['#1a3040', '#3a6272', '#6a98a0', '#9cc0bc', '#c8dcd0'] };

// ---------- Motion ----------
const walk = (dur: number, stride: number, lift: number, bob: number, sway: number, arms = 0): Anim => ({
  dur,
  keys: [0, 0.25, 0.5, 0.75, 1].map((t, i): Key => {
    const k = [1, 0, -1, 0, 1][i];
    const up = i % 2;
    return { t, hip: [0, up ? bob : -bob * 0.7], footM: [stride * k, i === 3 ? lift : k < 0 ? lift * 0.4 : 0], footO: [-stride * k, i === 1 ? lift : k > 0 ? lift * 0.4 : 0], head: [0, -sway, 0, sway, 0][i], main: [-arms * k, 0, 0], off: [arms * k, 0, 0], hair: [0, up * 3, [0, 2, 0, -2, 0][i]] };
  }),
});
const SIT: Partial<Key> = { hip: [-4, -13], footM: [9, 0], footO: [9, 0] };
const still = (k: Partial<Key>): Anim => ({ dur: 2, keys: [{ t: 0, ...k }, { t: 0.5, ...k, squash: 0.965 }, { t: 1, ...k }] });
// `arms: 'own'` = the arms of the person, plus the values of the key. 'set' = the key has the whole arm.
interface Motion { anim: Anim; arms: 'own' | 'set'; expr?: Expr; mouths?: Mouth[]; held?: Weapon; seat?: true }
const M: Record<string, Motion> = {
  idle: { anim: HERO_ANIMS.idle, arms: 'own' },
  walk: { anim: HERO_ANIMS.walk, arms: 'own' },
  hobble: { arms: 'own', anim: { ...walk(1.15, 3, 2.5, 1, 2), keys: walk(1.15, 3, 2.5, 1, 2).keys.map((k, i) => ({ ...k, main: [[3, 0, 0], [5, 5, 0], [2, 0, 0], [0, 0, 0], [3, 0, 0]][i] as [number, number, number] })) } },
  stomp: { arms: 'own', anim: walk(1.1, 4, 6, 2.4, 4, 3) },
  glide: { arms: 'own', anim: walk(0.95, 3, 2, 0.7, 0.6) },
  run: { arms: 'own', anim: { ...walk(0.46, 9, 12, 3, 2, 11) } },
  sit: { arms: 'set', seat: true, anim: still({ ...SIT, main: [9, -12, -2], off: [9, -12, -2] }), held: HELD.none },
  eat: {
    arms: 'set', seat: true, held: HELD.spoon, mouths: ['closed', 'closed', 'open', 'open', 'small', 'closed', 'small', 'closed', 'small', 'closed', 'closed', 'closed'],
    anim: { dur: 1.9, keys: [{ t: 0, ...SIT, main: [13, -10, -8], off: [13, -12, -7], weapon: [150, 20], torso: 5, head: 4 }, { t: 0.25, ...SIT, main: [14, 0, -5], off: [13, -11, -7], weapon: [20, -38], torso: 9, head: 5 }, { t: 0.4, ...SIT, main: [14, 0, -5], off: [13, -12, -7], weapon: [20, -38], torso: 7, head: 2 }, { t: 0.65, ...SIT, main: [13, -10, -8], off: [13, -12, -7], weapon: [150, 20], torso: 2, head: -2 }, { t: 1, ...SIT, main: [13, -10, -8], off: [13, -12, -7], weapon: [150, 20], torso: 5, head: 4 }] },
  },
  argue: {
    arms: 'set', expr: 'shout', mouths: ['shout', 'open', 'closed', 'wide', 'shout', 'small', 'open', 'closed', 'teeth', 'teeth'],
    anim: { dur: 1.5, keys: [{ t: 0, main: [8, 8, 8], off: [-2, -12, 14], weapon: [10, 25], torso: 4 }, { t: 0.14, main: [15, -2, 4], off: [-4, -12, 15], weapon: [60, 10], torso: 11, hip: [2, -2], head: 5 }, { t: 0.3, main: [8, 9, 9], off: [-2, -12, 14], weapon: [5, 25], torso: 4 }, { t: 0.45, main: [15, -2, 4], off: [-4, -12, 15], weapon: [60, 10], torso: 12, hip: [2, -2], head: 5 }, { t: 0.65, main: [4, -12, 12], off: [4, -2, 16], weapon: [0, 30], torso: -6, head: -7 }, { t: 0.85, main: [4, -12, 12], off: [4, -1, 17], weapon: [0, 30], torso: -5, head: -5 }, { t: 1, main: [8, 8, 8], off: [-2, -12, 14], weapon: [10, 25], torso: 4 }] },
  },
  talk: {
    arms: 'set', mouths: ['wide', 'open', 'closed', 'round', 'small', 'wide', 'open', 'small', 'closed', 'closed'],
    anim: { dur: 1.8, keys: [{ t: 0, main: [5, -12, 7], off: [5, -12, 6], weapon: [5, 8] }, { t: 0.25, main: [5, -12, 7], off: [11, 1, 8], weapon: [5, 8], head: 4, torso: 3 }, { t: 0.5, main: [5, -11, 7], off: [11, -3, 11], weapon: [5, 8], head: -3, torso: 1 }, { t: 0.75, main: [5, -12, 7], off: [11, 1, 7], weapon: [5, 8], head: 3, torso: 3 }, { t: 1, main: [5, -12, 7], off: [5, -12, 6], weapon: [5, 8] }] },
  },
  drink: {
    arms: 'set', held: HELD.cup, mouths: ['closed', 'closed', 'closed', 'small', 'small', 'small', 'small', 'closed', 'grin', 'grin', 'grin', 'closed'],
    anim: { dur: 2.6, keys: [{ t: 0, main: [12, -8, 3], off: [1, -14, 5], weapon: [0, 0] }, { t: 0.22, main: [14, 0, -5], off: [1, -14, 5], weapon: [-20, -10], head: 1 }, { t: 0.32, main: [14, 2, -6], off: [1, -14, 5], weapon: [-45, -15], torso: -6, head: -6 }, { t: 0.56, main: [14, 2, -6], off: [1, -14, 5], weapon: [-55, -15], torso: -8, head: -8 }, { t: 0.7, main: [13, -7, 6], off: [1, -14, 5], weapon: [0, 8], torso: 2, head: 3 }, { t: 0.88, main: [13, -7, 6], off: [1, -14, 5], weapon: [0, 8], head: -2 }, { t: 1, main: [12, -8, 3], off: [1, -14, 5], weapon: [0, 0] }] },
  },
  cheer: {
    arms: 'set', expr: 'happy', held: HELD.cup, mouths: ['small', 'open', 'shout', 'shout', 'shout', 'open', 'grin', 'grin'],
    anim: { dur: 1, keys: [{ t: 0, hip: [0, -4], main: [6, -4, 9], off: [6, -4, 9], weapon: [0, 8], torso: 4, squash: 0.95 }, { t: 0.3, hip: [0, 7], footM: [0, 7], footO: [0, 7], main: [3, 15, 13], off: [3, 15, 13], weapon: [0, 14], torso: -4, head: -5, hair: [0, -3, 0] }, { t: 0.55, hip: [0, -3], main: [3, 14, 13], off: [3, 14, 13], weapon: [0, 14], torso: -3, head: 5, hair: [0, 3, 0] }, { t: 0.75, hip: [0, 0], main: [3, 15, 11], off: [3, 15, 11], weapon: [0, 6], torso: -4, head: -4 }, { t: 1, hip: [0, -4], main: [6, -4, 9], off: [6, -4, 9], weapon: [0, 8], torso: 4, squash: 0.95 }] },
  },
  // Own motions
  complain: {
    arms: 'set', mouths: ['wide', 'small', 'open', 'small', 'round', 'wide', 'small', 'open', 'wide', 'small', 'round', 'small'],
    anim: { dur: 2.2, keys: [{ t: 0, hip: [0, 3], main: [9, 13, 6], off: [3, -12, 8], head: -4, torso: 3 }, { t: 0.2, hip: [0, 4], main: [12, 8, 3], off: [3, -12, 8], head: 3, torso: 6 }, { t: 0.4, hip: [0, 6], main: [9, 14, 7], off: [3, -12, 8], head: -3, torso: 3 }, { t: 0.6, hip: [0, 6], main: [12, 8, 3], off: [6, -8, 9], head: 4, torso: 6 }, { t: 0.8, hip: [0, 4], main: [9, 14, 7], off: [3, -12, 8], head: 0, torso: 3 }, { t: 1, hip: [0, 3], main: [9, 13, 6], off: [3, -12, 8], head: -4, torso: 3 }] },
  },
  thisBig: {
    arms: 'set', expr: 'happy', mouths: ['open', 'wide', 'round', 'open', 'shout', 'shout', 'shout', 'open', 'wide', 'small'],
    anim: { dur: 1.6, keys: [{ t: 0, main: [12, -3, -4], off: [12, -3, -4], torso: 4 }, { t: 0.25, main: [11, 0, 4], off: [11, 0, 4], torso: 2, hip: [0, -3] }, { t: 0.45, main: [2, 10, 20], off: [2, 10, 20], torso: -5, head: -5, hip: [0, 6], footM: [0, 7], footO: [0, 7] }, { t: 0.6, main: [2, 8, 20], off: [2, 8, 20], torso: -5, head: 5, hip: [0, -2] }, { t: 0.8, main: [2, 9, 20], off: [2, 9, 20], torso: -5, head: -5 }, { t: 1, main: [12, -3, -4], off: [12, -3, -4], torso: 4 }] },
  },
  judge: {
    arms: 'set', expr: 'fierce', held: HELD.cup, mouths: ['closed', 'closed', 'closed', 'closed', 'small', 'closed', 'frown', 'frown', 'frown', 'frown'],
    anim: { dur: 3.6, keys: [{ t: 0, main: [13, -3, 3], off: [0, -15, 4], torso: -4, head: -3 }, { t: 0.2, main: [13, -3, 3], off: [0, -15, 4], torso: -4, head: -3 }, { t: 0.38, main: [12, 7, -7], off: [0, -15, 4], torso: -2, head: 2 }, { t: 0.5, main: [12, 7, -7], off: [0, -15, 4], torso: -8, head: -6 }, { t: 0.66, main: [14, -3, 8], off: [0, -15, 4], torso: -5, head: 7 }, { t: 0.76, main: [14, -3, 8], off: [0, -15, 4], torso: -5, head: -7 }, { t: 0.86, main: [14, -3, 8], off: [0, -15, 4], torso: -5, head: 7 }, { t: 1, main: [13, -3, 3], off: [0, -15, 4], torso: -4, head: -3 }] },
  },
};
export const ANIMS: Record<string, Anim> = Object.fromEntries(Object.entries(M).map(([k, m]) => [k, m.anim]));

// ---------- The people ----------
export interface Member { name: string; note: string; set: 'heroes' | 'old' | 'new' | 'ghost'; ghost?: Ghost; hero: Hero; weapon: Weapon; expr?: Expr; mouth?: Mouth; motion?: string; walk?: string; stand?: Partial<Pose>; spirit?: true }
const P = PEOPLE;
export const CAST: Record<string, Member> = {
  ash: { name: 'Granny Ash', note: 'Steppe', set: 'new', hero: P.ash, weapon: HELD.stick, walk: 'hobble', stand: { torso: 24, head: -3, main: [6, -6, 7], off: [1, -14, 4], weapon: [0, 4] } },
  pebble: { name: 'Pebble', note: 'Mountain', set: 'new', hero: P.pebble, weapon: HELD.none, expr: 'worried', walk: 'stomp', stand: { torso: 9, head: 4, main: [7, -15, -7], off: [7, -15, -7], reach: 1.1 } },
  sella: { name: 'Sella', note: 'Coast', set: 'new', hero: P.sella, weapon: HELD.tally, walk: 'glide', stand: { main: [6, -8, 5], off: [0, -16, 2], weapon: [10, 8], head: 2 } },
  mulch: { name: 'Mulch', note: 'Forest, Spirit', set: 'new', hero: P.mulch, weapon: HELD.none, expr: 'worried', motion: 'complain', spirit: true, stand: { torso: 6, main: [2, -14, 4], off: [2, -14, 4] } },
  stranger: { name: 'The Stranger', note: 'no Tribe', set: 'new', hero: P.stranger, weapon: HELD.bowl, walk: 'glide', stand: { main: [11, -9, -9], weapon: [0, 0] } },
  dash: { name: 'Dash', note: 'Steppe', set: 'new', hero: P.dash, weapon: HELD.none, expr: 'happy', motion: 'run', walk: 'run', stand: { torso: 15, head: -2, main: [5, -10, 6], off: [5, -10, 6] } },
  pip: { name: 'Pip', note: 'Steppe', set: 'new', hero: P.pip, weapon: HELD.none, expr: 'happy', motion: 'thisBig', stand: { main: [3, -13, 7], off: [3, -13, 7] } },
  flint: { name: 'Flint', note: 'Mountain', set: 'new', hero: P.flint, weapon: HELD.bone, expr: 'fierce', walk: 'stomp', stand: { torso: 4, main: [4, -10, 10], off: [0, -13, 11], weapon: [0, 16] } },
  merle: { name: 'Merle', note: 'Coast', set: 'new', hero: P.merle, weapon: HELD.plum, stand: { torso: -4, head: 5, hip: [0, 0], main: [6, -4, 8], off: [-4, -12, 11], weapon: [0, 14], footO: [3, 0] } },
  nettle: { name: 'Nettle', note: 'Forest', set: 'new', hero: P.nettle, weapon: HELD.cup, expr: 'fierce', mouth: 'frown', motion: 'judge', walk: 'glide', stand: { torso: -5, head: -2, main: [12, -6, 3], off: [0, -15, 4], weapon: [0, 0] } },
  borr: { name: 'Borr', note: 'Mountain', set: 'heroes', hero: HEROES.borr, weapon: WEAPONS.club },
  ulf: { name: 'Ulf', note: 'Coast', set: 'heroes', hero: HEROES.ulf, weapon: WEAPONS.bow },
  tikk: { name: 'Tikk', note: 'Steppe', set: 'heroes', hero: HEROES.tikk, weapon: WEAPONS.hammer },
  orm: { name: 'Orm', note: 'Forest', set: 'heroes', hero: HEROES.orm, weapon: WEAPONS.staff },
  braid: { name: 'Woman with braids', note: 'old', set: 'old', hero: GUESTS.braid, weapon: WEAPONS.none },
  innkeep: { name: 'Big bald man', note: 'old', set: 'old', hero: GUESTS.innkeep, weapon: WEAPONS.none },
  child: { name: 'Child', note: 'old', set: 'old', hero: GUESTS.child, weapon: WEAPONS.none },
};
for (const [ghost, name, note] of [['veil', 'Mulch 2: veil', 'the whole body is see-through'], ['line', 'Mulch 3: holes', 'the dark parts have holes']] as const) CAST['mulch-' + ghost] = { ...CAST.mulch, set: 'ghost' as const, ghost, name, note };
const add = (a: number[], b: number[]) => a.map((v, i) => v + b[i]) as [number, number, number];
/** `walk` = the own walk of the person */
export const motionOf = (id: string, name: string) => (name === 'own' ? CAST[id].motion ?? 'idle' : name === 'walk' ? CAST[id].walk ?? 'walk' : name);

// The colors of a Spirit: dark clothes, a light face, and hair that is nearly white
const ICE: Record<string, string[]> = {
  sig: ['#0f3a42', '#1d5a5e', '#2f7c7a', '#4a9c92', '#72bcaa'],
  under: ['#14484c', '#286c6c', '#3f8e88', '#62ae9e', '#8cccb6'],
  skin: ['#1f6064', '#4c9c94', '#7cc8b4', '#a2e0c8', '#c8f4de'],
  hair: ['#5aa8a0', '#98d8c4', '#c4f2dc', '#e4fff0', '#ffffff'],
  bone: ['#3a8480', '#7cc8b4', '#b0e8d0', '#d8fbe8', '#ffffff'],
  wrap: ['#1f6064', '#4c9c94', '#7cc8b4', '#a2e0c8', '#c8f4de'],
  white: ['#ffffff', '#ffffff', '#ffffff', '#ffffff', '#ffffff'],
  dark: ['#062028', '#0a2c34', '#0f3a42', '#1d5a5e', '#2f7c7a'],
  mouth: ['#062028', '#0a2c34', '#0f3a42', '#1d5a5e', '#2f7c7a'],
};
export type Ghost = 'mist' | 'veil' | 'line';
export function pictureAt(id: string, anim: string, yaw: number, t: number, stump = true): Picture { // stump = false: the room has its own seat
  const { hero, weapon, expr, stand, spirit, ghost = 'mist' } = CAST[id];
  const m = M[anim];
  const held = m.held && stand ? m.held : weapon;
  let pose = heroPoseAt(m.anim, held.hold, t);
  if (stand) {
    const own = m.arms === 'own';
    const key = (n: 'main' | 'off') => m.anim.keys.some((k) => k[n]);
    pose = { ...pose, reach: stand.reach ?? 1, torso: pose.torso + (stand.torso ?? 0) * (m.seat ? 0.6 : 1), head: pose.head + (stand.head ?? 0), ...(own && { main: key('main') ? add(stand.main!, pose.main) : stand.main!, off: key('off') ? add(stand.off ?? [0, -16, 4], pose.off) : stand.off ?? pose.off, weapon: stand.weapon ?? pose.weapon, footO: stand.footO && anim === 'idle' ? stand.footO : pose.footO }) };
  }
  const mouth = m.mouths?.[Math.floor(t * m.mouths.length) % m.mouths.length] ?? CAST[id].mouth;
  const back = yaw > 180 && yaw < 360;
  let items = placeHero(hero, held, yaw, pose, { expr: m.expr ?? expr ?? 'calm', ...(!back && { mouth }) }).items;
  if (m.seat) {
    const h = BUILDS[hero.build].height;
    // long clothes lie on the ground
    items = items.map((i) => (i.bone.y > 8 && Math.abs(i.bone.rot) < 0.6 ? { ...i, shape: { ...i.shape, pts: i.shape.pts.map(([x, y]): [number, number] => [x, Math.max(y, -i.bone.y - 1 + x * Math.sin(i.bone.rot))]) } } : i));
    const c = Math.cos((yaw * Math.PI) / 180), s = Math.sin((yaw * Math.PI) / 180);
    if (stump) items = [...items, ...[sh('wood', [[-15, 10], [-15, -5], [0, -8], [15, -5], [15, 10]], { bevel: 9, tex: 'grain' }), sh('wrap', ell(0, 10, 15, 5), { bevel: 4 })].map((shape, i) => ({ shape, bone: { x: -5 * c * h, y: Math.max(1, 5 * s * h + 4), rot: 0 }, z: (s < -0.1 ? 6.5 : 2.5) + i * 0.1 }))];
    if (anim === 'eat') {
      const near = s > -0.1;
      items.push(...HELD.bowl.shapes.map((shape, i) => ({ shape, bone: { x: (15 * c) * h, y: (37 - 13 * s * 0.3 - 6) * h, rot: 0 }, z: (near ? 12.1 : 1.5) + i * 0.01 })));
    }
  }
  const ramps = { ...hero.ramps, ...MORE };
  if (!spirit) return draw(items, ramps, SPRITE_RES, HERO_FRAME);
  const cold = Object.fromEntries(Object.entries(ramps).map(([k]) => [k, ICE[k] ?? ICE.sig]));
  return fade(draw(items, cold, SPRITE_RES, HERO_FRAME), ghost, t);
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** mist: the legs dissolve into pixels. veil: the whole body is see-through. line: a light edge and a dark body with few pixels. */
function fade(p: Picture, ghost: Ghost, t: number): Picture {
  const { w, h } = p, src = p.color, color = src.slice();
  const ground = h - (HERO_FRAME.y0 * SPRITE_RES) / 100;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const j = (y * w + x) * 4;
    if (!src[j + 3]) continue;
    const up = (ground - y + Math.sin(x * 0.25 + t * Math.PI * 2) * 3) / 34; // 0 at the feet, 1 at the hips
    const b = (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16;
    const edge = src[j] === 14 && src[j + 1] === 9;
    if (edge) color.set([0xc4, 0xff, 0xe4, 255], j);
    if (ghost === 'veil') color[j + 3] = 150 * Math.min(1, Math.max(0, up)) + (edge ? 60 : 0) * Math.min(1, Math.max(0, up));
    else {
      if (b > up) color[j + 3] = 0;
      else if (ghost === 'mist') color[j + 3] = edge ? 235 : 205;
      else if (!edge && src[j] + src[j + 1] < 0x72 + 0xc0 && (x + y) % 2) color[j + 3] = 0;
    }
  }
  return { ...p, color };
}
