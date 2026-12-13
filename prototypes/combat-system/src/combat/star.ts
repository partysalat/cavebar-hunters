// PROTOTYPE - throwaway. Variant C rules: Star Ocean: The Second Story (1998) battle system (JK-6).
// Real time. Each player controls one Hero. Attack makes the Hero run to the target and hit it.
// Two Killer Moves per Hero cost MP. The other Heroes are AI and follow party tactics.
// A battle menu (items, tactics, switch Hero) pauses the fight in single player. In co-op there is
// no global pause: the menu slows the fight to 25% for at most 3 s of real time (see slowmo.ts).
// No Break and no Boost. Dino weaknesses are only damage bonuses (no shields).
// Rush Mode (idea from Star Ocean 4): a gauge per Hero fills from damage dealt and taken. When full,
// the Hero can enter Rush Mode for a few seconds: faster attacks, more damage, no stagger, free Killer Moves.
// No three.js imports. The renderer reads StarState and drains `events`.

import {
  HEROES,
  DINOS,
  HERO_IDS,
  makeHero,
  spawnWave,
  hitDino,
  hitHero,
  healHero,
  say,
  aliveDinos,
  aliveHeroes,
  type Unit,
  type Sink,
  type AbilityDef,
  type DinoAttack,
  type PlayerIndex,
  type HeroId,
  type DinoKind,
} from './core';
import { ARENA } from './realtime';
import { makeSlowMo, stepSlowMo, type SlowMo } from './slowmo';
import type { PlayerInput } from '../input';

const RUN_SPEED = 4.2;
const KM_MULT = 1.5; // Killer Move power vs. the ability power in core.ts
const KM_LOCK = 0.6; // recovery after a Killer Move
const MAX_MP: Record<HeroId, number> = { archer: 36, tank: 24, trapper: 36, shaman: 60 };
export const KM_COST: Record<string, number> = {
  'Pierce Shot': 6,
  'Multi-shot': 12,
  'Heavy Blow': 6,
  Taunt: 8,
  'Spike Trap': 7,
  Bola: 6,
  'Spirit Bolt': 6,
  Heal: 12,
};

// ---------- Rush Mode (Star Ocean 4: The Last Hope). PROTOTYPE - throwaway. ----------
// Tuned with the headless runs (see README). Change the numbers here.
export const RUSH = {
  enabled: true, // headless runs turn it off to compare
  max: 100,
  dur: 8, // seconds of Rush Mode; the gauge drains over this time
  dealGain: 0.2, // gauge per point of damage dealt
  takeGain: 0.45, // gauge per point of damage taken: faster, so a Hero under pressure can turn the fight
  dmg: 1.2, // damage multiplier in Rush Mode
  speed: 0.7, // recovery and attack cast time multiplier (lower = faster attacks)
  run: 1.2, // run speed multiplier
};
// Dino hits stagger a Hero (no actions, small knockback). Rush Mode ignores this.
const STAGGER = { normal: 0.35, strong: 0.6, push: 0.45 };
// Dino hit power in C. Raised with Rush, so Rush turns fights instead of making them trivial.
export const DINO_POWER = { k: 1.15 }; // object, so headless runs can change it

export type Tactic = 'all-out' | 'spread' | 'protect' | 'save' | 'keep-away' | 'heal-focus';
// Names follow the Star Ocean 2 tactics (fighter list, and Rena's list for the shaman).
export const TACTIC_NAME: Record<Tactic, string> = {
  'all-out': 'Do your best attacks',
  spread: 'Spread out and attack',
  protect: 'Protect all friends',
  save: 'Save Killer Moves',
  'keep-away': 'Stay away from enemies',
  'heal-focus': 'Focus on healing',
};
export const tacticsFor = (id: HeroId): Tactic[] =>
  id === 'shaman' ? ['heal-focus', 'all-out', 'spread', 'save', 'keep-away'] : ['all-out', 'spread', 'protect', 'save', 'keep-away'];
const START_TACTIC: Record<HeroId, Tactic> = { archer: 'all-out', tank: 'protect', trapper: 'spread', shaman: 'heal-focus' };

export const ITEMS = [
  { id: 'blueberry', name: 'Blueberry', text: '+50 HP to one Hero' },
  { id: 'blackberry', name: 'Blackberry', text: '+20 MP to one Hero' },
] as const;
export type ItemId = (typeof ITEMS)[number]['id'];
export const MAIN_MENU = ['Items', 'Tactics', 'Switch Hero', 'Close'] as const;

export interface BattleMenu {
  stage: 'main' | 'items' | 'tactics' | 'switch';
  idx: number; // row in the current list
  hero: string; // Hero for items, tactics and switch
}

interface HeroExt {
  target: string | null;
  chase: 0 | 1 | 2 | null; // run to the target, then: 0 basic attack, 1/2 Killer Move
  lock: number; // seconds until the Hero can act again
  cast: { slot: 1 | 2; t: number; dur: number; target: string | null } | null;
  swing: number;
  aiThink: number;
  tactic: Tactic;
  rush: number; // Rush gauge 0..RUSH.max
  rushT: number; // seconds left in Rush Mode; 0 = not in Rush Mode
  stagger: number; // seconds left in a stagger
}
interface DinoExt {
  cd: number;
  windup: { atk: DinoAttack; t: number; x: number; z: number } | null;
  stun: number;
  attackIdx: number;
  swing: number;
}
export interface StarShot {
  id: number;
  x: number;
  z: number;
  target: string;
  kind: string;
  delay: number;
  type: AbilityDef['type'];
  power: number;
  stun: number;
  from: string; // Hero that fired it (for the Rush gauge)
}

export interface StarState extends Sink {
  variant: 'C';
  units: Unit[];
  wave: number;
  phase: 'intro' | 'fight' | 'won' | 'lost';
  introT: number;
  time: number;
  hx: Record<string, HeroExt>;
  dx: Record<string, DinoExt>;
  projectiles: StarShot[];
  menus: [BattleMenu | null, BattleMenu | null];
  bag: Record<ItemId, number>;
  slow: SlowMo;
  nextId: number;
}

const unit = (s: StarState, id: string | null) => (id ? s.units.find((u) => u.id === id) : undefined);
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const radiusOf = (u: Unit) => (u.side === 'hero' ? 0.45 : DINOS[u.def as DinoKind].size);
const reachTo = (h: Unit, d: Unit) => dist(h, d) - DINOS[d.def as DinoKind].size;
const abilityOf = (h: Unit, slot: 0 | 1 | 2): AbilityDef => (slot === 0 ? HEROES[h.def as HeroId].basic : HEROES[h.def as HeroId].abilities[slot - 1]);
export const controlledBy = (s: StarState, p: PlayerIndex) => s.units.find((u) => u.side === 'hero' && u.owner === p);
export const freeHeroes = (s: StarState) => s.units.filter((u) => u.side === 'hero' && u.alive && u.owner === null);

export function createStar(coop: boolean): StarState {
  const start: Record<HeroId, [number, number]> = { archer: [-5, -2], tank: [-3.5, -0.5], trapper: [-4.5, 1], shaman: [-5.5, 2.5] };
  const s: StarState = {
    variant: 'C',
    units: HERO_IDS.map((id) => makeHero(id, ...start[id])),
    wave: 0,
    phase: 'intro',
    introT: 1.2,
    time: 0,
    hx: {},
    dx: {},
    projectiles: [],
    menus: [null, null],
    bag: { blueberry: 4, blackberry: 3 },
    slow: makeSlowMo(),
    nextId: 1,
    events: [],
    log: [],
  };
  for (const u of s.units) {
    const id = u.def as HeroId;
    u.owner = id === 'tank' ? 0 : null;
    u.boost = 0;
    u.mp = u.maxMp = MAX_MP[id];
    s.hx[u.id] = { target: null, chase: null, lock: 0, cast: null, swing: 0, aiThink: Math.random(), tactic: START_TACTIC[id], rush: 0, rushT: 0, stagger: 0 };
  }
  if (coop) setCoopC(s, true);
  spawn(s, 0);
  s.events.push({ t: 'wave', wave: 0, text: 'Wave 1: three Dinos' });
  say(s, 'Star Ocean 2 mode. Attack runs to the target. Killer Moves cost MP.');
  return s;
}

function spawn(s: StarState, wave: number) {
  const ds = spawnWave(wave, 4);
  for (const d of ds) {
    // More HP than in A (real time deals damage faster than turns), but less than B: C has no Break (x2 damage).
    // No shields: a weakness is only a damage bonus.
    d.hp = d.maxHp = Math.round(d.maxHp * (d.def === 'rex' ? 2.6 : 1.8));
    d.shields = d.maxShields = 0;
    s.dx[d.id] = { cd: 1 + Math.random(), windup: null, stun: 0, attackIdx: 0, swing: 0 };
  }
  s.units.push(...ds);
}

export function setCoopC(s: StarState, coop: boolean) {
  const p2 = controlledBy(s, 1);
  if (!coop) {
    if (p2) p2.owner = null;
    return;
  }
  if (!p2) {
    const h = freeHeroes(s)[0];
    if (h) control(s, 1, h.id);
  }
}

function control(s: StarState, p: PlayerIndex, id: string) {
  const old = controlledBy(s, p);
  const h = unit(s, id);
  if (!h || !h.alive || h.owner !== null) return;
  if (old) old.owner = null;
  h.owner = p;
  const e = s.hx[h.id];
  e.chase = null;
  say(s, `P${p + 1} now controls the ${h.name}.`);
  s.events.push({ t: 'cast', actor: h.id, text: `P${p + 1}` });
}

export function updateStar(s: StarState, realDt: number, inputs: PlayerInput[]) {
  if (s.phase === 'won' || s.phase === 'lost') return;
  for (const p of [0, 1] as PlayerIndex[]) {
    const inp = inputs[p];
    if (!inp.joined) continue;
    const h = controlledBy(s, p);
    if (!h || !h.alive) {
      if (h) h.owner = null;
      const next = freeHeroes(s)[0];
      if (next) control(s, p, next.id);
    }
    handleMenu(s, p, inp);
  }
  const coop = inputs[1].joined;
  const open: [boolean, boolean] = [!!s.menus[0], !!s.menus[1]];
  const dt = stepSlowMo(s.slow, realDt, open, !coop);
  if (dt <= 0) return;
  s.time += dt;
  if (s.phase === 'intro') {
    s.introT -= dt;
    if (s.introT <= 0) s.phase = 'fight';
  }
  const fighting = s.phase === 'fight';
  for (const h of s.units) {
    if (h.side !== 'hero' || !h.alive) continue;
    const e = s.hx[h.id];
    e.lock = Math.max(0, e.lock - dt);
    e.swing = Math.max(0, e.swing - dt * 4);
    if (h.taunt > 0) h.taunt = Math.max(0, h.taunt - dt);
    if (e.target && !unit(s, e.target)?.alive) e.target = null;
    if (!e.target) e.target = nearestDino(s, h)?.id ?? null;
    if (fighting) {
      stepRush(s, h, dt);
      // Each player activates Rush only for their own Hero. Rush also ends a stagger.
      if (h.owner !== null && !s.menus[h.owner] && inputs[h.owner].pressed.rush) activateRush(s, h);
      if (e.stagger > 0) e.stagger = Math.max(0, e.stagger - dt);
      else {
        if (h.owner !== null && !s.menus[h.owner]) playerHero(s, h, inputs[h.owner], dt);
        else if (h.owner === null) aiHero(s, h, dt);
        stepHero(s, h, dt);
      }
    }
    h.ox = h.facing * e.swing * 0.35;
    h.oz = 0;
  }
  if (fighting) for (const d of aliveDinos(s.units)) dinoStep(s, d, dt);
  stepShots(s, dt);
  separate(s);
  for (const u of s.units) u.status = statusOf(s, u);
  if (fighting) checkEnd(s);
}

function statusOf(s: StarState, u: Unit): string {
  if (!u.alive) return 'down';
  const bits: string[] = [];
  if (u.side === 'hero') {
    const e = s.hx[u.id];
    if (e.rushT > 0) bits.push(`RUSH ${e.rushT.toFixed(1)}s`);
    if (e.stagger > 0) bits.push('staggered');
    if (e.cast) bits.push(`${abilityOf(u, e.cast.slot).name}…`);
    if (u.taunt > 0) bits.push(`taunt ${Math.ceil(u.taunt)}s`);
    if (u.owner === null) bits.push(e.tactic);
  } else {
    const e = s.dx[u.id];
    if (e.stun > 0) bits.push('stunned');
    else if (e.windup) bits.push(e.windup.atk.name + '!');
  }
  return bits.join(' · ');
}

// ---------- Battle menu ----------

function cycle<T>(list: T[], cur: T, d: number): T {
  if (!list.length) return cur;
  const i = list.indexOf(cur);
  return list[(i + d + list.length) % list.length];
}

function handleMenu(s: StarState, p: PlayerIndex, inp: PlayerInput) {
  const m = s.menus[p];
  const me = controlledBy(s, p);
  if (!m) {
    if (inp.pressed.menu && me && s.phase !== 'intro') s.menus[p] = { stage: 'main', idx: 0, hero: me.id };
    return;
  }
  const close = () => (s.menus[p] = null);
  const alive = aliveHeroes(s.units).map((u) => u.id);
  if (m.stage === 'main') {
    if (inp.pressed.up) m.idx = (m.idx + MAIN_MENU.length - 1) % MAIN_MENU.length;
    if (inp.pressed.down) m.idx = (m.idx + 1) % MAIN_MENU.length;
    if (inp.pressed.b || inp.pressed.menu) return close();
    if (!inp.pressed.a) return;
    const pick = MAIN_MENU[m.idx];
    if (pick === 'Close') return close();
    if (pick === 'Items') m.hero = me?.id ?? alive[0];
    if (pick === 'Tactics') m.hero = freeHeroes(s)[0]?.id ?? me?.id ?? alive[0];
    if (pick === 'Switch Hero') {
      const f = freeHeroes(s);
      if (!f.length) return;
      m.hero = f[0].id;
    }
    m.stage = pick === 'Items' ? 'items' : pick === 'Tactics' ? 'tactics' : 'switch';
    m.idx = 0;
    return;
  }
  if (inp.pressed.menu) return close();
  if (inp.pressed.b) {
    m.idx = Math.max(0, MAIN_MENU.indexOf(m.stage === 'items' ? 'Items' : m.stage === 'tactics' ? 'Tactics' : 'Switch Hero'));
    m.stage = 'main';
    return;
  }
  if (m.stage === 'items' || m.stage === 'tactics') {
    if (!alive.includes(m.hero)) m.hero = alive[0];
    if (inp.pressed.left) m.hero = cycle(alive, m.hero, -1);
    if (inp.pressed.right) m.hero = cycle(alive, m.hero, 1);
  }
  const h = unit(s, m.hero);
  if (!h) return close();
  if (m.stage === 'items') {
    if (inp.pressed.up || inp.pressed.down) m.idx = (m.idx + 1) % ITEMS.length;
    if (!inp.pressed.a) return;
    const it = ITEMS[m.idx];
    if (s.bag[it.id] <= 0) {
      say(s, `No ${it.name} left.`);
      return;
    }
    s.bag[it.id]--;
    if (it.id === 'blueberry') healHero(s, h, 50);
    else {
      const add = Math.min(h.maxMp - h.mp, 20);
      h.mp += add;
      s.events.push({ t: 'cast', actor: h.id, text: `+${add} MP` });
    }
    say(s, `P${p + 1} uses a ${it.name} on the ${h.name}.`);
    if (me) s.hx[me.id].lock = Math.max(s.hx[me.id].lock, 0.5); // the item takes the user's next moment
    return close();
  }
  if (m.stage === 'tactics') {
    const list = tacticsFor(h.def as HeroId);
    if (m.idx >= list.length) m.idx = 0;
    if (inp.pressed.up) m.idx = (m.idx + list.length - 1) % list.length;
    if (inp.pressed.down) m.idx = (m.idx + 1) % list.length;
    if (inp.pressed.a) {
      s.hx[h.id].tactic = list[m.idx];
      say(s, `${h.name} tactic: ${TACTIC_NAME[list[m.idx]]}.`);
    }
    return;
  }
  // switch
  const free = freeHeroes(s).map((u) => u.id);
  if (!free.length) return close();
  if (!free.includes(m.hero)) m.hero = free[0];
  if (inp.pressed.left || inp.pressed.up) m.hero = cycle(free, m.hero, -1);
  if (inp.pressed.right || inp.pressed.down) m.hero = cycle(free, m.hero, 1);
  if (inp.pressed.a) {
    control(s, p, m.hero);
    close();
  }
}

// ---------- Heroes ----------

function nearestDino(s: StarState, from: { x: number; z: number }): Unit | undefined {
  let best: Unit | undefined;
  let bd = 1e9;
  for (const d of aliveDinos(s.units)) {
    const r = dist(from, d);
    if (r < bd) {
      bd = r;
      best = d;
    }
  }
  return best;
}

function playerHero(s: StarState, h: Unit, inp: PlayerInput, dt: number) {
  const e = s.hx[h.id];
  if (inp.pressed.swap) {
    const ds = aliveDinos(s.units).map((d) => d.id);
    e.target = cycle(ds, e.target ?? ds[0], 1);
  }
  const moving = inp.moveX !== 0 || inp.moveZ !== 0;
  if (moving && !e.cast) {
    e.chase = null; // moving cancels the run to the target
    move(h, inp.moveX * runSpeed(s, h) * dt, inp.moveZ * runSpeed(s, h) * dt);
    if (inp.moveX !== 0) h.facing = inp.moveX < 0 ? -1 : 1;
  }
  if (inp.pressed.a || (inp.held.a && e.chase === null && e.lock <= 0 && !moving)) e.chase = 0;
  if (inp.pressed.b) startKM(s, h, 1);
  if (inp.pressed.c) startKM(s, h, 2);
}

// A Killer Move: pay MP; attacks on one Dino first run into range.
function startKM(s: StarState, h: Unit, slot: 1 | 2): boolean {
  const e = s.hx[h.id];
  if (e.cast) return false;
  const ab = abilityOf(h, slot);
  if (h.mp < kmCost(s, h, ab)) {
    if (h.owner !== null) s.events.push({ t: 'cast', actor: h.id, text: 'no MP' });
    return false;
  }
  // Single-target moves queue as a chase, so a press during recovery is not lost.
  if (ab.effect === 'attack' && ab.target === 'one') {
    e.chase = slot;
    return true;
  }
  if (e.lock > 0) return false;
  if (ab.effect === 'attack' && !aliveDinos(s.units).length) return false;
  fireKM(s, h, slot);
  return true;
}

function fireKM(s: StarState, h: Unit, slot: 1 | 2) {
  const e = s.hx[h.id];
  const ab = abilityOf(h, slot);
  h.mp -= kmCost(s, h, ab);
  e.chase = null;
  // Rush makes attack casts faster. A Heal keeps its cast time (Rush gives faster attacks, not faster spells).
  e.cast = { slot, t: 0, dur: ab.effect === 'heal' ? 0.7 : 0.25 * rushK(e, RUSH.speed), target: e.target };
  s.events.push({ t: 'cast', actor: h.id, text: ab.name });
  say(s, `${h.name}${h.owner === null ? ' (AI)' : ''}: ${ab.name}`);
}

// Chase, casts and attacks for every Hero (player or AI).
function stepHero(s: StarState, h: Unit, dt: number) {
  const e = s.hx[h.id];
  if (e.cast) {
    e.cast.t += dt;
    if (e.cast.t >= e.cast.dur) {
      const c = e.cast;
      e.cast = null;
      e.lock = KM_LOCK * rushK(e, RUSH.speed);
      e.swing = 1;
      resolveAbility(s, h, abilityOf(h, c.slot), unit(s, c.target), KM_MULT);
    }
    return;
  }
  if (e.chase === null || e.lock > 0) return;
  const t = unit(s, e.target);
  if (!t?.alive) {
    e.chase = null;
    return;
  }
  const ab = abilityOf(h, e.chase);
  const r = reachTo(h, t);
  if (r > ab.range) {
    const d = dist(h, t) || 1;
    move(h, ((t.x - h.x) / d) * runSpeed(s, h) * dt, ((t.z - h.z) / d) * runSpeed(s, h) * dt);
    h.facing = t.x < h.x ? -1 : 1;
    return;
  }
  h.facing = t.x < h.x ? -1 : 1;
  if (e.chase === 0) {
    e.chase = null;
    e.lock = ab.cooldown * rushK(e, RUSH.speed);
    e.swing = 1;
    resolveAbility(s, h, ab, t, 1);
  } else fireKM(s, h, e.chase);
}

function resolveAbility(s: StarState, h: Unit, ab: AbilityDef, target: Unit | undefined, mult: number) {
  if (ab.effect === 'heal') {
    for (const o of aliveHeroes(s.units)) healHero(s, o, ab.power * mult);
    return;
  }
  const power = ab.power * mult * rushK(s.hx[h.id], RUSH.dmg); // Rush adds damage, not healing
  if (ab.effect === 'taunt') {
    h.taunt = 5;
    say(s, `${h.name} taunts for 5 s. Dinos go for the Tank.`);
    return;
  }
  if (!target?.alive) target = nearestDino(s, h);
  if (!target) return;
  if (ab.shot) {
    const targets = ab.target === 'allDinos' ? aliveDinos(s.units) : [target];
    for (const t of targets)
      s.projectiles.push({
        id: s.nextId++,
        x: h.x,
        z: h.z,
        target: t.id,
        kind: ab.shot,
        delay: 0,
        type: ab.type,
        power,
        stun: ab.stun ? 1.5 : ab.shot === 'trap' && mult > 1 ? 0.6 : 0,
        from: h.id,
      });
    return;
  }
  hitStar(s, target, ab.type!, power, 0, h.id);
}

function hitStar(s: StarState, d: Unit, type: AbilityDef['type'], power: number, stun: number, from: string) {
  if (!d.alive) return;
  const before = d.hp;
  hitDino(s, d, type!, power, false); // no shields in C, so this never Breaks
  const h = unit(s, from);
  if (h) gainRush(s, h, (before - d.hp) * RUSH.dealGain);
  const e = s.dx[d.id];
  if (stun > 0 && d.alive) {
    e.stun = Math.max(e.stun, stun);
    e.windup = null;
  }
}

// AI Heroes follow their party tactic.
function aiHero(s: StarState, h: Unit, dt: number) {
  const e = s.hx[h.id];
  const ranged = h.def === 'archer' || h.def === 'shaman';
  const tac = e.tactic;
  const hs = aliveHeroes(s.units);
  const hurtMin = Math.min(...hs.map((u) => u.hp / u.maxHp));
  if (e.rush >= RUSH.max && e.rushT <= 0 && aiWantsRush(s, h, hurtMin)) activateRush(s, h);
  const rushing = e.rushT > 0;
  // Dodge telegraphed attacks (late, after 40% of the windup).
  for (const dn of aliveDinos(s.units)) {
    const w = s.dx[dn.id].windup;
    if (!w || w.t < w.atk.windup * 0.4 || e.cast) continue;
    const c = w.atk.centered ? dn : w;
    const r = dist(h, c);
    if (r < w.atk.radius + 0.3) {
      move(h, ((h.x - c.x) / (r || 1)) * RUN_SPEED * 0.85 * dt, ((h.z - c.z) / (r || 1)) * RUN_SPEED * 0.85 * dt);
      e.chase = null;
      return;
    }
  }
  // Stay away from enemies: back off when a Dino is close.
  const near = nearestDino(s, h);
  const keepAway = tac === 'keep-away' || (tac === 'heal-focus' && ranged);
  if (keepAway && near && dist(h, near) < 4.5 && !e.cast) {
    const r = dist(h, near) || 1;
    move(h, ((h.x - near.x) / r) * RUN_SPEED * 0.8 * dt, ((h.z - near.z) / r) * RUN_SPEED * 0.8 * dt);
    if (e.chase === 0 && reachTo(h, near) > abilityOf(h, 0).range) e.chase = null;
  }
  e.aiThink -= dt;
  if (e.aiThink > 0 || e.cast || e.lock > 0) return;
  e.aiThink = 0.25 + Math.random() * 0.25;
  // Target by tactic.
  const ds = aliveDinos(s.units);
  if (!ds.length) return;
  if (tac === 'spread') {
    const count = (d: Unit) => Object.values(s.hx).filter((x) => x !== e && x.target === d.id).length;
    e.target = ds.sort((a, b) => count(a) - count(b) || dist(h, a) - dist(h, b))[0].id;
  } else if (tac === 'protect') {
    const weakest = hs.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    e.target = nearestDino(s, weakest)?.id ?? e.target;
  } else e.target = nearestDino(s, h)?.id ?? e.target;
  const useKM = tac !== 'save' || rushing; // Killer Moves are free in Rush Mode, so even "save" uses them
  const mpOk = (slot: 1 | 2) => h.mp >= kmCost(s, h, abilityOf(h, slot));
  // Healing and taunt first.
  if (h.def === 'shaman' && useKM && mpOk(2)) {
    const at = tac === 'heal-focus' ? 0.7 : 0.4;
    if (hurtMin < at && startKM(s, h, 2)) return;
  }
  if (h.def === 'tank' && useKM && h.taunt <= 0 && mpOk(2) && (tac === 'protect' ? hurtMin < 0.85 : hurtMin < 0.4) && startKM(s, h, 2)) return;
  // Attack Killer Moves. All-out spends MP freely; the other tactics keep a reserve.
  // The shaman keeps MP for two Heals.
  const kmChance = rushing ? 0.45 : tac === 'all-out' ? 0.2 : tac === 'spread' || tac === 'protect' ? 0.12 : 0.08;
  const reserve = rushing ? -1 : h.def === 'shaman' ? 2 * KM_COST.Heal : tac === 'all-out' ? 0 : h.maxMp * 0.4;
  if (useKM && Math.random() < kmChance) {
    const slots: (1 | 2)[] = h.def === 'tank' ? [1] : h.def === 'shaman' ? [1] : h.def === 'archer' && ds.length >= 2 ? [2, 1] : [1, 2];
    for (const slot of slots) {
      const ab = abilityOf(h, slot);
      if (h.mp - kmCost(s, h, ab) < reserve) continue;
      // Keep-away: only Killer Moves that reach from afar.
      if (tac === 'keep-away' && ab.range < 4) continue;
      if (mpOk(slot) && startKM(s, h, slot)) return;
    }
  }
  // Basic attack. Keep-away melee Heroes do not run in.
  if (tac === 'keep-away' && !ranged) return;
  if (tac === 'heal-focus' && ranged && near && reachTo(h, near) > abilityOf(h, 0).range) return;
  e.chase = 0;
}

// ---------- Rush Mode. PROTOTYPE - throwaway. ----------

const rushK = (e: HeroExt, k: number) => (e.rushT > 0 ? k : 1);
const runSpeed = (s: StarState, h: Unit) => RUN_SPEED * rushK(s.hx[h.id], RUSH.run);
const kmCost = (s: StarState, h: Unit, ab: AbilityDef) => (s.hx[h.id].rushT > 0 ? 0 : KM_COST[ab.name]);

// For the renderer: gauge 0..1, Rush Mode on, seconds left.
export function rushInfo(s: StarState, id: string) {
  const e = s.hx[id];
  return { k: e ? e.rush / RUSH.max : 0, on: !!e && e.rushT > 0, left: e?.rushT ?? 0, ready: !!e && e.rush >= RUSH.max && e.rushT <= 0 };
}

function gainRush(s: StarState, h: Unit, amount: number) {
  const e = s.hx[h.id];
  if (!RUSH.enabled || !h.alive || e.rushT > 0 || e.rush >= RUSH.max || amount <= 0) return;
  e.rush = Math.min(RUSH.max, e.rush + amount);
  if (e.rush >= RUSH.max) {
    s.events.push({ t: 'cast', actor: h.id, text: 'RUSH READY' });
    if (h.owner !== null) say(s, `${h.name}: Rush gauge full.`);
  }
}

function activateRush(s: StarState, h: Unit) {
  const e = s.hx[h.id];
  if (!h.alive || e.rushT > 0 || e.rush < RUSH.max) return;
  e.rushT = RUSH.dur;
  e.stagger = 0;
  s.events.push({ t: 'rush', hero: h.id, on: true });
  say(s, `${h.name}${h.owner === null ? ' (AI)' : ''} enters RUSH MODE!`);
}

function stepRush(s: StarState, h: Unit, dt: number) {
  const e = s.hx[h.id];
  if (e.rushT <= 0) return;
  e.rushT = Math.max(0, e.rushT - dt);
  e.rush = (RUSH.max * e.rushT) / RUSH.dur; // the gauge drains while Rush lasts
  if (e.rushT > 0) return;
  e.rush = 0;
  s.events.push({ t: 'rush', hero: h.id, on: false });
}

// A Dino hit on a Hero: damage, Rush gauge, and a stagger with knockback unless the Hero is in Rush Mode.
function heroHit(s: StarState, h: Unit, d: Unit, power: number) {
  const dmg = hitHero(s, h, power, false);
  const e = s.hx[h.id];
  if (!h.alive) {
    e.rush = e.rushT = 0; // a downed Hero loses its gauge and its Rush Mode
    return;
  }
  gainRush(s, h, dmg * RUSH.takeGain);
  if (e.rushT > 0) return;
  e.stagger = Math.max(e.stagger, dmg >= 20 ? STAGGER.strong : STAGGER.normal);
  e.chase = null;
  const r = dist(h, d) || 1;
  move(h, ((h.x - d.x) / r) * STAGGER.push, ((h.z - d.z) / r) * STAGGER.push);
}

// AI Heroes use Rush when their tactic says so.
function aiWantsRush(s: StarState, h: Unit, hurtMin: number): boolean {
  const e = s.hx[h.id];
  const near = nearestDino(s, h);
  if (!near) return false;
  const inFight = reachTo(h, near) < abilityOf(h, 0).range + 1.5;
  const rex = aliveDinos(s.units).find((d) => d.def === 'rex');
  const nearRex = !!rex && reachTo(h, rex) < Math.max(abilityOf(h, 0).range, 2) + 2;
  switch (e.tactic) {
    case 'all-out':
    case 'spread':
      return inFight;
    case 'save':
      return nearRex; // hold Rush for the big Dino
    case 'protect':
      return hurtMin < 0.6 || nearRex;
    case 'keep-away':
      return dist(h, near) < 2.5 || hurtMin < 0.4;
    case 'heal-focus':
      return hurtMin < 0.5;
  }
}

function move(u: Unit, dx: number, dz: number) {
  u.x = Math.min(ARENA.maxX, Math.max(ARENA.minX, u.x + dx));
  u.z = Math.min(ARENA.maxZ, Math.max(ARENA.minZ, u.z + dz));
}

// ---------- Dinos (same behavior as variant B, without Break) ----------

function dinoStep(s: StarState, d: Unit, dt: number) {
  const e = s.dx[d.id];
  const def = DINOS[d.def as DinoKind];
  e.swing = Math.max(0, e.swing - dt * 3);
  d.ox = d.facing * e.swing * 0.5;
  if (e.stun > 0) {
    e.stun -= dt;
    return;
  }
  e.cd -= dt;
  if (e.windup) {
    e.windup.t += dt;
    if (e.windup.t >= e.windup.atk.windup) {
      const atk = e.windup.atk;
      const c = atk.centered ? d : e.windup;
      for (const h of aliveHeroes(s.units)) if (dist(h, c) < atk.radius + 0.3) heroHit(s, h, d, atk.power * DINO_POWER.k);
      e.swing = 1;
      e.windup = null;
      e.cd = 1.3 + Math.random() * 0.9;
    }
    return;
  }
  const heroesAlive = aliveHeroes(s.units);
  let target = heroesAlive.find((h) => h.taunt > 0 && dist(h, d) < 9);
  if (!target) {
    let bd = 1e9;
    for (const h of heroesAlive) {
      const r = dist(h, d);
      if (r < bd) {
        bd = r;
        target = h;
      }
    }
  }
  if (!target) return;
  d.facing = target.x < d.x ? -1 : 1;
  const atk = def.attacks[e.attackIdx % def.attacks.length];
  const r = dist(d, target);
  if (r > atk.reach) move(d, ((target.x - d.x) / r) * def.moveSpeed * dt, ((target.z - d.z) / r) * def.moveSpeed * dt);
  else if (e.cd <= 0) {
    e.windup = { atk, t: 0, x: target.x, z: target.z };
    e.attackIdx++;
  }
}

// ---------- Shots, spacing, end ----------

function stepShots(s: StarState, dt: number) {
  s.projectiles = s.projectiles.filter((p) => {
    const t = unit(s, p.target);
    if (!t || !t.alive) return false;
    const r = dist(p, t);
    const step = 11 * dt;
    if (r <= step + 0.3) {
      hitStar(s, t, p.type, p.power, p.stun, p.from);
      return false;
    }
    p.x += ((t.x - p.x) / r) * step;
    p.z += ((t.z - p.z) / r) * step;
    return true;
  });
}

function separate(s: StarState) {
  const alive = s.units.filter((u) => u.alive);
  for (let i = 0; i < alive.length; i++)
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i];
      const b = alive[j];
      const min = radiusOf(a) + radiusOf(b) * 0.8;
      const r = dist(a, b);
      if (r >= min || r === 0) continue;
      const push = (min - r) / 2;
      const nx = (a.x - b.x) / r;
      const nz = (a.z - b.z) / r;
      move(a, nx * push, nz * push);
      move(b, -nx * push, -nz * push);
    }
}

function checkEnd(s: StarState) {
  if (!aliveHeroes(s.units).length) {
    s.phase = 'lost';
    s.menus = [null, null];
    s.events.push({ t: 'end', won: false });
    say(s, 'The Party is down. Press R to restart.');
    return;
  }
  if (aliveDinos(s.units).length) return;
  if (s.wave === 0) {
    s.wave = 1;
    s.units = s.units.filter((u) => u.side === 'hero');
    s.projectiles = [];
    for (const e of Object.values(s.hx)) {
      e.target = null;
      e.chase = null;
    }
    spawn(s, 1);
    s.phase = 'intro';
    s.introT = 1.6;
    s.events.push({ t: 'wave', wave: 1, text: 'Wave 2: Big Rex' });
    say(s, 'Big Rex enters. Find its weaknesses.');
    return;
  }
  s.phase = 'won';
  s.menus = [null, null];
  s.events.push({ t: 'end', won: true });
  say(s, 'Victory! Press R to restart.');
}

// For the renderer: telegraphed Dino attacks (ground circles).
export function dangerZonesC(s: StarState): { x: number; z: number; r: number; k: number }[] {
  const out: { x: number; z: number; r: number; k: number }[] = [];
  for (const d of aliveDinos(s.units)) {
    const w = s.dx[d.id].windup;
    if (!w) continue;
    const c = w.atk.centered ? d : w;
    out.push({ x: c.x, z: c.z, r: w.atk.radius, k: w.t / w.atk.windup });
  }
  return out;
}
