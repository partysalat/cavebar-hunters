// Weapons: the grip is at (0, 0), and +y is up. Nothing here knows a Hero.
import { ell, sh, type Shape } from '../shapes.ts';
import type { Hold } from './skeleton.ts';

export interface Weapon {
  hold: Hold;
  tip: [number, number]; // inner and outer reach of the weapon trail
  shapes: Shape[];
}

export const WEAPONS = {
  bow: {
    hold: 'bow',
    tip: [0, 0],
    shapes: [
      sh('wood', [[-9, 33], [-5, 31], [1, 23], [4, 11], [2, 0], [4, -11], [1, -23], [-5, -31], [-9, -33]], { r: 2.1, tex: 'grain' }),
      sh('leather', [[2, 4], [2, -4]], { r: 2.8 }),
      sh('bone', ell(-8, 32, 2.4, 2.4)),
      sh('bone', ell(-8, -32, 2.4, 2.4)),
    ],
  },
  staff: {
    hold: 'two',
    tip: [20, 56],
    shapes: [
      sh('bone', [[0, -30], [0, 38]], { r: 2.3, tex: 'grain' }),
      sh('bone', ell(-2.2, -31, 3.2, 3)),
      sh('bone', ell(2.2, -31, 3.2, 3)),
      sh('leaf', [[-1, 30], [-8, 28], [-10, 20], [-4, 22]], { bevel: 3 }),
      sh('leaf', [[1, 30], [7, 26], [8, 17], [3, 21]], { bevel: 3 }),
      sh('leaf', [[-3, 31], [3, 31]], { r: 2 }),
      sh('bone', [[-6, 34], [6, 34], [6.5, 40], [-6.5, 40]], { bevel: 4 }),
      sh('bone', ell(0, 45, 10.5, 9.5), { bevel: 9 }),
      sh('dark', ell(-3.8, 43.5, 2.9, 3), { tone: 0, faceOnly: true }),
      sh('dark', ell(4.2, 43.5, 2.9, 3), { tone: 0, faceOnly: true }),
      sh('dark', [[0.2, 41], [-1.2, 38.6], [1.6, 38.6]], { tone: 0, hard: true, faceOnly: true }),
      ...[-3, 0, 3].map((x) => sh('dark', [[x, 37], [x, 34.5]], { r: 0.45, tone: 1, faceOnly: true })),
    ],
  },
  club: {
    hold: 'one',
    tip: [12, 40],
    shapes: [
      sh('bone', [[-2.4, -13], [-2.6, 6], [-5.4, 17], [-9.5, 28], [-7, 38], [0, 41], [7, 38], [9.5, 28], [5.4, 17], [2.6, 6], [2.4, -13]], { bevel: 8, tex: 'grain' }),
      sh('bone', ell(-2.5, -14, 3.4, 3)),
      sh('bone', ell(2.5, -14, 3.4, 3)),
      ...([[-8, 33, 4.2], [7, 36, 4], [0, 31, 3.8], [8, 25, 3.6], [-6, 22, 3.2], [0, 40, 4]] as [number, number, number][]).map(([x, y, r]) => sh('bone', ell(x, y, r, r), { bevel: r })),
    ],
  },
  axe: {
    hold: 'one',
    tip: [14, 36],
    shapes: [
      sh('stone', [[-8, 30], [-6, 22], [2, 23], [13, 15], [18, 24], [17, 33], [12, 38], [2, 31]], { bevel: 6, tex: 'grain' }),
      sh('wood', [[0, -14], [0, 34]], { r: 2.3, tex: 'grain' }),
      sh('leather', [[-3, 24], [3, 28]], { r: 1.3 }),
      sh('leather', [[-3, 28.5], [3, 24.5]], { r: 1.3 }),
      sh('leather', [[-2, -10], [2, -10]], { r: 2 }),
    ],
  },
  hammer: {
    hold: 'one',
    tip: [14, 38],
    shapes: [
      sh('wood', [[0, -14], [0, 38]], { r: 2.5, tex: 'grain' }),
      sh('stone', [[-13, 21], [-14, 30], [-11, 36], [11, 37], [14, 31], [13, 21], [7, 19], [-7, 19]], { bevel: 7, tex: 'grain' }),
      sh('leather', [[-5, 19], [5, 36]], { r: 1.4 }),
      sh('leather', [[5, 19], [-5, 36]], { r: 1.4 }),
      sh('leather', [[-2, -10], [2, -10]], { r: 2 }),
    ],
  },
  none: { hold: 'one', tip: [0, 0], shapes: [] }, // open hands
} satisfies Record<string, Weapon>;
