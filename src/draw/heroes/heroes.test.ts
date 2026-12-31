import { expect, test } from 'vitest';
import { bounds, draw, EXPRS, GUESTS, HERO_ANIMS, HERO_FRAME, heroPoseAt, HEROES, placeHero, WEAPONS, withFace } from '../index.ts';

const DIRECTIONS = [0, 45, 90, 135, 180, 225, 270, 315];
const cast = [
  ...Object.entries(HEROES).flatMap(([id, hero]) => Object.entries(WEAPONS).map(([w, weapon]) => ({ name: `${id} with ${w}`, hero, weapon }))),
  ...Object.entries(GUESTS).map(([name, hero]) => ({ name, hero, weapon: WEAPONS.none })),
];

test.each(cast)('$name stays inside the frame', ({ hero, weapon }) => {
  const { x0, y0, w, h } = HERO_FRAME;
  for (const [name, anim] of Object.entries(HERO_ANIMS))
    for (let t = 0; t < 1; t += 1 / 24)
      for (const yaw of DIRECTIONS) {
        const [left, low, right, high] = bounds(placeHero(hero, weapon, yaw, heroPoseAt(anim, weapon.hold, t), { expr: 'calm' }).items);
        // 2 units = the ink line around the drawing
        expect(left > 2 - x0 && right < w - x0 - 2 && low > 2 - y0 && high < h - y0 - 2, `${name}, ${t}, direction ${yaw}`).toBe(true);
      }
});

test('a new face on a finished picture is the same as a new picture', () => {
  for (const [hero, yaw] of [[HEROES.borr, 90], [HEROES.orm, 45], [HEROES.tikk, 0], [GUESTS.child, 135], [HEROES.ulf, 180]] as const) {
    const pose = heroPoseAt(HERO_ANIMS.idle, 'one', 0.3);
    const items = (expr: (typeof EXPRS)[number]) => placeHero(hero, WEAPONS.club, yaw, pose, { expr }).items;
    const body = draw(items('calm'), hero.ramps, 96, HERO_FRAME);
    for (const expr of EXPRS) expect(withFace(body, items(expr), hero, 96), `${hero.name}, ${yaw}, ${expr}`).toEqual(draw(items(expr), hero.ramps, 96, HERO_FRAME));
    const fromBehind = placeHero(hero, WEAPONS.club, 270, pose, { expr: 'happy' }).items;
    expect(withFace(body, fromBehind, hero, 96)).toBe(body); // no face to draw
  }
});
