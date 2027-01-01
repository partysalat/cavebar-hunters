// PROTOTYPE - throwaway (JK-35). An attack as a small scene, with the rules of JK-25 and JK-30: run, strike, reaction, die, effects.
// The camera moves only on a natural 20 and on a close miss. Ported from prototype/hero-skeleton, file dinosmain.ts.
import { look as capskull } from '../../src/content/dinos/capskull/look.ts';
import { look as honeyback } from '../../src/content/dinos/honeyback/look.ts';
import { look as nestNicker } from '../../src/content/dinos/nest-nicker/look.ts';
import {
  dinoAttackClip, dinoFeet, dinoPicture, dinoTargetClip, FLIGHT, FPS, FX_DRAWINGS, FX_RAMPS, fxItems, GHOST, HERO_ATTACKS, heroAttackClip, heroPicture, heroTargetClip, HEROES, HIT_HOLD, isHeld, SHOT_RAMPS, shotPicture, SPRITE_RES, UNITS, WEAPONS,
  type Armed, type Clip, type DinoLook, type Drawn, type HeroAttack, type HeroPose, type Weapon,
} from '../../src/draw/index.ts';
import type { HeroId } from '../../src/game/index.ts';
import { behind, dodgeTo, fx, gap, room, thrownTo, type Roll, type Unit } from './game.ts';
import type { V } from './input.ts';
import { liesOn } from './acts.ts';
import { cam, createSprite, drawing, picture } from './stage.ts';

type DinoPose = Parameters<typeof dinoFeet>[1];
export const DINOS: Record<string, DinoLook> = { capskull, honeyback, 'nest-nicker': nestNicker };
export const WEAPON: Record<HeroId, Weapon> = { borr: WEAPONS.club, ulf: WEAPONS.bow, tikk: WEAPONS.hammer, orm: WEAPONS.staff };
const ATTACK: Record<HeroId, HeroAttack> = { borr: HERO_ATTACKS.club, ulf: HERO_ATTACKS.bow, tikk: HERO_ATTACKS.club, orm: HERO_ATTACKS.staff };
/** When the attacker already stands at the target, the attack starts at this drawing and has no run. */
const NEAR: Record<string, number> = { borr: 7, tikk: 7, 'nest-nicker': 8, honeyback: 5 };
const LATE = 0.06; // a close miss: the target jumps at the last moment
const FREE = 0.42; // seconds before the hit when the die stops. Before it, all results look the same.

const rad = (d: number) => (d * Math.PI) / 180;
export const snap = (deg: number, step = 45) => ((Math.round(deg / step) * step) % 360 + 360) % 360;
const along = (deg: number, units: number): V => ({ x: (Math.cos(rad(deg)) * units) / UNITS, z: (Math.sin(rad(deg)) * units) / UNITS });
const plus = (a: V, b: V): V => ({ x: a.x + b.x, z: a.z + b.z });
const mix = (a: V, b: V, k: number): V => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
/** The drawing at this time, and the place on the way to the next one */
export function momentOf(c: Clip<unknown>, t: number) {
  const n = Math.max(0, c.drawings.findLastIndex((x) => x.at <= t + 1e-6));
  const [p, q] = [c.drawings[n], c.drawings[n + 1] ?? c.drawings[n]], u = Math.min(1, Math.max(0, (t - p.at) / (q.at - p.at || 1)));
  return { i: n, phase: p.phase, aside: p.aside, move: p.move + (q.move - p.move) * u, rise: p.rise + (q.rise - p.rise) * u };
}

const [shot, effect, dust] = [0, 0, 0].map(() => createSprite(false));
const die = document.createElement('div');
die.id = 'die'; die.hidden = true;
document.querySelector('#ui')!.append(die);

/** The thrown Bola: three stones on strings. There is no drawing for it yet. */
const bola = (k: number, up: number): Drawn => ({
  ramps: SHOT_RAMPS,
  items: [0, 1, 2].flatMap((i) => {
    const a = k * 1.1 + (i * 2 * Math.PI) / 3, [x, y] = [Math.cos(a) * 17, up + Math.sin(a) * 13], bone = { x: 0, y: 0, rot: 0 };
    return [{ shape: { mat: 'wood', pts: [[0, up], [x, y]] as [number, number][], r: 1.2, tone: 3 }, bone, z: 1 }, { shape: { mat: 'steel', pts: [[x - 5, y], [x, y + 5], [x + 5, y], [x, y - 5]] as [number, number][] }, bone, z: 2 }];
  }),
});

type CameraKey = [t: number, units: number, up: number, zoom: number, turn: number] | [t: number, still: 'still'];
/** t = second from the hit, units = in front of the strike place, up = height, turn = degrees around the attack */
function cameraPath(u: Unit, crit: boolean, at: number, far: number): CameraKey[] {
  const hold = HIT_HOLD / FPS, go = -FLIGHT / FPS, S = 'still' as const, Z = 1.28; // the zoom of the old prototype, in which 0.78 was the still view
  const z = (keys: CameraKey[]) => keys.map((k): CameraKey => (k.length === 5 ? [k[0], k[1], k[2], k[3] * Z, k[4]] : k));
  if (u.id === 'ulf' || u.id === 'orm') {
    const load: CameraKey[] = [[-FREE, S], [go - 0.03, 26, 46, 1.7, -24], [go, 40, 44, 1.65, -20]];
    const back = Math.min(0.85, 430 / (at + 60)); // a long shot needs a wide view
    if (!crit) return z([...load, [-0.03, at - 40, 78, 1.2, 4], [0.14, at + 10, 92, 1.15, 14], [0.5, at - 30, 70, 1, 18], [1, at * 0.6, 16, back, 22], [1.7, S]]);
    const hit: CameraKey[] = [...load, [-0.03, at - 30, 36, 1.6, 6], [0, at, 32, 1.65, 12], [hold + 0.02, at + 6, 32, 1.7, 26]];
    if (u.id === 'ulf') return z([...hit, [hold + 0.35, at + far * 0.8, 20, 1.3, 30], [hold + 1.1, at + far, 14, 1.2, 24], [hold + 1.9, S]]);
    return z([...hit, [hold + 0.45, at - 10, 96, 1.15, 34], [hold + 1.15, at - 20, 100, 1.05, -14], [hold + 1.3, at - 10, 20, 1.15, -18], [hold + 1.9, at * 0.6, 12, back, -6], [hold + 2.5, S]]);
  }
  const both = (at + far) / 2, wide = Math.min(1, 400 / (at + far + 140)), side = u.id === 'honeyback' ? -0.8 : 1;
  if (!crit) return z([[-FREE, S], [-0.2, 68, 36, 1.2, -32], [0, 104, 30, 1.36, 8], [0.2, 112, 34, 1.4, 34], [0.42, both, 10, wide, 44], [0.9, both + 8, 6, wide, 48], [1.5, S]]);
  return z([[-FREE, S], [-0.2, 68, 36, 1.22, -38], [0, 86, 14, 1.6, 10], [hold + 0.02, 92, 14, 1.65, 38 * side], [hold + 0.24, both, 10, wide, 50 * side], [hold + 1.2, both + 8, 6, wide * 1.04, 58 * side], [hold + 2, S]]);
}

/** Goes back to its place in the rules */
async function settle(u: Unit) {
  const l = Math.hypot(u.off.x, u.off.z);
  if (!u.hp) Object.assign(u, plus(u, u.off)); // it stays where it fell
  if (!l || !u.hp) { u.off = { x: 0, z: 0 }; return; }
  const [from, heading] = [u.off, u.heading], time = l > 0.6 ? l / 5 : 0.15;
  if (l > 0.6) { u.walking = true; u.heading = (Math.atan2(-from.z, -from.x) * 180) / Math.PI; }
  for (let s = 0; s < time; s += await fx.frame()) u.off = mix(from, { x: 0, z: 0 }, s / time);
  Object.assign(u, { off: { x: 0, z: 0 }, walking: false, heading });
}

export async function attack(u: Unit, t: Unit, onHit: () => void | Promise<void>, roll: Roll, o: { stays: boolean; thrown: boolean; spot: boolean }) {
  const { hit, crit, close } = roll, big = (crit || close) && !o.thrown /* no scene for a throw yet */, result = crit && !o.thrown ? 'natural20' : hit ? 'hit' : 'miss';
  const hero = u.side === 'hero', l = gap(u, t) || 1, dir = (Math.atan2(t.z - u.z, t.x - u.x) * 180) / Math.PI, way = { x: (t.x - u.x) / l, z: (t.z - u.z) / l };
  const armed = (x: Unit): Armed => ({ hero: HEROES[x.id as HeroId], weapon: WEAPON[x.id as HeroId] });
  const look = DINOS[hero ? t.id : u.id], scale = look.scale;
  // ---------- The clips of both ----------
  const blow = hero ? ATTACK[u.id as HeroId] : Object.values(look.attacks)[0];
  const ours = hero ? heroAttackClip(blow as HeroAttack, armed(u), result, big) : dinoAttackClip(look, Object.values(look.attacks)[0], result, big);
  const theirs = hero ? dinoTargetClip(blow as HeroAttack, look, result, big) : heroTargetClip(look, Object.values(look.attacks)[0], armed(t), result, big);
  const kind = hero && (blow as HeroAttack).shot ? (u.id === 'ulf' ? 'bow' : 'staff') : undefined, flies = kind || o.thrown;
  const haunt = (blow as HeroAttack).haunt;
  const keyOf = (who: string, i: number, yaw: number) => [who, u.id, t.id, result, big, i, yaw].join();
  const ourDraw = (i: number) => (yaw: number) => hero ? heroPicture(armed(u), ours.drawings[i] as Clip<HeroPose>['drawings'][0], i, yaw) : dinoPicture(look, ours.drawings[i] as Clip<DinoPose>['drawings'][0], i, yaw);
  const theirDraw = (i: number) => (yaw: number) => {
    const d = theirs.drawings[i];
    if (!hero) return heroPicture(armed(t), d as Clip<HeroPose>['drawings'][0], i, yaw);
    return dinoPicture(look, d as Clip<DinoPose>['drawings'][0], i, yaw, { arrow: kind === 'bow' && hit && d.at >= theirs.hit - 1e-6, ghost: crit && !!haunt && isHeld(theirs as Clip<DinoPose>, d as Clip<DinoPose>['drawings'][0], haunt) });
  };
  // ---------- Places ----------
  const reach = blow.reach! / UNITS, at = flies ? l : Math.min(reach, Math.max(l, reach * 0.75)); // meters from the strike place to the target
  const strike = flies ? { x: 0, z: 0 } : { x: way.x * (l - at), z: way.z * (l - at) };
  let first = 0;
  if (!flies && gap(u.off, strike) < 1) {
    first = NEAR[u.id] ?? 0;
    if (u.id === 'capskull') { // steps back, so that it can run
      const free = room(u, { x: -way.x, z: -way.z }, 3);
      u.walking = true;
      for (let m = 0; m < free; m += 6 * (await fx.frame())) u.off = { x: -way.x * m, z: -way.z * m };
      u.walking = false;
    }
  } else if (o.thrown) first = NEAR[u.id] ?? 0;
  const from = u.off, m0 = ours.drawings[first].move || -1;
  const side = Math.cos(rad(dir)) >= 0 ? 1 : -1; // to the side that is nearer to the camera
  const back = dir + 180 + (u.id === 'honeyback' ? 50 * side : 0);
  const base = t.side === 'dino' && behind(u, t) ? t.heading : dir + 180; // from behind, the Dino does not see it
  const [tScale, last] = [hero ? scale : 1, theirs.drawings[theirs.drawings.length - 1]];
  // ---------- Where the target lands. It stays there. ----------
  const target = { x: t.x, z: t.z }, far = last.move * tScale; // the reaction moves so many units
  const dodge = !hit && far && !o.spot ? dodgeTo(u, t) : null;
  const thrown = result === 'natural20' && far && !o.stays ? thrownTo(u, t, along(back, Math.sign(far) * UNITS), Math.abs(far) / UNITS) : null;
  const land = dodge?.at ?? thrown ?? target, turned = dodge?.side ?? side;
  /** A normal hit: a small stagger, and then back on its place before the animation ends */
  const placeOf = (move: number, air: number) => {
    if (o.stays && hit) return { x: 0, z: 0 };
    if (result === 'hit') return along(back, move * tScale * 0.35 * Math.min(1, Math.max(0, (theirs.dur - air) / 0.5)));
    return far ? mix({ x: 0, z: 0 }, { x: land.x - target.x, z: land.z - target.z }, move / last.move) : { x: 0, z: 0 };
  };
  // ---------- Camera ----------
  const still = { x: cam.x, z: cam.z, up: 0, zoom: 1, turn: 0 }, origin = plus(u, strike);
  const path = big ? cameraPath(u, crit, at * UNITS, gap(land, target) * UNITS) : [];
  const view = (k: CameraKey) => { if (k.length === 2) return still; const g = along(dir, k[1]); return { x: origin.x + g.x, z: origin.z + g.z, up: k[2] / UNITS - 0.2, zoom: k[3], turn: k[4] }; };
  const cameraAt = (s: number) => {
    const n = path.findLastIndex((k) => k[0] <= s);
    if (n < 0) return still;
    const [a, b] = [view(path[n]), view(path[n + 1] ?? path[n])], q = path[n + 1] ? Math.min(1, (s - path[n][0]) / (path[n + 1][0] - path[n][0])) : 1, e = q * q * (3 - 2 * q);
    return { x: a.x + (b.x - a.x) * e, z: a.z + (b.z - a.z) * e, up: a.up + (b.up - a.up) * e, zoom: a.zoom + (b.zoom - a.zoom) * e, turn: a.turn + (b.turn - a.turn) * (a.turn && b.turn ? q : e) };
  };
  if (l > 6) cam.want = mix(u, t, 0.5);
  // ---------- Draws all pictures before the attack starts ----------
  const turnAt = (s: number) => (big ? cameraAt(s).turn : 0);
  const delay = ours.hit - theirs.hit + (close ? LATE : 0);
  ours.drawings.forEach((d, i) => { if (i >= first) { const yaw = snap(dir + turnAt(d.at - ours.hit)); picture(keyOf('a', i, yaw), () => ourDraw(i)(yaw)); } });
  theirs.drawings.forEach((d, i) => { const yaw = snap(base - 45 * turned * d.aside + turnAt(d.at + delay - ours.hit)); picture(keyOf('t', i, yaw), () => theirDraw(i)(yaw)); });
  for (let w = 0; w < 1.5 && drawing(); ) w += await fx.frame();
  // ---------- The scene ----------
  const pace = (left: number) => { // how fast the time goes
    if (!big) return 1;
    const hold = HIT_HOLD / FPS;
    if (kind && left > 0.01) return left > FREE + 0.02 ? 1 : left > FLIGHT / FPS ? 0.16 : 0.3;
    if (left > 0.22) return left > 0.34 ? 1 : 0.5;
    if (!hit) return left > -0.2 ? 0.25 : 1;
    return left > 0.01 ? 0.25 : left > -hold - 0.06 ? 0.35 : left > -hold - 0.45 ? 0.6 : 1;
  };
  const power = !hero || crit ? 1 : 0.5, end = Math.max(ours.dur, delay + theirs.dur);
  const place = (now: { phase: string; move: number }) => {
    if (flies) return along(dir, now.move);
    return now.phase === 'start' || now.phase === 'strike' ? mix(from, strike, 1 - now.move / m0) : plus(strike, along(dir, now.move * (hero ? 1 : scale)));
  };
  let reaction: void | Promise<void> = undefined, landed = false, fallen = false, time = ours.drawings[first].at;
  die.hidden = false;
  while (time < end) {
    const s = time - ours.hit, left = -s;
    if (big) cam.scene = cameraAt(s);
    if (!landed && s >= 0) { landed = true; reaction = onHit(); }
    // attacker
    const now = momentOf(ours, time);
    u.act = { key: (yaw) => keyOf('a', now.i, yaw), yaw: dir, make: ourDraw(now.i) };
    Object.assign(u, { off: place(now), lift: now.rise / UNITS, push: 1.2 });
    // target
    const air = time - delay, then = momentOf(theirs, air);
    const pose = theirs.drawings[then.i].pose as DinoPose;
    if (hero && !t.hp && !fallen && s > 0.3 && (!crit || o.thrown || liesOn(pose) !== 'stands')) { fallen = true; Object.assign(t, plus(t, t.off), { off: { x: 0, z: 0 }, fell: liesOn(pose), heading: base, act: undefined, lift: 0, push: 0 }); } // beaten: it does not get up again
    if (fallen) { /* main.ts shows how it falls */ }
    else if (air >= 0 && air < theirs.dur) {
      t.act = { key: (yaw) => keyOf('t', then.i, yaw), yaw: base - 45 * turned * then.aside, make: theirDraw(then.i) };
      t.off = placeOf(then.move, air);
      t.lift = then.rise / UNITS;
      t.push = !hero && s > -0.09 && !(hit && (u.id === 'nest-nicker' || (u.id === 'honeyback' && s < 0.2))) ? 1.4 : 0; // the jaws and the tail must be visible when they hit
    } else if (air >= theirs.dur) t.act = undefined;
    // shot
    const flight = o.thrown ? 0.2 : FLIGHT / FPS, fly = s / flight + 1;
    if (flies && fly >= 0 && fly < (hit ? 1 : 2.6)) {
      const k = Math.floor((s + 9) * 24) % 3, up = blow.impact ?? 56, yaw = snap(dir + cam.turn, 5);
      shot.show(`shot,${kind},${k},${yaw}`, () => (kind ? shotPicture(kind, k, up, yaw) : bola(k, up)), plus(u, along(dir, 50 + (l * UNITS - 66) * fly)), { push: 1.4 });
    } else shot.hide();
    // dust and sparks
    const live = (c: Clip<unknown>, sec: number, only?: string) => c.events.findLast((e) => sec >= e.at && sec < e.at + FX_DRAWINGS / FPS && (!only || e.kind === only) && e.i >= (c === ours ? first : 0));
    const e = live(ours, time);
    cam.shake = 0;
    if (e) {
      const k = Math.floor((time - e.at) * FPS), d = ours.drawings[e.i], yaw = snap(dir + cam.turn), onIt = e.kind === 'hit' && (blow.impact !== undefined || o.thrown);
      const size = (e.kind === 'stomp' ? 0.75 : 1) * (!hero && look.body === 'four' ? 1.5 : 1);
      effect.show(`fx,${onIt},${keyOf(e.kind, e.i, yaw)},${k}`, () => {
        const p = hero ? heroPicture(armed(u), d as Clip<HeroPose>['drawings'][0], e.i, yaw) : undefined;
        const spot = onIt ? { hit: [0, blow.impact ?? 56] as [number, number], feet: [[-14, 0], [14, 0]] as [number, number][] } : p ? { hit: p.tip, feet: p.feet } : { hit: [0, 50] as [number, number], feet: dinoFeet(look, d.pose as DinoPose, yaw) };
        return { items: fxItems(e.kind, k, size, spot, !hero), ramps: kind === 'staff' ? { ...FX_RAMPS, spark: GHOST } : FX_RAMPS };
      }, onIt ? target : plus(u, place({ phase: d.phase, move: e.move })), { push: 1.8 });
      const q = time - e.at;
      if (q < 0.3) cam.shake = Math.round((e.kind === 'hit' ? 6 : 2.5) * power * (1 - q / 0.3) * (Math.floor(q * 24) % 2 ? -1 : 1)) * (2 / SPRITE_RES);
    } else effect.hide();
    const puff = live(theirs, air, 'stomp');
    if (puff && !(o.stays && hit)) {
      const k = Math.floor((air - puff.at) * FPS), yaw = snap(base + cam.turn);
      dust.show(`dust,${k},${yaw},${keyOf('t', puff.i, 0)}`, () => ({ items: fxItems('stomp', k, 0.9, { hit: [0, 0], feet: hero ? dinoFeet(look, theirs.drawings[puff.i].pose as DinoPose, yaw) : [[-14, 0], [14, 0]] }, false), ramps: FX_RAMPS }), plus(target, placeOf(puff.move, puff.at)), { push: 0.2 });
    } else dust.hide();
    // die
    const done = left <= FREE;
    die.className = done ? (crit ? 'crit' : hit ? 'hit' : 'miss') : '';
    die.innerHTML = done ? `<b>${roll.n}</b>${roll.text}<strong>${crit ? 'Natural 20!' : hit ? 'Hit' : close ? 'Close miss!' : 'Miss'}</strong>` : `<b>${1 + ((Math.floor(time * 14) * 7) % 20)}</b>${u.name} attacks ${t.name}`;
    time += (await fx.frame()) * pace(left);
  }
  for (const x of [shot, effect, dust]) x.hide();
  die.hidden = true;
  cam.scene = undefined; cam.shake = 0;
  for (const x of [u, t]) Object.assign(x, { act: undefined, lift: 0, push: 0 });
  if (!(o.stays && hit) && !fallen) Object.assign(t, land, { off: { x: 0, z: 0 } });
  await reaction;
  await settle(u);
}
