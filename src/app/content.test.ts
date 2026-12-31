import { expect, test } from 'vitest';
import { dinoAttackClip, draw, frameOf, HEROES, heroTargetClip, placeDino, WEAPONS, type DinoLook, type Result } from '../draw/index.ts';
import { content, contentErrors, findContent } from './content.ts';
import { openStart, starts } from './starts.ts';

const who = { hero: HEROES.tikk, weapon: WEAPONS.hammer };
const RESULTS: Result[] = ['miss', 'hit', 'natural20'];

test('all content is complete and valid', () => {
  expect(Object.keys(content.dinos)).toContain('capskull');
  expect(contentErrors(content)).toEqual([]);
});

test('an error in the content is found', () => {
  const look = { ...(content.dinos.capskull.look as DinoLook), scale: 0 };
  const bad = findContent({ 'content/dinos/capskull/rules.ts': { rules: {} }, 'content/dinos/capskull/look.ts': { look }, 'content/abilities/capskull/rules.ts': { rules: { name: 'Twice' } }, 'content/dinos/Big_One/sound.ts': { sound: {} } });
  const errors = contentErrors(bad).join('\n');
  for (const part of ['capskull: sound.ts must export', 'rules.ts needs a name', 'scale must be larger than 0', 'also used in dinos', 'dinos/Big_One: the folder name', 'Big_One: look.ts must export']) expect(errors).toContain(part);
});

test('code in game and content is the same on each run', () => {
  const code = import.meta.glob<string>(['../{game,content}/**/*.ts', '../../starts/*.ts', '!**/*.test.ts'], { eager: true, query: '?raw', import: 'default' });
  expect(Object.keys(code).length).toBeGreaterThan(10);
  for (const [path, text] of Object.entries(code)) expect(text, path).not.toMatch(/Math\s*\.\s*random|Date\s*\.\s*now|new Date\b|performance\s*\.\s*now/);
});

test('each start point is safe to save, and an unknown one names the others', () => {
  for (const [name, build] of Object.entries(starts)) expect(JSON.parse(JSON.stringify(build())), name).toStrictEqual(build());
  expect(() => openStart('nothing')).toThrow('walk');
});

for (const [id, item] of Object.entries(content.dinos)) {
  const look = item.look as DinoLook;
  test(`${id}: each picture has an empty border`, () => {
    for (let yaw = 0; yaw < 360; yaw += 45) {
      const items = placeDino(look, {}, 0, yaw);
      const { w, h, color } = draw(items, look.ramps, 64, frameOf(items));
      const solid = (x: number, y: number) => color[(y * w + x) * 4 + 3] > 0;
      const border = [...Array.from({ length: w }, (_, x) => [[x, 0], [x, h - 1]]).flat(), ...Array.from({ length: h }, (_, y) => [[0, y], [w - 1, y]]).flat()];
      expect(border.some(([x, y]) => solid(x, y)), `direction ${yaw}`).toBe(false);
      expect(solid(w >> 1, h >> 1) || color.some((v) => v > 0)).toBe(true);
    }
  });

  for (const [name, attack] of Object.entries(look.attacks))
    test(`${id}, ${name}: the result is not visible before the hit`, () => {
      const start = RESULTS.map((r) => {
        const c = dinoAttackClip(look, attack, r);
        expect(c.drawings.find((d) => d.phase === 'hit')!.move).toBe(0); // it stands in the right place
        return c.drawings.filter((d) => d.at < c.hit - 1e-6).map(({ t, ...d }) => d); // t = the share of the whole clip
      });
      expect(start[1]).toEqual(start[0]);
      expect(start[2]).toEqual(start[0]);
      for (const r of RESULTS) {
        const c = heroTargetClip(look, attack, who, r);
        const last = c.drawings.at(-1)!;
        expect([last.rise, (last.pose.flip ?? 0) % 360 || 0], r).toEqual([0, 0]); // on the ground, the right way up
        if (r !== 'miss') expect(c.drawings.filter((d) => d.at < c.hit - 1e-6).every((d) => d.move === 0 && d.rise === 0), r).toBe(true);
      }
    });
}
