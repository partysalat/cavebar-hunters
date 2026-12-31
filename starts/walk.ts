import { standAt, type GameState } from '../src/game/index.ts';

/** Borr stands in a small clearing. Walk with the keyboard or a gamepad. */
export default (): GameState => ({
  version: 1,
  players: [{ hero: 'borr' }],
  world: { place: { width: 18, depth: 13 }, walkers: { borr: standAt(0, 0) } },
});
