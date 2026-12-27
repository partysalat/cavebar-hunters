// PROTOTYPE - throwaway. Per-player input for local co-op (JK-6). No three.js imports.
// Each player has one device. The game reads PlayerInput only, never raw keys,
// so the "controller to Hero" map stays in one place (Unit.owner in the rules).

import type { PlayerIndex } from './combat/core';

// 'rush' is variant C only (Rush Mode). PROTOTYPE - throwaway.
export type Btn = 'a' | 'b' | 'c' | 'swap' | 'menu' | 'rush' | 'up' | 'down' | 'left' | 'right';
const BTNS: Btn[] = ['a', 'b', 'c', 'swap', 'menu', 'rush', 'up', 'down', 'left', 'right'];

export interface PlayerInput {
  joined: boolean;
  device: string; // 'keys-left' | 'keys-right' | 'pad N'
  moveX: number;
  moveZ: number;
  held: Record<Btn, boolean>;
  pressed: Record<Btn, boolean>;
  released: Record<Btn, boolean>;
}

const KEYS: Record<'keys-left' | 'keys-right', Record<string, Btn>> = {
  'keys-left': { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Space: 'a', KeyQ: 'b', KeyE: 'c', ShiftLeft: 'swap', Tab: 'menu', KeyF: 'rush' },
  'keys-right': {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    Enter: 'a',
    ShiftRight: 'b',
    Slash: 'c',
    Period: 'swap',
    Quote: 'menu',
    Semicolon: 'rush',
  },
};

// On-screen controls per variant. The renderer shows the lines of the current variant.
export const CONTROLS: Record<'A' | 'B' | 'C' | 'D', { p1: string; p2: string; pad: string; mouse?: string }> = {
  A: {
    p1: 'P1: W/S pick · A/D Boost or target · Space ok, timed press · Q back · E order wheel · L-Shift switch Hero',
    p2: 'P2: Up/Down pick · Left/Right Boost or target · Enter ok, timed press · R-Shift back · / order wheel · . switch Hero',
    pad: 'Pad (P2): d-pad pick · A ok, timed press · B back · X order wheel · LB/RB switch Hero',
  },
  B: {
    p1: 'P1: WASD move · Space attack · Q ability 1 (hold: Boost) · E ability 2 (hold: Boost) · L-Shift swap Hero',
    p2: 'P2: arrows move · Enter attack · R-Shift ability 1 · / ability 2 · . swap Hero',
    pad: 'Pad (P2): stick move · A attack · B ability 1 · X ability 2 · LB/RB swap Hero',
  },
  C: {
    p1: 'P1: WASD move · Space attack (runs to target) · Q Killer Move 1 · E Killer Move 2 · L-Shift next target · Tab battle menu · F Rush',
    p2: "P2: arrows move · Enter attack · R-Shift Killer Move 1 · / Killer Move 2 · . next target · ' (quote) battle menu · ; Rush",
    pad: 'Pad (P2): stick move · A attack · B Killer Move 1 · X Killer Move 2 · LB/RB next target · Y or Back battle menu · RT Rush',
  },
  // Variant D (Baldur's Gate 3 + QTE). PROTOTYPE - throwaway. Same buttons, new meaning.
  D: {
    p1: 'P1: WASD ground cursor · Q/E prev/next action · L-Shift next Dino · F Daring Move · Space ok, QTE press · Tab end turn',
    p2: "P2: arrows ground cursor · R-Shift / '/' prev/next action · . next Dino · ; Daring Move · Enter ok, QTE press · ' end turn",
    pad: 'Pad (P2): stick or d-pad cursor · B/X prev/next action · LB/RB next Dino · RT Daring Move · A ok, QTE press · Y or Back end turn',
    mouse: 'Mouse (P1): point at the floor or a Dino · left click ok, QTE press · right click back to Move · click the action buttons',
  },
};

const PAD_BTN: Record<number, Btn> = { 0: 'a', 1: 'b', 2: 'c', 3: 'menu', 4: 'swap', 5: 'swap', 7: 'rush', 8: 'menu', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

const blank = (): Record<Btn, boolean> => Object.fromEntries(BTNS.map((b) => [b, false])) as Record<Btn, boolean>;
const newPlayer = (joined: boolean, device: string): PlayerInput => ({
  joined,
  device,
  moveX: 0,
  moveZ: 0,
  held: blank(),
  pressed: blank(),
  released: blank(),
});

export class Input {
  players: [PlayerInput, PlayerInput] = [newPlayer(true, 'keys-left'), newPlayer(false, 'keys-right')];
  restartPressed = false;
  rPressed = false;
  joinedNow: PlayerIndex | null = null;
  private down = new Set<string>();
  private pressQ = new Set<string>();
  private releaseQ = new Set<string>();
  private padPrev = new Map<number, boolean[]>();
  private stickPrev: Record<Btn, boolean>[] = [blank(), blank()];

  constructor() {
    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.repeat) {
        e.preventDefault();
        return;
      }
      this.down.add(e.code);
      this.pressQ.add(e.code);
      if (e.code.startsWith('Arrow') || ['Space', 'Slash', 'Backspace', 'Tab', 'Quote'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => {
      this.down.delete(e.code);
      this.releaseQ.add(e.code);
    });
    addEventListener('blur', () => this.down.clear());
  }

  // Call once per frame before the game reads the players.
  poll() {
    // Backspace restarts at any time. R restarts only on the win/lose screen (main checks that), because R is next to E.
    this.restartPressed = this.pressQ.has('Backspace');
    this.rPressed = this.pressQ.has('KeyR');
    this.joinedNow = null;
    const p2 = this.players[1];
    if (!p2.joined && this.pressQ.has('Enter')) {
      p2.joined = true;
      p2.device = 'keys-right';
      this.joinedNow = 1;
      this.pressQ.delete('Enter'); // the join press is not also a confirm
    }
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad) continue;
      const prev = this.padPrev.get(pad.index) ?? [];
      const now = pad.buttons.map((b) => b.pressed);
      const any = now.some((v, i) => v && !prev[i]);
      if (now[9] && !prev[9]) this.restartPressed = true;
      if (any && !p2.joined) {
        p2.joined = true;
        p2.device = `pad ${pad.index}`;
        this.joinedNow = 1;
        prev.splice(0, prev.length, ...now); // swallow the join press
      }
      this.padPrev.set(pad.index, prev);
    }

    this.players.forEach((p, i) => {
      p.pressed = blank();
      p.released = blank();
      p.held = blank();
      p.moveX = 0;
      p.moveZ = 0;
      if (!p.joined) return;
      if (p.device.startsWith('keys')) {
        const map = KEYS[p.device as 'keys-left' | 'keys-right'];
        for (const [code, b] of Object.entries(map)) {
          if (this.down.has(code)) p.held[b] = true;
          if (this.pressQ.has(code)) p.pressed[b] = true;
          if (this.releaseQ.has(code)) p.released[b] = true;
        }
      } else {
        const idx = Number(p.device.split(' ')[1]);
        const pad = pads[idx];
        if (!pad) return;
        const prev = this.padPrev.get(idx) ?? [];
        pad.buttons.forEach((btn, bi) => {
          const b = PAD_BTN[bi];
          if (!b) return;
          if (btn.pressed) p.held[b] = true;
          if (btn.pressed && !prev[bi]) p.pressed[b] = true;
          if (!btn.pressed && prev[bi]) p.released[b] = true;
        });
        // Left stick as d-pad edges and as analog move.
        const ax = pad.axes[0] ?? 0;
        const az = pad.axes[1] ?? 0;
        const stick: Record<Btn, boolean> = { ...blank(), left: ax < -0.5, right: ax > 0.5, up: az < -0.5, down: az > 0.5 };
        for (const b of ['left', 'right', 'up', 'down'] as Btn[]) {
          if (stick[b]) p.held[b] = true;
          if (stick[b] && !this.stickPrev[i][b]) p.pressed[b] = true;
        }
        this.stickPrev[i] = stick;
        if (Math.hypot(ax, az) > 0.3) {
          p.moveX = ax;
          p.moveZ = az;
        }
      }
      if (p.moveX === 0 && p.moveZ === 0) {
        p.moveX = (p.held.right ? 1 : 0) - (p.held.left ? 1 : 0);
        p.moveZ = (p.held.down ? 1 : 0) - (p.held.up ? 1 : 0);
      }
      const l = Math.hypot(p.moveX, p.moveZ);
      if (l > 1) {
        p.moveX /= l;
        p.moveZ /= l;
      }
    });
    // Store pad states after players read the edges.
    for (const pad of pads) if (pad) this.padPrev.set(pad.index, pad.buttons.map((b) => b.pressed));
    this.pressQ.clear();
    this.releaseQ.clear();
  }
}
