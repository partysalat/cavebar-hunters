// PROTOTYPE - throwaway (JK-40). Question: how does the opening scene look, with its camera flight and the cards of the Heroes?
// Five versions on one page: ?variant=A|B|C|D|E. Each part can also be mixed: &cam=A|B|C|D|E &card=A|B|C|D &press=wait|alone &flight=6|8|9|13 &bars=on|off.
import { blinks, mouthFor, type Expr } from '../../src/draw/index.ts';
import { drawing, HIGH, NAME, stopped, type Seen } from './cast.ts';
import { logo } from './logo.ts';
import { BEATS, buildRail, camAt, CAMS, Clock, crash, FREEZE, homeCam, LEAVE, ROOM, setScreen, SPOT, type CamId, type Who } from './script.ts';
import { cameraOf, createSprite, look, onScreen, picture, plant, render, shown, startStage } from './stage.ts';
import { bubble, card, CARDS, figure, freeze, sticker, type Anchor, type CardId } from './ui.ts';

const url = new URL(location.href);
type Mix = { cam: CamId; card: CardId; press: 'wait' | 'alone'; flight: string; bars: 'on' | 'off' };
const VARIANTS: Record<CamId, Mix & { name: string }> = {
  A: { name: 'Low through the door, plate', cam: 'A', card: 'A', press: 'wait', flight: '9', bars: 'on' },
  B: { name: 'The roof opens, board on ropes', cam: 'B', card: 'B', press: 'wait', flight: '9', bars: 'off' },
  C: { name: 'Behind Granny Ash, cave painting', cam: 'C', card: 'C', press: 'alone', flight: '13', bars: 'on' },
  D: { name: 'Say it, freeze, name', cam: 'D', card: 'D', press: 'alone', flight: '6', bars: 'on' },
  E: { name: 'Behind Granny Ash, freeze, name', cam: 'E', card: 'D', press: 'alone', flight: '8', bars: 'on' },
};
const CHOICES: [keyof Mix, string, [string, string][]][] = [
  ['cam', 'Camera', Object.entries(CAMS()).map(([k, c]) => [k, `${k}: ${c.name}`])],
  ['card', 'Card', Object.entries(CARDS).map(([k, n]) => [k, `${k}: ${n}`])],
  ['press', 'Bubbles', [['wait', 'Wait for a press'], ['alone', 'Continue alone']]],
  ['flight', 'Flight', [['6', '6 s'], ['8', '8 s'], ['9', '9 s'], ['13', '13 s']]],
  ['bars', 'Black bars', [['on', 'On'], ['off', 'Off']]],
];
let variant = (url.searchParams.get('variant') ?? 'A').toUpperCase() as CamId;
if (!VARIANTS[variant]) variant = 'A';
const state: Mix = { ...VARIANTS[variant] };
for (const [k, , opts] of CHOICES) { const v = url.searchParams.get(k); if (opts.some(([o]) => o === v)) Object.assign(state, { [k]: v }); }

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const front = $<HTMLCanvasElement>('front'), pen = front.getContext('2d')!;
const clock = new Clock();
const borr = { ...SPOT.borr, walking: false };
let [time, bars, fade] = [0, 0, 0];
let skipping = false;

function restart() {
  clock.press = state.press;
  clock.freezes = state.card === 'D';
  clock.start(buildRail(state.cam, +state.flight));
  Object.assign(borr, SPOT.borr, { walking: false });
  [bars, fade, skipping] = [state.bars === 'on' ? 1 : 0, 1, false]; // the picture comes out of the dark
}
function skip() {
  if (clock.beat === 5) clock.next(); // her question is the end of the skip
  else if (!clock.done) skipping = true;
}

// ---------- The bar of the prototype ----------
function showBar() {
  const mixed = (Object.keys(state) as (keyof Mix)[]).some((k) => k in VARIANTS[variant] && state[k] !== VARIANTS[variant][k]);
  $('bar').innerHTML = `<button data-go="-1">&larr;</button><b>${variant}${mixed ? ' (mixed)' : ''}: ${VARIANTS[variant].name}</b><button data-go="1">&rarr;</button>`
    + CHOICES.map(([k, label, opts]) => `<label>${label} <select data-k="${k}" ${k === 'cam' || k === 'card' ? 'style="width:120px"' : ''}>${opts.map(([v, n]) => `<option value="${v}" ${state[k] === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`).join('')
    + '<button data-go="0">Again (R)</button><button data-go="skip">Skip (Esc)</button>';
  for (const b of $('bar').querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => { b.blur(); if (b.dataset.go === 'skip') skip(); else +b.dataset.go! ? cycle(+b.dataset.go!) : restart(); };
  for (const s of $('bar').querySelectorAll('select')) s.onchange = () => { Object.assign(state, { [s.dataset.k!]: s.value }); s.blur(); save(); restart(); };
}
function save() {
  url.searchParams.set('variant', variant);
  for (const [k] of CHOICES) state[k] === VARIANTS[variant][k] ? url.searchParams.delete(k) : url.searchParams.set(k, state[k]);
  history.replaceState(null, '', url);
  showBar();
}
function cycle(d: number) {
  const all = Object.keys(VARIANTS) as CamId[];
  variant = all[(all.indexOf(variant) + d + all.length) % all.length];
  Object.assign(state, VARIANTS[variant]);
  delete (state as Partial<{ name: string }>).name;
  save();
  restart();
}
const keys = new Set<string>();
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLSelectElement) return;
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); clock.next(); }
  else if (e.code === 'Escape') skip();
  else if (e.code === 'KeyR') restart();
  else if (e.code === 'KeyH') $('bar').hidden = $('note').hidden = !$('bar').hidden;
  else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') cycle(e.code === 'ArrowLeft' ? -1 : 1);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
document.querySelector('#scene')!.addEventListener('pointerdown', () => clock.next());

// ---------- Who stands where ----------
function granny() {
  const way = clock.rail.ash, t = clock.head;
  const i = Math.max(0, Math.min(way.length - 2, way.findLastIndex((k) => k.t <= t)));
  const [a, b] = [way[i], way[i + 1]], u = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
  const [dx, dz] = [b.x - a.x, b.z - a.z], there = t >= way.at(-1)!.t;
  const walking = u > 0 && u < 1 && Math.hypot(dx, dz) > 0.3;
  return { x: a.x + dx * u, z: a.z + dz * u, heading: there ? 180 : (Math.atan2(dz, dx) * 180) / Math.PI, walking, here: t >= way[0].t };
}
const sprites = new Map<Who, ReturnType<typeof createSprite>>();
const places = () => ({ ...SPOT, borr, ash: granny() }) as Record<Who, { x: number; z: number; heading: number; walking?: boolean; here?: boolean }>;
const facing = (heading: number, yaw: number) => ((Math.round((heading + yaw) / 45) + 16) % 8) * 45;
function seenBy(who: Who, p: { heading: number; walking?: boolean }, yaw: number, i: number): Seen {
  const beat = clock.talking && BEATS[clock.beat].who === who ? BEATS[clock.beat] : null;
  const listening = !beat && clock.talking && clock.beat === 5 && who !== 'ash';
  const front = state.cam === 'E' && who !== 'ash' && (beat || clock.frozen?.who === who); // a Hero who talks turns to the camera
  const expr: Expr = beat ? beat.expr : listening ? 'surprised' : 'calm';
  const said = Math.floor((Math.floor(clock.sec * 6) / 6) * 28);
  return { who, yaw: front ? 90 : facing(p.heading, yaw), walking: !!p.walking, working: !clock.done && clock.beat < 5, time: time + i * 0.37, expr, mouth: beat && !clock.full ? mouthFor(beat.text, said) : undefined, blink: blinks(time, i) };
}

// ---------- Loop ----------
function tick(dt: number) {
  if (!clock.held) time += dt;
  fade = Math.min(1, Math.max(0, fade + (skipping ? dt / 0.3 : -dt / 0.7)));
  if (skipping && fade >= 1) { clock.skip(); skipping = false; }
  clock.tick(dt);
  bars += ((state.bars === 'on' && !clock.done ? 1 : 0) - bars) * (1 - Math.exp(-dt * 6));
  if (!clock.done) return;
  const on = (k: string) => (keys.has(k) ? 1 : 0);
  const [dx, dz] = [on('KeyD') - on('KeyA'), on('KeyS') - on('KeyW')], l = Math.hypot(dx, dz);
  borr.walking = l > 0;
  if (!l) return;
  borr.heading = (Math.atan2(dz, dx) * 180) / Math.PI;
  borr.x = Math.min(ROOM.w / 2 - 0.5, Math.max(-ROOM.w / 2 + 0.5, borr.x + (dx / l) * 2.4 * dt));
  borr.z = Math.min(ROOM.d / 2 - 0.5, Math.max(-ROOM.d / 2 + 0.7, borr.z + (dz / l) * 2.4 * dt));
}
function show(dt: number) {
  let c = clock.done ? homeCam(borr.x, borr.z) : camAt(clock.rail.keys, clock.held ? clock.frozen!.from : clock.head);
  const ice = clock.frozen;
  const cold = ice ? Math.min(1 - (1 - Math.min(1, ice.sec / 0.14)) ** 3, 1 - Math.max(0, ice.sec - FREEZE) / LEAVE) : 0;
  if (ice) c = crash(c, ice.who, front.width / front.height, cold);
  $('scene').style.filter = cold ? `grayscale(${cold}) contrast(${1 + 0.35 * cold})` : '';
  look(c, time, dt);
  const all = places();
  (Object.keys(all) as Who[]).forEach((who, i) => {
    const p = all[who], [key, make] = drawing(seenBy(who, p, c.yaw, i));
    if (!sprites.has(who)) sprites.set(who, createSprite(key, make));
    sprites.get(who)!.show(key, make, p.here === false || (clock.held && cold > 0.5) ? 999 : p.x, p.z);
  });
  render();

  const [W, H] = [front.width, front.height], k = Math.max(1, Math.round((H / 1080) * 3));
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.clearRect(0, 0, W, H);
  pen.imageSmoothingEnabled = false;
  const edge = Math.round(H * 0.085 * bars);
  pen.fillStyle = '#050304';
  pen.fillRect(0, 0, W, edge);
  pen.fillRect(0, H - edge, W, edge);
  if (state.cam === 'E' && clock.beat < 0) logo(pen, clock.head / clock.rail.flight);
  const anchor = (who: Who): Anchor => {
    // The flat picture of a person faces the camera, so its top is not straight above the feet
    const { x, z } = all[who], tilt = (c.pitch * Math.PI) / 180, yaw = (c.yaw * Math.PI) / 180, h = HIGH[who];
    const [px, top] = onScreen(x - Math.sin(yaw) * Math.sin(tilt) * h, Math.cos(tilt) * h, z - Math.cos(yaw) * Math.sin(tilt) * h);
    return { x: px, top, feet: onScreen(x, 0, z)[1] };
  };
  let box = null;
  if (clock.talking) {
    const b = BEATS[clock.beat];
    box = bubble(pen, k, anchor(b.who), NAME[b.who], b.text, clock.letters, clock.ready && state.press === 'wait', edge);
  }
  if (ice) {
    const { x, z } = all[ice.who], feet = onScreen(x, 0.08, z);
    const meter = H / (2 * c.dist * Math.tan((c.fov * Math.PI) / 360));
    freeze(pen, k, ice.who, ice.sec, sticker(...stopped(ice.who)), feet, meter);
  }
  if (state.card !== 'D' && clock.card && clock.card.who !== 'ash') card(pen, k, state.card, clock.card.who, clock.card.sec, anchor(clock.card.who), box, edge);
  if (fade > 0) { pen.setTransform(1, 0, 0, 1, 0, 0); pen.globalAlpha = fade; pen.fillStyle = '#050304'; pen.fillRect(0, 0, W, H); pen.globalAlpha = 1; }
  const s = (n: number) => n.toFixed(1) + ' s';
  const alone = clock.rail.end + (clock.freezes ? 4 * FREEZE : 0);
  $('note').textContent = `PROTOTYPE - throwaway · ${backend} · ${Math.round(fps)} fps\n`
    + `${clock.done ? 'The player has control (WASD). The scene took' : 'Scene'} ${s(clock.real)}${clock.done ? '' : ` · flight ${s(clock.rail.flight)} · without a press ${s(alone)}`}\n`
    + `Bubble ${Math.max(0, clock.beat + 1)} of ${BEATS.length} · Space or tap: continue · Esc: skip · R: again\n\u2190 \u2192 version · H: hide this`;
}
let [backend, fps] = ['', 60];

async function main() {
  backend = await startStage((w, h) => {
    [front.width, front.height] = [w, h];
    setScreen(h);
    if (clock.rail) clock.rail = buildRail(state.cam, +state.flight);
  });
  // No tree stands in the way of a camera
  const way = (['A', 'B', 'C', 'D', 'E'] as CamId[]).flatMap((id) => { const r = buildRail(id, 9); return Array.from({ length: 120 }, (_, i) => cameraOf(camAt(r.keys, i * 0.1))); });
  plant(way);
  showBar();
  restart();
  // Draw the common pictures first, so the scene does not stop for them
  const pause = () => new Promise((r) => setTimeout(r));
  logo(pen, 0);
  for (const who of ['borr', 'ulf', 'tikk', 'orm'] as const) {
    figure(who); figure(who, true);
    sticker(...stopped(who));
    for (let f = 0; f < 9; f++) { const d = drawing({ who, yaw: SPOT[who].heading, walking: false, working: true, time: f / 5, expr: 'calm', blink: false }); picture(...d); }
    await pause();
  }
  for (const yaw of [180, 270, 225, 315]) { for (let f = 0; f < 9; f++) picture(...drawing({ who: 'ash', yaw, walking: true, working: false, time: f / 12, expr: 'calm', blink: false })); await pause(); }
  Object.assign(globalThis, { proto: { clock, state, shown, tick, show, async jump(t: number) { restart(); for (let i = 0; clock.head < t && i < 9000; i++) { tick(1 / 30); if (clock.talking && clock.ready && clock.head >= clock.rail.close[clock.beat] - 0.05) clock.next(); } for (let i = 0; i < 2; i++) { await new Promise(requestAnimationFrame); show(4); } } } });
  $('load').hidden = true;
  if (url.searchParams.has('still')) return; // for screenshots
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
main().catch((e) => { $('load').hidden = false; $('load').textContent = String(e?.stack ?? e); throw e; });
