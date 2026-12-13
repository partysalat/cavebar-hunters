// PROTOTYPE - throwaway. Combat data and rules shared by all variants (JK-6).
// No three.js imports here: the renderer reads this state, it does not own it.

export type DamageType = 'pierce' | 'blunt' | 'trap' | 'spirit';
export const DAMAGE_TYPES: DamageType[] = ['pierce', 'blunt', 'trap', 'spirit'];
export type HeroId = 'archer' | 'tank' | 'trapper' | 'shaman';
export const HERO_IDS: HeroId[] = ['archer', 'tank', 'trapper', 'shaman'];
export type DinoKind = 'raptor' | 'pachy' | 'rex';
export type PlayerIndex = 0 | 1;

export interface AbilityDef {
  name: string;
  effect: 'attack' | 'heal' | 'taunt';
  target: 'one' | 'allDinos' | 'self' | 'allHeroes';
  type?: DamageType;
  power: number; // damage or heal per hit
  shot?: 'arrow' | 'spirit' | 'trap' | 'bola'; // projectile look; no shot = melee lunge
  stun?: boolean; // Bola: delays the target
  // Boost adds one hit per point (Octopath). Attacks on all Dinos get +50% power per point instead,
  // so one Multi-shot cannot strip every shield at once.
  cooldown: number; // variant B only, seconds
  range: number; // variant B only, world units
}

export interface HeroDef {
  id: HeroId;
  name: string;
  hp: number;
  speed: number;
  basic: AbilityDef; // variant B basic attack
  abilities: [AbilityDef, AbilityDef];
}

export const HEROES: Record<HeroId, HeroDef> = {
  archer: {
    id: 'archer',
    name: 'Archer',
    hp: 70,
    speed: 9,
    basic: { name: 'Arrow', effect: 'attack', target: 'one', type: 'pierce', power: 5, shot: 'arrow', cooldown: 0.5, range: 7 },
    abilities: [
      { name: 'Pierce Shot', effect: 'attack', target: 'one', type: 'pierce', power: 13, shot: 'arrow', cooldown: 3, range: 8 },
      { name: 'Multi-shot', effect: 'attack', target: 'allDinos', type: 'pierce', power: 7, shot: 'arrow', cooldown: 6, range: 9 },
    ],
  },
  tank: {
    id: 'tank',
    name: 'Tank',
    hp: 120,
    speed: 5,
    basic: { name: 'Club', effect: 'attack', target: 'one', type: 'blunt', power: 7, cooldown: 0.55, range: 1.5 },
    abilities: [
      { name: 'Heavy Blow', effect: 'attack', target: 'one', type: 'blunt', power: 18, cooldown: 4, range: 1.8 },
      { name: 'Taunt', effect: 'taunt', target: 'self', power: 0, cooldown: 8, range: 8 },
    ],
  },
  trapper: {
    id: 'trapper',
    name: 'Trapper',
    hp: 85,
    speed: 8,
    basic: { name: 'Hammer', effect: 'attack', target: 'one', type: 'blunt', power: 6, cooldown: 0.5, range: 1.4 },
    abilities: [
      { name: 'Spike Trap', effect: 'attack', target: 'one', type: 'trap', power: 12, shot: 'trap', cooldown: 4, range: 6 },
      { name: 'Bola', effect: 'attack', target: 'one', type: 'blunt', power: 5, shot: 'bola', stun: true, cooldown: 6, range: 7 },
    ],
  },
  shaman: {
    id: 'shaman',
    name: 'Shaman',
    hp: 65,
    speed: 6,
    basic: { name: 'Spark', effect: 'attack', target: 'one', type: 'spirit', power: 4, shot: 'spirit', cooldown: 0.6, range: 7 },
    abilities: [
      { name: 'Spirit Bolt', effect: 'attack', target: 'one', type: 'spirit', power: 12, shot: 'spirit', cooldown: 3, range: 8 },
      { name: 'Heal', effect: 'heal', target: 'allHeroes', power: 14, cooldown: 7, range: 99 },
    ],
  },
};

export interface DinoAttack {
  name: string;
  power: number;
  area: 'one' | 'all';
  windup: number; // seconds of telegraph
  reach: number; // variant B: distance at which it starts the attack
  radius: number; // variant B: hit circle radius
  centered?: boolean; // variant B: circle around the Dino, not at the target
}

export interface DinoDef {
  kind: DinoKind;
  name: string;
  hp: number;
  speed: number;
  shields: number;
  weak: DamageType[];
  attacks: DinoAttack[];
  moveSpeed: number; // variant B
  size: number; // variant B body radius
}

export const DINOS: Record<DinoKind, DinoDef> = {
  raptor: {
    kind: 'raptor',
    name: 'Raptor',
    hp: 60,
    speed: 10,
    shields: 2,
    weak: ['pierce', 'trap'],
    attacks: [{ name: 'Bite', power: 14, area: 'one', windup: 0.55, reach: 1.3, radius: 0.9 }],
    moveSpeed: 3.2,
    size: 0.6,
  },
  pachy: {
    kind: 'pachy',
    name: 'Pachy',
    hp: 85,
    speed: 6,
    shields: 3,
    weak: ['spirit', 'blunt'],
    attacks: [{ name: 'Headbutt', power: 19, area: 'one', windup: 0.75, reach: 1.4, radius: 1 }],
    moveSpeed: 2.4,
    size: 0.65,
  },
  rex: {
    kind: 'rex',
    name: 'Big Rex',
    hp: 420,
    speed: 7,
    shields: 6,
    weak: ['blunt', 'trap'],
    attacks: [
      { name: 'Chomp', power: 32, area: 'one', windup: 0.9, reach: 2.2, radius: 1.4 },
      { name: 'Tail Sweep', power: 17, area: 'all', windup: 1.2, reach: 3, radius: 3.4, centered: true },
    ],
    moveSpeed: 1.9,
    size: 1.2,
  },
};

// One flat unit type for Heroes and Dinos. Both variants and the renderer read it.
export interface Unit {
  id: string;
  side: 'hero' | 'dino';
  def: HeroId | DinoKind;
  name: string;
  hp: number;
  maxHp: number;
  alive: boolean;
  x: number;
  z: number;
  ox: number; // animation offset (lunge), added by the renderer
  oz: number;
  facing: 1 | -1;
  // Hero
  boost: number;
  owner: PlayerIndex | null; // controller to Hero map. null = AI (variant B only)
  taunt: number; // A: Dino attacks left; B: seconds left
  // Dino
  shields: number;
  maxShields: number;
  weak: DamageType[];
  revealed: DamageType[];
  broken: boolean;
  status: string; // short status text for the HUD
  mp: number; // variant C only (Killer Moves cost MP); 0 elsewhere
  maxMp: number;
}

export const MAX_BOOST = 5;
export const MAX_SPEND = 3;

export function makeHero(id: HeroId, x: number, z: number): Unit {
  const d = HEROES[id];
  return {
    id,
    side: 'hero',
    def: id,
    name: d.name,
    hp: d.hp,
    maxHp: d.hp,
    alive: true,
    x,
    z,
    ox: 0,
    oz: 0,
    facing: 1,
    boost: 1,
    owner: 0,
    taunt: 0,
    shields: 0,
    maxShields: 0,
    weak: [],
    revealed: [],
    broken: false,
    status: '',
    mp: 0,
    maxMp: 0,
  };
}

export function makeDino(kind: DinoKind, id: string, x: number, z: number): Unit {
  const d = DINOS[kind];
  return {
    id,
    side: 'dino',
    def: kind,
    name: d.name,
    hp: d.hp,
    maxHp: d.hp,
    alive: true,
    x,
    z,
    ox: 0,
    oz: 0,
    facing: -1,
    boost: 0,
    owner: null,
    taunt: 0,
    shields: d.shields,
    maxShields: d.shields,
    weak: d.weak,
    revealed: [],
    broken: false,
    status: '',
    mp: 0,
    maxMp: 0,
  };
}

export type CombatEvent =
  | { t: 'damage'; target: string; amount: number; weak: boolean; timed: boolean; strong: boolean; blocked?: boolean }
  | { t: 'heal'; target: string; amount: number }
  | { t: 'break'; target: string }
  | { t: 'recover'; target: string }
  | { t: 'boostMax'; hero: string }
  | { t: 'timed'; target: string; player: PlayerIndex; ok: boolean; text: string }
  | { t: 'ko'; target: string }
  | { t: 'wave'; wave: number; text: string }
  | { t: 'end'; won: boolean }
  | { t: 'cast'; actor: string; text: string }
  // Variant C only: Rush Mode starts (on) or ends (off). PROTOTYPE - throwaway.
  | { t: 'rush'; hero: string; on: boolean };

export interface Sink {
  events: CombatEvent[];
  log: string[];
}

export function say(s: Sink, text: string) {
  s.log.push(text);
  if (s.log.length > 40) s.log.shift();
}

export const WEAK_MULT = 1.3;
export const BROKEN_MULT = 2;
export const TIMED_MULT = 1.5;

// Hits a Dino with one hit. Handles weakness, shields and Break.
// Returns true when this hit broke the Dino. The caller sets its own Break timer.
export function hitDino(s: Sink, d: Unit, type: DamageType, power: number, timed: boolean): boolean {
  if (!d.alive) return false;
  const weak = d.weak.includes(type);
  if (!d.revealed.includes(type)) d.revealed.push(type);
  let amount = power * (0.9 + Math.random() * 0.2);
  if (weak) amount *= WEAK_MULT;
  if (d.broken) amount *= BROKEN_MULT;
  if (timed) amount *= TIMED_MULT;
  amount = Math.max(1, Math.round(amount));
  d.hp = Math.max(0, d.hp - amount);
  s.events.push({ t: 'damage', target: d.id, amount, weak, timed, strong: weak || d.broken || amount >= 25 });
  let broke = false;
  if (weak && !d.broken && d.shields > 0) {
    d.shields--;
    if (d.shields === 0) {
      d.broken = true;
      broke = true;
      s.events.push({ t: 'break', target: d.id });
      say(s, `${d.name} is BROKEN!`);
    }
  }
  if (d.hp <= 0) killUnit(s, d);
  return broke;
}

export function recoverDino(s: Sink, d: Unit) {
  if (!d.broken) return;
  d.broken = false;
  d.shields = d.maxShields;
  s.events.push({ t: 'recover', target: d.id });
  say(s, `${d.name} recovers its shields.`);
}

// Returns the damage dealt (variant C fills the Rush gauge with it).
export function hitHero(s: Sink, h: Unit, power: number, blocked: boolean): number {
  if (!h.alive) return 0;
  let amount = power * (0.9 + Math.random() * 0.2);
  if (blocked) amount *= 0.5;
  if (h.def === 'tank' && h.taunt > 0) amount *= 0.5;
  amount = Math.max(1, Math.round(amount));
  h.hp = Math.max(0, h.hp - amount);
  s.events.push({ t: 'damage', target: h.id, amount, weak: false, timed: false, strong: amount >= 20, blocked });
  if (h.hp <= 0) killUnit(s, h);
  return amount;
}

export function healHero(s: Sink, h: Unit, power: number) {
  if (!h.alive) return;
  const amount = Math.min(h.maxHp - h.hp, Math.round(power));
  h.hp += amount;
  s.events.push({ t: 'heal', target: h.id, amount });
}

function killUnit(s: Sink, u: Unit) {
  u.alive = false;
  u.broken = false;
  u.taunt = 0;
  s.events.push({ t: 'ko', target: u.id });
  say(s, `${u.name} is down.`);
}

export function boostedHits(ab: AbilityDef, boost: number): { hits: number; power: number } {
  if (ab.effect !== 'attack') return { hits: 1, power: ab.power * (1 + boost) };
  if (ab.target === 'allDinos') return { hits: 1, power: ab.power * (1 + 0.5 * boost) };
  return { hits: 1 + boost, power: ab.power };
}

export function spendBoost(s: Sink, h: Unit, n: number): number {
  const spend = Math.max(0, Math.min(n, MAX_SPEND, Math.floor(h.boost)));
  h.boost -= spend;
  if (spend === MAX_SPEND) s.events.push({ t: 'boostMax', hero: h.id });
  return spend;
}

// Wave 0: three small Dinos. Wave 1: the big Dino.
export function spawnWave(wave: number, xBase: number): Unit[] {
  if (wave === 0)
    return [
      makeDino('raptor', 'raptor1', xBase, -2.2),
      makeDino('pachy', 'pachy', xBase + 1.2, 0.1),
      makeDino('raptor', 'raptor2', xBase, 2.4),
    ];
  return [makeDino('rex', 'rex', xBase + 0.8, 0)];
}

export const heroes = (units: Unit[]) => units.filter((u) => u.side === 'hero');
export const dinos = (units: Unit[]) => units.filter((u) => u.side === 'dino');
export const aliveDinos = (units: Unit[]) => units.filter((u) => u.side === 'dino' && u.alive);
export const aliveHeroes = (units: Unit[]) => units.filter((u) => u.side === 'hero' && u.alive);
