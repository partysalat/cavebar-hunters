// PROTOTYPE - throwaway (JK-37). Question: how is the room of the Cavebar laid out, and how does it look?
// Four rooms on one page: ?variant=A|B|C|D. Mix: &step=0..4 &light=day|evening &cam=glide|closer|tilt.
import * as THREE from 'three/webgpu';
import { blinks, type Expr } from '../../src/draw/index.ts';
import { buildRoom, MOODS, type Built } from './build.ts';
import { drawing, heightOf, isHero, MOTIONS, NAME, type Does } from './cast.ts';
import { glow, live, QUEST_THING, shells, things, type Counter, type Thing } from './props.ts';
import { DONE, GUEST_NAMES, guestSpot, HERO_NAMES, isHere, ROOMS, STEPS, VARIANTS, Walks, type GuestName, type HeroName, type Spot, type VariantId, type Who } from './rooms.ts';
import { budget, camAt, camera, createSprite, gameCam, look, lowCam, onScreen, render, scene, setMood, startStage, tiltCam, type Cam } from './stage.ts';

const url = new URL(location.href), ask = (k: string, d: string) => url.searchParams.get(k) ?? d;
type HeroCam = 'glide' | 'closer' | 'tilt';
const S = {
  variant: (VARIANTS.find((v) => v === ask('variant', 'D')) ?? 'D') as VariantId,
  step: Math.min(4, Math.max(0, +ask('step', '0'))),
  light: ask('light', +ask('step', '0') >= 3 ? 'evening' : 'day') as 'day' | 'evening',
  cam: ask('cam', 'closer') as HeroCam,
  counter: ask('counter', 'stone') as Counter, // only in room D
  motion: ask('motion', 'own') as 'own' | (typeof MOTIONS)[number], // of all Guests
};
const done = new Set<number>(DONE[S.step]);
const CAM_NAME: Record<HeroCam, string> = { glide: 'Glide, same height', closer: 'Glide and come closer', tilt: 'Come closer and go down' };
const touch = matchMedia('(pointer: coarse)').matches;
const $ = (id: string) => document.getElementById(id)!;
const SPEED = 2.4; // as in src/game/world

// ---------- People ----------
interface Person { who: Who; x: number; z: number; heading: number; way: { x: number; z: number }[]; walking: boolean; then?: () => void; talks?: number; spot: Spot; sprite: ReturnType<typeof createSprite>; label: HTMLElement; here: boolean }
const people = new Map<Who, Person>();
let room = ROOMS[S.variant], walks = new Walks(room), built: Built;
let hero: HeroName = 'borr', atPlace = false, low = false, names = false;
let time = 0, flight = -1, feastOn = false;
let fps = 60, backend = '';

const person = (who: Who): Person => {
  let p = people.get(who);
  if (!p) {
    const label = Object.assign(document.createElement('div'), { className: 'name', textContent: NAME[who], hidden: true });
    $('names').append(label);
    people.set(who, (p = { who, x: 0, z: 0, heading: 90, way: [], walking: false, spot: { x: 0, z: 0, heading: 90 }, sprite: createSprite(who === 'mulch'), label, here: true }));
  }
  return p;
};
const put = (p: Person, s: Spot) => Object.assign(p, { ...s, spot: s, way: [], then: undefined, walking: false });
/** Walks to a place, and then turns as the place says */
function send(p: Person, s: Spot, then?: () => void) {
  const way = walks.path(p, s);
  p.spot = s;
  p.way = way ? [...way.slice(1), s] : [s];
  p.then = then;
}
const heroSpot = (h: HeroName) => (feastOn ? room.meal[h] : room.hero[h]);

// ---------- Things from Quests ----------
const fresh = new Map<Thing, number>(); // since when each thing is there
const note = Object.assign(document.createElement('div'), { className: 'name', hidden: true });
$('names').append(note);
let noted: { thing: Thing; until: number } | undefined;
function glows() {
  const p = person(hero), all = things(room);
  for (const t of Object.keys(glow) as Thing[]) {
    const { at, use, wide } = all[t], since = fresh.get(t);
    const near = Math.hypot(Math.max(0, Math.abs(at[0] - p.x) - wide), at[2] - p.z) < 2;
    const want = since === undefined || flight >= 0 ? 0 : time - since < 8 ? 1 : !use ? 0 : near ? 0.9 : 0.35;
    glow[t] += (want - glow[t]) * 0.06;
  }
}
/** The Hero goes there, and then it works */
function useThing(t: Thing) {
  const { at: [x, , z], from = [x, z], use } = things(room)[t], p = person(hero), stand = { x: from[0], z: from[1] }, cell = walks.path(stand, stand)?.[0] ?? p;
  atPlace = low = false;
  send(p, { ...cell, heading: (Math.atan2(z - cell.z, x - cell.x) * 180) / Math.PI }, () => {
    noted = { thing: t, until: time + 4 };
    note.textContent = use!;
    if (t === 'lamps') { shells.on = !shells.on; for (const f of live) f(time); setMood(MOODS[S.variant][S.light]); }
  });
}
/** Builds the room again. `live` = people walk to their new places, and new Guests come in through the door. */
function rebuild(alive: boolean) {
  const old = new Map([...people].map(([w, p]) => [w, { x: p.x, z: p.z, here: p.here }]));
  room = ROOMS[S.variant];
  if (built) scene.remove(built.group);
  walks = new Walks(room, done.has(2) ? [[room.bench.x, room.bench.z, room.bench.half, 0.25]] : []);
  built = buildRoom(S.variant, S.step, done, S.counter);
  scene.add(built.group);
  setMood(MOODS[S.variant][S.light]);
  feastOn = S.step === 3;
  for (const t of Object.keys(glow) as Thing[]) { const on = done.has(things(room)[t].n); if (!on) fresh.delete(t); else if (!fresh.has(t)) fresh.set(t, alive ? time : -99); }
  for (const h of HERO_NAMES) {
    const p = person(h);
    if (!alive) put(p, heroSpot(h)); else if (h !== hero || feastOn) send(p, heroSpot(h));
  }
  let n = 0;
  for (const g of GUEST_NAMES) {
    const p = person(g), here = isHere(g, S.step);
    if (g === 'dash') { if (!alive) { put(p, room.yard[2]); nextDash = time + 4; } continue; }
    const s = guestSpot(room, g, S.step, done), was = old.get(g)?.here;
    if (!alive) { p.here = here; put(p, s); continue; }
    if (here && !was) { put(p, { ...room.yard[2], x: room.yard[2].x + (n++ % 2), z: room.yard[2].z + n * 0.4 }); p.here = true; }
    if (here) send(p, s); else if (was) send(p, room.yard[2], () => (p.here = false));
  }
}
let nextDash = 4;
/** Dash never stops: in through the door, around the fire, out again */
function dash() {
  if (time < nextDash) return;
  nextDash = 1e9;
  const p = person('dash'), f = room.fire, out = room.yard[2];
  const stops = [{ x: f.x + 2.9, z: f.z + 1.4 }, { x: f.x + 0.2, z: f.z + 3 }, { x: f.x - 2.6, z: f.z + 1.8 }, { x: room.door.x, z: room.door.z - 1 }].map((s) => ({ ...s, heading: 90 }));
  const go = (i: number) => (i < stops.length ? send(p, stops[i], () => go(i + 1)) : send(p, out, () => (nextDash = time + 9)));
  go(0);
}

// ---------- The player ----------
const keys = new Set<string>();
function choose(h: HeroName) {
  if (hero !== h && !feastOn) send(person(hero), heroSpot(hero)); // he goes back to work
  hero = h;
  const p = person(h);
  atPlace = true;
  low = false;
  if (Math.hypot(p.x - heroSpot(h).x, p.z - heroSpot(h).z) > 0.3 && !p.way.length) send(p, heroSpot(h));
  showBar();
}
const TALKS: Partial<Record<GuestName, HeroName>> = { ash: 'tikk', pebble: 'borr', sella: 'ulf', mulch: 'orm', stranger: 'borr' };
/** The Hero who answers walks to the Guest */
function talk(g: Person) {
  const h = TALKS[g.who as GuestName] ?? hero, p = person(h);
  const d = [0, 45, -45, 90, -90, 135, -135, 180].map((a) => { const r = ((g.heading + a) * Math.PI) / 180; return { x: g.x + Math.cos(r) * 0.95, z: g.z + Math.sin(r) * 0.95 }; }).find((s) => walks.at(s.x, s.z)) ?? p;
  send(p, { ...d, heading: (Math.atan2(g.z - d.z, g.x - d.x) * 180) / Math.PI }, () => { g.talks = time + 3.5; g.heading = (Math.atan2(p.z - g.z, p.x - g.x) * 180) / Math.PI; if (h !== hero) setTimeout(() => { if (h !== hero && !p.way.length) send(p, heroSpot(h)); }, 3500); });
}
const ray = new THREE.Raycaster();
$('scene').addEventListener('pointerdown', (e) => {
  const near = [...people.values()].filter((p) => p.here).map((p) => { const [x, y] = onScreen(p.x, 0.6, p.z - 0.5); return { p, d: Math.hypot(x - e.clientX, y - e.clientY) }; }).sort((a, b) => a.d - b.d)[0];
  const thing = (Object.keys(glow) as Thing[]).filter((t) => fresh.has(t) && things(room)[t].use).map((t) => {
    const { at: [x, y, z], wide } = things(room)[t], [sx, sy] = onScreen(x, y, z), w = onScreen(x + wide, y, z)[0] - sx;
    return { t, d: Math.hypot(Math.max(0, Math.abs(sx - e.clientX) - w), sy - e.clientY) };
  }).sort((a, b) => a.d - b.d)[0];
  if (thing && thing.d < innerHeight * 0.06 && thing.d < near.d) return useThing(thing.t);
  if (near.d < innerHeight * 0.06) return isHero(near.p.who) ? choose(near.p.who) : talk(near.p);
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  const at = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
  if (!at) return;
  const cell = walks.path(at, at)?.[0] ?? at, p = person(hero);
  atPlace = low = false;
  send(p, { ...cell, heading: (Math.atan2(cell.z - p.z, cell.x - p.x) * 180) / Math.PI });
});
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey) return;
  keys.add(e.code);
  if (e.repeat) return;
  const n = +e.key;
  if (n >= 1 && n <= 4) choose(HERO_NAMES[n - 1]);
  else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') set({ variant: VARIANTS[(VARIANTS.indexOf(S.variant) + (e.code === 'ArrowLeft' ? 3 : 1)) % 4] });
  else if (e.code === 'KeyE') set({ step: (S.step + 1) % 5 });
  else if (e.code === 'KeyL') set({ light: S.light === 'day' ? 'evening' : 'day' });
  else if (e.code === 'KeyV') { low = !low; if (low) { atPlace = true; const p = person(hero); if (Math.hypot(p.x - room.hero[hero].x, p.z - room.hero[hero].z) > 0.3) put(p, room.hero[hero]); } }
  else if (e.code === 'KeyF') flight = flight < 0 ? 0 : -1;
  else if (e.code === 'KeyN') names = !names;
  else if (e.code === 'KeyH') hide(!$('bar').hidden);
});
const hide = (on: boolean) => { $('bar').hidden = $('note').hidden = on; };
$('menu').onclick = () => hide(!$('bar').hidden);
if (touch) hide(true); // on a phone, the bar covers half of the room
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// ---------- The bar of the prototype ----------
function set(change: Partial<typeof S>) {
  const variant = change.variant && change.variant !== S.variant, step = change.step !== undefined && change.step !== S.step, more = (change.step ?? 0) > S.step;
  if (step && !change.light) S.light = change.step! >= 3 ? 'evening' : 'day'; // the feast is in the evening
  Object.assign(S, change);
  for (const k of ['variant', 'step', 'light', 'cam', 'motion', 'counter'] as const) url.searchParams.set(k, String(S[k]));
  history.replaceState(null, '', url);
  if (step) { done.clear(); DONE[S.step].forEach((n) => done.add(n)); }
  if (variant) { flight = -1; low = false; atPlace = false; cam = undefined; }
  if (variant || step || change.light || change.counter) rebuild(!variant && (!step || more));
  showBar();
}
function showBar() {
  const b = (on: boolean, act: string, text: string, title = '') => `<button class="${on ? 'on' : ''}" data-a="${act}" title="${title}">${text}</button>`;
  $('bar').innerHTML = `<span><button data-a="v-">&larr;</button><b>${S.variant}: ${room.name}</b><button data-a="v+">&rarr;</button></span>`
    + `<span>Step ${STEPS.map((n, i) => b(S.step === i, `s${i}`, n)).join('')}</span>`
    + `<span>Quests ${[1, 2, 3, 4, 5].map((n) => b(done.has(n), `q${n}`, String(n), QUEST_THING[n])).join('')}</span>`
    + `<span>Hero ${HERO_NAMES.map((h, i) => b(hero === h, `h${i}`, `${i + 1} ${NAME[h]}`)).join('')}</span>`
    + `<span>Camera at his place <select>${Object.entries(CAM_NAME).map(([k, n]) => `<option value="${k}" ${S.cam === k ? 'selected' : ''}>${n}</option>`).join('')}</select></span>`
    + (room.counter ? `<span>Counter ${b(S.counter === 'wood', 'cw', 'Wood')}${b(S.counter === 'stone', 'cs', 'Stone')}</span>` : '')
    + `<span>Guests <select id="motion">${['own', ...MOTIONS].map((n) => `<option value="${n}" ${S.motion === n ? 'selected' : ''}>${n === 'own' ? 'as in the game' : `all ${n}`}</option>`).join('')}</select></span>`
    + `<span>${b(S.light === 'evening', 'l', 'Evening (L)')}${b(low, 'low', 'Low camera (V)')}${b(flight >= 0, 'fly', 'Fly in (F)')}${b(names, 'n', 'Names (N)')}</span>`;
  const press = (code: string) => dispatchEvent(new KeyboardEvent('keydown', { code }));
  for (const el of $('bar').querySelectorAll('button')) el.onclick = () => {
    el.blur();
    const a = el.dataset.a!;
    if (a === 'v-' || a === 'v+') press(a === 'v-' ? 'ArrowLeft' : 'ArrowRight');
    else if (a === 'l') press('KeyL'); else if (a === 'low') press('KeyV'); else if (a === 'fly') press('KeyF'); else if (a === 'n') press('KeyN');
    else if (a === 'cw' || a === 'cs') set({ counter: a === 'cs' ? 'stone' : 'wood' });
    else if (a[0] === 's') set({ step: +a[1] });
    else if (a[0] === 'h') choose(HERO_NAMES[+a[1]]);
    else if (a[0] === 'q') { const n = +a[1]; if (!done.delete(n)) done.add(n); rebuild(true); }
    keys.clear();
    showBar();
  };
  $('bar').querySelector('select')!.onchange = (e) => { const t = e.target as HTMLSelectElement; t.blur(); atPlace = true; set({ cam: t.value as HeroCam }); };
  $('motion').onchange = (e) => { const t = e.target as HTMLSelectElement; t.blur(); set({ motion: t.value as typeof S.motion }); };
}

// ---------- Camera ----------
let cam: Cam | undefined;
const FLY = 6.5; // seconds
function flyCam(t: number): Cam {
  const d = room.door, right = d.side === 'right', h = room.hero.borr;
  const far: [number, number][] = right ? [[30, 1], [17, 1.3], [d.x + 1, d.z]] : [[0.5, 25], [0.2, 13], [d.x, d.z + 1]];
  const mk = ([x, z]: [number, number], y: number, pitch: number, yaw: number, dist: number): Cam => ({ x, y, z, pitch, yaw, dist, fov: 36 });
  const yaw = right ? 90 : 0;
  const k: [number, Cam][] = [[0, mk(far[0], 3, 20, yaw, 22)], [2.6, mk(far[1], 2, 12, yaw, 11)], [4.2, mk(far[2], 1.5, 9, yaw, 6)], [5.4, mk(right ? [d.x - 5, d.z - 0.3] : [(d.x + h.x) / 2, 0.6], 1.4, 10, right ? 50 : 0, 5)], [FLY, lowCam(h.x, h.z, h.low)]];
  const i = Math.max(0, k.findLastIndex(([s]) => s <= t)), [a, b] = [k[i], k[Math.min(k.length - 1, i + 1)]];
  const u = b[0] > a[0] ? (t - a[0]) / (b[0] - a[0]) : 1;
  return Object.fromEntries(Object.keys(a[1]).map((n) => [n, a[1][n as keyof Cam] + (b[1][n as keyof Cam] - a[1][n as keyof Cam]) * u])) as unknown as Cam;
}
function wanted(): Cam {
  const p = person(hero), [fx, back, front, left = fx] = room.follow;
  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(-a, v));
  const s = heroSpot(hero);
  if (low) return lowCam(room.hero[hero].x, room.hero[hero].z, room.hero[hero].low);
  if (atPlace && !feastOn) return S.cam === 'glide' ? gameCam(s.x, s.z - 0.4) : S.cam === 'closer' ? gameCam(s.x, s.z - 0.3, 1) : tiltCam(s.x, s.z, room.hero[hero].low);
  // Inside, the camera stays near the middle of the room. Outside, it follows the Hero.
  const out = room.door.side === 'front' ? Math.max(0, p.z - room.door.z) : 0, outX = room.door.side === 'right' ? Math.max(0, p.x - room.door.x + 2) : 0;
  return gameCam(clamp(p.x, left, fx) + outX, clamp(p.z, back, front) + out);
}

// ---------- Loop ----------
function walk(p: Person, dt: number) {
  let left = (p.who === 'dash' ? 3.4 : p.who === hero ? SPEED : SPEED * 0.9) * dt;
  p.walking = p.way.length > 0;
  while (left > 0 && p.way.length) {
    const [dx, dz] = [p.way[0].x - p.x, p.way[0].z - p.z], l = Math.hypot(dx, dz);
    if (l > 0.02) p.heading = (Math.atan2(dz, dx) * 180) / Math.PI;
    const k = l > left ? left / l : 1; // also for l = 0, or the loop never ends
    [p.x, p.z] = [p.x + dx * k, p.z + dz * k];
    left -= l;
    if (k >= 1) p.way.shift();
    if (!p.way.length) { p.heading = p.spot.heading; const t = p.then; p.then = undefined; t?.(); }
  }
}
function tick(dt: number) {
  time += dt;
  dash();
  const on = (k: string) => (keys.has(k) ? 1 : 0), [dx, dz] = [on('KeyD') - on('KeyA'), on('KeyS') - on('KeyW')], l = Math.hypot(dx, dz), me = person(hero);
  if (l) {
    Object.assign(me, { way: [], then: undefined, spot: { x: me.x, z: me.z, heading: 90 } });
    if (atPlace || low) { atPlace = low = false; showBar(); }
  }
  for (const p of people.values()) { walk(p, dt); if (p.talks && time > p.talks) { p.talks = 0; if (!p.way.length) p.heading = p.spot.heading; } }
  if (l) {
    me.walking = true;
    me.heading = (Math.atan2(dz, dx) * 180) / Math.PI;
    const [sx, sz] = [(dx / l) * SPEED * dt, (dz / l) * SPEED * dt], stuck = !walks.at(me.x, me.z);
    if (stuck || walks.at(me.x + sx, me.z)) me.x += sx;
    if (stuck || walks.at(me.x, me.z + sz)) me.z += sz;
  }
  if (flight >= 0) { flight += dt; if (flight > FLY + 1.5) { flight = -1; atPlace = false; showBar(); } }
}
function doing(p: Person): Does {
  if (p.walking) return 'walk';
  if (isHero(p.who)) return !feastOn && (p.who === 'borr' || p.who === 'tikk') && Math.hypot(p.x - room.hero[p.who as HeroName].x, p.z - room.hero[p.who as HeroName].z) < 0.3 ? 'work' : 'idle';
  if (p.who === 'dash') return 'idle';
  if (S.step === 1 && (p.who === 'flint' || p.who === 'merle')) return 'argue';
  if (S.motion !== 'own') return S.motion;
  if (p.talks) return 'talk';
  const turn = (Math.floor(time / 4) + GUEST_NAMES.indexOf(p.who as GuestName)) % 3, { sit } = guestSpot(room, p.who as Exclude<GuestName, 'dash'>, S.step, done); // they change what they do every 4 seconds
  if (feastOn) return turn ? (sit ? 'eat' : 'drink') : 'cheer';
  if (p.who === 'mulch') return sit && turn ? 'sit' : 'complain';
  if (!sit) return p.who === 'nettle' ? 'judge' : 'idle';
  return p.who === 'pip' && !turn ? 'thisBig' : p.who === 'pebble' || turn === 1 ? 'eat' : 'sit';
}
function show(dt: number) {
  const target = flight >= 0 ? flyCam(Math.min(FLY, flight)) : wanted();
  const k = flight >= 0 || !cam ? 1 : 1 - Math.exp(-dt * (low ? 4 : 6.5));
  cam = cam && k < 1 ? (Object.fromEntries(Object.keys(target).map((n) => [n, cam![n as keyof Cam] + (target[n as keyof Cam] - cam![n as keyof Cam]) * k])) as unknown as Cam) : target;
  look(cam);
  const eye = camAt(cam), d = room.door; // the roof and the full front wall are there only while the camera is outside and low
  built.cover.visible = cam.pitch < 40 && (d.side === 'front' ? eye.z > d.z + 0.6 : eye.x > d.x + 0.6) && flight >= 0;
  if (booted) glows(); else for (const t of fresh.keys()) glow[t] = things(room)[t].use ? 0.5 : 0;
  for (const f of live) f(time);
  note.hidden = !noted || time > noted.until;
  if (!note.hidden) { const [x, y, z] = things(room)[noted!.thing].at, [sx, sy] = onScreen(x, y + 0.5, z); note.style.left = `${Math.min(innerWidth - 150, Math.max(150, sx))}px`; note.style.top = `${Math.max(40, sy)}px`; }
  budget.now = !booted;
  let i = 0;
  for (const p of people.values()) {
    i++;
    const does = doing(p), face: Expr = does === 'argue' ? 'fierce' : does === 'eat' || feastOn ? 'happy' : 'calm';
    const yaw = ((Math.round((p.heading + cam.yaw) / 45) + 16) % 8) * 45;
    const lowHero = (low || flight >= 0) && isHero(p.who) && !p.walking;
    p.sprite.show(...drawing(p.who, does, lowHero ? 90 : yaw, time + i * 0.37, face, blinks(time, i)), p.x, p.z, p.who === 'mulch' ? 0.05 + Math.sin(time * 1.6) * 0.04 : does === 'sit' || does === 'eat' ? (room.counter && p.who === 'stranger' ? 0.34 : 0.06) : 0);
    p.sprite.group.visible &&= p.here && !((low || flight >= 0) && S.step === 0 && !isHero(p.who)); // in the opening scene the Cavebar is still empty
    const on = names && p.here;
    p.label.hidden = !on;
    if (on) { const [x, y] = onScreen(p.x, 1.25 * heightOf(p.who), p.z - 1.3 * heightOf(p.who)); p.label.style.left = `${x}px`; p.label.style.top = `${y}px`; }
  }
  render();
  $('note').textContent = `PROTOTYPE - throwaway · ${backend} · ${Math.round(fps)} fps\n`
    + (touch ? 'Tap the floor: walk · tap a Guest: the Hero who answers walks there · tap a thing that glows: use it' : `WASD or click: walk · click a Guest: the Hero who answers walks there · click a thing that glows: use it\n1-4: Hero · V: low camera of the opening scene · F: fly in\nE: next step · L: light · N: names · \u2190 \u2192: room · H: hide this`)
    + [...(touch ? [] : done)].map((n) => `\nQuest ${n}, ${QUEST_THING[n]}`).join('');
}
let booted = false;

async function main() {
  backend = await startStage();
  rebuild(false);
  showBar();
  const pause = () => new Promise((r) => setTimeout(r));
  cam = wanted();
  look(cam);
  for (const p of people.values()) { for (let f = 0; f < 2; f++) { const d = doing(p), yaw = ((Math.round(p.heading / 45) + 16) % 8) * 45; (await import('./stage.ts')).picture(...drawing(p.who, d, yaw, f / 5, 'calm', false)); } $('load').textContent = `Drawing ${NAME[p.who]}...`; await pause(); }
  Object.assign(globalThis, { proto: { where: (t: Thing) => onScreen(...things(room)[t].at), S, set, choose, people, tick, show, check, go(t: number) { for (let i = 0; i < t * 30; i++) tick(1 / 30); show(9); }, view(v: { low?: boolean; place?: boolean; fly?: number; hero?: HeroName }) { if (v.hero) choose(v.hero); low = !!v.low; atPlace = !!v.place; flight = v.fly ?? -1; cam = undefined; booted = false; show(9); }, at(x: number, z: number) { put(person(hero), { x, z, heading: 90 }); atPlace = low = false; } } });
  show(0);
  $('load').hidden = true;
  if (url.searchParams.has('still')) return; // for screenshots
  booted = true;
  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (dt) fps += (1 / dt - fps) * 0.05;
    tick(dt);
    show(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Can people reach each place, and can the cameras see it? */
function check() {
  const bad: string[] = [], start = room.yard[2];
  const reach = (n: string, s: { x: number; z: number }, max: number) => {
    const w = walks.path(start, s), e = w?.at(-1);
    if (!w || Math.hypot(e!.x - s.x, e!.z - s.z) > max) bad.push(`${n}: no way, ${e ? Math.hypot(e.x - s.x, e.z - s.z).toFixed(2) : '-'} m short`);
  };
  for (const h of HERO_NAMES) { reach(`${h} place`, room.hero[h], 0.25); reach(`${h} meal`, room.meal[h], 0.25); }
  for (const g of GUEST_NAMES) if (g !== 'dash') reach(`${g} seat`, room.seat[g], 0.45);
  const wide = new Walks(room, done.has(2) ? [[room.bench.x, room.bench.z, room.bench.half, 0.25]] : [], 0.5); // Pebble is about 1.4 m wide
  const e = wide.path(start, room.seat.pebble)?.at(-1);
  if (!e || Math.hypot(e.x - room.seat.pebble.x, e.z - room.seat.pebble.z) > 0.9) bad.push('pebble: the way to his seat is too narrow');
  scene.updateMatrixWorld(true);
  const sees = (n: string, c: Cam, s: { x: number; z: number }, heights: number[]) => {
    const eye = camAt(c);
    for (const h of heights) {
      const to = new THREE.Vector3(s.x, h, s.z), dir = to.clone().sub(eye), far = dir.length();
      ray.set(eye, dir.normalize());
      [ray.near, ray.far] = [0, far - 0.15];
      const hit = ray.intersectObjects(built.group.children.filter((o) => o !== built.cover), true).filter(({ object: o }) => { const m = (o as THREE.Mesh).material as THREE.Material; return m.colorWrite && !m.transparent; });
      if (hit.length) bad.push(`${n}: height ${h} hidden at ${hit[0].point.toArray().map((v) => v.toFixed(1))}`);
    }
  };
  for (const h of HERO_NAMES) {
    const s = room.hero[h];
    sees(`${h} game camera`, gameCam(s.x, s.z), s, [0.3, 1, 1.8]);
    sees(`${h} low camera`, lowCam(s.x, s.z, s.low), s, [0.8, 1.2, 1.8]);
  }
  for (const g of GUEST_NAMES) if (g !== 'dash') sees(`${g} seat`, gameCam(0, 0), room.seat[g], [0.9, 1.4]);
  ray.near = 0; ray.far = Infinity;
  return bad;
}
main().catch((e) => { $('load').hidden = false; $('load').textContent = String(e?.stack ?? e); throw e; });
