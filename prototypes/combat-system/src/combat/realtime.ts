// PROTOTYPE - throwaway. Variant B rules: real-time brawler with Hero swap and AI companions (JK-6).
// Marvel Ultimate Alliance 3 / Secret of Mana model. Same Roles, abilities, shields and Break as variant A,
// with cooldowns instead of turns. Hold an ability button to spend Boost (1 point per 0.3 s, max 3), release to fire.
// No three.js imports. The renderer reads RtState and drains `events`.

import {
  HEROES,
  DINOS,
  HERO_IDS,
  MAX_BOOST,
  MAX_SPEND,
  makeHero,
  spawnWave,
  hitDino,
  hitHero,
  healHero,
  recoverDino,
  spendBoost,
  boostedHits,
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
import type { PlayerInput } from '../input';

export const ARENA = { minX: -7, maxX: 7, minZ: -4.6, maxZ: 4.4 };
const HERO_SPEED = 3.6;
const BOOST_EVERY = 4; // seconds per Boost point
const CHARGE_STEP = 0.3; // seconds of hold per Boost point
const BREAK_TIME = 5;

interface HeroExt {
  cd: [number, number, number]; // basic, ability 1, ability 2
  charge: { slot: 1 | 2; t: number } | null;
  boostT: number;
  swing: number; // attack animation 1 -> 0
  aiThink: number;
}
interface DinoExt {
  cd: number;
  windup: { atk: DinoAttack; t: number; x: number; z: number } | null;
  stun: number;
  brokenT: number;
  attackIdx: number;
  swing: number;
}
export interface Projectile {
  id: number;
  x: number;
  z: number;
  target: string;
  kind: string;
  delay: number;
  type: AbilityDef['type'];
  power: number;
  stun: number;
  trap: boolean;
}
export interface Trap {
  id: number;
  x: number;
  z: number;
  power: number;
  life: number;
}

export interface RtState extends Sink {
  variant: 'B';
  units: Unit[];
  wave: number;
  phase: 'intro' | 'fight' | 'won' | 'lost';
  introT: number;
  time: number;
  hx: Record<string, HeroExt>;
  dx: Record<string, DinoExt>;
  projectiles: Projectile[];
  traps: Trap[];
  nextId: number;
}

const unit = (s: RtState, id: string) => s.units.find((u) => u.id === id);
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const radiusOf = (u: Unit) => (u.side === 'hero' ? 0.45 : DINOS[u.def as DinoKind].size);

export function createRt(coop: boolean): RtState {
  const start: Record<HeroId, [number, number]> = { archer: [-5, -2], tank: [-3.5, -0.5], trapper: [-4.5, 1], shaman: [-5.5, 2.5] };
  const s: RtState = {
    variant: 'B',
    units: HERO_IDS.map((id) => makeHero(id, ...start[id])),
    wave: 0,
    phase: 'intro',
    introT: 1.2,
    time: 0,
    hx: {},
    dx: {},
    projectiles: [],
    traps: [],
    nextId: 1,
    events: [],
    log: [],
  };
  for (const u of s.units) {
    u.owner = null;
    s.hx[u.id] = { cd: [0, 0, 0], charge: null, boostT: 0, swing: 0, aiThink: Math.random() };
  }
  unit(s, 'tank')!.owner = 0;
  if (coop) setCoopB(s, true);
  spawn(s, 0);
  s.events.push({ t: 'wave', wave: 0, text: 'Wave 1: three Dinos' });
  return s;
}

function spawn(s: RtState, wave: number) {
  const ds = spawnWave(wave, 4);
  // Real time deals damage much faster than turns, so Dinos get more HP here.
  for (const d of ds) d.hp = d.maxHp = Math.round(d.maxHp * (d.def === 'rex' ? 4 : 2.5));
  for (const d of ds) s.dx[d.id] = { cd: 1 + Math.random(), windup: null, stun: 0, brokenT: 0, attackIdx: 0, swing: 0 };
  s.units.push(...ds);
}

// Controller to Hero map. Each player owns at most one Hero. Unowned Heroes are AI.
export function setCoopB(s: RtState, coop: boolean) {
  const p2 = s.units.find((u) => u.owner === 1);
  if (!coop) {
    if (p2) p2.owner = null;
    return;
  }
  if (!p2) takeNextHero(s, 1);
}

function takeNextHero(s: RtState, p: PlayerIndex) {
  const hs = s.units.filter((u) => u.side === 'hero');
  const cur = hs.findIndex((u) => u.owner === p);
  for (let i = 1; i <= hs.length; i++) {
    const h = hs[cur < 0 ? i - 1 : (cur + i) % hs.length];
    if (!h.alive || h.owner !== null) continue;
    if (cur >= 0) {
      hs[cur].owner = null;
      s.hx[hs[cur].id].charge = null;
    }
    h.owner = p;
    return;
  }
}

export function updateRt(s: RtState, dt: number, inputs: PlayerInput[]) {
  s.time += dt;
  if (s.phase === 'won' || s.phase === 'lost') return;
  if (s.phase === 'intro') {
    s.introT -= dt;
    if (s.introT <= 0) s.phase = 'fight';
  }
  const fighting = s.phase === 'fight';

  for (const p of [0, 1] as PlayerIndex[]) {
    const inp = inputs[p];
    if (!inp.joined) continue;
    let h = s.units.find((u) => u.owner === p);
    if (!h || !h.alive) {
      takeNextHero(s, p);
      h = s.units.find((u) => u.owner === p && u.alive);
    }
    if (!h) continue;
    if (inp.pressed.swap) {
      takeNextHero(s, p);
      continue;
    }
    playerHero(s, h, inp, dt, fighting);
  }
  for (const h of s.units) {
    if (h.side !== 'hero' || !h.alive) continue;
    const e = s.hx[h.id];
    e.cd = e.cd.map((c) => Math.max(0, c - dt)) as HeroExt['cd'];
    e.swing = Math.max(0, e.swing - dt * 4);
    e.boostT += dt;
    if (e.boostT >= BOOST_EVERY) {
      e.boostT = 0;
      h.boost = Math.min(MAX_BOOST, h.boost + 1);
    }
    if (h.taunt > 0) h.taunt = Math.max(0, h.taunt - dt);
    if (h.owner === null && fighting) aiHero(s, h, dt);
    h.ox = h.facing * e.swing * 0.35;
    h.oz = 0;
  }
  if (fighting) for (const d of aliveDinos(s.units)) dinoStep(s, d, dt);
  stepProjectiles(s, dt);
  stepTraps(s, dt);
  separate(s);
  for (const u of s.units) u.status = statusOf(s, u);
  if (fighting) checkEnd(s);
}

function statusOf(s: RtState, u: Unit): string {
  if (!u.alive) return 'down';
  const bits: string[] = [];
  if (u.side === 'hero') {
    const e = s.hx[u.id];
    if (e.charge) bits.push(`charging +${chargeBoost(u, e)}`);
    if (u.taunt > 0) bits.push(`taunt ${Math.ceil(u.taunt)}s`);
    if (u.owner === null) bits.push('AI');
  } else {
    const e = s.dx[u.id];
    if (u.broken) bits.push(`BROKEN ${Math.ceil(e.brokenT)}s`);
    else if (e.stun > 0) bits.push('stunned');
    else if (e.windup) bits.push(e.windup.atk.name + '!');
  }
  return bits.join(' ');
}

const chargeBoost = (h: Unit, e: HeroExt) => (e.charge ? Math.min(MAX_SPEND, Math.floor(h.boost), Math.floor(e.charge.t / CHARGE_STEP)) : 0);

// ---------- Heroes ----------

function playerHero(s: RtState, h: Unit, inp: PlayerInput, dt: number, fighting: boolean) {
  const e = s.hx[h.id];
  const slow = e.charge ? 0.45 : 1;
  move(h, inp.moveX * HERO_SPEED * slow * dt, inp.moveZ * HERO_SPEED * slow * dt);
  if (inp.moveX !== 0) h.facing = inp.moveX < 0 ? -1 : 1;
  if (!fighting) return;
  if (inp.pressed.a) useAbility(s, h, 0, 0);
  for (const slot of [1, 2] as const) {
    const btn = slot === 1 ? 'b' : 'c';
    if (inp.pressed[btn] && !e.charge && e.cd[slot] <= 0) e.charge = { slot, t: 0 };
    if (e.charge?.slot === slot) {
      if (inp.held[btn]) e.charge.t += dt;
      if (inp.released[btn] || !inp.held[btn]) {
        const boost = chargeBoost(h, e);
        e.charge = null;
        useAbility(s, h, slot, boost);
      }
    }
  }
}

function abilityOf(h: Unit, slot: number): AbilityDef {
  const d = HEROES[h.def as HeroId];
  return slot === 0 ? d.basic : d.abilities[slot - 1];
}

function nearestDino(s: RtState, from: Unit, maxRange = 99): Unit | undefined {
  let best: Unit | undefined;
  let bd = maxRange;
  for (const d of aliveDinos(s.units)) {
    const r = dist(from, d) - DINOS[d.def as DinoKind].size;
    if (r < bd) {
      bd = r;
      best = d;
    }
  }
  return best;
}

function useAbility(s: RtState, h: Unit, slot: number, wantBoost: number): boolean {
  const e = s.hx[h.id];
  if (e.cd[slot] > 0) return false;
  const ab = abilityOf(h, slot);
  const target = nearestDino(s, h, ab.range + 0.5);
  if (ab.effect === 'attack' && !target && !ab.shot) {
    // Melee whiff still swings.
    e.cd[slot] = ab.cooldown * 0.5;
    e.swing = 1;
    return false;
  }
  if (ab.effect === 'attack' && !target) return false;
  const boost = slot === 0 ? 0 : spendBoost(s, h, wantBoost);
  e.cd[slot] = ab.cooldown;
  e.swing = 1;
  if (target) h.facing = target.x < h.x ? -1 : 1;
  if (slot > 0) s.events.push({ t: 'cast', actor: h.id, text: ab.name + (boost ? ` +${boost}` : '') });
  const bh = boostedHits(ab, boost);
  const n = bh.hits;
  if (ab.effect === 'heal') {
    for (const o of aliveHeroes(s.units)) healHero(s, o, bh.power);
    say(s, `${h.name}: Heal${boost ? ' +' + boost : ''}`);
  } else if (ab.effect === 'taunt') {
    h.taunt = 4 + 2 * boost;
    say(s, `${h.name} taunts for ${h.taunt}s.`);
  } else if (ab.shot === 'trap') {
    // Lay traps in a fan in front of the trapper, toward the target.
    const tx = target!.x;
    const tz = target!.z;
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * 0.9;
      s.traps.push({ id: s.nextId++, x: (h.x + tx) / 2 + off * 0.3, z: (h.z + tz) / 2 + off, power: ab.power, life: 12 });
    }
    say(s, `${h.name}: ${n} spike trap${n > 1 ? 's' : ''}`);
  } else if (ab.shot) {
    const targets = ab.target === 'allDinos' ? aliveDinos(s.units).filter((d) => dist(h, d) < ab.range + 1) : [target!];
    for (const t of targets)
      for (let i = 0; i < n; i++)
        s.projectiles.push({
          id: s.nextId++,
          x: h.x,
          z: h.z,
          target: t.id,
          kind: ab.shot,
          delay: i * 0.12,
          type: ab.type,
          power: bh.power,
          stun: ab.stun ? 1.5 + 0.75 * boost : 0,
          trap: false,
        });
  } else {
    // Melee: hits every Dino in reach in front of the Hero.
    for (const d of aliveDinos(s.units)) {
      const r = dist(h, d) - DINOS[d.def as DinoKind].size;
      if (r > ab.range || (d.x - h.x) * h.facing < -0.3) continue;
      for (let i = 0; i < n; i++) hitAndBreak(s, d, { type: ab.type, power: bh.power }, 0);
    }
  }
  return true;
}

function hitAndBreak(s: RtState, d: Unit, ab: { type?: AbilityDef['type']; power: number }, stun: number) {
  if (!d.alive) return;
  const broke = hitDino(s, d, ab.type!, ab.power, false);
  const e = s.dx[d.id];
  if (broke) {
    e.brokenT = BREAK_TIME;
    e.windup = null;
  }
  if (stun > 0 && d.alive && !d.broken) {
    e.stun = Math.max(e.stun, stun);
    e.windup = null;
  }
}

function aiHero(s: RtState, h: Unit, dt: number) {
  const e = s.hx[h.id];
  const target = nearestDino(s, h);
  if (!target) return;
  const ranged = h.def === 'archer' || h.def === 'shaman';
  const want = ranged ? 4.5 : DINOS[target.def as DinoKind].size + 0.9;
  const d = dist(h, target);
  let mx = 0;
  let mz = 0;
  if (d > want + 0.3) {
    mx = (target.x - h.x) / d;
    mz = (target.z - h.z) / d;
  } else if (ranged && d < want - 1) {
    mx = (h.x - target.x) / d;
    mz = (h.z - target.z) / d;
  }
  // Step out of telegraphed attacks.
  for (const dn of aliveDinos(s.units)) {
    const w = s.dx[dn.id].windup;
    // AI reacts late (after 40% of the windup), so it does not dodge everything.
    if (!w || w.t < w.atk.windup * 0.4) continue;
    const c = w.atk.centered ? dn : w;
    const r = dist(h, c);
    if (r < w.atk.radius + 0.3) {
      mx = (h.x - c.x) / (r || 1);
      mz = (h.z - c.z) / (r || 1);
    }
  }
  move(h, mx * HERO_SPEED * 0.85 * dt, mz * HERO_SPEED * 0.85 * dt);
  if (Math.abs(mx) > 0.1) h.facing = mx < 0 ? -1 : 1;
  e.aiThink -= dt;
  if (e.aiThink > 0) return;
  e.aiThink = 0.25 + Math.random() * 0.25;
  h.facing = target.x < h.x ? -1 : 1;
  const boost = h.boost >= 4 ? 1 : 0;
  const hurt = aliveHeroes(s.units).some((o) => o.hp < o.maxHp * 0.55);
  const reach = d - DINOS[target.def as DinoKind].size;
  const can = (slot: number) => abilityOf(h, slot).effect !== 'attack' || reach <= abilityOf(h, slot).range;
  if (h.def === 'shaman' && hurt && useAbility(s, h, 2, boost)) return;
  if (h.def === 'tank' && d < 5 && useAbility(s, h, 2, 0)) return;
  if ((h.def === 'archer' || h.def === 'trapper') && can(2) && Math.random() < 0.4 && useAbility(s, h, 2, boost)) return;
  if (can(1) && Math.random() < 0.6 && useAbility(s, h, 1, boost)) return;
  if (can(0)) useAbility(s, h, 0, 0);
}

function move(u: Unit, dx: number, dz: number) {
  u.x = Math.min(ARENA.maxX, Math.max(ARENA.minX, u.x + dx));
  u.z = Math.min(ARENA.maxZ, Math.max(ARENA.minZ, u.z + dz));
}

// ---------- Dinos ----------

function dinoStep(s: RtState, d: Unit, dt: number) {
  const e = s.dx[d.id];
  const def = DINOS[d.def as DinoKind];
  e.swing = Math.max(0, e.swing - dt * 3);
  d.ox = d.facing * e.swing * 0.5;
  if (d.broken) {
    e.brokenT -= dt;
    if (e.brokenT <= 0) recoverDino(s, d);
    return;
  }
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
      for (const h of aliveHeroes(s.units)) if (dist(h, c) < atk.radius + 0.3) hitHero(s, h, atk.power, false);
      e.swing = 1;
      e.windup = null;
      e.cd = 1.3 + Math.random() * 0.9;
    }
    return;
  }
  const heroesAlive = aliveHeroes(s.units);
  const taunter = heroesAlive.find((h) => h.taunt > 0 && dist(h, d) < 9);
  let target = taunter;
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
  if (r > atk.reach) {
    move(d, ((target.x - d.x) / r) * def.moveSpeed * dt, ((target.z - d.z) / r) * def.moveSpeed * dt);
  } else if (e.cd <= 0) {
    e.windup = { atk, t: 0, x: target.x, z: target.z };
    e.attackIdx++;
  }
}

// ---------- Projectiles, traps, spacing ----------

function stepProjectiles(s: RtState, dt: number) {
  s.projectiles = s.projectiles.filter((p) => {
    const t = unit(s, p.target);
    if (!t || !t.alive) return false;
    if (p.delay > 0) {
      p.delay -= dt;
      return true;
    }
    const r = dist(p, t);
    const step = 11 * dt;
    if (r <= step + 0.3) {
      hitAndBreak(s, t, { type: p.type, power: p.power }, p.stun);
      return false;
    }
    p.x += ((t.x - p.x) / r) * step;
    p.z += ((t.z - p.z) / r) * step;
    return true;
  });
}

function stepTraps(s: RtState, dt: number) {
  s.traps = s.traps.filter((tr) => {
    tr.life -= dt;
    if (tr.life <= 0) return false;
    for (const d of aliveDinos(s.units)) {
      if (dist(tr, d) < DINOS[d.def as DinoKind].size + 0.35) {
        hitAndBreak(s, d, { type: 'trap', power: tr.power }, 1.2);
        return false;
      }
    }
    return true;
  });
}

function separate(s: RtState) {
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

function checkEnd(s: RtState) {
  if (!aliveHeroes(s.units).length) {
    s.phase = 'lost';
    s.events.push({ t: 'end', won: false });
    say(s, 'The Party is down. Press R to restart.');
    return;
  }
  if (aliveDinos(s.units).length) return;
  if (s.wave === 0) {
    s.wave = 1;
    s.units = s.units.filter((u) => u.side === 'hero');
    s.projectiles = [];
    s.traps = [];
    spawn(s, 1);
    s.phase = 'intro';
    s.introT = 1.6;
    s.events.push({ t: 'wave', wave: 1, text: 'Wave 2: Big Rex' });
    say(s, 'Big Rex enters. Find its weaknesses.');
    return;
  }
  s.phase = 'won';
  s.events.push({ t: 'end', won: true });
  say(s, 'Victory! Press R to restart.');
}

// For the renderer: telegraphed Dino attacks (ground circles).
export function dangerZones(s: RtState): { x: number; z: number; r: number; k: number }[] {
  const out: { x: number; z: number; r: number; k: number }[] = [];
  for (const d of aliveDinos(s.units)) {
    const w = s.dx[d.id].windup;
    if (!w) continue;
    const c = w.atk.centered ? d : w;
    out.push({ x: c.x, z: c.z, r: w.atk.radius, k: w.t / w.atk.windup });
  }
  return out;
}

// For the HUD: cooldown fraction (0 = ready) per slot.
export function cooldowns(s: RtState, h: Unit): number[] {
  const e = s.hx[h.id];
  return [0, 1, 2].map((i) => e.cd[i] / abilityOf(h, i).cooldown);
}
