// PROTOTYPE - throwaway. Variant A rules: Lead Hero ATB with Break and Boost (JK-6).
// Octopath Traveler (shields, weaknesses, Break, Boost) + Sea of Stars (timed hits and blocks)
// + Dragon Age: Origins Party control (one lead Hero per player, AI stances, one-time orders).
// ATB time gauges are always on. Gauges stop while an action plays.
// Menus slow the fight to 25% for at most 3 s of real time per opening (see slowmo.ts).
// No three.js imports. The renderer reads TurnState and drains `events`.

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
  type DamageType,
  type PlayerIndex,
  type HeroId,
  type DinoKind,
} from './core';
import { makeSlowMo, stepSlowMo, type SlowMo } from './slowmo';
import type { PlayerInput } from '../input';

export const WIN_EARLY = 0.16; // game seconds before impact that count as a timed press
export const WIN_LATE = 0.06; // game seconds after impact
const GAUGE_RATE = 1 / 22; // ATB gauge fill per second per speed point
const BREAK_TIME = 7; // seconds a Dino stays Broken
// AI Heroes do no timed presses. They get the average result of a player who hits half the presses.
export const AI_HIT_MULT = 1.25; // between 1 (miss) and 1.5 (timed)
export const AI_BLOCK_MULT = 0.75; // between 1 (miss) and 0.5 (block)
// With three AI Heroes, an idle lead Hero still won every headless fight. Dinos act faster and hit harder
// in A so that the lead Hero matters. Break and Bola still take many Dino turns away.
const DINO_POWER = 1.7;
const DINO_SPEED = 1.6;

export type Stance = 'aggressive' | 'defensive' | 'support';
export const STANCES: Stance[] = ['aggressive', 'defensive', 'support'];
const START_STANCE: Record<HeroId, Stance> = { archer: 'aggressive', tank: 'defensive', trapper: 'aggressive', shaman: 'support' };

type OrderTarget = 'big' | 'low' | 'broken' | 'auto';
export interface OrderDef {
  label: string;
  ability: 0 | 1;
  target: OrderTarget;
  boost: 'none' | 'max';
}
export const ORDERS: Record<HeroId, OrderDef[]> = {
  archer: [
    { label: 'Pierce Shot the big Dino', ability: 0, target: 'big', boost: 'none' },
    { label: 'Multi-shot now', ability: 1, target: 'auto', boost: 'none' },
    { label: 'All Boost on a Broken Dino', ability: 0, target: 'broken', boost: 'max' },
  ],
  tank: [
    { label: 'Taunt', ability: 1, target: 'auto', boost: 'none' },
    { label: 'Heavy Blow the big Dino', ability: 0, target: 'big', boost: 'none' },
    { label: 'Heavy Blow, all Boost', ability: 0, target: 'broken', boost: 'max' },
  ],
  trapper: [
    { label: 'Bola (stun) the big Dino', ability: 1, target: 'big', boost: 'none' },
    { label: 'Spike Trap the big Dino', ability: 0, target: 'big', boost: 'none' },
    { label: 'Spike Trap the weakest Dino', ability: 0, target: 'low', boost: 'none' },
  ],
  shaman: [
    { label: 'Heal next', ability: 1, target: 'auto', boost: 'none' },
    { label: 'Heal with all Boost', ability: 1, target: 'auto', boost: 'max' },
    { label: 'Spirit Bolt the big Dino', ability: 0, target: 'big', boost: 'none' },
  ],
};

export interface Menu {
  hero: string;
  stage: 'ability' | 'target';
  ability: number;
  boost: number;
  target: number;
}
export interface Wheel {
  hero: string; // the AI Hero that gets the order
  option: number; // index in ORDERS[hero], or ORDERS.length = change stance
}
export interface Hit {
  at: number;
  targets: string[];
  done: boolean;
  timedBy: PlayerIndex[];
  lockedBy: PlayerIndex[];
}
export interface Shot {
  target: string;
  launch: number;
  at: number;
  kind: string;
}
export interface Action {
  actor: string;
  label: string;
  ability: AbilityDef | null;
  attack: DinoAttack | null;
  boost: number;
  ai: boolean; // AI Hero action: average timed result, no presses
  t: number;
  end: number;
  hits: Hit[];
  shots: Shot[];
  pressers: PlayerIndex[];
  lunge: { x: number; z: number } | null;
  timedKind: 'hit' | 'block';
}
interface Command {
  actor: string;
  ability: number;
  targets: string[];
  boost: number;
  ai: boolean; // decide when the action starts (AI Heroes and Dinos)
}

export interface TurnState extends Sink {
  variant: 'A';
  units: Unit[];
  wave: number;
  gauges: Record<string, number>;
  waiting: string[]; // lead Heroes with a full gauge
  menus: [Menu | null, Menu | null];
  wheels: [Wheel | null, Wheel | null];
  switches: [string | null, string | null]; // "switch to Hero X?" prompt, per player
  stances: Record<string, Stance>;
  orders: Record<string, OrderDef | null>;
  pending: Command[];
  action: Action | null;
  phase: 'intro' | 'fight' | 'won' | 'lost';
  introT: number;
  delay: number;
  time: number; // game time (slowed by menus)
  brokenT: Record<string, number>;
  rexTurn: number;
  slow: SlowMo;
}

const HERO_POS: Record<HeroId, [number, number]> = {
  archer: [-4.4, -2.4],
  tank: [-3.2, -0.8],
  trapper: [-4.5, 0.9],
  shaman: [-3.6, 2.5],
};

const unit = (s: TurnState, id: string) => s.units.find((u) => u.id === id);
const speedOf = (u: Unit) => (u.side === 'hero' ? HEROES[u.def as HeroId].speed : DINOS[u.def as DinoKind].speed);
export const leadOf = (s: TurnState, p: PlayerIndex) => s.units.find((u) => u.side === 'hero' && u.owner === p);

export function createTurn(coop: boolean): TurnState {
  const s: TurnState = {
    variant: 'A',
    units: [...HERO_IDS.map((id) => makeHero(id, ...HERO_POS[id])), ...spawnWave(0, 3)],
    wave: 0,
    gauges: {},
    waiting: [],
    menus: [null, null],
    wheels: [null, null],
    switches: [null, null],
    stances: {},
    orders: {},
    pending: [],
    action: null,
    phase: 'intro',
    introT: 1.4,
    delay: 0,
    time: 0,
    brokenT: {},
    rexTurn: 0,
    slow: makeSlowMo(),
    events: [],
    log: [],
  };
  for (const u of s.units) {
    s.gauges[u.id] = Math.random() * 0.4;
    if (u.side !== 'hero') continue;
    u.owner = u.def === 'tank' ? 0 : null;
    s.stances[u.id] = START_STANCE[u.def as HeroId];
    s.orders[u.id] = null;
  }
  setCoopA(s, coop);
  s.events.push({ t: 'wave', wave: 0, text: 'Wave 1: three Dinos' });
  say(s, 'You lead the Tank. The others act on their own.');
  return s;
}

// Controller to Hero map: each player leads one Hero. P2 takes the first free Hero.
export function setCoopA(s: TurnState, coop: boolean) {
  const p2 = leadOf(s, 1);
  if (!coop) {
    if (p2) p2.owner = null;
    return;
  }
  if (!p2) {
    const h = switchCandidates(s).find(() => true);
    if (h) setLead(s, 1, h.id);
  }
}

// Alive Heroes that no player leads.
export const switchCandidates = (s: TurnState) => s.units.filter((u) => u.side === 'hero' && u.alive && u.owner === null);

function setLead(s: TurnState, p: PlayerIndex, id: string) {
  const old = leadOf(s, p);
  const h = unit(s, id);
  if (!h || !h.alive || h.owner !== null) return;
  if (old) {
    old.owner = null;
    // A full gauge on the old lead now goes to the AI.
    if (s.waiting.includes(old.id)) {
      s.waiting = s.waiting.filter((w) => w !== old.id);
      s.gauges[old.id] = 0;
      s.pending.push({ actor: old.id, ability: 0, targets: [], boost: 0, ai: true });
    }
  }
  h.owner = p;
  s.orders[h.id] = null;
  // An AI action that has not started yet goes back to the player as a full gauge.
  if (s.pending.some((c) => c.actor === h.id)) {
    s.pending = s.pending.filter((c) => c.actor !== h.id);
    s.gauges[h.id] = 1;
    s.waiting.push(h.id);
  }
  s.menus[p] = null;
  say(s, `P${p + 1} now leads the ${h.name}.`);
  s.events.push({ t: 'cast', actor: h.id, text: `P${p + 1} lead` });
}

export function updateTurn(s: TurnState, realDt: number, inputs: PlayerInput[]) {
  if (s.phase === 'won' || s.phase === 'lost') return;
  refreshMenus(s, inputs);
  for (const p of [0, 1] as PlayerIndex[]) handlePlayer(s, p, inputs[p]);
  const open: [boolean, boolean] = [0, 1].map((p) => !!(s.menus[p] || s.wheels[p] || s.switches[p])) as [boolean, boolean];
  const dt = stepSlowMo(s.slow, realDt, open);
  s.time += dt;
  if (s.phase === 'intro') {
    s.introT -= dt;
    if (s.introT <= 0) s.phase = 'fight';
  } else if (s.action) stepAction(s, dt);
  else if (s.delay > 0) s.delay -= dt;
  else {
    stepGauges(s, dt);
    const next = s.pending.shift();
    if (next) startAction(s, next);
  }
  for (const u of s.units) u.status = statusOf(s, u);
}

function statusOf(s: TurnState, u: Unit): string {
  if (!u.alive) return 'down';
  const bits: string[] = [];
  if (u.broken) bits.push(`BROKEN ${Math.ceil(s.brokenT[u.id] ?? 0)}s`);
  if (u.side === 'hero' && u.owner === null) {
    bits.push(s.stances[u.id]);
    const o = s.orders[u.id];
    if (o) bits.push(`order: ${o.label}`);
  }
  if (u.taunt > 0) bits.push(`taunt ${u.taunt}`);
  if (s.waiting.includes(u.id)) bits.push('ready');
  if (s.pending.some((c) => c.actor === u.id)) bits.push('queued');
  if (s.action?.actor === u.id) bits.push('acting');
  return bits.join(' · ');
}

// ---------- ATB gauges ----------

function stepGauges(s: TurnState, dt: number) {
  for (const u of s.units) {
    if (!u.alive) continue;
    if (u.side === 'dino' && u.broken) {
      s.brokenT[u.id] = (s.brokenT[u.id] ?? 0) - dt;
      if (s.brokenT[u.id] <= 0) recoverDino(s, u);
      continue;
    }
    if (s.waiting.includes(u.id) || s.pending.some((c) => c.actor === u.id)) continue;
    s.gauges[u.id] = (s.gauges[u.id] ?? 0) + dt * speedOf(u) * GAUGE_RATE * (u.side === 'dino' ? DINO_SPEED : 1);
    if (s.gauges[u.id] < 1) continue;
    if (u.side === 'hero') u.boost = Math.min(MAX_BOOST, u.boost + 1);
    if (u.side === 'hero' && u.owner !== null) {
      s.gauges[u.id] = 1;
      s.waiting.push(u.id);
    } else {
      s.gauges[u.id] = 0;
      s.pending.push({ actor: u.id, ability: 0, targets: [], boost: 0, ai: true });
    }
  }
}

// ---------- Menus, order wheel, switch prompt, timed presses ----------

function refreshMenus(s: TurnState, inputs: PlayerInput[]) {
  // A lead Hero that went down: the player takes the next free Hero.
  for (const p of [0, 1] as PlayerIndex[]) {
    if (!inputs[p].joined) continue;
    const lead = leadOf(s, p);
    if (lead && lead.alive) continue;
    if (lead) lead.owner = null;
    const next = switchCandidates(s)[0];
    if (next) setLead(s, p, next.id);
  }
  s.waiting = s.waiting.filter((id) => {
    const u = unit(s, id);
    return u?.alive && u.owner !== null;
  });
  for (const p of [0, 1] as PlayerIndex[]) {
    const lead = leadOf(s, p);
    const ready = !!lead && s.waiting.includes(lead.id);
    const m = s.menus[p];
    if (m && (!ready || m.hero !== lead?.id)) s.menus[p] = null;
    if (!s.menus[p] && ready) s.menus[p] = { hero: lead!.id, stage: 'ability', ability: 0, boost: 0, target: 0 };
    const w = s.wheels[p];
    if (w && !unit(s, w.hero)?.alive) s.wheels[p] = null;
  }
}

function cycle<T>(list: T[], cur: T, d: number): T {
  if (!list.length) return cur;
  const i = list.indexOf(cur);
  return list[(i + d + list.length) % list.length];
}

function handlePlayer(s: TurnState, p: PlayerIndex, inp: PlayerInput) {
  if (!inp.joined) return;
  const a = s.action;
  // A press goes to the timing check when this player has a hit coming soon.
  if (inp.pressed.a && a && a.pressers.includes(p)) {
    const hit = a.hits.find((h) => !h.done);
    if (hit && a.t > hit.at - 0.8) {
      press(s, p);
      return;
    }
  }
  // Switch prompt: pick a Hero, confirm to switch. No cost.
  if (s.switches[p] !== null) {
    const ids = switchCandidates(s).map((u) => u.id);
    if (!ids.includes(s.switches[p]!)) s.switches[p] = ids[0] ?? null;
    if (inp.pressed.left || inp.pressed.up) s.switches[p] = cycle(ids, s.switches[p]!, -1);
    if (inp.pressed.right || inp.pressed.down) s.switches[p] = cycle(ids, s.switches[p]!, 1);
    if (inp.pressed.a && s.switches[p]) {
      setLead(s, p, s.switches[p]!);
      s.switches[p] = null;
    } else if (inp.pressed.b || inp.pressed.swap) s.switches[p] = null;
    return;
  }
  // Order wheel: left/right picks the AI Hero, up/down the order, confirm gives it.
  const w = s.wheels[p];
  if (w) {
    const ids = switchCandidates(s).map((u) => u.id);
    if (!ids.length) {
      s.wheels[p] = null;
      return;
    }
    if (!ids.includes(w.hero)) w.hero = ids[0];
    const h = unit(s, w.hero)!;
    const n = ORDERS[h.def as HeroId].length + 1;
    if (inp.pressed.left) w.hero = cycle(ids, w.hero, -1);
    if (inp.pressed.right) w.hero = cycle(ids, w.hero, 1);
    if (inp.pressed.up) w.option = (w.option + n - 1) % n;
    if (inp.pressed.down) w.option = (w.option + 1) % n;
    if (inp.pressed.a) {
      if (w.option < n - 1) {
        const o = ORDERS[h.def as HeroId][w.option];
        s.orders[h.id] = o;
        say(s, `P${p + 1} orders the ${h.name}: ${o.label}.`);
        s.events.push({ t: 'cast', actor: h.id, text: `order: ${o.label}` });
        s.wheels[p] = null;
      } else {
        s.stances[h.id] = cycle(STANCES, s.stances[h.id], 1);
        say(s, `${h.name} stance: ${s.stances[h.id]}.`);
      }
    } else if (inp.pressed.b || inp.pressed.c) s.wheels[p] = null;
    return;
  }
  if (inp.pressed.swap) {
    const c = switchCandidates(s)[0];
    if (c) s.switches[p] = c.id;
    return;
  }
  if (inp.pressed.c) {
    const c = switchCandidates(s)[0];
    if (c) s.wheels[p] = { hero: c.id, option: 0 };
    return;
  }
  const m = s.menus[p];
  if (!m) return;
  const h = unit(s, m.hero)!;
  const abilities = HEROES[h.def as HeroId].abilities;
  const targets = aliveDinos(s.units);
  if (m.stage === 'ability') {
    if (inp.pressed.up || inp.pressed.down) m.ability = (m.ability + 1) % abilities.length;
    const maxB = Math.min(MAX_SPEND, Math.floor(h.boost));
    if (inp.pressed.right) m.boost = Math.min(maxB, m.boost + 1);
    if (inp.pressed.left) m.boost = Math.max(0, m.boost - 1);
    if (inp.pressed.a) {
      const ab = abilities[m.ability];
      if (ab.target === 'one') {
        m.stage = 'target';
        m.target = Math.min(m.target, Math.max(0, targets.length - 1));
      } else commit(s, p, []);
    }
  } else {
    if (inp.pressed.left || inp.pressed.up) m.target = (m.target + targets.length - 1) % Math.max(1, targets.length);
    if (inp.pressed.right || inp.pressed.down) m.target = (m.target + 1) % Math.max(1, targets.length);
    if (inp.pressed.b) m.stage = 'ability';
    else if (inp.pressed.a && targets[m.target]) commit(s, p, [targets[m.target].id]);
  }
}

function commit(s: TurnState, p: PlayerIndex, targets: string[]) {
  const m = s.menus[p]!;
  s.waiting = s.waiting.filter((w) => w !== m.hero);
  s.menus[p] = null;
  s.gauges[m.hero] = 0;
  s.pending.push({ actor: m.hero, ability: m.ability, targets, boost: m.boost, ai: false });
}

function press(s: TurnState, p: PlayerIndex) {
  const a = s.action!;
  const hit = a.hits.find((h) => !h.done);
  if (!hit || hit.timedBy.includes(p) || hit.lockedBy.includes(p)) return;
  const d = a.t - hit.at;
  const target = hit.targets[0] ?? a.actor;
  if (d >= -WIN_EARLY && d <= WIN_LATE) {
    hit.timedBy.push(p);
    s.events.push({ t: 'timed', target, player: p, ok: true, text: a.timedKind === 'hit' ? 'Nice!' : 'Block!' });
  } else if (d < -WIN_EARLY) {
    hit.lockedBy.push(p);
    s.events.push({ t: 'timed', target, player: p, ok: false, text: 'too early' });
  }
}

// ---------- AI Heroes: stance, or a one-time order ----------

function bigDino(s: TurnState) {
  return aliveDinos(s.units).sort((a, b) => b.maxHp - a.maxHp || b.hp - a.hp)[0];
}
function lowDino(s: TurnState) {
  return aliveDinos(s.units).sort((a, b) => a.hp - b.hp)[0];
}
function brokenDino(s: TurnState) {
  return aliveDinos(s.units)
    .filter((d) => d.broken)
    .sort((a, b) => b.hp - a.hp)[0];
}
// Target pick for a damage type: a Broken Dino (aggressive only), then a known weakness with
// shields left, then a Dino whose weakness to this type is still unknown, then the weakest Dino.
function pickTarget(s: TurnState, type: DamageType, preferBroken: boolean) {
  const ds = aliveDinos(s.units);
  if (preferBroken) {
    const b = brokenDino(s);
    if (b) return b;
  }
  return (
    ds.find((d) => !d.broken && d.shields > 0 && d.weak.includes(type) && d.revealed.includes(type)) ??
    ds.find((d) => !d.broken && !d.revealed.includes(type)) ??
    lowDino(s)
  );
}

function aiDecide(s: TurnState, h: Unit): Omit<Command, 'actor' | 'ai'> {
  const id = h.def as HeroId;
  const abs = HEROES[id].abilities;
  const order = s.orders[h.id];
  if (order) {
    s.orders[h.id] = null;
    say(s, `${h.name} follows the order: ${order.label}.`);
    const ab = abs[order.ability];
    let t: Unit | undefined;
    if (ab.target === 'one')
      t =
        order.target === 'big'
          ? bigDino(s)
          : order.target === 'low'
            ? lowDino(s)
            : order.target === 'broken'
              ? (brokenDino(s) ?? pickTarget(s, ab.type!, true))
              : pickTarget(s, ab.type!, true);
    return { ability: order.ability, targets: t ? [t.id] : [], boost: order.boost === 'max' ? MAX_SPEND : 0 };
  }
  const st = s.stances[h.id];
  const hs = aliveHeroes(s.units);
  const hurt = Math.min(...hs.map((u) => u.hp / u.maxHp));
  const ds = aliveDinos(s.units);
  const atk = (slot: 0 | 1, t: Unit | undefined) => {
    const boost = st === 'aggressive' ? (t?.broken ? MAX_SPEND : h.boost >= 3 ? 1 : 0) : st === 'support' ? (t?.broken ? 2 : 0) : h.boost >= MAX_BOOST ? 1 : 0;
    return { ability: slot, targets: t ? [t.id] : [], boost };
  };
  const pick = (type: DamageType) => pickTarget(s, type, st === 'aggressive');
  switch (id) {
    case 'shaman': {
      // Boosted Heals out-healed every Dino, so the AI spends at most 1 Boost on a Heal.
      const at = st === 'support' ? 0.6 : st === 'defensive' ? 0.5 : 0.35;
      if (hurt < at) return { ability: 1, targets: [], boost: hurt < (st === 'support' ? 0.45 : 0.3) ? 1 : 0 };
      return atk(0, pick('spirit'));
    }
    case 'tank':
      if (h.taunt <= 0 && (st !== 'aggressive' || hurt < 0.5)) return { ability: 1, targets: [], boost: st === 'defensive' && h.boost >= 2 ? 1 : 0 };
      return atk(0, pick('blunt'));
    case 'trapper': {
      const big = bigDino(s);
      if (st !== 'aggressive' && big && !big.broken && Math.random() < 0.6) return atk(1, big);
      return atk(0, pick('trap'));
    }
    case 'archer': {
      const shielded = ds.filter((d) => !d.broken && d.shields > 0).length;
      if (ds.length >= 2 && shielded >= 2 && (st === 'support' || (st === 'aggressive' && Math.random() < 0.35))) return atk(1, undefined);
      return atk(0, pick('pierce'));
    }
  }
}

// ---------- Actions ----------

function startAction(s: TurnState, cmd: Command) {
  const actor = unit(s, cmd.actor);
  if (!actor || !actor.alive) return;
  if (actor.side === 'hero') {
    const ai = actor.owner === null;
    if (cmd.ai) Object.assign(cmd, aiDecide(s, actor));
    const ab = HEROES[actor.def as HeroId].abilities[cmd.ability];
    let target = cmd.targets.map((id) => unit(s, id)).find((u) => u?.alive);
    if (ab.target === 'one' && !target) target = aliveDinos(s.units)[0];
    if (ab.target === 'one' && !target) return;
    const boost = spendBoost(s, actor, cmd.boost);
    const n = boostedHits(ab, boost).hits;
    const first = ab.shot ? 0.8 : 0.65;
    const hits: Hit[] = [];
    const shots: Shot[] = [];
    for (let i = 0; i < n; i++) {
      const at = first + i * 0.28;
      const ids =
        ab.target === 'one'
          ? [target!.id]
          : ab.target === 'allDinos'
            ? aliveDinos(s.units).map((u) => u.id)
            : ab.target === 'self'
              ? [actor.id]
              : aliveHeroes(s.units).map((u) => u.id);
      hits.push({ at, targets: ids, done: false, timedBy: [], lockedBy: [] });
      if (ab.shot) for (const id of ids) shots.push({ target: id, launch: at - 0.35, at, kind: ab.shot });
    }
    s.action = {
      actor: actor.id,
      label: ab.name + (boost ? ` +${boost}` : ''),
      ability: ab,
      attack: null,
      boost,
      ai,
      t: 0,
      end: hits[hits.length - 1].at + 0.55,
      hits,
      shots,
      pressers: ai ? [] : [actor.owner!],
      lunge: ab.effect === 'attack' && !ab.shot && target ? { x: target.x, z: target.z } : null,
      timedKind: 'hit',
    };
    s.events.push({ t: 'cast', actor: actor.id, text: s.action.label });
    say(s, `${actor.name}${ai ? ' (AI)' : ''}: ${s.action.label}${target ? ' -> ' + target.name : ''}`);
    return;
  }
  // Dino
  const def = DINOS[actor.def as DinoKind];
  const atk = def.attacks.length > 1 ? def.attacks[s.rexTurn++ % def.attacks.length] : def.attacks[0];
  const heroesAlive = aliveHeroes(s.units);
  if (!heroesAlive.length) return;
  let ids: string[];
  if (atk.area === 'all') ids = heroesAlive.map((h) => h.id);
  else {
    const taunter = heroesAlive.find((h) => h.taunt > 0);
    if (taunter) {
      taunter.taunt--;
      ids = [taunter.id];
    } else ids = [heroesAlive[Math.floor(Math.random() * heroesAlive.length)].id];
  }
  const at = 0.45 + atk.windup * 0.7;
  // Only the owner of a hit Hero presses to block. AI Heroes get the average block.
  const pressers = [...new Set(ids.map((id) => unit(s, id)!.owner).filter((o): o is PlayerIndex => o !== null))];
  const first = unit(s, ids[0])!;
  s.action = {
    actor: actor.id,
    label: atk.name,
    ability: null,
    attack: atk,
    boost: 0,
    ai: true,
    t: 0,
    end: at + 0.55,
    hits: [{ at, targets: ids, done: false, timedBy: [], lockedBy: [] }],
    shots: [],
    pressers,
    lunge: atk.area === 'one' ? { x: first.x, z: first.z } : null,
    timedKind: 'block',
  };
  s.events.push({ t: 'cast', actor: actor.id, text: atk.name });
  say(s, `${actor.name}: ${atk.name}${atk.area === 'one' ? ' -> ' + first.name : ' (all Heroes)'}`);
}

function stepAction(s: TurnState, dt: number) {
  const a = s.action!;
  a.t += dt;
  const actor = unit(s, a.actor);
  if (actor && a.lunge) {
    const first = a.hits[0].at;
    const last = a.hits[a.hits.length - 1].at;
    const k =
      a.t < first - 0.1 ? Math.min(1, a.t / Math.max(0.1, first - 0.25)) : a.t < last + 0.1 ? 1 : Math.max(0, 1 - (a.t - last - 0.1) / 0.3);
    const dx = a.lunge.x - actor.x;
    const dz = a.lunge.z - actor.z;
    const dist = Math.hypot(dx, dz) || 1;
    const reach = Math.max(0, dist - 1.2);
    actor.ox = (dx / dist) * reach * k;
    actor.oz = (dz / dist) * reach * k;
  }
  for (const hit of a.hits) {
    if (hit.done || a.t < hit.at + WIN_LATE) continue;
    hit.done = true;
    resolveHit(s, a, hit);
  }
  if (a.t >= a.end) {
    if (actor) {
      actor.ox = 0;
      actor.oz = 0;
    }
    s.action = null;
    s.delay = 0.3;
    checkEnd(s);
  }
}

function resolveHit(s: TurnState, a: Action, hit: Hit) {
  const actor = unit(s, a.actor);
  if (!actor) return;
  if (a.attack) {
    for (const id of hit.targets) {
      const h = unit(s, id);
      if (!h?.alive) continue;
      const power = a.attack.power * DINO_POWER;
      if (h.owner === null) hitHero(s, h, power * AI_BLOCK_MULT, false);
      else hitHero(s, h, power, hit.timedBy.includes(h.owner));
    }
    return;
  }
  const ab = a.ability!;
  const owner = a.pressers[0];
  const timed = !a.ai && owner !== undefined && hit.timedBy.includes(owner);
  const mult = a.ai ? AI_HIT_MULT : 1;
  if (ab.effect === 'heal') {
    for (const id of hit.targets) {
      const h = unit(s, id);
      if (h) healHero(s, h, boostedHits(ab, a.boost).power * (a.ai ? 1.125 : timed ? 1.25 : 1));
    }
  } else if (ab.effect === 'taunt') {
    actor.taunt = 2 + a.boost;
    say(s, `${actor.name} taunts. The next ${actor.taunt} Dino attacks hit the Tank for half damage.`);
  } else {
    for (const id of hit.targets) {
      const d = unit(s, id);
      if (!d?.alive) continue;
      const broke = hitDino(s, d, ab.type!, boostedHits(ab, a.boost).power * mult, timed);
      if (broke) {
        s.brokenT[d.id] = BREAK_TIME;
        s.gauges[d.id] = 0;
        s.pending = s.pending.filter((c) => c.actor !== d.id);
      }
      if (ab.stun && d.alive && !d.broken) {
        s.gauges[d.id] = Math.max(0, (s.gauges[d.id] ?? 0) - 0.6);
        s.pending = s.pending.filter((c) => c.actor !== d.id);
        say(s, `${d.name} is tangled and acts later.`);
      }
    }
  }
}

function checkEnd(s: TurnState) {
  if (!aliveHeroes(s.units).length) {
    s.phase = 'lost';
    s.menus = [null, null];
    s.wheels = [null, null];
    s.switches = [null, null];
    s.events.push({ t: 'end', won: false });
    say(s, 'The Party is down. Press R to restart.');
    return;
  }
  if (aliveDinos(s.units).length) return;
  if (s.wave === 0) {
    s.wave = 1;
    s.units = [...s.units.filter((u) => u.side === 'hero'), ...spawnWave(1, 3)];
    s.pending = s.pending.filter((c) => unit(s, c.actor)?.side === 'hero');
    s.gauges.rex = 0;
    s.phase = 'intro';
    s.introT = 1.8;
    s.events.push({ t: 'wave', wave: 1, text: 'Wave 2: Big Rex' });
    say(s, 'Big Rex enters. Find its weaknesses.');
    return;
  }
  s.phase = 'won';
  s.menus = [null, null];
  s.wheels = [null, null];
  s.switches = [null, null];
  s.events.push({ t: 'end', won: true });
  say(s, 'Victory! Press R to restart.');
}

// For the renderer: the next timing cue (game seconds to impact, who presses, where).
export function timingCue(s: TurnState): { dt: number; targets: string[]; pressers: PlayerIndex[]; kind: 'hit' | 'block' } | null {
  const a = s.action;
  if (!a || !a.pressers.length) return null;
  const hit = a.hits.find((h) => !h.done);
  if (!hit) return null;
  // Block cue: only on the Heroes that a player owns.
  const targets = a.timedKind === 'block' ? hit.targets.filter((id) => unit(s, id)?.owner != null) : hit.targets;
  return { dt: hit.at - a.t, targets, pressers: a.pressers, kind: a.timedKind };
}
