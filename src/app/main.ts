// Startup and main loop
import { command, step, STEP } from '../game/index.ts';
import { createActors } from '../view/actors/index.ts';
import { createPlace } from '../view/places/index.ts';
import { createStage } from '../view/stage/index.ts';
import { content, contentErrors } from './content.ts';
import { listenToInput } from './input.ts';
import { openStart, starts } from './starts.ts';

async function main() {
  if (import.meta.env.DEV) {
    const errors = contentErrors(content);
    if (errors.length) throw new Error(errors.join('\n'));
  }
  const name = new URLSearchParams(location.search).get('start') ?? 'walk';
  const state = openStart(name);
  if (import.meta.env.DEV) showStarts(name);

  const stage = await createStage(document.querySelector('canvas')!);
  stage.scene.add(createPlace(state.world.place));
  const actors = createActors(stage.scene);
  const input = listenToInput();
  Object.assign(globalThis, { game: { state } }); // for the end-to-end tests

  let [last, rest, walking] = [performance.now(), 0, ''];
  const frame = (now: number) => {
    const { x, z } = input();
    if (walking !== `${x},${z}`) {
      command(state, { player: 0, type: 'walk', x, z });
      walking = `${x},${z}`;
    }
    rest += Math.min(0.1, (now - last) / 1000); // after a pause, the game does not run fast to catch up
    last = now;
    for (; rest >= STEP; rest -= STEP) step(state);
    actors.update(state.world.walkers, now / 1000);
    stage.render(middleOf(state.players.flatMap((p) => state.world.walkers[p.hero] ?? [])));
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** The camera shows the Heroes of all players. */
const middleOf = (all: { x: number; z: number }[]) => ({ x: all.reduce((a, w) => a + w.x, 0) / (all.length || 1), z: all.reduce((a, w) => a + w.z, 0) / (all.length || 1) });

function showStarts(current: string) {
  const select = document.createElement('select');
  select.ariaLabel = 'Start point';
  select.append(...Object.keys(starts).map((n) => new Option(n, n, false, n === current)));
  select.onchange = () => (location.search = `?start=${select.value}`);
  document.body.append(select);
}

main().catch((error) => {
  const message = document.createElement('pre');
  message.role = 'alert';
  message.textContent = String(error);
  document.body.append(message);
  throw error;
});
