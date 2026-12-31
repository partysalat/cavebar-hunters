import { expect, test, type Page } from '@playwright/test';
import type { GameState } from '../src/game/index.ts';

const heroOf = (page: Page) => () => page.evaluate(() => (globalThis as unknown as { game?: { state: GameState } }).game?.state.world.walkers.borr);
let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
});
test.afterEach(() => expect(errors).toEqual([]));

test('a Hero walks with the keyboard', async ({ page }) => {
  const hero = heroOf(page);
  await page.goto('/?start=walk');
  await expect.poll(hero).toMatchObject({ x: 0, z: 0 });
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await hero())!.x).toBeGreaterThan(1);
  await page.screenshot({ path: 'screenshots/walk.png' });
  await page.keyboard.up('KeyD');
  await expect.poll(async () => (await hero())!.walk).toEqual({ x: 0, z: 0 });
  const stopped = await hero();
  expect(stopped).toMatchObject({ z: 0, heading: 0 });

  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await hero())!.z).toBeLessThan(-0.5);
  await page.keyboard.up('ArrowUp');
  expect((await hero())!.x).toBe(stopped!.x);
});

test('a Hero walks with a gamepad', async ({ page }) => {
  const hero = heroOf(page);
  // Playwright has no gamepad, so this one replaces the function of the browser.
  await page.addInitScript(() => {
    const pad = { axes: [0, 0], buttons: [] };
    Object.assign(globalThis, { pad });
    navigator.getGamepads = () => [pad as unknown as Gamepad];
  });
  const stick = (x: number, y: number) => page.evaluate((axes) => ((globalThis as unknown as { pad: { axes: number[] } }).pad.axes = axes), [x, y]);

  await page.goto('/?start=walk');
  await expect.poll(hero).toMatchObject({ x: 0, z: 0 });
  await stick(-0.8, 0);
  await expect.poll(async () => (await hero())!.x).toBeLessThan(-0.5);
  await stick(0, 0);
  await expect.poll(async () => (await hero())!.walk).toEqual({ x: 0, z: 0 });
});
