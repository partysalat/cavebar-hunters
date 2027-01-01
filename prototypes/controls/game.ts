// PROTOTYPE - throwaway (JK-35). Just enough rules from the ticket "Hero combat kits" to judge the controls.
import type { Drawn } from '../../src/draw/index.ts';
import type { V } from './input.ts';
import type { Goal } from './acts.ts';
import type { Rules } from './moves.ts';
import { D, ROCKS, W } from './stage.ts';

export interface Ability {
  id: string; name: string; cost: 'action' | 'bonus'; text: string;
  aim: 'self' | 'dino' | 'hero' | 'ground' | 'bait'; // bait = first a Dino, then a place
  range: number; // meters from edge to edge. 0 = no aiming
  cd?: number; dice?: [n: number, sides: number, plus: number]; push?: number; presses?: number;
}
export interface Unit {
  id: string; name: string; side: 'hero' | 'dino'; x: number; z: number; heading: number; r: number;
  hp: number; max: number; ac: number; hit: number; move: number; kit: Ability[]; react: boolean;
  cd: Record<string, number>; st: { root?: boolean; stun?: boolean; half?: boolean; smoke?: boolean; blind?: boolean; haunt?: boolean; taunt?: Unit; focus?: Unit; guard?: Unit; bait?: V };
  heavy?: boolean; opp: boolean; dice: [number, number, number]; reach: number;
  lift: number; off: V; walking: boolean; shake: number; push: number;
  fell?: 'stands' | 'belly' | 'back'; // how a beaten Dino was when it started to fall
  plane?: [number, number]; // meters to the right and up on the picture: a rider
  act?: { key: (yaw: number) => string; yaw: number; make: (yaw: number) => Drawn }; // the drawing of an attack
}
const MELEE = 1.2;
const ab = (id: string, name: string, cost: Ability['cost'], aim: Ability['aim'], range: number, text: string, o: Partial<Ability> = {}): Ability => ({ id, name, cost, aim, range, text, ...o });
const SHARED = {
  dash: ab('dash', 'Dash', 'action', 'self', 0, 'full movement again'),
  help: ab('help', 'Help', 'action', 'hero', MELEE, 'gets a Downed Hero up'),
  shove: ab('shove', 'Shove', 'bonus', 'dino', MELEE, 'push 4 m', { push: 4 }),
  snack: ab('snack', 'Snack', 'bonus', 'hero', MELEE, 'heals 2d4+4', { dice: [2, 4, 4] }),
};
/** Order of each kit: basic, Role 1, Role 2, Daring, Dash, Help | own Bonus, Shove, Snack */
const kit = (basic: Ability, r1: Ability, r2: Ability, daring: Ability, bonus: Ability) => [basic, r1, r2, daring, SHARED.dash, SHARED.help, bonus, SHARED.shove, SHARED.snack];
const KITS = {
  borr: kit(
    ab('club', 'Club', 'action', 'dino', MELEE, '1d8+3', { dice: [1, 8, 3] }),
    ab('heavy', 'Heavy Blow', 'action', 'dino', MELEE, '2d8+3, push 3 m', { dice: [2, 8, 3], push: 3, cd: 2 }),
    ab('taunt', 'Taunt', 'action', 'self', 12, 'Dinos in range must attack Borr', { cd: 3 }),
    ab('ride', 'Dino Ride', 'action', 'dino', MELEE, 'Daring Move, 3 presses', { dice: [1, 6, 2], presses: 3, cd: 3 }),
    ab('stepin', 'Step In', 'bonus', 'hero', 4.5, 'takes the next attack for a Hero', { cd: 2 })),
  ulf: kit(
    ab('arrow', 'Arrow', 'action', 'dino', 18, '1d10+3', { dice: [1, 10, 3] }),
    ab('pierce', 'Pierce Shot', 'action', 'dino', 18, '2d10+3', { dice: [2, 10, 3], cd: 2 }),
    ab('multi', 'Multi-shot', 'action', 'self', 18, '1d6+2 on each Dino in range', { dice: [1, 6, 2], cd: 3 }),
    ab('eye', 'Eye Shot', 'action', 'dino', 6, 'Daring Move, 1 press', { dice: [4, 8, 3], presses: 1, cd: 3 }),
    ab('hop', 'Hop Back', 'bonus', 'ground', 4.5, 'jump, no opportunity attack', { cd: 2 })),
  tikk: kit(
    ab('hammer', 'Hammer', 'action', 'dino', MELEE, '1d6+3', { dice: [1, 6, 3] }),
    ab('trap', 'Spike Trap', 'action', 'ground', 12, '2d6+3 on the first Dino', { dice: [2, 6, 3], cd: 2 }),
    ab('bola', 'Bola', 'action', 'dino', 12, '1d4+2, the Dino cannot move', { dice: [1, 4, 2], cd: 3 }),
    ab('snare', 'Tail Snare', 'action', 'dino', 4.5, 'Daring Move, 2 presses, drags', { dice: [1, 6, 2], presses: 2, cd: 3 }),
    ab('bait', 'Bait', 'bonus', 'bait', 9, 'the Dino walks to a place first', { cd: 3 })),
  orm: kit(
    ab('spark', 'Spark', 'action', 'dino', 14, '1d6+2', { dice: [1, 6, 2] }),
    ab('round', 'Healing Round', 'action', 'self', 10, '2d6+3 for all Heroes in range', { dice: [2, 6, 3] }),
    ab('haunt', 'Haunt', 'action', 'dino', 14, '1d8+2, later hits add 1d6', { dice: [1, 8, 2], cd: 3 }),
    ab('leap', 'Spirit Leap', 'action', 'dino', MELEE, 'Daring Move, 1 press', { dice: [2, 6, 3], presses: 1, cd: 3 }),
    ab('smoke', 'Smoke', 'bonus', 'hero', 10, 'attacks on a Hero have Disadvantage', { cd: 2 })),
};
const unit = (id: string, name: string, side: Unit['side'], x: number, z: number, o: Partial<Unit>): Unit => ({
  id, name, side, x, z, heading: side === 'hero' ? 0 : 180, r: 0.4, hp: 1, max: 1, ac: 13, hit: 5, move: 9, kit: [], react: true, cd: {}, st: {}, opp: false,
  dice: [1, 8, 3], reach: MELEE, lift: 0, off: { x: 0, z: 0 }, walking: false, shake: 0, push: 0, ...o, ...(o.hp && { max: o.hp }),
});
const ALL = (): Unit[] => [
  unit('tikk', 'Tikk', 'hero', -5, 1.6, { hp: 44, ac: 14, kit: KITS.tikk, opp: true }),
  unit('capskull', 'Capskull', 'dino', 3, 0.2, { hp: 46, ac: 15, r: 0.75, move: 9, dice: [1, 10, 4], opp: true }),
  unit('borr', 'Borr', 'hero', -3.6, 0.6, { hp: 62, ac: 16, move: 7.5, kit: KITS.borr, opp: true }),
  unit('orm', 'Orm', 'hero', -6.4, -0.6, { hp: 34, ac: 12, kit: KITS.orm }),
  unit('nest-nicker', 'Nest-Nicker', 'dino', 1.4, -2.6, { hp: 30, r: 0.55, move: 10, dice: [1, 6, 3], opp: true }),
  unit('ulf', 'Ulf', 'hero', -5.4, -2.4, { hp: 38, ac: 13, kit: KITS.ulf }),
  unit('honeyback', 'Honeyback', 'dino', 6, -0.8, { hp: 70, ac: 12, r: 1, move: 6, dice: [2, 6, 4], opp: true, heavy: true }),
];

export const g = {
  units: [] as Unit[], turn: -1, moveLeft: 0, action: true, bonus: true, snacks: 4, rounds: 2,
  traps: [] as V[], busy: true, over: '', log: [] as string[], game: 0,
  force: '' as '' | 'natural 20' | 'close miss', // the result of each attack roll, to look at it
};
export interface Roll { n: number; hit: boolean; crit: boolean; close: boolean; text: string } // close = one point is missing
export const active = () => g.units[g.turn];
export const alive = (s: Unit['side']) => g.units.filter((u) => u.side === s && u.hp > 0);
export const say = (t: string) => { g.log.push(t); if (g.log.length > 9) g.log.shift(); };

/** What the picture does. main.ts fills this in. */
export const fx = {
  frame: null! as () => Promise<number>, // seconds
  attack: null! as (u: Unit, t: Unit, hit: () => void | Promise<void>, roll: Roll, o: { stays: boolean; thrown: boolean; spot: boolean }) => Promise<void>,
  pop: null! as (u: V, text: string, color?: string) => void,
  daring: null! as (u: Unit, a: Ability, t: Unit, rules: Rules) => Promise<void>,
  act: null! as (u: Unit, a: Ability, goal: Goal, effect: (t: Unit) => void | Promise<void>) => Promise<void>, // an ability that is not an attack
  glad: null! as (t: Unit) => void, // healing
  burst: null! as (at: V) => void, // a Spike Trap snaps
  munch: null! as (u: Unit) => Promise<void>, // a Dino eats the Bait
  turn: null! as () => void,
};
export async function wait(s: number) { while (s > 0) s -= await fx.frame(); }

// ---------- Ground ----------
export const gap = (a: V, b: V) => Math.hypot(a.x - b.x, a.z - b.z);
export const edge = (a: Unit, b: Unit) => Math.max(0, gap(a, b) - a.r - b.r);
const blocked = (x: number, z: number, u: Unit) => Math.abs(x) > W / 2 - u.r || Math.abs(z) > D / 2 - u.r
  || ROCKS.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + u.r * 0.8)
  || g.units.some((o) => o !== u && o.hp > 0 && Math.hypot(o.x - x, o.z - z) < o.r + u.r);
export const free = (p: V, u: Unit) => !blocked(p.x, p.z, u);
export const CELL = 0.25, COLS = W / CELL, ROWS = D / CELL;
const cellOf = (p: V) => Math.min(ROWS - 1, Math.max(0, Math.floor((p.z + D / 2) / CELL))) * COLS + Math.min(COLS - 1, Math.max(0, Math.floor((p.x + W / 2) / CELL)));
const posOf = (c: number): V => ({ x: ((c % COLS) + 0.5) * CELL - W / 2, z: (Math.floor(c / COLS) + 0.5) * CELL - D / 2 });
export interface Field { dist: Float32Array; from: Int32Array; start: V; max: number }
const STEPS = [[1, 0], [0, 1], [1, 1], [1, -1], [2, 1], [1, 2], [2, -1], [1, -2]].flatMap(([x, z]) => [[x, z], [-x, -z]]);
/** How far is each place, when a unit walks there? */
export function field(u: Unit, max: number): Field {
  const [dist, from] = [new Float32Array(COLS * ROWS).fill(Infinity), new Int32Array(COLS * ROWS).fill(-1)];
  const s = cellOf(u), buckets: number[][] = [[s]];
  dist[s] = 0;
  for (let b = 0; b < buckets.length; b++)
    for (const c of buckets[b] ?? []) {
      const [cx, cz] = [c % COLS, Math.floor(c / COLS)];
      for (const [dx, dz] of STEPS) {
        const [x, z] = [cx + dx, cz + dz];
        if (x < 0 || z < 0 || x >= COLS || z >= ROWS) continue;
        const [n, d] = [z * COLS + x, dist[c] + Math.hypot(dx, dz) * CELL];
        if (d > max || d >= dist[n] - 1e-4) continue;
        const p = posOf(n);
        if (blocked(p.x, p.z, u)) continue;
        dist[n] = d; from[n] = c;
        (buckets[Math.floor(d / 0.125)] ??= []).push(n);
      }
    }
  return { dist, from, start: { x: u.x, z: u.z }, max };
}
export const costTo = (f: Field, p: V) => (gap(f.start, p) < 0.2 ? 0 : f.dist[cellOf(p)]);
const straight = (a: V, b: V, u: Unit) => {
  const n = Math.ceil(gap(a, b) / 0.1);
  for (let i = 1; i < n; i++) if (blocked(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, u)) return false;
  return true;
};
/** The way to a place, or null if it is too far */
export function pathTo(f: Field, p: V, u: Unit): V[] | null {
  let c = cellOf(p);
  if (f.dist[c] === Infinity) return null;
  const raw = [p];
  while ((c = f.from[c]) >= 0) raw.unshift(posOf(c));
  raw[0] = f.start;
  const out = [raw[0]];
  for (let i = 0; i < raw.length - 1; ) {
    let j = raw.length - 1;
    while (j > i + 1 && !straight(raw[i], raw[j], u)) j--;
    out.push(raw[(i = j)]);
  }
  return out;
}
export const long = (path: V[]) => path.slice(1).reduce((a, p, i) => a + gap(path[i], p), 0);
/** The nearest place from which `u` has `t` in range */
export function spotFor(f: Field, u: Unit, t: Unit, range: number): V | null {
  if (edge(u, t) <= range) return { x: f.start.x, z: f.start.z };
  let best = -1;
  for (let c = 0; c < f.dist.length; c++)
    if (f.dist[c] < (best < 0 ? Infinity : f.dist[best]) && gap(posOf(c), t) - u.r - t.r <= range - 0.05) best = c;
  return best < 0 ? null : posOf(best);
}
/** Enemies that get an opportunity attack when `u` goes from a to b */
export const guards = (u: Unit, a: V, b: V) => g.units.filter((e) => e.side !== u.side && e.hp > 0 && e.opp && e.react && !e.st.stun && gap(e, a) - e.r - u.r <= MELEE && gap(e, b) - e.r - u.r > MELEE);
export const guardsOn = (u: Unit, path: V[]) => {
  const out = new Set<Unit>();
  for (let i = 1; i < path.length; i++) {
    const n = Math.ceil(gap(path[i - 1], path[i]) / 0.2);
    const at = (k: number) => ({ x: path[i - 1].x + ((path[i].x - path[i - 1].x) * k) / n, z: path[i - 1].z + ((path[i].z - path[i - 1].z) * k) / n });
    for (let k = 0; k < n; k++) guards(u, at(k), at(k + 1)).forEach((e) => out.add(e));
  }
  return [...out];
};

// ---------- Rolls ----------
const d = (n: number) => 1 + Math.floor(Math.random() * n);
const roll = ([n, s, p]: [number, number, number]) => Array.from({ length: n }, () => d(s)).reduce((a, b) => a + b, p);
export const behind = (a: Unit, t: Unit) => {
  const to = (Math.atan2(a.z - t.z, a.x - t.x) * 180) / Math.PI;
  return t.side === 'dino' && Math.abs(((to - t.heading + 540) % 360) - 180) > 120;
};
const edgeOf = (a: Unit, t: Unit, range: number) => +behind(a, t) - +!!(t.st.smoke || a.st.blind || (range > 2 && a.id === 'ulf' && g.units.some((e) => e.side === 'dino' && e.hp > 0 && edge(e, a) <= MELEE)));
export function chance(a: Unit, ability: Ability, t: Unit) {
  if (ability.id === 'shove') return { p: 0.6, adv: 0 };
  const [p, adv] = [Math.min(0.95, Math.max(0.05, (21 + a.hit - t.ac) / 20)), edgeOf(a, t, ability.range)];
  return { p: adv > 0 ? 1 - (1 - p) ** 2 : adv < 0 ? p * p : p, adv };
}
function d20(a: Unit, t: Unit, range: number): Roll {
  const [x, y, adv] = [d(20), d(20), edgeOf(a, t, range)], short = t.ac - a.hit - 1;
  const n = g.force ? (g.force === 'close miss' ? short : 20) : adv > 0 ? Math.max(x, y) : adv < 0 ? Math.min(x, y) : x;
  const hit = n === 20 || (n > 1 && n > short);
  return { n, hit, crit: n === 20, close: !hit && n === short, text: `${n} + ${a.hit} = ${n + a.hit}, armor ${t.ac}${adv > 0 ? ' · Advantage' : adv < 0 ? ' · Disadvantage' : ''}` };
}
function hurt(t: Unit, n: number, why: string) {
  t.hp = Math.max(0, t.hp - n); t.shake = 0.25;
  fx.pop(t, `${n}`, t.side === 'dino' ? '#ffe070' : '#ff7060');
  say(`${t.name}: −${n} (${why})`);
  if (!t.hp) say(t.side === 'hero' ? `${t.name} is Downed` : `${t.name} is beaten`);
}
const heal = (t: Unit, n: number) => { t.hp = Math.min(t.max, t.hp + n); fx.glad(t); fx.pop(t, `+${n}`, '#80ff90'); say(`${t.name}: +${n}`); };
export async function strike(a: Unit, t: Unit, dice: [number, number, number], range: number, why: string, then?: () => Promise<void> | void, pushes = false) {
  if (t.st.guard && t.st.guard.hp > 0) { const b = t.st.guard; t.st.guard = undefined; fx.pop(b, 'Step In!', '#ffd070'); t = b; }
  face(a, t);
  const r = d20(a, t, range);
  await fx.attack(a, t, async () => {
    if (!r.hit) { fx.pop(t, 'miss', '#c0c0c0'); say(`${a.name} misses ${t.name}`); return; }
    let n = roll(dice) + (r.crit ? roll([dice[0], dice[1], 0]) : 0) + (t.st.haunt && a.side === 'hero' ? d(6) : 0);
    if (t.id === 'borr' && a.st.taunt) n = Math.ceil(n / 2);
    hurt(t, n, why);
    if (t.hp) await then?.();
  }, r, { stays: pushes, thrown: why === 'Bola', spot: why === 'opportunity attack' });
  if (t.hp && r.crit && !pushes) await sprung(t);
  a.st.blind = false;
}
export const face = (a: Unit, t: V) => { if (gap(a, t) > 0.01) a.heading = (Math.atan2(t.z - a.z, t.x - a.x) * 180) / Math.PI; };

// ---------- Movement ----------
export async function reactTo(u: Unit, a: V, b: V) {
  for (const e of guards(u, a, b)) {
    e.react = false;
    fx.pop(e, 'Opportunity!', '#ff9050');
    await strike(e, u, e.side === 'hero' ? e.kit[0].dice! : e.dice, MELEE, 'opportunity attack');
  }
}
/** Returns false if something stopped the walk. */
export async function walkPath(u: Unit, path: V[], speed = 5): Promise<boolean> {
  u.walking = true;
  try {
    for (const p of path.slice(1))
      while (gap(u, p) > 0.01) {
        const k = Math.min(1, (speed * (await fx.frame())) / gap(u, p));
        const next = { x: u.x + (p.x - u.x) * k, z: u.z + (p.z - u.z) * k };
        face(u, p);
        const was = { x: u.x, z: u.z };
        await reactTo(u, was, next);
        if (!u.hp || gap(u, was) > 0.01) return false; // a natural 20 threw it off its path
        Object.assign(u, next);
        if (await sprung(u)) return false;
      }
    return true;
  } finally { u.walking = false; }
}
/** Meters of the run in the attack animation */
const RUN: Record<string, number> = { borr: 3.3, tikk: 3.3, capskull: 4.5, 'nest-nicker': 3, honeyback: 2 };
/** Walks to the place of a blow. The last straight part is the run of the attack animation: `off` says where the picture still is. */
export async function approach(u: Unit, path: V[], t: Unit, speed?: number): Promise<boolean> {
  const [a, b] = path.slice(-2), d = b ? gap(a, b) : 0, run = Math.min(RUN[u.id] ?? 0, d);
  if (run < 1.2) return walkPath(u, path, speed);
  const s = { x: b.x + ((a.x - b.x) * run) / d, z: b.z + ((a.z - b.z) * run) / d };
  const toward = ((b.x - a.x) * (t.x - b.x) + (b.z - a.z) * (t.z - b.z)) / d / gap(b, t);
  const trap = u.side === 'dino' && g.traps.some((p) => [0, 0.2, 0.4, 0.6, 0.8, 1].some((k) => gap(p, { x: s.x + (b.x - s.x) * k, z: s.z + (b.z - s.z) * k }) < 0.5 + u.r));
  if (toward < 0.7 || trap || guardsOn(u, [s, b]).length) return walkPath(u, path, speed);
  if (!(await walkPath(u, [...path.slice(0, -1), s], speed))) return false;
  Object.assign(u, { x: b.x, z: b.z, off: { x: s.x - b.x, z: s.z - b.z } });
  return true;
}
/** How far can `u` go in this direction? */
export function room(u: Unit, dir: V, max: number) {
  let m = 0;
  while (m < max && !blocked(u.x + dir.x * (m + 0.2), u.z + dir.z * (m + 0.2), u)) m += 0.2;
  return m;
}
/** Where the target of a miss lands: about 1 m to the side, as far from the attacker as before. null = it jumps on the spot. */
export function dodgeTo(u: Unit, t: Unit): { at: V; side: number } | null {
  const l = gap(u, t), a = Math.atan2(t.z - u.z, t.x - u.x);
  for (const step of [1, 0.6]) {
    const both = [1, -1].map((side) => { const b = a + side * 2 * Math.asin(Math.min(1, step / 2 / l)); return { at: { x: u.x + Math.cos(b) * l, z: u.z + Math.sin(b) * l }, side }; });
    both.sort((p, q) => (q.at.z - p.at.z) * (t.side === 'hero' ? 1 : -1)); // a Hero jumps to the camera, a Dino away from it
    for (const c of both) if (free(c.at, t) && straight(t, c.at, t) && !g.traps.some((p) => gap(p, c.at) < 0.5 + t.r)) return c;
  }
  return null;
}
/** Where the target of a natural 20 lands: `m` meters along `dir`, or the last free place before that */
export function thrownTo(u: Unit, t: Unit, dir: V, m: number): V {
  const most = t.heavy ? 1.5 : u.id === 'honeyback' ? 5 : 3.5;
  for (let s = Math.min(m, most); s > 0; s -= 0.1) { const p = { x: t.x + dir.x * s, z: t.z + dir.z * s }; if (free(p, t)) return p; }
  return { x: t.x, z: t.z };
}
async function sprung(u: Unit) {
  const i = u.side === 'dino' ? g.traps.findIndex((t) => gap(t, u) < 0.5 + u.r * 0.6) : -1;
  if (i < 0) return false;
  fx.burst(g.traps.splice(i, 1)[0]);
  fx.pop(u, 'Spike Trap!', '#ffb040');
  hurt(u, roll([2, 6, 3]), 'Spike Trap');
  await wait(0.5);
  return true;
}
async function slide(t: Unit, dir: V, m: number) {
  if (t.heavy) m = Math.min(1.5, m);
  const l = Math.hypot(dir.x, dir.z) || 1;
  for (let left = m; left > 0 && t.hp; ) {
    const s = Math.min(left, 12 * (await fx.frame()));
    const next = { x: t.x + (dir.x / l) * s, z: t.z + (dir.z / l) * s };
    if (blocked(next.x, next.z, t)) { hurt(t, d(6), 'hits something'); break; }
    Object.assign(t, next); left -= s;
    if (await sprung(t)) break;
  }
}

// ---------- Abilities ----------
export const ready = (u: Unit, a: Ability): string => {
  if (!g[a.cost]) return a.cost === 'action' ? 'Action is used' : 'Bonus Action is used';
  if (u.cd[a.id]) return `Cooldown: ${u.cd[a.id]}`;
  if (a.id === 'snack' && !g.snacks) return 'No Snacks left';
  if (a.id === 'round' && !g.rounds) return 'No uses left';
  if (a.id === 'help' && !g.units.some((o) => o.side === 'hero' && !o.hp)) return 'No Hero is Downed';
  return '';
};
export const targets = (u: Unit, a: Ability) => g.units.filter((t) => a.id === 'help' ? t.side === 'hero' && !t.hp
  : t.hp > 0 && (a.aim === 'hero' ? t.side === 'hero' && !(a.id === 'stepin' && t === u) : t.side === 'dino'));
/** '' = this is possible */
export function check(u: Unit, a: Ability, t?: Unit, p?: V): string {
  const no = ready(u, a);
  if (no) return no;
  if (a.aim === 'self') return '';
  if (a.aim !== 'ground' && !p) return !t ? 'No target' : edge(u, t) > a.range + 0.01 ? `Too far (+${(edge(u, t) - a.range).toFixed(1)} m)` : '';
  if (!p) return 'No place';
  if (a.aim === 'bait' && !t) return 'No target';
  if (gap(u, p) > a.range + u.r + 0.01) return 'Too far';
  return blocked(p.x, p.z, a.id === 'hop' ? u : { ...u, r: 0.2, id: '' }) ? 'Not free' : '';
}
export async function use(u: Unit, a: Ability, t?: Unit, p?: V) {
  g.busy = true;
  g[a.cost] = false;
  if (a.cd) u.cd[a.id] = a.cd + 1;
  say(`${u.name}: ${a.name}`);
  if (t) face(u, t); else if (p) face(u, p);
  const from = { x: u.x, z: u.z };
  const away = () => ({ x: t!.x - from.x, z: t!.z - from.z });
  if (a.presses) await daring(u, a, t!);
  else if (a.id === 'dash') await fx.act(u, a, { to: [u] }, () => { g.moveLeft += u.move * (u.st.half ? 0.5 : 1); fx.pop(u, 'Dash!', '#80d0ff'); });
  else if (a.id === 'help') await fx.act(u, a, { to: [t!] }, (h) => { h.hp = Math.round(h.max / 4); fx.pop(h, 'Up!', '#80ff90'); fx.glad(h); });
  else if (a.id === 'snack') { g.snacks--; await fx.act(u, a, { to: [t!] }, (h) => heal(h, roll(a.dice!))); }
  else if (a.id === 'round') { g.rounds--; await fx.act(u, a, { to: alive('hero').filter((h) => edge(u, h) <= a.range) }, (h) => heal(h, roll(a.dice!))); }
  else if (a.id === 'taunt') await fx.act(u, a, { to: alive('dino').filter((e) => edge(u, e) <= a.range) }, (e) => { e.st.taunt = u; fx.pop(e, '!', '#ff6050'); });
  else if (a.id === 'multi') for (const e of alive('dino')) { if (edge(u, e) <= a.range) await strike(u, e, a.dice!, a.range, a.name); }
  else if (a.id === 'stepin') await fx.act(u, a, { to: [t!] }, (h) => { h.st.guard = u; fx.pop(h, 'protected', '#ffd070'); });
  else if (a.id === 'smoke') await fx.act(u, a, { to: [t!] }, (h) => { h.st.smoke = true; });
  else if (a.id === 'bait') await fx.act(u, a, { to: [t!], at: p }, (e) => { e.st.bait = p; fx.pop(e, 'Bait!', '#ffb040'); });
  else if (a.id === 'trap') await fx.act(u, a, { to: [], at: p }, () => { g.traps.push(p!); if (g.traps.length > 2) g.traps.shift(); });
  else if (a.id === 'hop') await fx.act(u, a, { to: [], at: p }, () => {});
  else if (a.id === 'shove') { const ok = Math.random() < 0.6; await fx.act(u, a, { to: [t!], ok }, (e) => { fx.pop(e, ok ? 'Shove!' : 'holds', ok ? '#80d0ff' : '#c0c0c0'); if (ok) return slide(e, away(), a.push!); }); }
  else await strike(u, t!, a.dice!, a.range, a.name, async () => {
    if (a.push) await slide(t!, away(), a.push);
    if (a.id === 'bola') { t!.st.root = true; fx.pop(t!, 'held', '#ffb040'); }
    if (a.id === 'haunt') t!.st.haunt = true;
  }, !!a.push);
  if (a.cost === 'action' && a.id !== 'dash') g.moveLeft = 0; // the user decided: first walk, then act
  await wait(0.25);
  g.busy = false;
  isOver();
}
async function daring(u: Unit, a: Ability, t: Unit) {
  const over = { x: 2 * t.x - u.x, z: 2 * t.z - u.z };
  let won = false;
  await fx.daring(u, a, t, {
    land: free(over, u) ? over : undefined,
    hit: async (i) => {
      won = i === a.presses;
      if (a.id === 'snare' && i === 2) return slide(t, { x: u.x - t.x, z: u.z - t.z }, edge(u, t) - 0.3);
      hurt(t, roll(a.dice!), a.name);
      if (a.id === 'ride' && i === 3 && t.hp) { t.st.stun = true; fx.pop(t, 'stunned', '#ffe070'); }
      if (a.id === 'eye') t.st.blind = true;
    },
    miss: async () => {
      if (a.id === 'ride') { hurt(u, d(6), 'thrown off'); u.st.half = true; }
      if (a.id === 'snare') await slide(u, { x: t.x - u.x, z: t.z - u.z }, edge(u, t) - 0.3);
      if (a.id === 'eye') t.st.focus = u;
      if (a.id === 'leap') u.st.half = true;
    },
  });
  if (won && a.id === 'leap' && t.hp) { face(t, u); face(u, t); }
}

// ---------- Turns ----------
const isOver = () => (g.over = !alive('dino').length ? 'The Party wins' : !alive('hero').length ? 'All Heroes are Downed' : '');
export async function endTurn() {
  g.busy = true;
  const game = g.game;
  for (;;) {
    const was = active();
    if (was) was.st.half = was.st.stun = was.st.root = false;
    if (isOver()) return;
    do g.turn = (g.turn + 1) % g.units.length; while (!active().hp);
    const u = active();
    for (const k in u.cd) u.cd[k] = Math.max(0, u.cd[k] - 1);
    u.react = true;
    Object.assign(g, { moveLeft: u.move * (u.st.half ? 0.5 : 1), action: true, bonus: true });
    if (u.id === 'orm') g.units.forEach((x) => (x.st.smoke = x.st.haunt = false));
    if (u.id === 'borr') g.units.forEach((x) => (x.st.taunt = undefined));
    fx.turn();
    if (u.side === 'hero') { await wait(0.25); g.busy = false; return; }
    await wait(0.45);
    await dinoTurn(u);
    if (game !== g.game) return;
  }
}
async function dinoTurn(u: Unit) {
  if (u.st.stun) { fx.pop(u, 'stunned', '#ffe070'); return wait(0.5); }
  let left = u.st.root ? 0 : u.move;
  if (u.st.bait && left) {
    const p = pathTo(field(u, left), u.st.bait, u);
    if (p) { left -= long(p); if (!(await walkPath(u, p, 6))) left = 0; else { u.st.bait = undefined; await fx.munch(u); } }
  }
  u.st.bait = undefined;
  const near = alive('hero').sort((a, b) => edge(u, a) - edge(u, b))[0];
  const t = [u.st.taunt, u.st.focus].find((x) => x?.hp) ?? near;
  u.st.focus = undefined;
  if (!t || !u.hp) return;
  const far = field(u, 60), spot = spotFor(far, u, t, u.reach);
  if (spot && left > 0 && gap(spot, u) > 0.01) {
    const path = pathTo(far, spot, u)!, cut = [path[0]];
    for (let i = 1, rest = left; i < path.length && rest > 0; i++) {
      const s = gap(path[i - 1], path[i]), k = Math.min(1, rest / s);
      cut.push({ x: path[i - 1].x + (path[i].x - path[i - 1].x) * k, z: path[i - 1].z + (path[i].z - path[i - 1].z) * k }); rest -= s;
    }
    const there = gap(cut[cut.length - 1], spot) < 0.01;
    if (!(await (there ? approach(u, cut, t, 6) : walkPath(u, cut, 6)))) return;
  }
  if (u.hp && edge(u, t) <= u.reach + 0.05) await strike(u, t, u.dice, u.reach, u.name);
  await wait(0.3);
}
export function startGame(first: string) {
  g.game++;
  const all = ALL(), i = Math.max(0, all.findIndex((u) => u.id === first));
  Object.assign(g, { units: [...all.slice(i), ...all.slice(0, i)], turn: -1, snacks: 4, rounds: 2, traps: [], over: '', log: [], busy: true });
  void endTurn();
}
