// PROTOTYPE - throwaway. Variant A rules: turn-based Break and Boost with timed hits (JK-6).
// Octopath Traveler (shields, weaknesses, Break, Boost) + Sea of Stars (timed hits and blocks).
// With atb = true, the turn order becomes ATB time gauges ("active": gauges run while menus are open).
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
  type PlayerIndex,
  type HeroId,
  type DinoKind,
} from './core';
import type { PlayerInput } from '../input';

export const WIN_EARLY = 0.16; // seconds before impact that count as a timed press
export const WIN_LATE = 0.06; // seconds after impact
const GAUGE_RATE = 1 / 22; // ATB gauge fill per second per speed point
const ATB_BREAK_TIME = 7; // seconds a Dino stays Broken in ATB mode

export interface Menu {
  hero: string;
  stage: 'ability' | 'target';
  ability: number;
  boost: number;
  target: number;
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
}

export interface TurnState extends Sink {
  variant: 'A';
  atb: boolean;
  units: Unit[];
  wave: number;
  round: number;
  queue: string[];
  current: string | null;
  gauges: Record<string, number>;
  waiting: string[];
  menus: [Menu | null, Menu | null];
  pending: Command[];
  action: Action | null;
  phase: 'intro' | 'fight' | 'won' | 'lost';
  introT: number;
  delay: number;
  time: number;
  brokenUntil: Record<string, number>;
  brokenT: Record<string, number>;
  delayed: Record<string, boolean>;
  rexTurn: number;
}

const HERO_POS: Record<HeroId, [number, number]> = {
  archer: [-4.4, -2.4],
  tank: [-3.2, -0.8],
  trapper: [-4.5, 0.9],
  shaman: [-3.6, 2.5],
};

const unit = (s: TurnState, id: string) => s.units.find((u) => u.id === id);

export function createTurn(atb: boolean, coop: boolean): TurnState {
  const s: TurnState = {
    variant: 'A',
    atb,
    units: [...HERO_IDS.map((id) => makeHero(id, ...HERO_POS[id])), ...spawnWave(0, 3)],
    wave: 0,
    round: 0,
    queue: [],
    current: null,
    gauges: {},
    waiting: [],
    menus: [null, null],
    pending: [],
    action: null,
    phase: 'intro',
    introT: 1.4,
    delay: 0,
    time: 0,
    brokenUntil: {},
    brokenT: {},
    delayed: {},
    rexTurn: 0,
    events: [],
    log: [],
  };
  for (const u of s.units) s.gauges[u.id] = Math.random() * 0.4;
  setCoopA(s, coop);
  s.events.push({ t: 'wave', wave: 0, text: 'Wave 1: three Dinos' });
  say(s, atb ? 'ATB mode: gauges run while you choose.' : 'Turn mode.');
  return s;
}

// Controller to Hero map. Solo: P1 owns all four. Co-op: P2 owns trapper and shaman.
export function setCoopA(s: TurnState, coop: boolean) {
  for (const u of s.units) if (u.side === 'hero') u.owner = coop && (u.def === 'trapper' || u.def === 'shaman') ? 1 : 0;
}

export function updateTurn(s: TurnState, dt: number, inputs: PlayerInput[]) {
  s.time += dt;
  if (s.phase === 'won' || s.phase === 'lost') return;
  if (s.phase === 'intro') {
    s.introT -= dt;
    if (s.introT <= 0) {
      s.phase = 'fight';
      if (!s.atb) startRound(s);
    }
    return;
  }
  refreshMenus(s);
  for (const p of [0, 1] as PlayerIndex[]) handlePlayer(s, p, inputs[p]);

  if (s.action) stepAction(s, dt);
  else if (s.delay > 0) s.delay -= dt;
  else if (s.atb) {
    stepGauges(s, dt);
    const next = s.pending.shift();
    if (next) startAction(s, next);
  } else if (s.waiting.length === 0) nextTurn(s);
  for (const u of s.units) u.status = statusOf(s, u);
}

function statusOf(s: TurnState, u: Unit): string {
  if (!u.alive) return 'down';
  const bits: string[] = [];
  if (u.broken) bits.push(s.atb ? `BROKEN ${Math.ceil(s.brokenT[u.id] ?? 0)}s` : 'BROKEN');
  if (u.taunt > 0) bits.push(`taunt ${u.taunt}`);
  if (s.waiting.includes(u.id)) bits.push('ready');
  if (s.pending.some((c) => c.actor === u.id)) bits.push('queued');
  if (s.action?.actor === u.id) bits.push('acting');
  return bits.join(' ');
}

// ---------- Turn order ----------

function startRound(s: TurnState) {
  s.round++;
  for (const u of s.units) {
    if (u.side === 'dino' && u.broken && s.round > (s.brokenUntil[u.id] ?? 0)) recoverDino(s, u);
    if (u.side === 'hero' && u.alive) u.boost = Math.min(MAX_BOOST, u.boost + 1);
  }
  const alive = s.units.filter((u) => u.alive);
  const spd = (u: Unit) => (u.side === 'hero' ? HEROES[u.def as HeroId].speed : DINOS[u.def as DinoKind].speed);
  const order = alive
    .map((u) => ({ u, k: spd(u) + Math.random() * 2 - (s.delayed[u.id] ? 100 : 0) }))
    .sort((a, b) => b.k - a.k);
  s.queue = order.map((o) => o.u.id);
  s.delayed = {};
  say(s, `Round ${s.round}. Boost +1 for each Hero.`);
}

function nextTurn(s: TurnState) {
  s.current = null;
  while (s.queue.length) {
    const u = unit(s, s.queue.shift()!);
    if (!u || !u.alive) continue;
    if (u.side === 'dino' && u.broken) {
      say(s, `${u.name} is Broken and loses its turn.`);
      s.events.push({ t: 'cast', actor: u.id, text: 'stunned' });
      s.delay = 0.6;
      return;
    }
    s.current = u.id;
    if (u.side === 'hero') s.waiting = [u.id];
    else startAction(s, { actor: u.id, ability: 0, targets: [], boost: 0 });
    return;
  }
  startRound(s);
}

function stepGauges(s: TurnState, dt: number) {
  for (const u of s.units) {
    if (!u.alive) continue;
    if (u.side === 'dino' && u.broken) {
      s.brokenT[u.id] = (s.brokenT[u.id] ?? 0) - dt;
      if (s.brokenT[u.id] <= 0) recoverDino(s, u);
      continue;
    }
    if (s.waiting.includes(u.id) || s.pending.some((c) => c.actor === u.id)) continue;
    const spd = u.side === 'hero' ? HEROES[u.def as HeroId].speed : DINOS[u.def as DinoKind].speed;
    s.gauges[u.id] = (s.gauges[u.id] ?? 0) + dt * spd * GAUGE_RATE;
    if (s.gauges[u.id] < 1) continue;
    if (u.side === 'hero') {
      s.gauges[u.id] = 1;
      s.waiting.push(u.id);
      u.boost = Math.min(MAX_BOOST, u.boost + 1);
    } else {
      s.gauges[u.id] = 0;
      s.pending.push({ actor: u.id, ability: 0, targets: [], boost: 0 });
    }
  }
}

// ---------- Menus and timed presses ----------

function refreshMenus(s: TurnState) {
  s.waiting = s.waiting.filter((id) => unit(s, id)?.alive);
  for (const p of [0, 1] as PlayerIndex[]) {
    const m = s.menus[p];
    if (m && (!s.waiting.includes(m.hero) || unit(s, m.hero)?.owner !== p)) s.menus[p] = null;
    if (!s.menus[p]) {
      const other = s.menus[p === 0 ? 1 : 0]?.hero;
      const id = s.waiting.find((w) => unit(s, w)?.owner === p && w !== other);
      if (id) s.menus[p] = { hero: id, stage: 'ability', ability: 0, boost: 0, target: 0 };
    }
  }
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
  const m = s.menus[p];
  if (!m) return;
  const h = unit(s, m.hero)!;
  const abilities = HEROES[h.def as HeroId].abilities;
  const targets = aliveDinos(s.units);
  if (inp.pressed.swap) {
    // Switch to another ready Hero of the same player (ATB with several ready Heroes).
    const mine = s.waiting.filter((w) => unit(s, w)?.owner === p);
    if (mine.length > 1) {
      const next = mine[(mine.indexOf(m.hero) + 1) % mine.length];
      s.menus[p] = { hero: next, stage: 'ability', ability: 0, boost: 0, target: 0 };
    }
    return;
  }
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
  const cmd: Command = { actor: m.hero, ability: m.ability, targets, boost: m.boost };
  s.waiting = s.waiting.filter((w) => w !== m.hero);
  s.menus[p] = null;
  if (s.atb) {
    s.gauges[m.hero] = 0;
    s.pending.push(cmd);
  } else startAction(s, cmd);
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

// ---------- Actions ----------

function startAction(s: TurnState, cmd: Command) {
  const actor = unit(s, cmd.actor);
  if (!actor || !actor.alive) return;
  if (actor.side === 'hero') {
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
      t: 0,
      end: hits[hits.length - 1].at + 0.55,
      hits,
      shots,
      pressers: actor.owner === null ? [] : [actor.owner],
      lunge: ab.effect === 'attack' && !ab.shot && target ? { x: target.x, z: target.z } : null,
      timedKind: 'hit',
    };
    s.events.push({ t: 'cast', actor: actor.id, text: s.action.label });
    say(s, `${actor.name}: ${s.action.label}${target ? ' -> ' + target.name : ''}`);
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
  const pressers = [...new Set(ids.map((id) => unit(s, id)!.owner).filter((o): o is PlayerIndex => o !== null))];
  const first = unit(s, ids[0])!;
  s.action = {
    actor: actor.id,
    label: atk.name,
    ability: null,
    attack: atk,
    boost: 0,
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
    s.current = null;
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
      if (h?.alive) hitHero(s, h, a.attack.power, h.owner !== null && hit.timedBy.includes(h.owner));
    }
    return;
  }
  const ab = a.ability!;
  const timed = actor.owner !== null && hit.timedBy.includes(actor.owner);
  if (ab.effect === 'heal') {
    for (const id of hit.targets) {
      const h = unit(s, id);
      if (h) healHero(s, h, boostedHits(ab, a.boost).power * (timed ? 1.25 : 1));
    }
  } else if (ab.effect === 'taunt') {
    actor.taunt = 2 + a.boost;
    say(s, `${actor.name} taunts. The next ${actor.taunt} Dino attacks hit the Tank for half damage.`);
  } else {
    for (const id of hit.targets) {
      const d = unit(s, id);
      if (!d?.alive) continue;
      const broke = hitDino(s, d, ab.type!, boostedHits(ab, a.boost).power, timed);
      if (broke) {
        s.brokenUntil[d.id] = s.round + 1;
        s.brokenT[d.id] = ATB_BREAK_TIME;
        s.gauges[d.id] = 0;
        s.pending = s.pending.filter((c) => c.actor !== d.id);
      }
      if (ab.stun && d.alive && !d.broken) {
        if (s.atb) s.gauges[d.id] = Math.max(0, (s.gauges[d.id] ?? 0) - 0.6);
        else if (s.queue.includes(d.id)) {
          s.queue = s.queue.filter((q) => q !== d.id);
          s.queue.push(d.id);
        } else s.delayed[d.id] = true;
        say(s, `${d.name} is tangled and acts later.`);
      }
    }
  }
}

function checkEnd(s: TurnState) {
  if (!aliveHeroes(s.units).length) {
    s.phase = 'lost';
    s.events.push({ t: 'end', won: false });
    say(s, 'The Party is down. Press R to restart.');
    return;
  }
  if (aliveDinos(s.units).length) return;
  if (s.wave === 0) {
    s.wave = 1;
    s.units = [...s.units.filter((u) => u.side === 'hero'), ...spawnWave(1, 3)];
    s.queue = [];
    s.waiting = [];
    s.pending = s.pending.filter((c) => unit(s, c.actor)?.side === 'hero');
    s.gauges.rex = 0;
    s.phase = 'intro';
    s.introT = 1.8;
    s.events.push({ t: 'wave', wave: 1, text: 'Wave 2: Big Rex' });
    say(s, 'Big Rex enters. Find its weaknesses.');
    return;
  }
  s.phase = 'won';
  s.events.push({ t: 'end', won: true });
  say(s, 'Victory! Press R to restart.');
}

// For the renderer: the next timing cue (seconds to impact, who presses, where).
export function timingCue(s: TurnState): { dt: number; targets: string[]; pressers: PlayerIndex[]; kind: 'hit' | 'block' } | null {
  const a = s.action;
  if (!a || !a.pressers.length) return null;
  const hit = a.hits.find((h) => !h.done);
  if (!hit) return null;
  return { dt: hit.at - a.t, targets: hit.targets, pressers: a.pressers, kind: a.timedKind };
}
