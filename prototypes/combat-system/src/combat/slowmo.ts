// PROTOTYPE - throwaway. Shared slow motion while menus are open (JK-6). No three.js imports.
// Project rule: no global pause in co-op. While a player has a menu open, the whole fight runs at
// SLOW_SCALE. Each opening gets at most SLOW_CAP seconds of real time in slow motion; then the fight
// runs at full speed even if the menu stays open. One clock for both players; the cap is per opening.

import type { PlayerIndex } from './core';

export const SLOW_SCALE = 0.25;
export const SLOW_CAP = 3;

export interface SlowMo {
  open: [boolean, boolean]; // menu open last frame, per player
  left: [number, number]; // real seconds of slow motion left for the current opening, per player
  scale: number; // time scale of the last step: 1, SLOW_SCALE or 0 (pause)
  remaining: number; // real seconds of slow motion left (max over open menus), for the HUD
  paused: boolean;
}

export const makeSlowMo = (): SlowMo => ({ open: [false, false], left: [0, 0], scale: 1, remaining: 0, paused: false });

// Returns the game time step for this frame. `pause` = true stops time (variant C, single player).
export function stepSlowMo(sm: SlowMo, realDt: number, open: [boolean, boolean], pause = false): number {
  let remaining = 0;
  let any = false;
  for (const p of [0, 1] as PlayerIndex[]) {
    if (open[p] && !sm.open[p]) sm.left[p] = SLOW_CAP; // a new opening
    sm.open[p] = open[p];
    if (!open[p]) continue;
    any = true;
    remaining = Math.max(remaining, sm.left[p]);
    sm.left[p] = Math.max(0, sm.left[p] - realDt);
  }
  sm.paused = pause && any;
  sm.scale = sm.paused ? 0 : remaining > 0 ? SLOW_SCALE : 1;
  sm.remaining = sm.paused ? 0 : remaining;
  return realDt * sm.scale;
}
