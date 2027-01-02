// PROTOTYPE - throwaway (JK-37). Where everything stands in the three rooms, and how people walk there. No three.js here.
// x = right, z = to the camera, in meters. heading: 0 = right, 90 = to the camera, 180 = left, 270 = away.

export type HeroName = 'borr' | 'ulf' | 'tikk' | 'orm';
export type GuestName = 'ash' | 'pebble' | 'pip' | 'sella' | 'mulch' | 'flint' | 'merle' | 'stranger' | 'nettle' | 'dash';
export type Who = HeroName | GuestName;
export const HERO_NAMES: HeroName[] = ['borr', 'ulf', 'tikk', 'orm'];
export const GUEST_NAMES: GuestName[] = ['ash', 'pebble', 'pip', 'sella', 'mulch', 'flint', 'merle', 'stranger', 'nettle', 'dash'];
export interface Spot { x: number; z: number; heading: number }
export const VARIANTS = ['A', 'B', 'C', 'D'] as const;
export type VariantId = (typeof VARIANTS)[number];
type Solid = [x: number, z: number, halfW: number, halfD: number]; // a box, or a circle when halfD is 0

export interface Room {
  name: string;
  w: number; // half of the width and of the depth of the floor
  d: number;
  round: number; // 2 = ellipse, 3 = soft corners, 0 = box
  door: { x: number; z: number; gap: number; side: 'front' | 'right' };
  fire: { x: number; z: number };
  table: { x: number; z: number; half: number; turn: number }; // turn in degrees
  hook: { x: number; y: number; z: number; turn: number };
  board: { x: number; z: number; turn: number };
  hero: Record<HeroName, Spot & { low: number }>; // low = the turn of the low camera of the opening scene
  seat: Record<Exclude<GuestName, 'dash'>, Spot>;
  meal: Record<HeroName, Spot>; // one place for each Hero at the table
  bench: { x: number; z: number; half: number }; // Quest 2
  mulchBefore: Spot;
  yard: [Spot, Spot, Spot]; // in front of the door: Flint, Merle, and where people come from
  solids: Solid[];
  counter?: { from: number; to: number; stools: number[] }; // a real bar: it grows out of the left wall, and the Guests sit on high stools
  nook?: { x: number; z: number; r: number }; // the pantry
  follow: [x: number, back: number, front: number, left?: number]; // how far the camera goes from the middle of the room
}

const to = (x: number, z: number, at: { x: number; z: number }): Spot => ({ x, z, heading: (Math.atan2(at.z - z, at.x - x) * 180) / Math.PI });
/** A place on a circle around the fire, which looks at the fire */
const ring = (f: { x: number; z: number }, angle: number, r = 2.15): Spot => to(f.x + Math.cos((angle * Math.PI) / 180) * r, f.z + Math.sin((angle * Math.PI) / 180) * r, f);

const fa = { x: -2.2, z: 0.3 }, fb = { x: -3.9, z: 0.5 }, fc = { x: 0.5, z: 0.7 }, fd = { x: -3.0, z: 1.25 };
export const ROOMS: Record<VariantId, Room> = {
  A: {
    name: 'Under the storm rock', w: 6.2, d: 4.1, round: 3.2,
    door: { x: 1.9, z: 4.2, gap: 2.3, side: 'front' },
    fire: fa,
    table: { x: 2.1, z: -1.9, half: 1.6, turn: 0 },
    hook: { x: 2.1, y: 2.75, z: -3.95, turn: 0 },
    board: { x: -0.5, z: -3.35, turn: 0 },
    hero: {
      borr: { x: -2.35, z: -1.75, heading: 90, low: 0 },
      ulf: { x: 4.75, z: -1.35, heading: 135, low: -22 },
      tikk: { x: 4.05, z: 1.35, heading: 45, low: -30 },
      orm: { x: -4.2, z: -1.75, heading: 90, low: 14 },
    },
    seat: {
      ash: ring(fa, 154), pebble: { ...ring(fa, 92, 2.3) }, pip: ring(fa, 122), sella: ring(fa, 62),
      mulch: ring(fa, 186, 2.35), flint: ring(fa, 12), merle: ring(fa, 37),
      stranger: { x: 1.2, z: -0.75, heading: 300 }, nettle: { x: 3.0, z: -0.75, heading: 240 },
    },
    meal: { borr: { x: -0.1, z: -1.95, heading: 0 }, ulf: { x: 1.45, z: -2.9, heading: 90 }, tikk: { x: 2.75, z: -2.9, heading: 90 }, orm: { x: 4.2, z: -1.95, heading: 180 } },
    bench: { x: 2.1, z: -0.75, half: 1.35 },
    mulchBefore: { x: -5.2, z: -0.5, heading: 300 },
    yard: [{ x: 3.9, z: 6.3, heading: 180 }, { x: 2.7, z: 6.4, heading: 0 }, { x: 0.6, z: 11, heading: 270 }],
    solids: [[2.1, -1.9, 1.75, 0.5], [5.6, -2.5, 0.75, 0], [4.9, -3.1, 0.6, 0], [5.2, 1.5, 0.5, 0.95], [-5.35, -2.0, 0.6, 0], [-4.3, -3.2, 0.6, 0.35]],
    follow: [0.9, 0.1, 1.5],
  },
  B: {
    name: 'The long hall', w: 8.3, d: 3.3, round: 0,
    door: { x: 8.5, z: 1.1, gap: 2.2, side: 'right' },
    fire: fb,
    table: { x: 0.9, z: -1.05, half: 2.2, turn: 0 },
    hook: { x: 0.9, y: 2.75, z: -3.0, turn: 0 },
    board: { x: -1.95, z: -2.85, turn: 0 },
    hero: {
      borr: { x: -3.9, z: -1.5, heading: 90, low: 0 },
      ulf: { x: 4.3, z: -1.35, heading: 90, low: 0 },
      tikk: { x: 6.8, z: -1.05, heading: 90, low: 0 },
      orm: { x: -7.2, z: -1.1, heading: 90, low: 6 },
    },
    seat: {
      ash: ring(fb, 180), pebble: ring(fb, 90, 2.25), pip: ring(fb, 145), sella: { x: 2.5, z: 0.15, heading: 270 },
      mulch: ring(fb, 0), flint: { x: 3.6, z: 2.3, heading: 0 }, merle: { x: 5.2, z: 2.3, heading: 180 },
      stranger: { x: 0.9, z: 0.15, heading: 270 }, nettle: { x: -0.6, z: 0.15, heading: 300 },
    },
    meal: { borr: { x: -0.95, z: -2.0, heading: 90 }, ulf: { x: 0.3, z: -2.0, heading: 90 }, tikk: { x: 1.55, z: -2.0, heading: 90 }, orm: { x: 2.8, z: -2.0, heading: 90 } },
    bench: { x: 0.9, z: 2.3, half: 1.5 },
    mulchBefore: { x: -7.2, z: 1.2, heading: 300 },
    yard: [{ x: 11.3, z: 0.2, heading: 90 }, { x: 11.3, z: 1.9, heading: 270 }, { x: 17, z: 1.5, heading: 180 }],
    solids: [[0.9, -1.05, 2.35, 0.5], [4.4, -2.6, 1.3, 0.5], [6.9, -2.3, 1.0, 0.45], [-6.0, -2.2, 0.6, 0], [-7.3, -2.75, 0.6, 0.35], [4.4, 2.3, 0.45, 0.35]],
    follow: [2.9, 0.1, 0.3],
  },
  C: {
    name: 'The open ring', w: 6.5, d: 5.3, round: 2,
    door: { x: 1.4, z: 5.3, gap: 2.4, side: 'front' },
    fire: fc,
    table: { x: -2.75, z: -2.3, half: 1.6, turn: 40 },
    hook: { x: -3.45, y: 2.75, z: -3.05, turn: 40 },
    board: { x: 0.6, z: -4.45, turn: 0 },
    hero: {
      borr: { x: 0.5, z: -1.4, heading: 90, low: 0 },
      ulf: { x: 3.3, z: -2.15, heading: 110, low: -12 },
      tikk: { x: 4.7, z: 0.9, heading: 90, low: -30 },
      orm: { x: -4.7, z: 0.7, heading: 60, low: 30 },
    },
    seat: {
      ash: ring(fc, 165), pebble: ring(fc, 80, 2.3), pip: ring(fc, 135), sella: ring(fc, 45),
      mulch: ring(fc, 197, 2.35), flint: ring(fc, 350), merle: ring(fc, 18),
      stranger: { x: -3.2, z: 0.6, heading: 345 }, nettle: { x: -2.9, z: 2.9, heading: 320 },
    },
    meal: { borr: { x: -2.75, z: -0.95, heading: 225 }, ulf: { x: -0.95, z: -3.5, heading: 140 }, tikk: { x: -1.5, z: -2.0, heading: 200 }, orm: { x: -4.5, z: -0.85, heading: 320 } },
    bench: { x: -3.4, z: 3.3, half: 1.1 },
    mulchBefore: { x: -5.0, z: 2.0, heading: 330 },
    yard: [{ x: 3.6, z: 7.4, heading: 180 }, { x: 2.4, z: 7.5, heading: 0 }, { x: 0.2, z: 12.5, heading: 270 }],
    solids: [[-3.55, -1.6, 0.55, 0], [-2.75, -2.3, 0.6, 0], [-1.95, -3.0, 0.55, 0], [-3.9, -3.5, 1.1, 0], [4.3, -3.4, 0.9, 0], [3.1, -3.6, 0.6, 0], [5.9, 0.9, 0.55, 1.0], [-5.7, -0.5, 0.75, 0], [0.6, -4.5, 1.0, 0.15]],
    follow: [1.2, 0.6, 1.9],
  },
  D: { // the cave of A, with a counter, a kitchen behind it and a pantry
    name: 'Storm rock with a kitchen', w: 6.2, d: 4.7, round: 3.2,
    door: { x: 2.8, z: 4.8, gap: 2.3, side: 'front' },
    fire: fd,
    table: { x: 0.55, z: -1.5, half: 2.6, turn: 0 },
    hook: { x: 1.9, y: 2.4, z: -4.45, turn: 0 },
    board: { x: -1.3, z: -4.15, turn: 0 },
    hero: { // each one has his own corner. Only Ulf stands at the counter: he serves.
      orm: { x: 3.8, z: -2.95, heading: 45, low: 0 },
      borr: { x: -2.75, z: -2.95, heading: 135, low: 0 },
      tikk: { x: 4.15, z: 1.3, heading: 45, low: -52 },
      ulf: { x: 0.5, z: -2.4, heading: 90, low: 0 },
    },
    seat: {
      ash: ring(fd, 154), pebble: { x: -3.0, z: 3.4, heading: 270 }, pip: { x: -4.2, z: 3.35, heading: 300 }, sella: { x: -1.7, z: 3.35, heading: 240 },
      mulch: ring(fd, 198, 2.4), flint: ring(fd, 8), merle: ring(fd, 334),
      stranger: { x: -1.9, z: -0.65, heading: 270 }, nettle: { x: 1.35, z: -0.55, heading: 180 },
    },
    meal: { borr: { x: -3.25, z: -0.6, heading: 45 }, ulf: { x: 0.5, z: -2.4, heading: 90 }, tikk: { x: 3.0, z: 0.25, heading: 180 }, orm: { x: 3.35, z: -2.0, heading: 135 } },
    bench: { x: -2.97, z: 3.4, half: 1.65 },
    mulchBefore: { x: -5.1, z: 0.2, heading: 300 },
    yard: [{ x: 4.8, z: 6.9, heading: 180 }, { x: 3.6, z: 7.0, heading: 0 }, { x: 1.5, z: 11.6, heading: 270 }],
    solids: [[-1.9, -1.5, 4.3, 0.4], [4.9, -3.3, 0.55, 0], [-3.95, -3.75, 0.7, 0.5], [-5.2, -2.6, 0.55, 0], [1.9, -3.75, 0.85, 0.4], [3.25, -4.05, 0.55, 0.2], [5.3, 1.5, 0.5, 0.95], [7.0, -3.5, 0.8, 0.2]],
    counter: { from: -6.3, to: 2.4, stools: [-1.9, -0.7, 0.5, 1.95] },
    nook: { x: 6.8, z: -2.5, r: 1.3 },
    follow: [1.9, 0.9, 1.5, 0.75],
  },
};

// ---------- Walking ----------
const CELL = 0.2, X0 = -10, Z0 = -7, NX = 150, NZ = 110;
export class Walks {
  free = new Uint8Array(NX * NZ);
  constructor(readonly room: Room, extra: Solid[] = [], BODY = 0.26) {
    const all: Solid[] = [...room.solids, [room.fire.x, room.fire.z, 1.5, 0], ...extra];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const [x, z] = [X0 + i * CELL, Z0 + j * CELL];
      const hit = all.some(([sx, sz, a, b]) => (b ? Math.abs(x - sx) < a + BODY && Math.abs(z - sz) < b + BODY : Math.hypot(x - sx, z - sz) < a + BODY * 0.7));
      this.free[j * NX + i] = this.ground(x, z) && !hit ? 1 : 0;
    }
  }
  ground(x: number, z: number) {
    const { w, d, round, door, nook } = this.room;
    if (nook && Math.hypot(x - nook.x, z - nook.z) < nook.r) return true;
    const inside = round ? (Math.abs(x) / (w - 0.3)) ** round + (Math.abs(z) / (d - 0.25)) ** round < 1 : Math.abs(x) < w - 0.4 && Math.abs(z) < d - 0.3;
    if (inside) return true;
    const g = door.gap / 2 - 0.35;
    return door.side === 'front'
      ? (Math.abs(x - door.x) < g && z > 0 && z < door.z + 1.5) || (z > door.z + 1.2 && z < 13 && Math.abs(x - door.x) < 4.5)
      : (Math.abs(z - door.z) < g && x > 0 && x < door.x + 1.5) || (x > door.x + 1.2 && x < 19 && Math.abs(z - door.z) < 3);
  }
  at(x: number, z: number) {
    const [i, j] = [Math.round((x - X0) / CELL), Math.round((z - Z0) / CELL)];
    return i >= 0 && j >= 0 && i < NX && j < NZ && this.free[j * NX + i] === 1;
  }
  near(x: number, z: number): number {
    let [best, cell] = [1e9, 0];
    for (let n = 0; n < NX * NZ; n++) if (this.free[n]) {
      const q = (X0 + (n % NX) * CELL - x) ** 2 + (Z0 + Math.floor(n / NX) * CELL - z) ** 2;
      if (q < best) [best, cell] = [q, n];
    }
    return cell;
  }
  /** The corners of the shortest way, or null */
  path(from: { x: number; z: number }, to: { x: number; z: number }): { x: number; z: number }[] | null {
    const [a, b] = [this.near(from.x, from.z), this.near(to.x, to.z)];
    const back = new Int32Array(NX * NZ).fill(-1), cost = new Float32Array(NX * NZ).fill(1e9), open = new Set([b]);
    [cost[b], back[b]] = [0, b];
    while (open.size) {
      let n = -1;
      for (const o of open) if (n < 0 || cost[o] < cost[n]) n = o;
      open.delete(n);
      if (n === a) break;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const m = n + dj * NX + di;
        if (!this.free[m] || (di && dj && !(this.free[n + di] && this.free[n + dj * NX]))) continue;
        const c = cost[n] + Math.hypot(di, dj);
        if (c < cost[m] - 1e-4) { [cost[m], back[m]] = [c, n]; open.add(m); }
      }
    }
    if (back[a] < 0) return null;
    const way: { x: number; z: number }[] = [];
    for (let n = a; ; n = back[n]) { way.push({ x: X0 + (n % NX) * CELL, z: Z0 + Math.floor(n / NX) * CELL }); if (n === b) break; }
    // Keep only the corners that the straight line cannot skip
    const out = [way[0]];
    for (let i = 0; i < way.length - 1;) {
      let j = way.length - 1;
      while (j > i + 1 && !this.straight(way[i], way[j])) j--;
      out.push(way[(i = j)]);
    }
    return out;
  }
  straight(a: { x: number; z: number }, b: { x: number; z: number }) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.08);
    for (let i = 1; i < n; i++) if (!this.at(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
    return true;
  }
}

// ---------- The steps of the slice ----------
export const STEPS = ['Start', 'After Hunt 1', 'After Hunt 2', 'The feast', 'After the feast'];
/** Which Quests are finished in each step, if the player is fast. Quests 1 and 2 can also come later. */
export const DONE: number[][] = [[], [1, 2], [1, 2, 3, 4], [1, 2, 3, 4], [1, 2, 3, 4, 5]];
const COMES: Record<Exclude<GuestName, 'dash'>, number> = { ash: 0, pebble: 0, pip: 0, sella: 1, mulch: 1, flint: 1, merle: 1, stranger: 2, nettle: 2 };
export const isHere = (g: GuestName, step: number) => (g === 'dash' ? true : step >= COMES[g] && !(g === 'stranger' && step === 4));
/** Where a Guest is in a step */
export function guestSpot(room: Room, g: Exclude<GuestName, 'dash'>, step: number, done: ReadonlySet<number>): Spot & { sit: boolean } {
  if (step === 1 && g === 'flint') return { ...room.yard[0], sit: false }; // they argue in front of the door
  if (step === 1 && g === 'merle') return { ...room.yard[1], sit: false };
  if (g === 'mulch' && !done.has(4)) return { ...room.mulchBefore, sit: false };
  return { ...room.seat[g], sit: !(g === 'ash' && !done.has(1)) && !(g === 'nettle' && room.counter) }; // Granny Ash only sits after Quest 1. Nettle stands at the counter and judges a drink.
}
