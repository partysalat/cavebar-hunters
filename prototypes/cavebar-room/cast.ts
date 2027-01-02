// PROTOTYPE - throwaway (JK-37). What each person looks like and does. The Guests come from the prototype of JK-41, where the user approved their look.
import { draw, ell, HERO_ANIMS, HERO_FRAME, HEROES, heroPoseAt, placeHero, sh, SPRITE_RES, WEAPONS, type Expr, type Picture, type Weapon } from '../../src/draw/index.ts';
import { BUILDS } from '../../src/draw/heroes/body.ts';
import { ANIMS as GUEST_ANIMS, CAST, motionOf, pictureAt } from '../guests-look/cast.ts';
import { HERO_NAMES, type GuestName, type HeroName, type Who } from './rooms.ts';

const NONE: Weapon = { hold: 'one', tip: [0, 0], shapes: [] };
const LADLE: Weapon = { hold: 'one', tip: [0, 0], shapes: [sh('wood', [[0, -6], [0, 22]], { r: 1.7 }), sh('wood', ell(0, 26, 5, 5), { bevel: 3 })] };
const MUG: Weapon = { hold: 'one', tip: [0, 0], shapes: [sh('wood', [[-6, -5], [-6, 9], [6, 9], [6, -5]], { bevel: 4 }), sh('white', ell(0, 9.5, 6, 2.6), { tone: 2 })] };
const BODY = { ...HEROES, borr: { ...HEROES.borr, offhand: undefined } };
const HELD: Record<HeroName, Weapon> = { borr: LADLE, ulf: MUG, tikk: WEAPONS.hammer, orm: NONE };
export const NAME: Record<Who, string> = { borr: 'Borr', ulf: 'Ulf', tikk: 'Tikk', orm: 'Orm', ash: 'Granny Ash', pebble: 'Pebble', pip: 'Pip', sella: 'Sella', mulch: 'Mulch', flint: 'Flint', merle: 'Merle', stranger: 'The Stranger', nettle: 'Nettle', dash: 'Dash' };
export const isHero = (who: Who): who is HeroName => (HERO_NAMES as Who[]).includes(who);
/** 1 = as high as a Hero */
export const heightOf = (who: Who) => (isHero(who) ? 1 : BUILDS[CAST[who].hero.build].height);

type Anim = typeof HERO_ANIMS.idle;
const WORK: Anim = { dur: 1.2, keys: [{ t: 0, main: [5, -12, 8], weapon: [70, -10] }, { t: 0.5, main: [9, -10, 2], weapon: [55, 20], squash: 0.97 }, { t: 1, main: [5, -12, 8], weapon: [70, -10] }] }; // Borr stirs, Tikk knocks
const ANIMS = { idle: HERO_ANIMS.idle, walk: HERO_ANIMS.walk, work: WORK };
/** The motions that the page can show for all Guests at once */
export const MOTIONS = ['sit', 'eat', 'drink', 'talk', 'argue', 'cheer'] as const;
export type Does = keyof typeof ANIMS | (typeof MOTIONS)[number] | 'complain' | 'thisBig' | 'judge';

/** A key for the picture, how to draw it, and the same order for a worker */
export function drawing(who: Who, does: Does, yaw: number, time: number, expr: Expr, blink: boolean): [string, () => Picture, unknown[]] {
  const args = [who, does, yaw, time, expr, blink];
  const back = yaw > 180 && yaw < 360; // no face to draw
  if (!isHero(who)) {
    const name = motionOf(who as GuestName, does), n = Math.round(GUEST_ANIMS[name].dur * 12), i = Math.floor(time * 12) % n;
    return [[who, name, yaw, i].join(), () => pictureAt(who, name, yaw, i / n, false), args];
  }
  const anim = ANIMS[does as keyof typeof ANIMS] ?? ANIMS.idle, fps = does === 'walk' ? 12 : 5, n = Math.round(anim.dur * fps), i = Math.floor(time * fps) % n;
  const face = back ? { expr: 'calm' as Expr } : { expr, blink };
  return [[who, does, yaw, i, face.expr, face.blink].join(), () => draw(placeHero(BODY[who], HELD[who], yaw, heroPoseAt(anim, HELD[who].hold, i / n), face).items, BODY[who].ramps, SPRITE_RES, HERO_FRAME), args];
}
