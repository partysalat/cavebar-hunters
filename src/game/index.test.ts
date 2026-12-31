import { expect, test } from 'vitest';
import { command, standAt, step, STEP, type GameState } from './index.ts';

const game = (): GameState => ({
  version: 1,
  players: [{ hero: 'borr' }, { hero: 'orm' }],
  world: { place: { width: 10, depth: 6 }, walkers: { borr: standAt(0, 0), orm: standAt(2, 1) } },
});
const run = (state: GameState, seconds: number) => {
  for (let i = 0; i < seconds / STEP; i++) step(state);
  return state;
};
const xz = (state: GameState, hero: 'borr' | 'orm' = 'borr') => [state.world.walkers[hero]!.x, state.world.walkers[hero]!.z];

test('a Hero walks until the next command, and looks where it goes', () => {
  const state = game();
  command(state, { player: 0, type: 'walk', x: 1, z: 0 });
  run(state, 1);
  expect(xz(state)[0]).toBeCloseTo(2.4);
  expect(state.world.walkers.borr!.heading).toBe(0);
  command(state, { player: 0, type: 'walk', x: 0, z: 0 });
  const stopped = xz(state);
  run(state, 1);
  expect(xz(state)).toEqual(stopped);
  expect(state.world.walkers.borr!.heading).toBe(0);
});

test('a diagonal is not faster, and half a stick is slower', () => {
  const [diagonal, half] = [game(), game()];
  command(diagonal, { player: 0, type: 'walk', x: 1, z: -1 });
  command(half, { player: 0, type: 'walk', x: 0.5, z: 0 });
  expect(Math.hypot(...xz(run(diagonal, 1)))).toBeCloseTo(2.4);
  expect(diagonal.world.walkers.borr!.heading).toBeCloseTo(-45);
  expect(xz(run(half, 1))[0]).toBeCloseTo(1.2);
});

test('each player moves only their own Hero', () => {
  const state = game();
  command(state, { player: 1, type: 'walk', x: 0, z: 1 });
  run(state, 0.5);
  expect(xz(state)).toEqual([0, 0]);
  expect(xz(state, 'orm')[1]).toBeCloseTo(2.2);
  expect(() => command(state, { player: 2, type: 'walk', x: 1, z: 0 })).toThrow('Player 2');
});

test('a Hero stays inside the place', () => {
  const state = game();
  command(state, { player: 0, type: 'walk', x: -1, z: 1 });
  expect(xz(run(state, 20))).toEqual([-4.6, 2.6]);
});

test('a saved game continues in the same way', () => {
  const state = game();
  command(state, { player: 0, type: 'walk', x: -0, z: -0.3 });
  command(state, { player: 1, type: 'walk', x: NaN, z: 1 });
  run(state, 0.3);
  const loaded: GameState = JSON.parse(JSON.stringify(state));
  expect(loaded).toStrictEqual(state);
  expect(run(loaded, 1)).toStrictEqual(run(state, 1));
});
