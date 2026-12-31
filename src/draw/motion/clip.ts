// From key poses to drawings: what gives an attack weight and life.
//   1. Key poses sit on whole frames, so the strongest poses are always drawn.
//   2. An attack has three parts: start, strike, recovery.
//   3. A hit holds the picture for some frames. A miss does not.
//   4. Code moves the soft parts (hair, beard, fur, cape, tail, gut, ferns) with springs. No key pose sets them.
import type { Pose as DinoPose, Skeleton } from '../dinos/skeleton.ts';
import { BUILDS, type Hero } from '../heroes/body.ts';
import type { Expr } from '../heroes/faces.ts';
import type { Trail } from '../heroes/place.ts';
import { HOLD, joints, REST, type Hold, type Pose } from '../heroes/skeleton.ts';

export const FPS = 12;
export const HIT_HOLD = 2; // frames that a hit stands still
const PUSH = 1.35; // how much further from the rest pose than written
const STRETCH = 2; // how much stronger the stretch and squash
const OVERLAP = 2.2; // how much the soft parts follow late

// How a pose is reached. out: jumps there, then slows down. in: speeds up. drift: a slow, even move, for a pose that stands. both: starts and ends slowly.
type Ease = 'out' | 'in' | 'drift' | 'both';
interface Cue {
  f: number;
  ease?: Ease;
  face?: Expr;
  stomp?: boolean; // dust
  tremble?: number;
  aside?: number; // how many steps of 45 degrees the character has turned to the side, so the face shows
}
/** move = units forward on the ground, rise = units above it. flip = the body turns over backwards, in degrees.
 *  sink = lower than standing, for a body on the ground. glow = 0..1, the light on the staff. */
export type HeroPose = Pose & { move?: number; rise?: number; flip?: number; sink?: number; glow?: number };
export type HeroKey = Partial<HeroPose> & Cue;
/** Channels: see the Pose of a Dino. hang = where a body in the jaws points: 0 = away from the Dino, -90 = down. hang.w = sideways. */
export type DinoKey = Cue & { [channel: string]: number | string | boolean | undefined };
interface Move<K> {
  start: K[]; // f = frame from the start
  strike: K[]; // f = frame before the hit, 0 = the hit
  recover: K[]; // f = frame after the hit
}
export type HeroMove = Move<HeroKey> & { rest?: Partial<Pose> };
export type DinoMove = Move<DinoKey>;

interface Body {
  scale: number;
  skeleton: Skeleton;
}

type Flat = Record<string, number>;
const flat = (p: object): Flat => {
  const o: Flat = {};
  for (const [k, v] of Object.entries(p)) {
    if (Array.isArray(v)) v.forEach((x, i) => (o[`${k}:${i}`] = x));
    else if (typeof v === 'number') o[k] = v;
  }
  return o;
};
const unflat = (f: Flat): HeroPose => {
  const o: any = {};
  for (const [k, v] of Object.entries(f)) {
    const [n, i] = k.split(':');
    if (i === undefined) o[n] = v;
    else (o[n] ??= [])[+i] = v;
  }
  return o;
};
const STRETCHED = ['sx', 'sy', 'reach', 'long', 'head.x', 'neck.x', 'chest.x'];
const PUSHED = /^(hip|torso|spin|head|squash|hips\.[xyp]|(chest|neck|head|jaw|tail1)\.p)(:|$)/;
const EASE: Record<Ease, (u: number) => number> = { out: (u) => 1 - (1 - u) ** 3, in: (u) => u ** 3, drift: (u) => u, both: (u) => u * u * (3 - 2 * u) };

interface Timed extends Cue {
  pose: Flat;
}
interface Timeline {
  keys: Timed[];
  strike: number; // the last frame of the start pose
  hit: number;
  end: number;
}
function timeline(m: Move<HeroKey | DinoKey>, rest: Flat): Timeline {
  const fit = (k: HeroKey | DinoKey, f: number): Timed => {
    const { f: _, ease, face, stomp, tremble, aside, ...own } = k;
    const pose = { ...rest, ...flat(own) };
    for (const n of Object.keys(pose)) {
      const r = rest[n] ?? 0;
      if (STRETCHED.includes(n)) pose[n] = r + (pose[n] - r) * STRETCH;
      else if (PUSHED.test(n)) pose[n] = r + (pose[n] - r) * PUSH;
    }
    return { f, ease, face, stomp, tremble, aside, pose };
  };
  const start = m.start.map((k) => fit(k, k.f));
  const strike = start[start.length - 1].f;
  const hit = strike + m.strike[0].f + 1;
  const keys = [...start, ...m.strike.map((k) => fit(k, hit - k.f)), ...m.recover.map((k) => fit(k, hit + k.f))];
  return { keys, strike, hit, end: keys[keys.length - 1].f };
}
function bodyAt(tl: Timeline, f: number): { pose: Flat; key: Timed; u: number } {
  let i = 0;
  while (i < tl.keys.length - 2 && f > tl.keys[i + 1].f) i++;
  const [a, b] = [tl.keys[i], tl.keys[i + 1]];
  const u = Math.min(1, Math.max(0, (f - a.f) / (b.f - a.f || 1)));
  const e = EASE[b.ease ?? 'both'](u);
  const pose: Flat = {};
  for (const n of new Set([...Object.keys(a.pose), ...Object.keys(b.pose)])) pose[n] = (a.pose[n] ?? 0) + ((b.pose[n] ?? 0) - (a.pose[n] ?? 0)) * e;
  return { pose, key: b, u };
}

export type Phase = 'start' | 'strike' | 'hit' | 'hold' | 'recover';
export interface Drawing<P> {
  at: number; // seconds
  phase: Phase;
  t: number; // 0..1 of the whole attack
  move: number; // units forward on the ground
  rise: number; // units above the ground
  aside: number; // steps of 45 degrees
  face?: Expr;
  pose: P;
  trail?: Trail; // of the weapon
}
export interface Clip<P> {
  drawings: Drawing<P>[];
  dur: number;
  hit: number; // seconds
  events: { at: number; kind: 'stomp' | 'hit'; i: number; move: number }[]; // i = the drawing in which it starts
}
export interface ClipOptions {
  hits: boolean;
  slow?: boolean; // slow motion: more drawings in the strike
}

/** The time of the drawings, in frames. The hit holds: time goes on, but the body stands still. */
function schedule(tl: Timeline, hold: number, slow?: boolean): { r: number; f: number }[] {
  const out: { r: number; f: number }[] = [];
  for (let r = 0; r < tl.end + hold; r += r < tl.strike || r >= tl.hit ? 1 : slow ? 0.25 : 0.5) out.push({ r, f: r <= tl.hit ? r : Math.max(tl.hit, r - hold) });
  return out;
}

const DT = 1 / 240;
/** One soft part on a spring. It stays behind when its anchor speeds up, and swings past when the anchor stops. */
class Spring {
  q: number[];
  v: number[];
  w: number; // how fast it swings
  z: number; // how soon it stops. Below 1 it swings past.
  max: number; // units
  constructor(w: number, z: number, max: number, n = 3) {
    [this.w, this.z, this.max, this.q, this.v] = [w, z, max, Array(n).fill(0), Array(n).fill(0)];
  }
  /** `jump` = change of the speed of the anchor in this step */
  step(jump: number[]) {
    for (let i = 0; i < this.q.length; i++) {
      this.v[i] += (-this.w * this.w * this.q[i] - 2 * this.z * this.w * this.v[i]) * DT - jump[i];
      this.q[i] += this.v[i] * DT;
    }
  }
  get(k: number): number[] {
    const l = Math.hypot(...this.q) * k || 1e-6;
    const lim = this.max * Math.max(1, k * 0.8);
    return this.q.map((x) => (x * k * lim * Math.tanh(l / lim)) / l);
  }
}
/** An angle that follows its target late, and swings past it. */
class Late {
  y: number;
  v = 0;
  w: number;
  z: number;
  constructor(w: number, z: number, y: number) {
    [this.w, this.z, this.y] = [w, z, y];
  }
  step(x: number, push = 0) {
    this.v += (this.w * this.w * (x - this.y) - 2 * this.z * this.w * this.v) * DT + push * DT;
    return (this.y += this.v * DT);
  }
}

type Soft = (body: Flat) => () => Flat; // one step of the springs. The result reads the soft channels.
function heroSoft(hold: Hold, shoulder: number, k: number): Soft {
  const parts = { hair: new Spring(17, 0.3, 9), beard: new Spring(14, 0.28, 10), fur: new Spring(22, 0.4, 4), cloth: new Spring(11, 0.35, 24) };
  let last: Record<string, number[]> | null = null;
  let speed: Record<string, number[]> = {};
  return (body) => {
    const p = unflat(body);
    const J = joints(p, hold, shoulder);
    const a = (p.spin * Math.PI) / 180;
    const h = (p.head * Math.PI) / 180;
    const neck = [J.neck[0] + (body.move ?? 0), J.neck[1] + (body.rise ?? 0), J.neck[2]];
    const now: Record<string, number[]> = {
      hair: [neck[0] + Math.sin(h) * 40, neck[1] + Math.cos(h) * 40, neck[2]],
      beard: [neck[0] - Math.sin(h) * 6, neck[1], neck[2]],
      fur: neck,
      cloth: [neck[0] - 14 * Math.cos(a), neck[1], neck[2] + 14 * Math.sin(a)], // a point on the back, so a turn swings it
    };
    for (const [n, s] of Object.entries(parts)) {
      const v = last ? now[n].map((x, i) => (x - last![n][i]) / DT) : [0, 0, 0];
      s.step(v.map((x, i) => x - (speed[n]?.[i] ?? 0)));
      speed[n] = v;
    }
    last = now;
    return () => flat(Object.fromEntries(Object.entries(parts).map(([n, s]) => [n, s.get(k)])));
  };
}
function dinoSoft(d: Body, k: number): Soft {
  const heavy = Math.min(1, 1.25 / Math.sqrt(d.scale)); // a large body swings slower
  const g = (p: Flat, n: string) => p[n] ?? 0;
  const chain = ['tail1', 'tail2', 'tail3'];
  let late: Record<string, Late> | null = null;
  const belly = new Spring(16 * heavy, 0.2, 7, 2);
  const fern = new Spring(15, 0.22, 11, 2);
  let last: number[] | null = null;
  let speed = [0, 0];
  return (body) => {
    const world: Flat = {};
    let [p, w] = [g(body, 'hips.p'), g(body, 'hips.w')];
    for (const n of chain) [world[n + '.p'], world[n + '.w']] = [(p += g(body, n + '.p')), (w += g(body, n + '.w'))];
    const chest = g(body, 'hips.p') + g(body, 'chest.p');
    for (const n of ['armL', 'armR']) world[n + '.p'] = chest + g(body, n + '.p');
    const stiff: Flat = { tail1: 15, tail2: 11.5, tail3: 9, armL: 20, armR: 18 };
    late ??= Object.fromEntries(Object.entries(world).map(([n, v]) => [n, new Late(stiff[n.split('.')[0]] * heavy, 0.32, v)]));
    const at = [g(body, 'hips.x') * d.skeleton.unit + g(body, 'move'), g(body, 'hips.y') * d.skeleton.unit + g(body, 'rise')];
    const v = last ? at.map((x, i) => (x - last![i]) / DT) : [0, 0];
    const jump = v.map((x, i) => x - speed[i]);
    [last, speed] = [at, v];
    belly.step(jump);
    fern.step(jump);
    for (const [n, l] of Object.entries(late)) l.step(world[n], n.startsWith('tail') && n.endsWith('.p') ? (jump[1] / DT / 60) * 57 * 0.35 : 0);
    return () => {
      const out: Flat = {};
      for (const axis of ['.p', '.w']) {
        let parent = g(body, 'hips' + axis);
        for (const n of chain) {
          const y = world[n + axis] + (late![n + axis].y - world[n + axis]) * k;
          out[n + axis] = y - parent;
          parent = y;
        }
      }
      for (const n of ['armL', 'armR']) out[n + '.p'] = Math.max(-60, Math.min(60, world[n + '.p'] + (late![n + '.p'].y - world[n + '.p']) * k - chest));
      [out['belly.x'], out['belly.y']] = belly.get(k);
      [out['fern.x'], out['fern.y']] = fern.get(k);
      return out;
    };
  };
}

function compile<P>(tl: Timeline, o: ClipOptions, soft: Soft, tremble: Flat, read: (p: Flat) => P, trail?: number): Clip<P> {
  const hold = o.hits ? HIT_HOLD : 0;
  const bodyTime = (r: number) => (r <= tl.hit ? r : Math.max(tl.hit, r - hold));
  const dur = (tl.end + hold) / FPS;
  let sim = 0; // the springs run in small steps through the real time, so they also move while the hit holds
  let late = soft(bodyAt(tl, 0).pose);
  const drawings = schedule(tl, hold, o.slow).map(({ r, f }): Drawing<P> => {
    for (; sim < r / FPS - 1e-9; sim += DT) late = soft(bodyAt(tl, bodyTime(sim * FPS)).pose);
    const { pose, key, u } = bodyAt(tl, f);
    const p: Flat = { ...pose, ...late() };
    if (key.tremble && f > 0) {
      const k = (Math.floor(r) % 2 ? 1 : -1) * key.tremble * (0.4 + 0.6 * u);
      for (const [n, v] of Object.entries(tremble)) p[n] = (p[n] ?? 0) + v * k;
    }
    const phase: Phase = f <= tl.strike ? 'start' : f < tl.hit ? 'strike' : r === tl.hit ? 'hit' : r <= tl.hit + hold ? 'hold' : 'recover';
    const face = tl.keys.filter((x, i) => x.face && (i === 0 || f > tl.keys[i - 1].f)).pop()?.face;
    const out: Drawing<P> = { at: r / FPS, phase, t: r / FPS / dur, move: p.move ?? 0, rise: p.rise ?? 0, aside: key.aside ?? 0, face, pose: read(p) };
    // The trail of the weapon: from the start pose to here. It gets shorter in the next drawing, and is then gone.
    const since = r - tl.hit;
    if (trail !== undefined && f > tl.strike && since < 2 - trail) out.trail = { from: unflat(bodyAt(tl, tl.strike).pose), u: since < 1 - trail ? 0.12 : 0.62 };
    return out;
  });
  const events: Clip<P>['events'] = [];
  for (const k of tl.keys) {
    const hit = k.f === tl.hit && o.hits;
    if (!hit && !k.stomp) continue;
    const r = k.f <= tl.hit ? k.f : k.f + hold;
    const i = drawings.findIndex((x) => x.at * FPS >= r - 1e-6);
    events.push({ at: drawings[i].at, kind: hit ? 'hit' : 'stomp', i, move: drawings[i].move });
  }
  return { drawings, dur, hit: tl.hit / FPS, events };
}

/** `trail` = how many frames before the hit the weapon stops. Without it, the weapon has no trail. */
export const heroClip = (hero: Hero, hold: Hold, m: HeroMove, o: ClipOptions, trail?: number): Clip<HeroPose> =>
  compile(timeline(m, flat({ ...REST, ...HOLD[hold], ...m.rest })), o, heroSoft(hold, BUILDS[hero.build].shoulder, OVERLAP), { 'hip:0': 0.7, 'weapon:0': 2.4, 'main:0': 0.5 }, unflat, trail);
/** `springs` = less than 1 for a soft part that the key poses set */
export const dinoClip = (d: Body, m: DinoMove, o: ClipOptions, springs = 1): Clip<DinoPose> =>
  compile(timeline(m, { sx: 1, sy: 1 }), o, dinoSoft(d, OVERLAP * springs), { 'hips.x': 0.7, 'head.p': 1.3, 'jaw.p': -2.4 }, (p) => p);

/** Two poses of a Hero that hangs by the legs: the arms hit around. `down` = how much the head is below the feet: hair, beard and fur then fall over the face. */
export const heldPose = (hold: Hold, i: number, down: number): HeroPose =>
  unflat({
    ...flat({ ...REST, ...HOLD[hold], grip: 0 }),
    ...flat(i % 2 ? { torso: 14, head: 10, main: [4, 20, 14], off: [18, 4, 12], weapon: [10, 30] } : { torso: -8, head: -12, main: [17, 6, 14], off: [2, 20, 12], weapon: [70, 30] }),
    ...flat({ hair: [0, 9 * down, 0], beard: [0, 9 * down, 0], fur: [0, 4 * down, 0], cloth: [0, 13 * down, 0], sy: 1.04 }),
  });
