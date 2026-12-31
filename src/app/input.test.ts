import { expect, test } from 'vitest';
import { direction, type Pad } from './input.ts';

const pad = (axes: number[], ...pressed: number[]): Pad => ({ axes, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })) });

test('keys give a direction, and opposite keys cancel out', () => {
  expect(direction(new Set(['KeyW', 'ArrowRight']), [])).toEqual({ x: 1, z: -1 });
  expect(direction(new Set(['KeyD', 'ArrowRight']), [])).toEqual({ x: 1, z: 0 });
  expect(direction(new Set(['KeyA', 'KeyD']), [])).toEqual({ x: 0, z: 0 });
});

test('a gamepad works with the stick and the d-pad', () => {
  expect(direction(new Set(), [null, pad([0.5, -0.3])])).toEqual({ x: 0.5, z: -0.3 });
  expect(direction(new Set(), [pad([0.1, 0.1])])).toEqual({ x: 0, z: 0 });
  expect(direction(new Set(), [pad([0, 0], 13, 14)])).toEqual({ x: -1, z: 1 });
});
