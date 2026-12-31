// Joins the modules: the state, the commands and the time step.
import type { Command, HeroId } from './core/index.ts';
import { stepWorld, walk, type World } from './world/index.ts';

export { STEP, type Command, type HeroId } from './core/index.ts';
export { standAt } from './world/index.ts';

/** Plain data only, so it is safe to save. Raise the version when an old save no longer fits. */
export interface GameState {
  version: 1;
  players: { hero: HeroId }[];
  world: World;
}
type DeepReadonly<T> = { readonly [K in keyof T]: DeepReadonly<T[K]> };
/** For `view`, which does not change the state */
export type ReadonlyState = DeepReadonly<GameState>;

export function command(state: GameState, c: Command) {
  const walker = state.world.walkers[state.players[c.player]?.hero];
  if (!walker) throw new Error(`Player ${c.player} has no Hero in this place`);
  walk(walker, c.x, c.z);
}
/** Advances the game by STEP seconds. */
export function step(state: GameState) {
  stepWorld(state.world);
}
