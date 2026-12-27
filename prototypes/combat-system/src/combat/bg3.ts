// PROTOTYPE - throwaway. Variant D rules: Baldur's Gate 3 style turn-based combat plus quick-time
// actions (JK-6). No three.js imports. The renderer reads Bg3State, drains `events` and `fx`.
//
// - Initiative: d20 + Role bonus at the start of each wave. Turn order is fixed for the wave.
// - Turn: a movement budget (free movement, not a grid), one Action, one Bonus Action, one reaction
//   per round (opportunity attacks). Movement can be split around the Action.
// - Attacks roll d20 + hit bonus against the armor class (AC). Natural 1 misses, natural 20 crits.
// - Flank (+2) and behind (+4) to-hit bonus, from the facing of the target.
// - Daring Moves: one per Role, an Action next to a Dino, resolved by a QTE (qte.ts). Cooldown 3 turns.
// - Dodge: a Dino attack that hits a player Hero gives the owner a "Dodge!" prompt. Success halves the damage.
// - Shared turns: Heroes of different players that are next to each other in the turn order act at the
//   same time. During any QTE the whole fight waits (it is short). No other pause.
// - No Break, Boost or Rush. Weaknesses only add damage.
// Distances are in world units. 1 unit = 2 m (M_PER_U). The HUD shows meters.

import {
  HERO_IDS,
  DINOS,
  WEAK_MULT,
  makeHero,
  spawnWave,
  say,
  aliveDinos,
  aliveHeroes,
  type Unit,
  type Sink,
  type DamageType,
  type HeroId,
  type DinoKind,
  type PlayerIndex,
} from './core';
import { ARENA } from './realtime';
import { makeQte, stepQte, QTE_TUNE, type Qte, type QteKind } from './qte';
import type { PlayerInput } from '../input';

export const M_PER_U = 2;
export const REACH = 0.75; // melee reach between body edges: 1.5 m
const WALK = 3.4; // walk animation speed, units per second
const CURSOR_SPEED = 5.5; // ground cursor speed on keys and stick, units per second
export const D_TUNE = {
  aiThink: 0.45, // seconds an AI unit waits before each decision, so a turn is watchable
  daringCd: 3, // turns between two Daring Moves of one Hero
  aiDodge: 0.75, // AI Heroes take this share of the damage of a hit (average of a dodge QTE)
  dinoDmg: 1.5, // multiplier on all Dino damage (tuned with the headless runs, see README)
};

type Dice = [number, number, number]; // count, sides, plus
export const avgDice = (d: Dice) => (d[0] * (d[1] + 1)) / 2 + d[2];
const diceText = (d: Dice) => `${d[0]}d${d[1]}${d[2] ? `+${d[2]}` : ''}`;
function rollDice(d: Dice, crit = false): number {
  let sum = d[2];
  for (let i = 0; i < d[0] * (crit ? 2 : 1); i++) sum += 1 + Math.floor(Math.random() * d[1]);
  return sum;
}
const d20 = () => 1 + Math.floor(Math.random() * 20);

// ---------- Actions ----------

export type ActKey = 'move' | 'attack' | 'ab1' | 'ab2' | 'daring' | 'dash' | 'shove' | 'snack' | 'end';
export const ACT_BAR: ActKey[] = ['move', 'attack', 'ab1', 'ab2', 'daring', 'dash', 'shove', 'snack', 'end'];
type ActKind = 'hit' | 'multi' | 'heal' | 'taunt' | 'bola' | 'dash' | 'shove' | 'snack' | 'daring' | 'move' | 'end';

export interface ActDef {
  key: ActKey;
  name: string;
  cost: 'action' | 'bonus' | 'free';
  target: 'dino' | 'self' | 'point';
  range: number; // units, edge to edge
  dice?: Dice;
  type?: DamageType;
  cd: number; // turns
  kind: ActKind;
  shot?: 'arrow' | 'spirit' | 'trap' | 'bola';
  qte?: QteKind;
  text: string;
}

const MOVE: ActDef = { key: 'move', name: 'Move', cost: 'free', target: 'point', range: 0, cd: 0, kind: 'move', text: 'walk to the cursor' };
const END: ActDef = { key: 'end', name: 'End turn', cost: 'free', target: 'self', range: 0, cd: 0, kind: 'end', text: 'end this turn' };
const DASH: ActDef = { key: 'dash', name: 'Dash', cost: 'action', target: 'self', range: 0, cd: 0, kind: 'dash', text: 'Action: + full movement' };
const SHOVE: ActDef = { key: 'shove', name: 'Shove', cost: 'bonus', target: 'dino', range: REACH, cd: 0, kind: 'shove', text: 'Bonus: push 4 m' };
const SNACK: ActDef = { key: 'snack', name: 'Snack', cost: 'bonus', target: 'self', range: 0, dice: [2, 4, 4], cd: 0, kind: 'snack', text: 'Bonus: heal self 2d4+4' };

interface HeroStats {
  hp: number;
  ac: number;
  init: number; // initiative bonus
  move: number; // units per turn
  shove: number; // shove bonus
  acts: Record<'attack' | 'ab1' | 'ab2' | 'daring', ActDef>;
}

export const HIT_BONUS = 5; // all Heroes

export const HERO_D: Record<HeroId, HeroStats> = {
  archer: {
    hp: 38,
    ac: 13,
    init: 3,
    move: 4.5,
    shove: 3,
    acts: {
      attack: { key: 'attack', name: 'Arrow', cost: 'action', target: 'dino', range: 9, dice: [1, 8, 3], type: 'pierce', cd: 0, kind: 'hit', shot: 'arrow', text: 'ranged 18 m' },
      ab1: { key: 'ab1', name: 'Pierce Shot', cost: 'action', target: 'dino', range: 9, dice: [2, 8, 3], type: 'pierce', cd: 2, kind: 'hit', shot: 'arrow', text: 'ranged 18 m, big hit' },
      ab2: { key: 'ab2', name: 'Multi-shot', cost: 'action', target: 'dino', range: 9, dice: [1, 6, 2], type: 'pierce', cd: 3, kind: 'multi', shot: 'arrow', text: 'one roll per Dino in range' },
      daring: { key: 'daring', name: 'Eye Shot', cost: 'action', target: 'dino', range: 3, dice: [3, 8, 3], type: 'pierce', cd: 3, kind: 'daring', qte: 'eye', shot: 'arrow', text: 'QTE, within 6 m: big hit, Dino -5 to hit' },
    },
  },
  tank: {
    hp: 62,
    ac: 16,
    init: 0,
    move: 3.75,
    shove: 6,
    acts: {
      attack: { key: 'attack', name: 'Club', cost: 'action', target: 'dino', range: REACH, dice: [1, 10, 3], type: 'blunt', cd: 0, kind: 'hit', text: 'melee' },
      ab1: { key: 'ab1', name: 'Heavy Blow', cost: 'action', target: 'dino', range: REACH, dice: [2, 10, 3], type: 'blunt', cd: 2, kind: 'hit', text: 'melee, big hit' },
      ab2: { key: 'ab2', name: 'Taunt', cost: 'action', target: 'self', range: 6, cd: 3, kind: 'taunt', text: 'Dinos in 12 m attack the Tank, half damage' },
      daring: { key: 'daring', name: 'Dino Ride', cost: 'action', target: 'dino', range: REACH, dice: [1, 8, 2], type: 'blunt', cd: 3, kind: 'daring', qte: 'ride', text: 'QTE x3, melee: hits, last one stuns' },
    },
  },
  trapper: {
    hp: 44,
    ac: 14,
    init: 2,
    move: 4.5,
    shove: 3,
    acts: {
      attack: { key: 'attack', name: 'Hammer', cost: 'action', target: 'dino', range: REACH, dice: [1, 6, 3], type: 'blunt', cd: 0, kind: 'hit', text: 'melee' },
      ab1: { key: 'ab1', name: 'Spike Trap', cost: 'action', target: 'dino', range: 6, dice: [2, 6, 3], type: 'trap', cd: 2, kind: 'hit', shot: 'trap', text: 'ranged 12 m' },
      ab2: { key: 'ab2', name: 'Bola', cost: 'action', target: 'dino', range: 6, dice: [1, 4, 2], type: 'blunt', cd: 3, kind: 'bola', shot: 'bola', text: 'ranged 12 m, on hit: no move next turn' },
      daring: { key: 'daring', name: 'Tail Snare', cost: 'action', target: 'dino', range: 2.25, dice: [1, 6, 2], type: 'trap', cd: 3, kind: 'daring', qte: 'snare', text: 'QTE x2, within 4.5 m: pull, no move' },
    },
  },
  shaman: {
    hp: 34,
    ac: 12,
    init: 1,
    move: 4.5,
    shove: 3,
    acts: {
      attack: { key: 'attack', name: 'Spark', cost: 'action', target: 'dino', range: 7, dice: [1, 6, 2], type: 'spirit', cd: 0, kind: 'hit', shot: 'spirit', text: 'ranged 14 m' },
      ab1: { key: 'ab1', name: 'Spirit Bolt', cost: 'action', target: 'dino', range: 8, dice: [2, 8, 2], type: 'spirit', cd: 2, kind: 'hit', shot: 'spirit', text: 'ranged 16 m, big hit' },
      ab2: { key: 'ab2', name: 'Heal', cost: 'action', target: 'self', range: 5, dice: [2, 6, 3], cd: 3, kind: 'heal', text: 'Heroes in 10 m: 2d6+3' },
      daring: { key: 'daring', name: 'Spirit Leap', cost: 'action', target: 'dino', range: REACH, dice: [2, 6, 3], type: 'spirit', cd: 3, kind: 'daring', qte: 'leap', text: 'QTE, melee: hit from behind, heal near' },
    },
  },
};

export function actOf(h: Unit, key: ActKey): ActDef {
  if (key === 'move') return MOVE;
  if (key === 'end') return END;
  if (key === 'dash') return DASH;
  if (key === 'shove') return SHOVE;
  if (key === 'snack') return SNACK;
  return HERO_D[h.def as HeroId].acts[key];
}

interface DinoStats {
  hp: number;
  ac: number;
  hit: number;
  init: number;
  move: number;
  resist: number; // shove resist
  bite: { name: string; dice: Dice };
  sweep?: { name: string; dice: Dice; radius: number; cd: number };
}
export const DINO_D: Record<DinoKind, DinoStats> = {
  raptor: { hp: 34, ac: 13, hit: 5, init: 3, move: 6, resist: 0, bite: { name: 'Bite', dice: [1, 10, 3] } },
  pachy: { hp: 50, ac: 15, hit: 5, init: 0, move: 4.5, resist: 2, bite: { name: 'Headbutt', dice: [2, 6, 3] } },
  rex: {
    hp: 200,
    ac: 14,
    hit: 7,
    init: 1,
    move: 4,
    resist: 8,
    bite: { name: 'Chomp', dice: [2, 10, 5] },
    sweep: { name: 'Tail Sweep', dice: [2, 6, 3], radius: 1.6, cd: 2 },
  },
};

// ---------- State ----------

interface Ext {
  init: number;
  initRoll: number;
  ac: number;
  hit: number;
  base: number; // movement budget per turn
  move: number; // movement left this turn
  action: boolean; // still has its Action
  bonus: boolean; // still has its Bonus Action
  reaction: boolean;
  cd: Partial<Record<ActKey, number>>;
  prone: boolean; // next turn: half movement
  stun: boolean; // next turn: lost
  rooted: boolean; // next turn: no movement
  blind: boolean; // next attack: -5 to hit
  taunted: string | null; // Dino: must attack this Tank
  face: number; // facing angle (radians, atan2(z, x))
  ended: boolean;
  think: number;
  aiMoved: boolean;
  dashed: boolean;
  sweepCd: number;
}

interface Step {
  dur: number;
  t?: number;
  begin?: () => void;
  tick?: (k: number) => void | 'split';
  end?: () => void;
}

export interface DShot {
  x: number;
  z: number;
  kind: string;
}

export type DFx =
  | { t: 'roll'; at: string; text: string; hit: boolean; crit: boolean }
  | { t: 'qte'; at: string; ok: boolean; text: string; big: boolean }
  | { t: 'initiative'; text: string };

export interface DUi {
  sel: ActKey;
  cx: number;
  cz: number;
  hero: string | null; // Hero the cursor belongs to
  mouse: boolean; // the cursor follows the mouse (P1 only)
  msg: string;
  msgT: number;
}

export interface Bg3State extends Sink {
  variant: 'D';
  units: Unit[];
  wave: number;
  phase: 'intro' | 'fight' | 'won' | 'lost';
  introT: number;
  time: number;
  ai: boolean; // &ai=1: each player leads one Hero; AI plays the others
  coop: boolean;
  x: Record<string, Ext>;
  order: string[];
  round: number;
  cursor: number; // index in `order` of the current block start
  blockLen: number;
  active: string[]; // units that act now (a shared block of Heroes, or one unit)
  q: Record<string, Step[]>;
  qte: Qte | null;
  qteHook: { prompt?: (ok: boolean, i: number) => void; done: (q: Qte) => void } | null;
  qteSeen: number;
  ui: [DUi, DUi];
  shots: DShot[];
  zones: { x: number; z: number; r: number; k: number }[];
  lift: Record<string, number>; // height offset for jumps (renderer)
  fx: DFx[];
  snacks: number;
  sim: { qteRate: number | null; playerAi: boolean; idle: boolean }; // headless runs
  stats: { qtes: number; prompts: number; qteOk: number; daring: number; aoo: number; dodges: number; rounds: number; turns: number };
}

const unit = (s: Bg3State, id: string | null | undefined) => (id ? s.units.find((u) => u.id === id) : undefined);
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
export const radiusOf = (u: Unit) => (u.side === 'hero' ? 0.4 : DINOS[u.def as DinoKind].size);
export const edgeDist = (a: Unit, b: Unit) => dist(a, b) - radiusOf(a) - radiusOf(b);
const clampX = (x: number) => Math.min(ARENA.maxX, Math.max(ARENA.minX, x));
const clampZ = (z: number) => Math.min(ARENA.maxZ, Math.max(ARENA.minZ, z));
const busy = (s: Bg3State, id: string) => (s.q[id]?.length ?? 0) > 0;
const anyBusy = (s: Bg3State) => !!s.qte || Object.values(s.q).some((l) => l.length > 0);
const canAoO = (u: Unit) => u.side === 'dino' || u.def === 'tank' || u.def === 'trapper';
const fmtM = (u: number) => `${(u * M_PER_U).toFixed(1)} m`;
export const meters = fmtM;
const blankUi = (): DUi => ({ sel: 'move', cx: 0, cz: 0, hero: null, mouse: false, msg: '', msgT: 0 });

function makeExt(u: Unit): Ext {
  const hero = u.side === 'hero';
  const hs = hero ? HERO_D[u.def as HeroId] : null;
  const ds = hero ? null : DINO_D[u.def as DinoKind];
  return {
    init: 0,
    initRoll: 0,
    ac: hs ? hs.ac : ds!.ac,
    hit: hs ? HIT_BONUS : ds!.hit,
    base: hs ? hs.move : ds!.move,
    move: 0,
    action: false,
    bonus: false,
    reaction: true,
    cd: {},
    prone: false,
    stun: false,
    rooted: false,
    blind: false,
    taunted: null,
    face: hero ? 0 : Math.PI,
    ended: false,
    think: 0,
    aiMoved: false,
    dashed: false,
    sweepCd: 0,
  };
}

export function createBg3(coop: boolean, ai: boolean): Bg3State {
  const start: Record<HeroId, [number, number]> = { archer: [-5, -2], tank: [-3.5, -0.5], trapper: [-4.5, 1], shaman: [-5.5, 2.5] };
  const s: Bg3State = {
    variant: 'D',
    units: HERO_IDS.map((id) => makeHero(id, ...start[id])),
    wave: 0,
    phase: 'intro',
    introT: 1.2,
    time: 0,
    ai,
    coop: false,
    x: {},
    order: [],
    round: 0,
    cursor: 0,
    blockLen: 0,
    active: [],
    q: {},
    qte: null,
    qteHook: null,
    qteSeen: 0,
    ui: [blankUi(), blankUi()],
    shots: [],
    zones: [],
    lift: {},
    fx: [],
    snacks: 4,
    sim: { qteRate: null, playerAi: false, idle: false },
    stats: { qtes: 0, prompts: 0, qteOk: 0, daring: 0, aoo: 0, dodges: 0, rounds: 0, turns: 0 },
    events: [],
    log: [],
  };
  for (const u of s.units) {
    const hs = HERO_D[u.def as HeroId];
    u.hp = u.maxHp = hs.hp;
    u.boost = 0;
    s.x[u.id] = makeExt(u);
  }
  setCoopD(s, coop);
  spawn(s, 0);
  s.events.push({ t: 'wave', wave: 0, text: 'Wave 1: three Dinos\nRoll initiative!' });
  say(s, 'Baldur\'s Gate 3 mode. Each turn: move, one Action, one Bonus Action.');
  return s;
}

function spawn(s: Bg3State, wave: number) {
  for (const d of spawnWave(wave, 2.2)) {
    const ds = DINO_D[d.def as DinoKind];
    d.hp = d.maxHp = ds.hp;
    d.shields = d.maxShields = 0;
    s.x[d.id] = makeExt(d);
    s.units.push(d);
  }
}

// Owners. Default (BG3): the players control all Heroes. Solo: P1 has all four. Co-op: P1 has the
// Archer and Tank, P2 the Trapper and Shaman. &ai=1: P1 leads the Tank, P2 leads the first free Hero.
export function setCoopD(s: Bg3State, coop: boolean) {
  s.coop = coop;
  for (const u of s.units) {
    if (u.side !== 'hero') continue;
    if (!s.ai) u.owner = coop && (u.def === 'trapper' || u.def === 'shaman') ? 1 : 0;
    else u.owner = u.def === 'tank' ? 0 : null;
  }
  if (s.ai && coop) {
    const free = s.units.find((u) => u.side === 'hero' && u.owner === null && u.alive);
    if (free) free.owner = 1;
  }
}

// ---------- Initiative and turns ----------

function rollInitiative(s: Bg3State) {
  const all = s.units.filter((u) => u.alive);
  for (const u of all) {
    const e = s.x[u.id];
    e.initRoll = d20();
    e.init = e.initRoll + (u.side === 'hero' ? HERO_D[u.def as HeroId].init : DINO_D[u.def as DinoKind].init);
  }
  // Ties: Heroes first, then random.
  s.order = all
    .map((u) => ({ id: u.id, k: s.x[u.id].init + (u.side === 'hero' ? 0.5 : 0) + Math.random() * 0.1 }))
    .sort((a, b) => b.k - a.k)
    .map((o) => o.id);
  s.cursor = 0;
  s.blockLen = 0;
  s.round = 1;
  const text = s.order.map((id) => `${unit(s, id)!.name} ${s.x[id].init}`).join(' · ');
  s.fx.push({ t: 'initiative', text });
  say(s, `Initiative: ${text}`);
}

// The block of units that act now. Heroes of different players next to each other share the turn.
export function blockAt(s: Bg3State, start: number): string[] {
  const first = unit(s, s.order[start]);
  if (!first) return [];
  const out = [first.id];
  if (first.side !== 'hero' || first.owner === null) return out;
  const owners = new Set([first.owner]);
  for (let i = start + 1; i < s.order.length; i++) {
    const u = unit(s, s.order[i]);
    if (!u || !u.alive || u.side !== 'hero' || u.owner === null || owners.has(u.owner)) break;
    owners.add(u.owner);
    out.push(u.id);
  }
  return out;
}

function nextBlock(s: Bg3State) {
  let i = s.cursor + s.blockLen;
  for (let n = 0; n <= s.order.length; n++) {
    if (i >= s.order.length) {
      i = 0;
      s.round++;
      s.stats.rounds++;
    }
    if (unit(s, s.order[i])?.alive) break;
    i++;
  }
  s.cursor = i;
  const block = blockAt(s, i);
  s.blockLen = block.length;
  s.active = block;
  for (const id of block) beginTurn(s, unit(s, id)!);
}

function beginTurn(s: Bg3State, u: Unit) {
  const e = s.x[u.id];
  s.stats.turns++;
  e.ended = false;
  e.action = true;
  e.bonus = true;
  e.reaction = true;
  e.aiMoved = false;
  e.dashed = false;
  e.think = D_TUNE.aiThink;
  e.move = e.rooted ? 0 : e.prone ? e.base / 2 : e.base;
  if (e.prone) say(s, `${u.name} stands up (half movement).`);
  if (e.rooted) say(s, `${u.name} is held: no movement this turn.`);
  e.prone = false;
  e.rooted = false;
  for (const k of Object.keys(e.cd) as ActKey[]) e.cd[k] = Math.max(0, (e.cd[k] ?? 0) - 1);
  e.sweepCd = Math.max(0, e.sweepCd - 1);
  if (u.side === 'hero' && u.taunt > 0) {
    u.taunt = 0;
    for (const d of aliveDinos(s.units)) if (s.x[d.id].taunted === u.id) s.x[d.id].taunted = null;
  }
  if (e.stun) {
    e.stun = false;
    e.ended = true;
    e.action = e.bonus = false;
    e.move = 0;
    s.events.push({ t: 'cast', actor: u.id, text: 'STUNNED: turn lost' });
    say(s, `${u.name} is stunned and loses its turn.`);
    s.q[u.id] = [{ dur: 0.9 }];
    return;
  }
  if (u.side === 'hero' && u.owner !== null) {
    const ui = s.ui[u.owner];
    ui.sel = 'move';
    ui.hero = u.id;
    if (!ui.mouse) {
      ui.cx = u.x;
      ui.cz = u.z;
    }
  }
}

export function endTurn(s: Bg3State, u: Unit) {
  const e = s.x[u.id];
  if (e.ended) return;
  e.ended = true;
}

// The Hero of player p that acts now (null if none).
export function activeHeroOf(s: Bg3State, p: PlayerIndex): Unit | undefined {
  return s.active.map((id) => unit(s, id)!).find((u) => u && u.alive && u.side === 'hero' && u.owner === p && !s.x[u.id].ended);
}

// ---------- Paths ----------

export interface Path {
  pts: { x: number; z: number }[];
  cost: number;
}
const pathLen = (pts: { x: number; z: number }[]) => pts.slice(1).reduce((a, p, i) => a + dist(p, pts[i]), 0);

// Free movement: a straight line, with one detour point around the first unit in the way.
export function planPath(s: Bg3State, u: Unit, tx: number, tz: number): Path {
  let to = { x: clampX(tx), z: clampZ(tz) };
  const others = s.units.filter((o) => o.alive && o !== u);
  for (const o of others) {
    const min = radiusOf(o) + radiusOf(u) + 0.02;
    const r = dist(o, to);
    if (r < min) {
      const nx = r > 1e-3 ? (to.x - o.x) / r : u.x < o.x ? -1 : 1;
      const nz = r > 1e-3 ? (to.z - o.z) / r : 0;
      to = { x: clampX(o.x + nx * min), z: clampZ(o.z + nz * min) };
    }
  }
  const from = { x: u.x, z: u.z };
  const pts = [from, to];
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const L = Math.hypot(dx, dz);
  if (L > 1e-3) {
    let best: { t: number; o: Unit } | null = null;
    for (const o of others) {
      const t = Math.max(0, Math.min(1, ((o.x - from.x) * dx + (o.z - from.z) * dz) / (L * L)));
      if (t <= 0.02 || t >= 0.98) continue;
      const c = { x: from.x + dx * t, z: from.z + dz * t };
      if (dist(c, o) < radiusOf(o) + radiusOf(u) && (!best || t < best.t)) best = { t, o };
    }
    if (best) {
      const o = best.o;
      const c = { x: from.x + dx * best.t, z: from.z + dz * best.t };
      let nx = c.x - o.x;
      let nz = c.z - o.z;
      let r = Math.hypot(nx, nz);
      if (r < 1e-3) {
        nx = -dz;
        nz = dx;
        r = L;
      }
      const k = (radiusOf(o) + radiusOf(u) + 0.2) / r;
      pts.splice(1, 0, { x: clampX(o.x + nx * k), z: clampZ(o.z + nz * k) });
    }
  }
  return { pts, cost: pathLen(pts) };
}

export function truncatePath(p: Path, max: number): Path {
  if (p.cost <= max) return p;
  const pts = [p.pts[0]];
  let left = max;
  for (let i = 1; i < p.pts.length; i++) {
    const a = p.pts[i - 1];
    const b = p.pts[i];
    const l = dist(a, b);
    if (l >= left) {
      const k = l > 0 ? left / l : 0;
      pts.push({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
      break;
    }
    pts.push(b);
    left -= l;
  }
  return { pts, cost: Math.min(max, p.cost) };
}

function pointAt(pts: { x: number; z: number }[], d: number) {
  for (let i = 1; i < pts.length; i++) {
    const l = dist(pts[i - 1], pts[i]);
    if (d <= l || i === pts.length - 1) {
      const k = l > 0 ? Math.min(1, d / l) : 1;
      return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, z: pts[i - 1].z + (pts[i].z - pts[i - 1].z) * k };
    }
    d -= l;
  }
  return pts[pts.length - 1];
}

// Path to get within `range` (edge to edge) of the target. null path = already in range.
export function approach(s: Bg3State, u: Unit, t: Unit, range: number): { path: Path | null; ok: boolean } {
  if (edgeDist(u, t) <= range + 1e-3) return { path: null, ok: true };
  const want = radiusOf(u) + radiusOf(t) + range - 0.05;
  const r = dist(u, t);
  const p = planPath(s, u, t.x + ((u.x - t.x) / r) * want, t.z + ((u.z - t.z) / r) * want);
  const end = p.pts[p.pts.length - 1];
  const inRange = dist(end, t) - radiusOf(u) - radiusOf(t) <= range + 0.05;
  return { path: p, ok: inRange && p.cost <= s.x[u.id].move + 1e-3 };
}

// Enemies that would get an opportunity attack on this path.
export function aooThreats(s: Bg3State, u: Unit, pts: { x: number; z: number }[]): Unit[] {
  const out: Unit[] = [];
  const L = pathLen(pts);
  const foes = s.units.filter((o) => o.alive && o.side !== u.side && canAoO(o) && s.x[o.id].reaction && !s.x[o.id].stun);
  for (const o of foes) {
    const reach = radiusOf(o) + radiusOf(u) + REACH;
    let was = dist(pts[0], o) <= reach;
    for (let d = 0.1; d <= L + 0.05; d += 0.1) {
      const now = dist(pointAt(pts, Math.min(d, L)), o) <= reach;
      if (was && !now) {
        out.push(o);
        break;
      }
      was = now;
    }
  }
  return out;
}

// ---------- Hit chance and rolls ----------

export interface HitInfo {
  p: number;
  need: number; // d20 roll needed
  bonus: number;
  ac: number;
  mods: string[];
}

// Flank: the attacker is to the side (+2) or behind (+4) of the target's facing.
function angleMod(s: Bg3State, a: Unit, t: Unit): { b: number; text: string } {
  const toA = Math.atan2(a.z - t.z, a.x - t.x);
  let d = Math.abs(toA - s.x[t.id].face) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  if (d > (Math.PI * 2) / 3) return { b: 4, text: 'behind +4' };
  if (d > Math.PI / 3) return { b: 2, text: 'flank +2' };
  return { b: 0, text: '' };
}

export function hitChance(s: Bg3State, a: Unit, t: Unit, from?: { x: number; z: number }): HitInfo {
  const ea = s.x[a.id];
  const et = s.x[t.id];
  const mods: string[] = [];
  let bonus = ea.hit;
  const pos = from ? { ...a, x: from.x, z: from.z } : a;
  const m = angleMod(s, pos as Unit, t);
  if (m.b) {
    bonus += m.b;
    mods.push(m.text);
  }
  if (ea.blind) {
    bonus -= 5;
    mods.push('eye hurt -5');
  }
  const need = Math.max(2, Math.min(20, et.ac - bonus));
  return { p: (21 - need) / 20, need, bonus, ac: et.ac, mods };
}

export function shoveChance(s: Bg3State, h: Unit, t: Unit) {
  const bonus = HERO_D[h.def as HeroId].shove;
  const dc = 10 + DINO_D[t.def as DinoKind].resist;
  const need = Math.max(2, Math.min(20, dc - bonus));
  return { p: (21 - need) / 20, need, bonus, dc };
}

function rollAttack(s: Bg3State, a: Unit, t: Unit, label: string): { hit: boolean; crit: boolean } {
  const h = hitChance(s, a, t);
  if (s.x[a.id].blind) s.x[a.id].blind = false; // the malus is for one attack
  const r = d20();
  const crit = r === 20;
  const hit = crit || (r !== 1 && r + h.bonus >= h.ac);
  const text = `${label}: d20 ${r} ${h.bonus >= 0 ? '+' : '-'} ${Math.abs(h.bonus)} = ${r + h.bonus} vs AC ${h.ac}${h.mods.length ? ` (${h.mods.join(', ')})` : ''} · ${crit ? 'CRIT!' : hit ? 'HIT' : r === 1 ? 'nat 1, MISS' : 'MISS'}`;
  s.fx.push({ t: 'roll', at: t.id, text: `${r}${h.bonus >= 0 ? '+' : ''}${h.bonus} vs ${h.ac} ${crit ? 'CRIT' : hit ? 'HIT' : 'MISS'}`, hit, crit });
  say(s, text);
  if (!hit) s.events.push({ t: 'cast', actor: t.id, text: 'miss' });
  return { hit, crit };
}

// ---------- Damage ----------

function kill(s: Bg3State, u: Unit) {
  u.alive = false;
  u.taunt = 0;
  s.q[u.id] = [];
  s.events.push({ t: 'ko', target: u.id });
  say(s, `${u.name} is down.`);
}

function damageDino(s: Bg3State, d: Unit, amount: number, type: DamageType | undefined, strong = false) {
  if (!d.alive) return;
  const weak = !!type && d.weak.includes(type);
  if (type && !d.revealed.includes(type)) d.revealed.push(type);
  amount = Math.max(1, Math.round(amount * (weak ? WEAK_MULT : 1)));
  d.hp = Math.max(0, d.hp - amount);
  s.events.push({ t: 'damage', target: d.id, amount, weak, timed: false, strong: strong || weak || amount >= 15 });
  if (d.hp <= 0) kill(s, d);
}

function damageHero(s: Bg3State, h: Unit, amount: number, dodged: boolean | null) {
  if (!h.alive) return;
  let k = 1;
  if (dodged === true) k = 0.5;
  if (dodged === null && h.owner === null) k = D_TUNE.aiDodge;
  if (h.def === 'tank' && h.taunt > 0) k *= 0.5;
  amount = Math.max(1, Math.round(amount * k));
  h.hp = Math.max(0, h.hp - amount);
  s.events.push({ t: 'damage', target: h.id, amount, weak: false, timed: false, strong: amount >= 12, blocked: dodged === true });
  if (h.hp <= 0) kill(s, h);
}

function heal(s: Bg3State, h: Unit, amount: number) {
  if (!h.alive) return;
  const a = Math.min(h.maxHp - h.hp, Math.round(amount));
  h.hp += a;
  s.events.push({ t: 'heal', target: h.id, amount: a });
}

function face(s: Bg3State, u: Unit, t: { x: number; z: number }) {
  const dx = t.x - u.x;
  const dz = t.z - u.z;
  if (Math.hypot(dx, dz) < 1e-3) return;
  s.x[u.id].face = Math.atan2(dz, dx);
  if (Math.abs(dx) > 0.05) u.facing = dx > 0 ? 1 : -1;
}

// ---------- QTE start ----------

function startQte(s: Bg3State, q: Qte, hook: NonNullable<Bg3State['qteHook']>) {
  s.qte = q;
  s.qteHook = hook;
  s.qteSeen = 0;
  s.stats.qtes++;
}

// ---------- Steps: walk, attack ----------

function walkStep(s: Bg3State, u: Unit, pts: { x: number; z: number }[]): Step {
  const L = pathLen(pts);
  let last = { x: u.x, z: u.z };
  const step: Step = {
    dur: Math.max(0.05, L / WALK),
    tick: (k) => {
      const p = pointAt(pts, k * L);
      face(s, u, p);
      u.x = p.x;
      u.z = p.z;
      // Leaving the melee reach of an enemy with a reaction: opportunity attack.
      for (const o of s.units) {
        if (!o.alive || o.side === u.side || !canAoO(o)) continue;
        const eo = s.x[o.id];
        if (!eo.reaction || eo.stun) continue;
        const reach = radiusOf(o) + radiusOf(u) + REACH;
        if (dist(last, o) <= reach && dist(p, o) > reach) {
          eo.reaction = false;
          s.stats.aoo++;
          s.events.push({ t: 'cast', actor: o.id, text: 'Opportunity attack!' });
          say(s, `${o.name}: opportunity attack on ${u.name}.`);
          const rest = { pts: [p, ...pts.slice(1).filter((_, i) => pathLen(pts.slice(0, i + 2)) > k * L)], cost: 0 };
          const list = s.q[u.id];
          list.shift();
          const more = rest.pts.length > 1 && pathLen(rest.pts) > 0.05 ? [walkStep(s, u, rest.pts)] : [];
          list.unshift(...meleeSteps(s, o, u, null, true), ...more);
          return 'split';
        }
      }
      last = p;
    },
  };
  return step;
}

function basicOf(u: Unit): { name: string; dice: Dice; type?: DamageType } {
  if (u.side === 'dino') return DINO_D[u.def as DinoKind].bite;
  const a = HERO_D[u.def as HeroId].acts.attack;
  return { name: a.name, dice: a.dice!, type: a.type };
}

// One attack roll with windup, lunge or shot, and impact. `act` null = basic attack (AoO and Dinos).
function meleeSteps(s: Bg3State, a: Unit, t: Unit, act: ActDef | null, aoo = false, onHit?: () => void): Step[] {
  const b = basicOf(a);
  const name = act?.name ?? b.name;
  const dice = act?.dice ?? b.dice;
  const type = act?.type ?? b.type;
  const shot = act?.shot;
  let res = { hit: false, crit: false };
  let dodged: boolean | null = null;
  const windup = a.side === 'dino' ? 0.45 : 0.25;
  return [
    {
      dur: windup,
      begin: () => {
        face(s, a, t);
        if (a.side === 'dino') a.status = `${name}!`;
        if (!aoo) s.events.push({ t: 'cast', actor: a.id, text: name });
      },
    },
    {
      dur: 0,
      begin: () => {
        if (!a.alive || !t.alive) return;
        res = rollAttack(s, a, t, `${a.name} ${name}${aoo ? ' (opportunity)' : ''}`);
        // Defensive QTE: a hit on a player Hero gives the owner a dodge prompt.
        if (res.hit && t.side === 'hero' && t.owner !== null) {
          startQte(s, makeQte('dodge', t.owner, t.id, a.id), {
            done: (q) => {
              dodged = q.results[0] === true;
              if (dodged) s.stats.dodges++;
              s.fx.push({ t: 'qte', at: t.id, ok: dodged, text: dodged ? 'Dodged! half damage' : 'No dodge', big: dodged });
            },
          });
        }
      },
    },
    {
      dur: 0.22,
      tick: (k) => {
        if (shot) {
          s.shots = [{ x: a.x + (t.x - a.x) * k, z: a.z + (t.z - a.z) * k, kind: shot }];
        } else {
          const l = Math.sin(k * Math.PI) * 0.45;
          const r = Math.max(1e-3, dist(a, t));
          a.ox = ((t.x - a.x) / r) * l;
          a.oz = ((t.z - a.z) / r) * l;
        }
      },
      end: () => {
        s.shots = [];
        a.ox = a.oz = 0;
        if (!res.hit || !t.alive) return;
        const amount = rollDice(dice, res.crit);
        if (t.side === 'dino') damageDino(s, t, amount, type, res.crit);
        else damageHero(s, t, amount * (a.side === 'dino' ? D_TUNE.dinoDmg : 1), dodged);
        onHit?.();
      },
    },
    {
      dur: 0.2,
      end: () => {
        if (a.side === 'dino') a.status = '';
      },
    },
  ];
}

// ---------- Commands (player UI and AI use the same ones) ----------

export interface Check {
  ok: boolean;
  why: string;
  path: Path | null; // walk first (auto-approach)
}

export function cooldownOf(s: Bg3State, h: Unit, key: ActKey) {
  return s.x[h.id].cd[key] ?? 0;
}

export function check(s: Bg3State, h: Unit, key: ActKey, t?: Unit): Check {
  const e = s.x[h.id];
  const act = actOf(h, key);
  const no = (why: string): Check => ({ ok: false, why, path: null });
  if (!h.alive || e.ended) return no('not your turn');
  if (act.cost === 'action' && !e.action) return no('Action used');
  if (act.cost === 'bonus' && !e.bonus) return no('Bonus Action used');
  if (cooldownOf(s, h, key) > 0) return no(`ready in ${cooldownOf(s, h, key)} turn${cooldownOf(s, h, key) > 1 ? 's' : ''}`);
  if (key === 'snack') {
    if (s.snacks <= 0) return no('no snacks left');
    if (h.hp >= h.maxHp) return no('full HP');
  }
  if (act.kind === 'heal' && !aliveHeroes(s.units).some((o) => o.hp < o.maxHp && dist(o, h) <= act.range)) return no('nobody hurt in range');
  if (act.target !== 'dino') return { ok: true, why: '', path: null };
  if (!t || !t.alive || t.side !== 'dino') return no('pick a Dino');
  const ap = approach(s, h, t, act.range);
  if (!ap.ok) return { ok: false, why: `out of reach (needs ${fmtM(ap.path?.cost ?? 0)}, ${fmtM(e.move)} left)`, path: ap.path };
  return { ok: true, why: '', path: ap.path };
}

function spend(s: Bg3State, h: Unit, act: ActDef) {
  const e = s.x[h.id];
  if (act.cost === 'action') e.action = false;
  if (act.cost === 'bonus') e.bonus = false;
  if (act.cd) e.cd[act.key] = act.key === 'daring' ? D_TUNE.daringCd : act.cd;
}

export function doMove(s: Bg3State, h: Unit, tx: number, tz: number): boolean {
  const e = s.x[h.id];
  if (busy(s, h.id) || e.ended || e.move <= 0.05) return false;
  const p = truncatePath(planPath(s, h, tx, tz), e.move);
  if (p.cost < 0.05) return false;
  e.move = Math.max(0, e.move - p.cost);
  s.q[h.id] = [walkStep(s, h, p.pts)];
  return true;
}

export function doAct(s: Bg3State, h: Unit, key: ActKey, t?: Unit): boolean {
  if (busy(s, h.id)) return false;
  if (key === 'end') {
    endTurn(s, h);
    return true;
  }
  const c = check(s, h, key, t);
  if (!c.ok) return false;
  const act = actOf(h, key);
  const e = s.x[h.id];
  spend(s, h, act);
  const list: Step[] = [];
  if (c.path) {
    e.move = Math.max(0, e.move - c.path.cost);
    list.push(walkStep(s, h, c.path.pts));
  }
  // Re-check the range after the walk (an opportunity attack can stop it).
  const inRange = () => !!t && t.alive && h.alive && edgeDist(h, t) <= act.range + 0.1;
  switch (act.kind) {
    case 'hit':
      list.push({ dur: 0, begin: () => void (inRange() ? s.q[h.id].splice(1, 0, ...meleeSteps(s, h, t!, act)) : fizzle(s, h)) });
      break;
    case 'bola':
      list.push({
        dur: 0,
        begin: () =>
          void (inRange()
            ? s.q[h.id].splice(
                1,
                0,
                ...meleeSteps(s, h, t!, act, false, () => {
                  s.x[t!.id].rooted = true;
                  s.events.push({ t: 'cast', actor: t!.id, text: 'ensnared: no move next turn' });
                }),
              )
            : fizzle(s, h)),
      });
      break;
    case 'multi':
      list.push({
        dur: 0,
        begin: () => {
          const ts = aliveDinos(s.units).filter((d) => edgeDist(h, d) <= act.range + 0.1);
          s.q[h.id].splice(1, 0, ...ts.flatMap((d) => meleeSteps(s, h, d, act).slice(1, 3)));
          s.events.push({ t: 'cast', actor: h.id, text: act.name });
        },
      });
      break;
    case 'heal':
      list.push({
        dur: 0.4,
        begin: () => s.events.push({ t: 'cast', actor: h.id, text: act.name }),
        end: () => {
          for (const o of aliveHeroes(s.units)) if (dist(o, h) <= act.range) heal(s, o, rollDice(act.dice!));
          say(s, `${h.name}: Heal.`);
        },
      });
      break;
    case 'taunt':
      list.push({
        dur: 0.4,
        begin: () => s.events.push({ t: 'cast', actor: h.id, text: 'TAUNT!' }),
        end: () => {
          h.taunt = 1;
          for (const d of aliveDinos(s.units)) if (dist(d, h) <= act.range) s.x[d.id].taunted = h.id;
          say(s, `${h.name} taunts: Dinos in 12 m attack the Tank (half damage).`);
        },
      });
      break;
    case 'dash':
      list.push({
        dur: 0.2,
        begin: () => s.events.push({ t: 'cast', actor: h.id, text: 'Dash' }),
        end: () => {
          e.move += e.base;
          e.dashed = true;
        },
      });
      break;
    case 'snack':
      list.push({
        dur: 0.35,
        begin: () => s.events.push({ t: 'cast', actor: h.id, text: 'Snack' }),
        end: () => {
          s.snacks--;
          heal(s, h, rollDice(act.dice!));
          say(s, `${h.name} eats a snack (${s.snacks} left).`);
        },
      });
      break;
    case 'shove':
      list.push({ dur: 0, begin: () => void (inRange() ? s.q[h.id].splice(1, 0, ...shoveSteps(s, h, t!)) : fizzle(s, h)) });
      break;
    case 'daring':
      s.stats.daring++;
      list.push({ dur: 0, begin: () => void (inRange() ? s.q[h.id].splice(1, 0, ...daringSteps(s, h, t!, act)) : fizzle(s, h)) });
      break;
  }
  s.q[h.id] = list;
  return true;
}

function fizzle(s: Bg3State, h: Unit) {
  s.events.push({ t: 'cast', actor: h.id, text: 'out of reach' });
}

function shoveSteps(s: Bg3State, h: Unit, t: Unit): Step[] {
  let ok = false;
  let from = { x: t.x, z: t.z };
  let to = from;
  let wall = false;
  return [
    {
      dur: 0.2,
      begin: () => {
        face(s, h, t);
        s.events.push({ t: 'cast', actor: h.id, text: 'Shove' });
        const c = shoveChance(s, h, t);
        const r = d20();
        ok = r !== 1 && (r === 20 || r + c.bonus >= c.dc);
        s.fx.push({ t: 'roll', at: t.id, text: `${r}+${c.bonus} vs ${c.dc} ${ok ? 'SHOVED' : 'HOLDS'}`, hit: ok, crit: false });
        say(s, `${h.name} Shove: d20 ${r} + ${c.bonus} = ${r + c.bonus} vs ${c.dc} · ${ok ? 'pushed' : 'it holds'}`);
        if (!ok) return;
        const r0 = Math.max(1e-3, dist(h, t));
        const push = t.def === 'rex' ? 0.75 : 2;
        from = { x: t.x, z: t.z };
        const want = { x: t.x + ((t.x - h.x) / r0) * push, z: t.z + ((t.z - h.z) / r0) * push };
        to = { x: clampX(want.x), z: clampZ(want.z) };
        wall = dist(want, to) > 0.2;
      },
      tick: (k) => {
        const l = Math.sin(k * Math.PI) * 0.35;
        h.ox = Math.cos(s.x[h.id].face) * l;
        h.oz = Math.sin(s.x[h.id].face) * l;
      },
    },
    {
      dur: 0.25,
      tick: (k) => {
        h.ox = h.oz = 0;
        if (!ok) return;
        t.x = from.x + (to.x - from.x) * k;
        t.z = from.z + (to.z - from.z) * k;
      },
      end: () => {
        if (ok && wall) {
          s.events.push({ t: 'cast', actor: t.id, text: 'slammed into the wall' });
          damageDino(s, t, rollDice([1, 6, 0]), 'blunt');
        }
      },
    },
  ];
}

// ---------- Daring Moves (QTE) ----------

function daringSteps(s: Bg3State, h: Unit, d: Unit, act: ActDef): Step[] {
  const kind = act.qte!;
  const pop = (ok: boolean, text: string, big = ok) => s.fx.push({ t: 'qte', at: d.id, ok, text, big });
  if (kind === 'ride')
    return [
      {
        dur: 0,
        begin: () => {
          face(s, h, d);
          s.events.push({ t: 'cast', actor: h.id, text: act.name });
          say(s, `${h.name}: Dino Ride on the ${d.name}!`);
          startQte(s, makeQte('ride', h.owner, h.id, d.id), {
            prompt: (ok, i) => {
              if (ok) {
                damageDino(s, d, rollDice(act.dice!), act.type, true);
                pop(true, i === 2 ? 'STUNNED!' : 'Hit!');
                if (i === 2 && d.alive) {
                  s.x[d.id].stun = true;
                  say(s, `${d.name} is stunned: it loses its next turn.`);
                }
              } else {
                pop(false, 'Thrown off!', false);
                s.x[h.id].prone = true;
                damageHero(s, h, rollDice([1, 6, 0]), false);
                say(s, `${h.name} is thrown off: prone (half movement next turn).`);
              }
            },
            done: () => {},
          });
        },
      },
      { dur: 0.2 },
    ];
  if (kind === 'eye') {
    let ok = false;
    return [
      {
        dur: 0,
        begin: () => {
          face(s, h, d);
          s.events.push({ t: 'cast', actor: h.id, text: act.name });
          startQte(s, makeQte('eye', h.owner, h.id, d.id), { done: (q) => (ok = q.results[0] === true) });
        },
      },
      {
        dur: 0.18,
        tick: (k) => {
          s.shots = [{ x: h.x + (d.x - h.x) * k, z: h.z + (d.z - h.z) * k, kind: 'arrow' }];
        },
        end: () => {
          s.shots = [];
          if (!ok) {
            pop(false, 'Missed the eye', false);
            say(s, `${h.name}: Eye Shot misses.`);
            return;
          }
          damageDino(s, d, rollDice(act.dice!), act.type, true);
          if (d.alive) s.x[d.id].blind = true;
          pop(true, 'EYE HIT! -5 to hit');
          say(s, `${h.name}: Eye Shot! ${d.name} has -5 on its next attack.`);
        },
      },
    ];
  }
  if (kind === 'snare') {
    let n = 0;
    let from = { x: d.x, z: d.z };
    let to = from;
    return [
      {
        dur: 0,
        begin: () => {
          face(s, h, d);
          s.events.push({ t: 'cast', actor: h.id, text: act.name });
          startQte(s, makeQte('snare', h.owner, h.id, d.id), {
            prompt: (ok, i) => {
              if (ok) n++;
              pop(ok, ok ? (i === 0 ? 'Lassoed!' : 'PULLED!') : 'Slipped!', ok);
            },
            done: () => {},
          });
        },
      },
      {
        dur: 0.3,
        begin: () => {
          from = { x: d.x, z: d.z };
          const r = Math.max(1e-3, dist(h, d));
          const pull = Math.min(0.75, Math.max(0, r - radiusOf(h) - radiusOf(d) - 0.1)); // up to 1.5 m
          to = { x: d.x - ((d.x - h.x) / r) * pull, z: d.z - ((d.z - h.z) / r) * pull };
          if (n >= 1) damageDino(s, d, rollDice(act.dice!), act.type, n === 2);
          if (n === 2 && d.alive) {
            s.x[d.id].rooted = true;
            say(s, `${h.name}: Tail Snare! ${d.name} is pulled and cannot move next turn.`);
          } else say(s, `${h.name}: Tail Snare ${n ? 'half works' : 'fails'}.`);
        },
        tick: (k) => {
          if (n < 2 || !d.alive) return;
          d.x = from.x + (to.x - from.x) * k;
          d.z = from.z + (to.z - from.z) * k;
        },
      },
    ];
  }
  // Spirit Leap: one press, then the Shaman jumps over the Dino and lands behind it.
  let ok = false;
  let from = { x: h.x, z: h.z };
  let to = from;
  return [
    {
      dur: 0,
      begin: () => {
        face(s, h, d);
        s.events.push({ t: 'cast', actor: h.id, text: act.name });
        startQte(s, makeQte('leap', h.owner, h.id, d.id), { done: (q) => (ok = q.results[0] === true) });
      },
    },
    {
      dur: 0.55,
      begin: () => {
        from = { x: h.x, z: h.z };
        const r = Math.max(1e-3, dist(h, d));
        const k = radiusOf(h) + radiusOf(d) + 0.15;
        to = { x: clampX(d.x + ((d.x - h.x) / r) * k), z: clampZ(d.z + ((d.z - h.z) / r) * k) };
      },
      tick: (k) => {
        h.x = from.x + (to.x - from.x) * k;
        h.z = from.z + (to.z - from.z) * k;
        s.lift[h.id] = Math.sin(k * Math.PI) * (radiusOf(d) * 2 + 1);
      },
      end: () => {
        s.lift[h.id] = 0;
        face(s, h, d);
        if (!ok) {
          pop(false, 'Stumbled', false);
          say(s, `${h.name}: Spirit Leap lands, but no hit.`);
          return;
        }
        damageDino(s, d, rollDice(act.dice!), act.type, true);
        for (const o of aliveHeroes(s.units)) if (dist(o, h) <= 2.5) heal(s, o, rollDice([1, 6, 2]));
        pop(true, 'SPIRIT LEAP!');
        say(s, `${h.name}: Spirit Leap! Hit from behind, near Heroes heal.`);
      },
    },
  ];
}

// ---------- Dino turn ----------

function dinoTarget(s: Bg3State, d: Unit): Unit | undefined {
  const hs = aliveHeroes(s.units);
  const e = s.x[d.id];
  const taunt = unit(s, e.taunted);
  if (taunt?.alive) return taunt;
  const reach = e.move + REACH;
  if (d.def === 'raptor') {
    const inReach = hs.filter((h) => edgeDist(d, h) <= reach);
    if (inReach.length) return inReach.sort((a, b) => a.hp - b.hp)[0];
  }
  return hs.sort((a, b) => edgeDist(d, a) - edgeDist(d, b))[0];
}

function sweepSteps(s: Bg3State, d: Unit): Step[] {
  const sw = DINO_D.rex.sweep!;
  const hitList: { h: Unit; crit: boolean }[] = [];
  const dodged: Record<string, boolean | null> = {};
  const R = radiusOf(d) + sw.radius;
  return [
    {
      dur: 0.9,
      begin: () => {
        d.status = `${sw.name}!`;
        s.events.push({ t: 'cast', actor: d.id, text: sw.name });
        say(s, `${d.name}: ${sw.name} (area)!`);
      },
      tick: (k) => {
        s.zones = [{ x: d.x, z: d.z, r: R, k }];
      },
    },
    {
      dur: 0,
      begin: () => {
        s.zones = [];
        for (const h of aliveHeroes(s.units)) {
          if (dist(h, d) - radiusOf(h) > R) continue;
          const r = rollAttack(s, d, h, `${d.name} ${sw.name}`);
          if (r.hit) hitList.push({ h, crit: r.crit });
        }
        // One dodge prompt per player, for all of their Heroes in the area. AI Heroes get the average.
        const owners = [...new Set(hitList.map((x) => x.h.owner).filter((o): o is PlayerIndex => o !== null))];
        const queue = owners.map((o) => () => {
          const mine = hitList.filter((x) => x.h.owner === o).map((x) => x.h.id);
          startQte(s, makeQte('dodge', o, mine[0], d.id, mine), {
            done: (q) => {
              const ok = q.results[0] === true;
              if (ok) s.stats.dodges++;
              for (const id of mine) dodged[id] = ok;
              s.fx.push({ t: 'qte', at: mine[0], ok, text: ok ? 'Dodged! half damage' : 'No dodge', big: ok });
            },
          });
        });
        s.q[d.id].splice(1, 0, ...queue.map((f) => ({ dur: 0, begin: f })));
      },
    },
    {
      dur: 0.3,
      tick: (k) => {
        d.ox = Math.sin(k * Math.PI * 2) * 0.3;
      },
      end: () => {
        d.ox = 0;
        d.status = '';
        for (const x of hitList) damageHero(s, x.h, rollDice(sw.dice, x.crit) * D_TUNE.dinoDmg, dodged[x.h.id] ?? null);
        s.x[d.id].sweepCd = sw.cd;
      },
    },
    { dur: 0.2 },
  ];
}

function dinoStep(s: Bg3State, d: Unit) {
  const e = s.x[d.id];
  const ds = DINO_D[d.def as DinoKind];
  const t = dinoTarget(s, d);
  if (!t) return endTurn(s, d);
  if (e.action && ds.sweep && e.sweepCd === 0) {
    const R = radiusOf(d) + ds.sweep.radius;
    const n = aliveHeroes(s.units).filter((h) => dist(h, d) - radiusOf(h) <= R).length;
    if (n >= 2) {
      e.action = false;
      s.q[d.id] = sweepSteps(s, d);
      return;
    }
  }
  if (e.action && edgeDist(d, t) <= REACH + 0.05) {
    e.action = false;
    s.q[d.id] = meleeSteps(s, d, t, null);
    return;
  }
  if (!e.aiMoved && e.move > 0.1) {
    e.aiMoved = true;
    const ap = approach(s, d, t, REACH);
    if (ap.path) {
      const p = truncatePath(ap.path, e.move);
      e.move -= p.cost;
      s.q[d.id] = [walkStep(s, d, p.pts)];
      return;
    }
  }
  endTurn(s, d);
}

// ---------- AI Heroes (also the headless bot) ----------

interface Plan {
  key: ActKey;
  t?: Unit;
  score: number;
}

function aiPlans(s: Bg3State, h: Unit): Plan[] {
  const e = s.x[h.id];
  const ranged = h.def === 'archer' || h.def === 'shaman';
  const plans: Plan[] = [];
  const dinos = aliveDinos(s.units);
  const hs = aliveHeroes(s.units);
  for (const key of ['attack', 'ab1', 'ab2', 'daring'] as ActKey[]) {
    const act = actOf(h, key);
    if (act.target === 'self') {
      if (!check(s, h, key).ok) continue;
      if (act.kind === 'heal') {
        const gain = hs.filter((o) => dist(o, h) <= act.range).reduce((a, o) => a + Math.min(o.maxHp - o.hp, avgDice(act.dice!)), 0);
        const low = hs.some((o) => o.hp < o.maxHp * 0.55 && dist(o, h) <= act.range);
        if (low) plans.push({ key, score: gain * 1.2 });
      } else if (act.kind === 'taunt') {
        const near = dinos.filter((d) => dist(d, h) <= act.range).length;
        const hurt = hs.some((o) => o !== h && o.hp < o.maxHp * 0.6);
        if (near >= 2 || (near >= 1 && hurt)) plans.push({ key, score: 6 + near * 2 });
      }
      continue;
    }
    for (const d of dinos) {
      const c = check(s, h, key, d);
      if (!c.ok) continue;
      const end = c.path ? c.path.pts[c.path.pts.length - 1] : h;
      const p = hitChance(s, h, d, end).p;
      const weak = act.type && d.weak.includes(act.type) && d.revealed.includes(act.type) ? WEAK_MULT : 1;
      let dmg = avgDice(act.dice!) * weak;
      let score: number;
      if (act.kind === 'multi') {
        const n = dinos.filter((o) => dist(end, o) - radiusOf(h) - radiusOf(o) <= act.range).length;
        score = p * dmg * n;
      } else if (act.kind === 'daring') {
        const r = QTE_TUNE.aiRate;
        if (act.qte === 'ride') dmg = dmg * (r + r * r + r * r * r) + r * r * r * 10;
        else if (act.qte === 'eye') dmg = dmg * r + r * 4;
        else if (act.qte === 'snare') dmg = dmg * (1 - (1 - r) * (1 - r)) + r * r * 5;
        else dmg = dmg * r + r * 5;
        score = dmg;
      } else score = p * dmg + (act.kind === 'bola' ? (d.def === 'rex' ? 6 : 3) : 0);
      if (d.hp <= dmg) score += 4; // finish a Dino
      if (d.def !== 'rex') score += (1 - d.hp / d.maxHp) * 2;
      if (c.path) {
        score -= aooThreats(s, h, c.path.pts).length * 4;
        if (ranged && dinos.some((o) => dist(end, o) - radiusOf(h) - radiusOf(o) <= REACH)) score -= 3;
      }
      plans.push({ key, t: d, score });
    }
  }
  return plans.sort((a, b) => b.score - a.score);
}

function aiHeroStep(s: Bg3State, h: Unit) {
  const e = s.x[h.id];
  if (e.bonus && h.hp < h.maxHp * 0.45 && check(s, h, 'snack').ok) return void doAct(s, h, 'snack');
  if (e.action) {
    const best = aiPlans(s, h)[0];
    if (best) return void doAct(s, h, best.key, best.t);
  }
  const near = aliveDinos(s.units).sort((a, b) => dist(a, h) - dist(b, h))[0];
  // Nothing in reach: walk toward the nearest Dino (ranged Heroes stop at range), Dash if still far.
  if (near && (e.action || e.dashed) && !e.aiMoved && e.move > 0.1) {
    e.aiMoved = true;
    const range = h.def === 'archer' || h.def === 'shaman' ? actOf(h, 'attack').range * 0.9 : REACH;
    const ap = approach(s, h, near, range);
    if (ap.path) {
      const p = truncatePath(ap.path, e.move);
      if (aooThreats(s, h, p.pts).length === 0 || h.def === 'tank') {
        e.move -= p.cost;
        s.q[h.id] = [walkStep(s, h, p.pts)];
        return;
      }
    }
  }
  if (near && e.action && !e.dashed && h.def !== 'shaman' && edgeDist(h, near) > REACH + 0.1) {
    doAct(s, h, 'dash');
    e.aiMoved = false;
    return;
  }
  if (e.bonus && near && e.move < 0.1 && edgeDist(h, near) <= REACH && h.hp < h.maxHp * 0.5 && check(s, h, 'shove', near).ok)
    return void doAct(s, h, 'shove', near);
  endTurn(s, h);
}

// ---------- Player control (keys, stick; the mouse comes through the ui* functions) ----------

export function targetAt(s: Bg3State, x: number, z: number): Unit | undefined {
  let best: Unit | undefined;
  let bd = 1e9;
  for (const d of aliveDinos(s.units)) {
    const r = dist(d, { x, z }) - radiusOf(d);
    if (r < 0.6 && r < bd) {
      bd = r;
      best = d;
    }
  }
  return best;
}

function msg(s: Bg3State, p: PlayerIndex, text: string) {
  s.ui[p].msg = text;
  s.ui[p].msgT = 2;
}

function canControl(s: Bg3State, p: PlayerIndex): Unit | undefined {
  const h = activeHeroOf(s, p);
  if (!h || busy(s, h.id) || s.qte || s.phase !== 'fight') return undefined;
  return h;
}

export function uiSelect(s: Bg3State, p: PlayerIndex, key: ActKey) {
  const h = canControl(s, p);
  if (!h) return;
  s.ui[p].sel = key;
  const act = actOf(h, key);
  if (act.target === 'self') uiConfirm(s, p); // self actions run at once (BG3 style)
}

export function uiCancel(s: Bg3State, p: PlayerIndex) {
  s.ui[p].sel = 'move';
}

export function uiPointer(s: Bg3State, p: PlayerIndex, x: number, z: number) {
  s.ui[p].cx = clampX(x);
  s.ui[p].cz = clampZ(z);
  s.ui[p].mouse = true;
}

export function uiConfirm(s: Bg3State, p: PlayerIndex) {
  const h = canControl(s, p);
  if (!h) return;
  const ui = s.ui[p];
  const act = actOf(h, ui.sel);
  if (act.kind === 'end') {
    endTurn(s, h);
    return;
  }
  if (act.kind === 'move') {
    if (!doMove(s, h, ui.cx, ui.cz)) msg(s, p, s.x[h.id].move <= 0.05 ? 'no movement left' : 'pick a spot');
    return;
  }
  const t = act.target === 'dino' ? targetAt(s, ui.cx, ui.cz) : undefined;
  const c = check(s, h, ui.sel, t);
  if (!c.ok) {
    msg(s, p, `${act.name}: ${c.why}`);
    return;
  }
  doAct(s, h, ui.sel, t);
  ui.sel = 'move';
}

function playerControl(s: Bg3State, h: Unit, p: PlayerIndex, inp: PlayerInput, dt: number) {
  const ui = s.ui[p];
  if (ui.hero !== h.id) {
    ui.hero = h.id;
    ui.cx = h.x;
    ui.cz = h.z;
  }
  if (inp.moveX || inp.moveZ) {
    ui.mouse = false;
    ui.cx = clampX(ui.cx + inp.moveX * CURSOR_SPEED * dt);
    ui.cz = clampZ(ui.cz + inp.moveZ * CURSOR_SPEED * dt);
  }
  if (busy(s, h.id)) return;
  const i = ACT_BAR.indexOf(ui.sel);
  if (inp.pressed.b) ui.sel = ACT_BAR[(i + ACT_BAR.length - 1) % ACT_BAR.length];
  if (inp.pressed.c) ui.sel = ACT_BAR[(i + 1) % ACT_BAR.length];
  if (inp.pressed.rush) ui.sel = 'daring';
  if (inp.pressed.swap) {
    // Jump the cursor to the next Dino (sorted left to right).
    const ds = aliveDinos(s.units).sort((a, b) => a.z - b.z);
    const cur = targetAt(s, ui.cx, ui.cz);
    const n = ds[(ds.indexOf(cur!) + 1) % ds.length];
    if (n) {
      ui.cx = n.x;
      ui.cz = n.z;
      ui.mouse = false;
      if (ui.sel === 'move') ui.sel = 'attack';
    }
  }
  if (inp.pressed.menu) return endTurn(s, h);
  if (inp.pressed.a) uiConfirm(s, p);
}

// ---------- Preview for the renderer ----------

export interface Preview {
  hero: Unit;
  sel: ActKey;
  act: ActDef;
  path: Path | null; // movement preview (Move or auto-approach)
  pathOk: boolean;
  target: Unit | undefined;
  hit: HitInfo | null;
  shove: ReturnType<typeof shoveChance> | null;
  threats: Unit[];
  why: string;
}

export function previewFor(s: Bg3State, p: PlayerIndex): Preview | null {
  const h = activeHeroOf(s, p);
  if (!h || s.phase !== 'fight') return null;
  const ui = s.ui[p];
  const act = actOf(h, ui.sel);
  const e = s.x[h.id];
  const out: Preview = { hero: h, sel: ui.sel, act, path: null, pathOk: true, target: undefined, hit: null, shove: null, threats: [], why: '' };
  if (busy(s, h.id)) return out;
  if (act.kind === 'move') {
    const full = planPath(s, h, ui.cx, ui.cz);
    out.path = full;
    out.pathOk = full.cost <= e.move + 1e-3;
    out.threats = aooThreats(s, h, truncatePath(full, e.move).pts);
    if (!out.pathOk) out.why = `too far: ${fmtM(full.cost)}, ${fmtM(e.move)} left`;
    return out;
  }
  if (act.target === 'dino') {
    const t = targetAt(s, ui.cx, ui.cz);
    out.target = t;
    const c = check(s, h, ui.sel, t);
    out.path = c.path;
    out.pathOk = c.ok;
    out.why = c.why;
    if (t) {
      const end = c.path ? c.path.pts[c.path.pts.length - 1] : h;
      if (act.kind === 'shove') out.shove = shoveChance(s, h, t);
      else if (act.kind !== 'daring') out.hit = hitChance(s, h, t, end);
      if (c.path) out.threats = aooThreats(s, h, c.path.pts);
    }
    return out;
  }
  out.why = check(s, h, ui.sel).why;
  out.pathOk = !out.why;
  return out;
}

// ---------- Main update ----------

export function updateBg3(s: Bg3State, realDt: number, inputs: PlayerInput[]) {
  if (s.phase === 'won' || s.phase === 'lost') return;
  for (const p of [0, 1] as PlayerIndex[]) if (s.ui[p].msgT > 0) s.ui[p].msgT -= realDt;
  // &ai=1: a player whose lead Hero is down takes the next AI Hero.
  if (s.ai)
    for (const p of [0, 1] as PlayerIndex[]) {
      if (p === 1 && !s.coop) continue;
      const mine = s.units.find((u) => u.side === 'hero' && u.owner === p && u.alive);
      if (mine) continue;
      const free = s.units.find((u) => u.side === 'hero' && u.owner === null && u.alive);
      if (free) {
        for (const u of s.units) if (u.owner === p) u.owner = null;
        free.owner = p;
        say(s, `P${p + 1} now leads the ${free.name}.`);
      }
    }
  // A QTE stops the fight. It runs in real time.
  if (s.qte) {
    const q = s.qte;
    const auto = q.owner === null ? QTE_TUNE.aiRate : s.sim.qteRate;
    const press = q.owner !== null && !!inputs[q.owner]?.pressed.a;
    const done = stepQte(q, realDt * 1000, press, auto);
    while (s.qteSeen < q.results.length) {
      const ok = q.results[s.qteSeen];
      s.stats.prompts++;
      if (ok) s.stats.qteOk++;
      s.qteHook?.prompt?.(ok, s.qteSeen);
      s.qteSeen++;
    }
    if (done) {
      const hook = s.qteHook;
      s.qte = null;
      s.qteHook = null;
      hook?.done(q);
    }
    for (const u of s.units) u.status = statusOf(s, u);
    return;
  }
  const dt = realDt;
  s.time += dt;
  if (s.phase === 'intro') {
    s.introT -= dt;
    if (s.introT <= 0) {
      s.phase = 'fight';
      rollInitiative(s);
      s.blockLen = 0;
      s.cursor = 0;
      s.round = 1;
      s.stats.rounds++;
      const block = blockAt(s, 0);
      s.blockLen = block.length;
      s.active = block;
      for (const id of block) beginTurn(s, unit(s, id)!);
    }
    return;
  }
  for (const id of s.active) {
    const u = unit(s, id);
    if (!u) continue;
    const e = s.x[id];
    if (!u.alive) {
      e.ended = true;
      continue;
    }
    if (e.ended || busy(s, id)) continue;
    const player = u.side === 'hero' && u.owner !== null && !s.sim.playerAi && !s.sim.idle;
    if (player) {
      playerControl(s, u, u.owner!, inputs[u.owner!], dt);
      continue;
    }
    if (u.side === 'hero' && u.owner !== null && s.sim.idle) {
      endTurn(s, u);
      continue;
    }
    e.think -= dt;
    if (e.think > 0) continue;
    e.think = D_TUNE.aiThink;
    if (u.side === 'dino') dinoStep(s, u);
    else aiHeroStep(s, u);
  }
  // Each unit runs its own step list, so Heroes in a shared turn act at the same time.
  for (const id of Object.keys(s.q)) runQueue(s, id, dt);
  for (const u of s.units) u.status = statusOf(s, u);
  if (s.qte) return;
  if (checkEnd(s)) return;
  const allDone = s.active.every((id) => s.x[id].ended || !unit(s, id)?.alive);
  if (allDone && !anyBusy(s)) nextBlock(s);
}

function runQueue(s: Bg3State, id: string, dt: number) {
  const list = s.q[id];
  if (!list) return;
  let guard = 0;
  while (list.length && !s.qte && guard++ < 30) {
    const u = unit(s, id);
    if (!u?.alive) {
      list.length = 0;
      if (u) u.ox = u.oz = 0;
      s.shots = [];
      return;
    }
    const st = list[0];
    if (st.t === undefined) {
      st.t = 0;
      st.begin?.();
      if (s.qte) return;
      if (list[0] !== st) continue; // begin inserted steps in front (not used) or cleared
    }
    st.t += dt;
    dt = 0;
    const k = st.dur > 0 ? Math.min(1, st.t / st.dur) : 1;
    if (st.tick?.(k) === 'split') continue;
    if (k < 1) return;
    if (list[0] === st) list.shift();
    st.end?.();
  }
}

function statusOf(s: Bg3State, u: Unit): string {
  const e = s.x[u.id];
  if (!u.alive) return 'down';
  if (u.status.endsWith('!')) return u.status; // windup (renderer glow)
  const bits: string[] = [`AC ${e.ac}`];
  if (e.stun) bits.push('stunned');
  if (e.rooted) bits.push('held');
  if (e.prone) bits.push('prone');
  if (e.blind) bits.push('eye -5');
  if (e.taunted) bits.push('taunted');
  if (u.taunt > 0) bits.push('taunting');
  return bits.join(' · ');
}

function checkEnd(s: Bg3State): boolean {
  if (anyBusy(s)) return false;
  if (!aliveHeroes(s.units).length) {
    s.phase = 'lost';
    s.events.push({ t: 'end', won: false });
    say(s, 'The Party is down. Press R to restart.');
    return true;
  }
  if (aliveDinos(s.units).length) return false;
  if (s.wave === 0) {
    s.wave = 1;
    s.units = s.units.filter((u) => u.side === 'hero');
    for (const u of s.units) {
      const e = s.x[u.id];
      e.prone = e.rooted = e.stun = false;
      u.taunt = 0;
    }
    s.q = {};
    spawn(s, 1);
    s.phase = 'intro';
    s.introT = 1.6;
    s.active = [];
    s.events.push({ t: 'wave', wave: 1, text: 'Wave 2: Big Rex\nRoll initiative!' });
    say(s, 'Big Rex enters. New initiative.');
    return true;
  }
  s.phase = 'won';
  s.events.push({ t: 'end', won: true });
  say(s, 'Victory! Press R to restart.');
  return true;
}

// For the renderer.
export const extOf = (s: Bg3State, id: string) => s.x[id];
export const turnOrder = (s: Bg3State) => s.order.map((id) => unit(s, id)!).filter(Boolean);
export const unitById = unit;
