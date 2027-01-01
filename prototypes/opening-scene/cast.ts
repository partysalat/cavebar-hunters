// PROTOTYPE - throwaway (JK-40). What each person holds, and how he works at his place.
import { ell, GUESTS, HERO_ANIMS, HEROES, heroPoseAt, placeHero, sh, WEAPONS, type Drawn, type Expr, type Mouth, type Weapon } from '../../src/draw/index.ts';
import type { Who } from './script.ts';

export const WEAPON: Record<Exclude<Who, 'ash'>, Weapon> = { borr: WEAPONS.club, ulf: WEAPONS.bow, tikk: WEAPONS.hammer, orm: WEAPONS.staff };
const NONE: Weapon = { hold: 'one', tip: [0, 0], shapes: [] };
const LADLE: Weapon = { hold: 'one', tip: [0, 0], shapes: [sh('wood', [[0, -6], [0, 22]], { r: 1.7 }), sh('wood', ell(0, 26, 5, 5), { bevel: 3 })] };
const MUG: Weapon = { hold: 'one', tip: [0, 0], shapes: [sh('wood', [[-6, -5], [-6, 9], [6, 9], [6, -5]], { bevel: 4 }), sh('white', ell(0, 9.5, 6, 2.6), { tone: 2 })] };
const HELD: Record<Who, Weapon> = { borr: LADLE, ulf: MUG, tikk: WEAPONS.hammer, orm: NONE, ash: NONE };
type Hero = typeof HEROES.borr;
const ash: Hero = { ...GUESTS.braid, ramps: { ...GUESTS.braid.ramps, hair: ['#5a5650', '#8c8880', '#b8b4aa', '#d8d4ca', '#f0ece4'], sig: ['#3a2410', '#7a5220', '#a87a34', '#c89a50', '#e4c07c'] } }; // a stand-in. JK-41 decides her look.
const BODY: Record<Who, Hero> = { borr: { ...HEROES.borr, offhand: undefined }, ulf: HEROES.ulf, tikk: HEROES.tikk, orm: HEROES.orm, ash };
const WORK = { ...HERO_ANIMS.idle, dur: 1.2, keys: [{ t: 0, main: [5, -12, 8], weapon: [70, -10] }, { t: 0.5, main: [9, -10, 2], weapon: [55, 20], squash: 0.97 }, { t: 1, main: [5, -12, 8], weapon: [70, -10] }] } as typeof HERO_ANIMS.idle; // Borr stirs, Tikk knocks
export const NAME: Record<Who, string> = { borr: 'Borr', ulf: 'Ulf', tikk: 'Tikk', orm: 'Orm', ash: 'Granny Ash' };
export const HIGH: Record<Who, number> = { borr: 1.95, ulf: 1.95, tikk: 1.95, orm: 1.95, ash: 1.75 };

export interface Seen { who: Who; yaw: number; walking: boolean; working: boolean; time: number; expr: Expr; mouth?: Mouth; blink: boolean }
export function drawing(s: Seen): [string, () => Drawn] {
  const anim = s.walking ? HERO_ANIMS.walk : s.working && (s.who === 'borr' || s.who === 'tikk') ? WORK : HERO_ANIMS.idle;
  const fps = s.walking ? 12 : 5, n = Math.round(anim.dur * fps), i = Math.floor(s.time * fps) % n;
  const [hero, weapon] = [BODY[s.who], HELD[s.who]];
  const back = s.yaw > 180 && s.yaw < 360; // no face to draw
  const face = back ? { expr: 'calm' as Expr } : { expr: s.expr, mouth: s.mouth, blink: s.blink };
  const key = [s.who, anim.dur, s.yaw, i, face.expr, face.mouth, face.blink].join();
  return [key, () => ({ items: placeHero(hero, weapon, s.yaw, heroPoseAt(anim, weapon.hold, i / n), face).items, ramps: hero.ramps })];
}
