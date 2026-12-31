import { expect, test } from 'vitest';
import { dinoTargetClip, FLIGHT, FPS, heroAttackClip, heroClip, HEROES, HERO_ATTACKS, HIT_HOLD, LEAP, twoLegs, WEAPONS, type Clip, type DinoLook, type HeroAttack, type Result } from '../index.ts';

const RESULTS: Result[] = ['miss', 'hit', 'natural20'];
const HEROES_OF = { club: { hero: HEROES.borr, weapon: WEAPONS.club }, bow: { hero: HEROES.ulf, weapon: WEAPONS.bow }, staff: { hero: HEROES.orm, weapon: WEAPONS.staff } };
// Only the parts of a Dino that the springs use
const dino = { scale: 1, skeleton: twoLegs({ hip: 40, body: [17, 9], neck: [6, 7], head: [7, 12], headSize: 1, tail: [18, 16, 14], tailUp: 5, width: 11, l: [18, 17], ankle: [-6, 12], arm: [8, -7, 11] }) } as DinoLook;

function rules<P extends object>(c: Clip<P>, hits: boolean) {
  expect(c.drawings.find((d) => d.phase === 'hit')!.at).toBeCloseTo(c.hit);
  c.drawings.slice(1).forEach((d, i) => expect(d.at).toBeGreaterThan(c.drawings[i].at));
  expect(c.drawings.at(-1)!.at).toBeLessThan(c.dur);
  expect(c.drawings.filter((d) => d.phase === 'hold').length).toBe(hits ? HIT_HOLD : 0);
  expect(c.events.filter((e) => e.kind === 'hit').length).toBe(hits ? 1 : 0);
  for (const d of c.drawings) expect(Object.values(d.pose).flat().every(Number.isFinite)).toBe(true);
}

test.each(Object.entries(HERO_ATTACKS) as [keyof typeof HERO_ATTACKS, HeroAttack][])('%s: the attack and what the Dino does', (id, attack) => {
  for (const slow of [false, true]) {
    const clips = RESULTS.map((r) => heroAttackClip(attack, HEROES_OF[id], r, slow));
    const before = clips.map((c) => c.drawings.filter((d) => d.at < c.hit - 1e-6).map(({ t, ...d }) => d)); // t = the share of the whole clip
    expect(before[1]).toEqual(before[0]); // the result is not visible before the hit
    expect(before[2]).toEqual(before[0]);
    RESULTS.forEach((r, i) => {
      rules(clips[i], r !== 'miss');
      const target = dinoTargetClip(attack, dino, r, slow);
      rules(target, r !== 'miss');
      const last = target.drawings.at(-1)!;
      expect([last.rise, (last.pose.flip ?? 0) % 360]).toEqual([0, 0]); // on the ground, the right way up
      if (r === 'miss') expect(target.drawings.find((d) => d.phase === 'hit')!.rise).toBeGreaterThan(40); // in the air
    });
  }
});

test('the string of the bow is empty when the arrow flies', () => {
  const c = heroAttackClip(HERO_ATTACKS.bow, HEROES_OF.bow, 'hit');
  const go = c.drawings.findIndex((d) => Math.abs(d.at - (c.hit - FLIGHT / FPS)) < 1e-6);
  expect(c.drawings[go].pose.draw).toBeLessThan(0.01);
  expect(c.drawings[go - 1].pose.draw).toBeGreaterThan(0.3);
});

test('the staff hits the ground when the Dino falls', () => {
  const [orm, target] = [heroAttackClip(HERO_ATTACKS.staff, HEROES_OF.staff, 'natural20'), dinoTargetClip(HERO_ATTACKS.staff, dino, 'natural20')];
  const lands = target.drawings.find((d) => d.at > target.hit + 0.5 && d.rise === 0)!.at - target.hit;
  expect(orm.events.some((e) => Math.abs(e.at - orm.hit - lands) < 1e-6)).toBe(true);
});

test('soft parts follow late: the beard still moves while the hit stands still', () => {
  const c = heroClip(HEROES.borr, 'one', { ...LEAP, recover: LEAP.recover }, { hits: true });
  const [hit, hold] = ['hit', 'hold'].map((phase) => c.drawings.find((d) => d.phase === phase)!.pose);
  expect(hold.hip).toEqual(hit.hip);
  expect(hold.beard).not.toEqual(hit.beard);
});
