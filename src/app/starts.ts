// Finds each start point. To add one, add a file: starts/<name>.ts
import type { GameState } from '../game/index.ts';

const files = import.meta.glob<() => GameState>('../../starts/*.ts', { eager: true, import: 'default' });
export const starts = Object.fromEntries(Object.entries(files).map(([path, build]) => [path.split('/').pop()!.replace('.ts', ''), build]));

export function openStart(name: string): GameState {
  if (!Object.hasOwn(starts, name)) throw new Error(`No start point "${name}". Use one of: ${Object.keys(starts).join(', ')}`);
  return starts[name]();
}
