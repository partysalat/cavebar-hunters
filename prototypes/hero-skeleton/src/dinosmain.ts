// PROTOTYPE - throwaway. Dino skeleton test for Linear JK-21.
// Question: which skeletons do the Dinos and the Boss Dino need, and how do they look and move next to a Hero?
// Three variants of the facing directions, on the same Dino data: ?variant=A|B|C.
//   A: 8 directions. B: 4 diagonals, like the Heroes. C: side view only. The view cone always shows the true direction.

import * as THREE from 'three/webgpu';
import { pass, uniform, texture, uv, vec2, vec3, vec4, normalMap, screenUV, smoothstep, mix, saturation } from 'three/tsl';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { floorTexture, rockTexture, fbm, type EnvTexture } from './env.ts';
import { heroes, WEAPONS } from './heroes.ts';
import { animFor, faceAt } from './anims.ts';
import { HERO_FRAME, type Frame } from './rig.ts';
import { draw } from './sprite.ts';
import { pixelTexture } from './tex.ts';
import { dinos, type Dino, type Look } from './dinos.ts';
import { heroes3d, WEAPONS3 } from './heroes3d.ts';
import { anim3, pose3, steps, type DinoAnim } from './dinoanims.ts';
import { drawTurned, drawWithFace, FRAME8, faceStats, type Face } from './heroes8.ts';
import { blinks, EXPR, EXPRS, LINES, said, speech, STYLES, type Expr, type FaceState, type Style, type Talk as MouthMode } from './faces.ts';
import { guests, NONE } from './guests.ts';
import { FORMS, MOMENTS, SHOUTS, Talk, type Anchor, type Form, type Moment, type Options, type Portrait } from './talk.ts';
import type { Job } from './dinoworker.ts';

// ---------- State (all of it is in the URL) ----------

const VARIANTS = { A: '8 directions', B: '4 diagonals, like the Heroes', C: 'Side view only' };
type VariantKey = keyof typeof VARIANTS;
const url = new URL(location.href);
const q = (k: string, d: string) => url.searchParams.get(k) ?? d;
const state = {
  variant: q('variant', 'A') as VariantKey,
  cast: q('cast', 'all') as 'all' | 'flat' | 'heroes' | 'guests' | 'faces' | 'sheet' | 'speech', // faces, sheet: JK-22. speech: JK-23
  style: q('style', 'C') as Style,
  expr: q('expr', 'calm') as Expr,
  talk: q('talk', 'off') as MouthMode,
  blink: q('blink', 'on') as 'on' | 'off',
  form: q('form', 'A') as Form, // JK-23, from here to `size`
  moment: q('moment', 'talk') as Moment,
  letters: q('letters', 'one') as Options['letters'],
  names: q('names', 'on') as Options['names'],
  cam: q('cam', 'closer') as 'stay' | 'closer',
  shout: q('shout', 'own') as Options['shout'],
  font: q('font', 'pixel') as Options['font'],
  size: q('size', '3'),
  face: q('face', 'cheat') as Face, // how the head looks in the exact side view (JK-24)
  views: q('views', '4') as '4' | '2' | '8', // drawn directions in the 2D scene. 8 = flat drawings on 3D joints, not mirrored
  anim: q('anim', 'idle') as DinoAnim,
  look: q('look', 'chibi') as Look,
  boss: q('boss', '2.7'),
  warn: q('warn', 'both') as 'pose' | 'flash' | 'zone' | 'both',
  cones: q('cones', 'on') as 'on' | 'off',
  turn: q('turn', 'off') as 'on' | 'off',
  zoom: q('zoom', 'game') as 'game' | 'close',
};
if (!(state.variant in VARIANTS)) state.variant = 'A';
if (!['wrap', 'cheat', 'side'].includes(state.face)) state.face = 'cheat';
if (!(state.style in STYLES)) state.style = 'C';
if (!(state.expr in EXPR)) state.expr = 'calm';
if (!(state.form in FORMS)) state.form = 'A';
if (!(state.moment in MOMENTS)) state.moment = 'talk';
const RES = 96;
const withFaces = () => state.cast === 'faces' || state.cast === 'sheet';
const speaking = () => state.cast === 'speech';
const turned = () => state.cast === 'guests' || withFaces() || speaking() || (state.cast === 'flat' && state.views === '8');

const $ = (id: string) => document.getElementById(id)!;

// ---------- Renderer and scene: style A + camera C of the diorama prototype ----------

const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL: q('backend', '') === 'webgl' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#050407');
const PITCH = THREE.MathUtils.degToRad(55);
const FOV = 15;
const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 0.5, 200);

const envMat = (tex: EnvTexture, rx: number, ry: number) => {
  const m = new THREE.MeshLambertNodeMaterial();
  const ruv = uv().mul(vec2(rx, ry));
  m.colorNode = texture(tex.color, ruv);
  m.normalNode = normalMap(texture(tex.normal, ruv));
  return m;
};
const floorTex = floorTexture(384, 256);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 16), envMat(floorTex, 1, 1));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const rockTex = rockTexture(64);
const rockMat = envMat(rockTex, 1, 1);
const rocks: THREE.Mesh[] = [];
for (const [r, x, z, seed] of [[1.3, 5, -3.5, 1], [0.6, 6.3, -1.8, 2], [0.8, -6.5, -4.3, 3], [1.5, 0.5, -5.4, 8], [1.2, -3, -5.2, 9]]) {
  const geo = new THREE.DodecahedronGeometry(r, 1);
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const k = 1 + (fbm(v.x * 2 + v.z * 1.3 + seed * 7, v.y * 2 + v.z * 0.7, seed, 1e6, 2) - 0.5) * 0.7;
    p.setXYZ(i, v.x * k, v.y * k * 0.8, v.z * k);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, rockMat);
  m.position.set(x, r * 0.3, z);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  rocks.push(m);
}
scene.add(new THREE.HemisphereLight('#dfe4f4', '#a08c78', 2.7));
const sun = new THREE.DirectionalLight('#ffe6c4', 2.4);
sun.position.set(-6, 11, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 });
sun.shadow.bias = -0.0005;
scene.add(sun);
const torch = new THREE.PointLight('#ff9040', 4, 0, 2);
torch.position.set(4, 1.8, -1.2);
scene.add(torch);

const focus = uniform(10);
const pipeline = new THREE.RenderPipeline(renderer);
const scenePass = pass(scene, camera);
const sceneColor = scenePass.getTextureNode('output');
const dofNode = dof(sceneColor, scenePass.getViewZNode(), focus, uniform(8), uniform(3)) as unknown as THREE.Node<'vec4'>;
const hdr = dofNode.rgb.add(bloom(sceneColor, 0.25, 0.5, 1.1).rgb);
const graded = saturation(hdr, uniform(0.95)).mul(uniform(new THREE.Color('#ffe8cc')));
const contrasted = graded.sub(0.18).mul(1.0).add(0.18).max(vec3(0));
const vig = smoothstep(0.25, 0.75, screenUV.sub(0.5).length()).mul(0.6);
pipeline.outputNode = vec4(contrasted.mul(mix(vec3(1), uniform(new THREE.Color('#3a1606')), vig)), 1);

// ---------- Sprites ----------

const U = 50; // rig units per world unit: a Hero is 2 world units high
const COS = Math.cos(PITCH);
const SIN = Math.sin(PITCH);
interface Sprite {
  key: string;
  frame?: Frame;
  w: number;
  h: number;
  color: Uint8Array;
  normal: Uint8Array;
}
const frames = new Map<string, Sprite>();
let lastMs = 0;

// Frames are drawn in web workers. Wanted frames go first, then the other animations of the same direction.
const queue: Job[] = [];
const later: Job[] = [];
const asked = new Set<string>();
const idle: Worker[] = [];
const next = (w: Worker) => {
  const j = queue.shift() ?? later.shift();
  if (j) w.postMessage(j);
  else idle.push(w);
};
for (let i = 0; i < Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) - 2)); i++) {
  const w = new Worker(new URL('./dinoworker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (e: MessageEvent<Sprite & { ms: number }>) => {
    frames.set(e.data.key, e.data);
    lastMs = e.data.ms;
    next(w);
  };
  w.onerror = (e) => fail(e.message || 'worker failed');
  idle.push(w);
}
function ask(d: Dino, is2d: boolean, name: DinoAnim, i: number, n: number, yaw: number, now = true): string {
  const weapon = weapons[d.id] ?? '';
  const key = [is2d, turned(), d.id, weapon, state.look, state.boss, name, i, yaw].join('|');
  if (!asked.has(key)) {
    asked.add(key);
    const job: Job = { key, is2d, turned: turned(), look: state.look, boss: +state.boss, id: d.id, weapon, name, t: i / n, yaw, res: RES };
    if (now && i === 0) queue.unshift(job); // the first frame of every character, then the rest
    else (now ? queue : later).push(job);
    const w = idle.pop();
    if (w) next(w);
  }
  return key;
}
function askAll(d: Dino, is2d: boolean, yaw: number, first: DinoAnim) {
  ask(d, is2d, 'idle', 0, steps(anim3(d, 'idle')), yaw);
  for (const name of new Set<DinoAnim>([first, 'idle', 'attack', 'walk'])) {
    const n = steps(anim3(d, name));
    for (let i = 0; i < n; i++) ask(d, is2d, name, i, n, yaw, name === first);
  }
}

const blank = () => pixelTexture(new Uint8Array(4), 1, 1, true);
const plane = (f: Frame) => new THREE.PlaneGeometry(f.w / U, f.h / U).translate((f.w / 2 - f.x0) / U, (f.h / 2 - f.y0) / U, 0);
const flatMat = (color: string, opacity: number) => new THREE.MeshBasicNodeMaterial({ color, opacity, transparent: true, depthWrite: false });

const CONE = THREE.MathUtils.degToRad(70);
interface Actor {
  dino: Dino | null; // a Dino or a 3D Hero. null = a 2D Hero of the older prototype
  old: number; // which 2D Hero
  is2d: boolean; // a Dino as a flat drawing
  frame: Frame;
  color: THREE.TextureNode;
  normal: THREE.TextureNode;
  flash: { value: number };
  mesh: THREE.Mesh;
  proxy: THREE.Mesh;
  cone: THREE.Mesh | null;
  zone: THREE.Group | null;
  x: number;
  z: number;
  heading: number; // true direction on the ground in degrees: 0 = right, 90 = to the camera
  yaw: number; // direction that is drawn
  clock: number;
  moving: boolean;
  attacking: boolean; // Space
  dir: 1 | -1; // -1 = the shown drawing is mirrored
  sprite: Sprite | null;
  shown: string;
  size: string;
  expr?: Expr; // fixed expression in the sheet
  yelled?: boolean; // the shout of this attack is out
}
function actor(dino: Dino | null, x: number, z: number, heading: number, old = 0, is2d = false): Actor {
  const frame = !dino && turned() ? FRAME8 : HERO_FRAME; // the first picture of a Dino or 3D Hero brings its own size
  const geo = plane(frame);
  const color = texture(blank());
  const normal = texture(blank());
  const flash = uniform(0);
  const mat = new THREE.MeshLambertNodeMaterial();
  mat.colorNode = color;
  mat.normalNode = normalMap(normal, uniform(new THREE.Vector2(0.45, 0.45)));
  mat.emissiveNode = vec3(1, 0.86, 0.6).mul(flash);
  mat.alphaTest = 0.5;
  mat.side = mat.shadowSide = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.order = 'YXZ';
  const proxyMat = new THREE.MeshLambertNodeMaterial();
  proxyMat.colorNode = color;
  proxyMat.alphaTest = 0.5;
  proxyMat.side = proxyMat.shadowSide = THREE.DoubleSide;
  proxyMat.colorWrite = proxyMat.depthWrite = false;
  const proxy = new THREE.Mesh(geo, proxyMat);
  proxy.castShadow = true;
  scene.add(mesh, proxy);
  let cone: THREE.Mesh | null = null;
  let zone: THREE.Group | null = null;
  if (dino?.zone) {
    cone = new THREE.Mesh(new THREE.CircleGeometry(dino.id === 'boss' ? 5.5 : 3.6, 32, -CONE / 2, CONE).rotateX(-Math.PI / 2), flatMat('#ffd060', 0.2));
    zone = new THREE.Group();
    const [d, rx, rz] = dino.zone!.map((v) => (v * dino.scale) / U);
    const disc = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2), flatMat('#ff5030', 0.9));
    const fill = new THREE.Mesh(disc, flatMat('#ff3018', 0.4));
    for (const m of [ring, fill]) {
      m.position.x = d;
      m.scale.set(rx, 1, rz);
      zone.add(m);
    }
    fill.position.y = 0.005;
    scene.add(cone, zone);
  }
  return { dino, old, is2d, frame, color, normal, flash, mesh, proxy, cone, zone, x, z, heading, yaw: heading, clock: x * 0.37 + 9, moving: false, attacking: false, dir: 1, sprite: null, shown: '', size: '' };
}
const HEROES = [...heroes('strong'), ...guests()];
const weapons: Record<string, string> = { borr: 'club', ulf: 'bow', tikk: 'hammer', orm: 'staff' };
const weaponOf = (id: string) => WEAPONS.find((w) => w.id === weapons[id]) ?? NONE; // Guests have open hands
let actors: Actor[] = [];
let active = 0;
function build(keep = true) {
  const old = actors;
  for (const a of old) for (const o of [a.mesh, a.proxy, a.cone, a.zone]) if (o) scene.remove(o);
  const party = heroes3d(weapons);
  const [nicker, cap, honey, boss] = dinos(state.look, +state.boss);
  const is2d = state.cast === 'flat';
  actors =
    state.cast === 'sheet'
      ? EXPRS.flatMap((expr, col) => [0, 1, 2, 3].map((row) => ({ ...actor(null, -8.05 + col * 2.3, -4.1 + row * 2.75, 90, row), expr })))
      : speaking()
      ? speechCast(nicker, cap)
      : state.cast === 'guests' || state.cast === 'faces'
      ? HEROES.map((_, i) => actor(null, i < 4 ? -4.8 + i * 3.2 : -3.2 + (i - 4) * 3.2, i < 4 ? 3.9 : 0.9, state.cast === 'faces' ? (i % 2 ? 135 : 45) : i % 2 ? 180 : 0, i))
      : state.cast !== 'heroes'
      ? [
          ...party.map((h, i) => actor(is2d ? null : h, -7.4 + i * 2.2, 3.3, [30, 60, 60, 30][i], i)),
          actor(nicker, 2.4, 3.3, 150, 0, is2d), actor(cap, 5.6, 3, 120, 0, is2d), actor(honey, -5.4, -0.7, 30, 0, is2d), actor(boss, 0.2, -0.7, 35, 0, is2d),
        ]
      : [...party.map((h, i) => actor(h, -4.8 + i * 3.2, 3.4, 45)), ...party.map((_, i) => actor(null, -4.8 + i * 3.2, -0.3, 45, i))];
  active = Math.min(active, actors.length - 1);
  if (!keep) return;
  old.forEach((o, i) => Object.assign(actors[i], { x: o.x, z: o.z, heading: o.heading, yaw: o.yaw, clock: o.clock }));
}

// ---------- Speech (JK-23): who stands where, and what happens in an Encounter ----------

const talk = new Talk();
const options = (): Options => ({ form: state.form, letters: state.letters, names: state.names, shout: state.shout, font: state.font, size: +state.size });
type Place = [x: number, z: number, heading: number];
const PLACES: Record<Moment, Record<string, Place>> = {
  talk: { borr: [-1.3, 1.2, 45], tikk: [1.3, 1.2, 135], ulf: [3.3, -0.3, 135], orm: [-3.4, -0.5, 45] },
  walk: { borr: [-3, 0.4, 0], tikk: [-4.7, 1.7, 0], ulf: [-1.2, 1.5, 0], orm: [-6.3, 0.6, 0] },
  shout: { borr: [-1.5, 1.8, 0], tikk: [-1.9, -1.3, 0], ulf: [-5, 0.1, 0], orm: [-4.6, 3, 0] },
  edge: { borr: [-2, 1.4, 45], tikk: [4.6, -0.5, 90], ulf: [0, 2.4, 135], orm: [0, 0.2, 135] }, // Ulf and Orm: see below
};
function speechCast(nicker: Dino, cap: Dino): Actor[] {
  const half = (11.25 / 2) * (innerWidth / innerHeight); // half of the screen width, in world units
  const at: Record<string, Place> = { ...PLACES[state.moment] };
  if (state.moment === 'edge') [at.ulf, at.orm] = [[half - 0.3, 2.4, 135], [half + 1.6, 0.2, 135]]; // cut off, and off screen
  // The rock on the right hides Tikk in the scene about the screen edge.
  rocks[0].position.set(...((state.moment === 'edge' ? [4.7, 0.39, 0.9] : [5, 0.39, -3.5]) as [number, number, number]));
  const cast = HEROES.slice(0, 4).map((h, i) => actor(null, ...at[h.id], i));
  if (state.moment === 'shout') cast.push(actor(nicker, 1.5, 2, 180, 0, true), actor(cap, 3.4, -1, 180, 0, true));
  return cast;
}
const TURNS = ['borr', 'nicker', 'ulf', 'capskull', 'tikk', 'orm']; // who attacks, again and again
let turnNo = 0;
let turnSec = 0;
let march = 1; // the Party walks to the right (1) or to the left (-1)
const who = (id: string) => actors.findIndex((a) => (a.dino?.id ?? HEROES[a.old].id) === id);
function beginSpeech() {
  talk.start(state.moment);
  [turnNo, turnSec, march] = [0, -0.8, 1];
}
function tickSpeech(dt: number) {
  talk.layout(options(), pen);
  talk.tick(dt, options());
  const i = talk.line ? who(talk.line.who) : -1;
  if (i >= 0) active = i; // WASD moves the speaker
  if (state.moment === 'walk') {
    const xs = actors.map((a) => a.x);
    if (Math.max(...xs) > 7) march = -1;
    if (Math.min(...xs) < -7) march = 1;
  }
  if (state.moment === 'shout' && (turnSec += dt) > 0) {
    active = who(TURNS[turnNo]);
    Object.assign(actors[active], { attacking: true, clock: 0, yelled: false });
    turnNo = (turnNo + 1) % TURNS.length;
    turnSec = -2.6;
  }
}
const pads: boolean[] = [];
function gamepad() {
  const g = [...navigator.getGamepads()].find(Boolean);
  const now = g ? [g.buttons[0]?.pressed, g.buttons[1]?.pressed, g.buttons[12]?.pressed || g.axes[1] < -0.6, g.buttons[13]?.pressed || g.axes[1] > 0.6] : [];
  now.forEach((on, i) => {
    if (on && !pads[i]) pressSpeech(['Space', 'Escape', 'ArrowUp', 'ArrowDown'][i]);
    pads[i] = !!on;
  });
}
const pen = ($('talk') as HTMLCanvasElement).getContext('2d')!;
const portraits = new Map<string, Portrait>();
function portrait(id: string, side: 'left' | 'right'): Portrait {
  const l = talk.line?.who === id ? talk.line : undefined;
  const look: FaceState = { style: state.style, expr: l?.expr ?? (talk.shout ? 'shout' : 'calm'), mouth: talk.mouth(), blink: blinks(performance.now() / 1000, who(id)) };
  const key = [id, side, look.expr, look.mouth, look.blink].join('|');
  let p = portraits.get(key);
  if (!p) {
    // The same drawing as the sprite with twice as many pixels, cut around the head.
    const pic = drawWithFace(HEROES[who(id)], NONE, side === 'left' ? 45 : 135, 'idle', 0, RES * 2, look, '')!;
    const u = (RES * 2) / 100;
    const [w, h] = [104, 112];
    p = { img: toImage(pic.key, pic.color, pic.w, pic.h), x: Math.round((FRAME8.x0 + (side === 'left' ? 3 : -3)) * u - w / 2), y: pic.h - Math.round((FRAME8.y0 + 109) * u), w, h };
    portraits.set(key, p);
  }
  return p;
}
function drawSpeech(perUnit: number) {
  const c = pen.canvas;
  if (c.width !== surface.width || c.height !== surface.height) [c.width, c.height] = [surface.width, surface.height];
  const place = (id: string): Anchor => {
    const a = actors[who(id)];
    const [x, feet] = toScreen(a.mesh.position.x, a.mesh.position.y, a.mesh.position.z);
    return { x, feet: feet + perUnit * 0.08, top: feet - perUnit * 2.12, name: HEROES[a.old].name.split(' ')[0] };
  };
  talk.layout(options(), pen);
  talk.draw(pen, options(), actors.filter((a) => !a.dino).map((a) => HEROES[a.old].id), place, portrait);
}

// How far the nearest foot is drawn below the ground point of the Dino, in units.
const feetBelow = (d: Dino) => (Math.max(...Object.values(d.skeleton.legs).map((l) => Math.hypot(...l.foot))) + 10) * d.scale * 0.47;

const norm = (a: number) => ((a % 360) + 360) % 360;
const diff = (a: number, b: number) => norm(a - b + 180) - 180;
// Which direction to draw for the true direction. Keeps the last one near a border, so the sprite does not flicker.
function drawnYaw(a: Actor): number {
  const v = a.dino && !a.is2d ? state.variant : 'B'; // the flat drawings have only front and back
  const options = state.cast === 'flat' && state.views === '2' ? [45, 135] : turned() || v === 'A' ? [0, 45, 90, 135, 180, 225, 270, 315] : v === 'B' ? [45, 135, 225, 315] : [0, 180];
  let best = options.includes(a.yaw) ? a.yaw : options[0];
  for (const o of options) if (Math.abs(diff(a.heading, o)) < Math.abs(diff(a.heading, best)) - 8) best = o;
  return best;
}

function show(a: Actor, p: Sprite) {
  if (p.key === a.shown) return;
  a.shown = p.key;
  a.sprite = p;
  const size = `${p.w}x${p.h}`;
  if (a.size !== size) {
    a.size = size;
    if (p.frame) {
      a.frame = p.frame;
      a.mesh.geometry.dispose();
      a.mesh.geometry = a.proxy.geometry = plane(p.frame);
    }
    a.color.value.dispose();
    a.normal.value.dispose();
    a.color.value = pixelTexture(p.color, p.w, p.h, true);
    a.normal.value = pixelTexture(p.normal, p.w, p.h, false);
  } else {
    (a.color.value.image as any).data = p.color;
    (a.normal.value.image as any).data = p.normal;
    a.color.value.needsUpdate = a.normal.value.needsUpdate = true;
  }
}
// Directions to the left are the mirrored drawing of the direction to the right.
function showDino(a: Actor, name: DinoAnim, t: number): 1 | -1 {
  const d = a.dino!;
  const n = steps(anim3(d, name));
  const i = Math.floor(t * n + 1e-6) % n;
  const mirror = d.body !== 'hero' && !turned() && a.yaw > 90 && a.yaw < 270; // a mirrored Hero would hold the weapon in the other hand
  const yaw = mirror ? norm(180 - a.yaw) : a.yaw;
  askAll(d, a.is2d, yaw, name);
  const key = ask(d, a.is2d, name, i, n, yaw);
  // Until the first drawing is ready, stand still, so no character stays invisible.
  const p = frames.get(key) ?? (a.sprite ? undefined : frames.get(ask(d, a.is2d, 'idle', 0, steps(anim3(d, 'idle')), yaw)));
  const waiting = frames.has(key) ? -1 : later.findIndex((x) => x.key === key);
  if (waiting >= 0) queue.unshift(...later.splice(waiting, 1)); // on screen now, so draw it next
  if (p) {
    show(a, p);
    a.dir = mirror ? -1 : 1;
  }
  return a.dir; // a missing frame keeps the last one
}

// ---------- UI ----------

const allRows: [string, keyof typeof state, [string, string][]][] = [
  ['Scene (C)', 'cast', [['speech', 'Speech'], ['faces', 'Faces'], ['sheet', 'All expressions'], ['all', 'All 3D'], ['flat', 'All 2D'], ['heroes', 'Heroes 2D + 3D'], ['guests', 'Heroes + Guests']]],
  ['Face style (Q / E)', 'style', Object.entries(STYLES).map(([k, v]) => [k, `${k}: ${v}`])],
  ['Expression (N)', 'expr', EXPRS.map((k) => [k, EXPR[k].name])],
  ['Speech (M)', 'talk', [['off', 'Off'], ['loop', 'Open and close'], ['shapes', 'Mouth shapes']]],
  ['Blinking (B)', 'blink', [['on', 'On'], ['off', 'Off']]],
  ['Form (Q / E)', 'form', Object.entries(FORMS).map(([k, v]) => [k, `${k}: ${v}`])],
  ['Situation (1 2 3 4)', 'moment', Object.entries(MOMENTS) as [string, string][]],
  ['Shout (X)', 'shout', [['own', 'Own spiky bubble'], ['same', 'Same form as dialogue']]],
  ['Camera (Z)', 'cam', [['stay', 'Stays'], ['closer', 'Moves closer']]],
  ['Letters (L)', 'letters', [['one', 'One by one'], ['all', 'All at once']]],
  ['Name in the bubble (N)', 'names', [['on', 'On'], ['off', 'Off']]],
  ['Font (P)', 'font', [['pixel', 'Pixel'], ['plain', 'Plain']]],
  ['Text size (G)', 'size', [['2', 'Small'], ['3', 'Medium'], ['4', 'Large']]],
  ['Side view head (Q / E)', 'face', [['wrap', 'Before'], ['cheat', 'Turned to camera (chosen)'], ['side', 'Own drawing']]],
  ['Animation', 'anim', [['idle', 'Idle (1)'], ['walk', 'Walk (2)'], ['attack', 'Big attack (3)']]],
  ['Attack warning', 'warn', [['pose', 'Pose only'], ['flash', '+ Flash'], ['zone', '+ Ground area'], ['both', '+ Both']]],
  ['Boss Dino size', 'boss', [['2.2', '2.2x'], ['2.7', '2.7x'], ['3.2', '3.2x']]],
  ['Proportions', 'look', [['chibi', 'Chibi'], ['natural', 'Natural']]],
  ['View cones (V)', 'cones', [['on', 'On'], ['off', 'Off']]],
  ['Turn around (T)', 'turn', [['on', 'On'], ['off', 'Off']]],
  ['Camera', 'zoom', [['game', 'Game'], ['close', 'Close-up (Z)']]],
];
const FACE_ROWS = ['style', 'expr', 'talk', 'blink'];
const SPEECH_ROWS = ['form', 'moment', 'shout', 'cam', 'letters', 'names', 'font', 'size'];
const rowsNow = () => allRows.filter(([, k]) => (state.cast === 'sheet' ? ['cast', 'style', 'talk'].includes(k) : state.cast === 'faces' ? ['cast', 'anim', 'turn', 'zoom', ...FACE_ROWS].includes(k) : speaking() ? ['cast', ...SPEECH_ROWS].includes(k) : ![...FACE_ROWS, ...SPEECH_ROWS].includes(k)));
function set(k: string, v: string) {
  const from = state.cast;
  (state as any)[k] = v;
  if (k === 'look' || k === 'boss' || k === 'views') build();
  if (k === 'cast' && v !== from) build([v, from].every((x) => x === 'all' || x === 'flat')); // 2D and 3D swap in place
  if (k === 'anim') for (const a of actors) a.clock = 0;
  if (k === 'moment') build(false);
  if (speaking() && (k === 'cast' || k === 'moment')) beginSpeech();
  refresh();
}
function refresh() {
  $('panel').replaceChildren(
    ...rowsNow().flatMap(([label, k, opts]) => {
      const l = document.createElement('span');
      l.textContent = label;
      const box = document.createElement('div');
      for (const [v, text] of opts) {
        const b = document.createElement('button');
        b.textContent = text;
        b.className = state[k] === v ? 'on' : '';
        b.onclick = () => (set(k, v), b.blur());
        box.append(b);
      }
      return [l, box];
    }),
  );
  for (const [k, v] of Object.entries(state)) url.searchParams.set(k, v);
  try {
    history.replaceState(null, '', url);
  } catch {}
  $('names').style.display = state.cast === 'sheet' ? '' : 'none';
  for (const m of rocks) m.visible = state.cast !== 'sheet';
  document.body.classList.toggle('speech', speaking());
  $('talk').style.display = speaking() ? '' : 'none';
  $('label').textContent = speaking() ? `${state.form} (${FORMS[state.form]})` : withFaces() ? `${state.style} (${STYLES[state.style]})` : state.cast === 'guests' ? FACES[state.face] : state.cast === 'flat' ? VIEWS[state.views] : `${state.variant} (${VARIANTS[state.variant]})`;
}
const VIEWS = { '4': '2D: 4 directions, mirrored', '8': '2D + 3D: 8 directions, no mirror', '2': '2D: 2 directions, front only' };
const FACES: Record<Face, string> = { wrap: 'Side view: before', cheat: 'Side view: head turned to the camera', side: 'Side view: own drawing' };
const FACE_KEYS: Face[] = ['wrap', 'cheat', 'side'];
const turnTo = <T,>(list: T[], now: T, d = 1): T => list[(list.indexOf(now) + d + list.length) % list.length];
const cycle = (d: number) => speaking() ? set('form', turnTo(Object.keys(FORMS) as Form[], state.form, d)) : withFaces() ? set('style', turnTo(Object.keys(STYLES) as Style[], state.style, d)) : state.cast === 'guests' ? set('face', FACE_KEYS[(FACE_KEYS.indexOf(state.face) + d + 3) % 3]) : state.cast === 'flat' ? set('views', '482'[('482'.indexOf(state.views) + d + 3) % 3]) : set('variant', 'ABC'[('ABC'.indexOf(state.variant) + d + 3) % 3]);
$('prev').onclick = () => cycle(-1);
$('next').onclick = () => cycle(1);

let verdictUntil = 0;
function verdict(text: string, color: string) {
  $('dodge').textContent = text;
  $('dodge').style.color = color;
  verdictUntil = performance.now() + 1100;
}
const DODGE = 0.25; // seconds before the hit in which a Dodge works. The flash marks the same time.
const attackOf = (a: Actor) => {
  const an = anim3(a.dino!, 'attack');
  return { an, sec: a.clock % (an.dur + 0.8), hit: an.strike! * an.dur, warn: an.warn! * an.dur };
};
function dodge() {
  const a = actors[active];
  if (!a.dino || a.dino.body === 'hero') return verdict('Select a Dino first (Next / Tab)', '#e8e2d4');
  if (!(a.attacking || state.anim === 'attack')) return verdict('Start an attack first (Attack / F)', '#e8e2d4');
  const { sec, hit, warn } = attackOf(a);
  const early = hit - sec;
  if (early >= 0 && early <= DODGE) verdict('DODGE!', '#9cf07c');
  else if (early > DODGE && sec > warn) verdict(`Too early (${(early - DODGE).toFixed(2)} s)`, '#ffc050');
  else if (early < 0 && early > -0.5) verdict(`Too late (${(-early).toFixed(2)} s)`, '#ff7050');
}

const keys = new Set<string>();
function pressSpeech(code: string) {
  if (code === 'Space' || code === 'Enter') talk.next(options());
  if (code === 'Escape') talk.skip();
  if (code === 'ArrowUp') talk.choose(-1, options());
  if (code === 'ArrowDown') talk.choose(1, options());
  if (/^Digit[1-4]$/.test(code)) set('moment', Object.keys(MOMENTS)[+code[5] - 1]);
  if (code === 'KeyX') set('shout', state.shout === 'own' ? 'same' : 'own');
  if (code === 'KeyZ') set('cam', state.cam === 'stay' ? 'closer' : 'stay');
  if (code === 'KeyL') set('letters', state.letters === 'one' ? 'all' : 'one');
  if (code === 'KeyN') set('names', state.names === 'on' ? 'off' : 'on');
  if (code === 'KeyP') set('font', state.font === 'pixel' ? 'plain' : 'pixel');
  if (code === 'KeyG') set('size', turnTo(['2', '3', '4'], state.size));
  if (code === 'KeyH') document.body.classList.toggle('clean');
}
function press(code: string, shift = false) {
  if (speaking() && !['KeyQ', 'KeyE', 'KeyC'].includes(code)) return pressSpeech(code);
  if (code === 'KeyQ') cycle(-1);
  if (code === 'KeyE') cycle(1);
  if (code === 'Digit1') set('anim', 'idle');
  if (code === 'Digit2') set('anim', 'walk');
  if (code === 'Digit3') set('anim', 'attack');
  if (code === 'KeyV') set('cones', state.cones === 'on' ? 'off' : 'on');
  if (code === 'KeyT') set('turn', state.turn === 'on' ? 'off' : 'on');
  if (code === 'KeyZ') set('zoom', state.zoom === 'game' ? 'close' : 'game');
  if (code === 'KeyC') set('cast', { all: 'flat', flat: 'heroes', heroes: 'guests', guests: 'faces', faces: 'sheet', sheet: 'speech', speech: 'all' }[state.cast]);
  if (code === 'KeyN' && state.cast === 'faces') set('expr', turnTo(EXPRS, state.expr, shift ? -1 : 1));
  if (code === 'KeyM' && withFaces()) set('talk', turnTo<MouthMode>(['off', 'loop', 'shapes'], state.talk));
  if (code === 'KeyB' && withFaces()) set('blink', state.blink === 'on' ? 'off' : 'on');
  if (code === 'KeyX') {
    const id = actors[active].dino?.id ?? HEROES[actors[active].old].id;
    if (id in weapons) {
      weapons[id] = WEAPONS3[(WEAPONS3.findIndex((w) => w.id === weapons[id]) + 1) % WEAPONS3.length].id;
      build();
    } else verdict('Only Heroes have weapons', '#e8e2d4');
  }
  const chosen = state.cast === 'sheet' ? actors : [actors[active]]; // the sheet turns and attacks as one
  if (code === 'KeyR')
    for (const a of chosen) // turn until another direction is drawn
      for (let i = 0; i < 8; i++) {
        a.heading = norm(a.heading + 45);
        if (drawnYaw(a) !== a.yaw) break;
      }
  if (code === 'KeyF') for (const a of chosen) Object.assign(a, { attacking: true, clock: 0 });
  if (code === 'Space') dodge();
  if (code === 'Tab') active = (active + (shift ? actors.length - 1 : 1)) % actors.length;
}
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (!e.repeat) press(e.code, e.shiftKey);
});
// Touch: buttons for the keys, and hold a finger on the scene to walk in that direction.
for (const b of document.querySelectorAll<HTMLButtonElement>('#touch button')) b.onclick = () => (b.dataset.key === 'menu' ? $('panel').classList.toggle('open') : press(b.dataset.key!));
// In the speech scene, a click or a tap selects an answer, or goes on.
const screenPoint = (e: MouseEvent): [number, number] => [(e.clientX / innerWidth) * surface.width, (e.clientY / innerHeight) * surface.height];
addEventListener('pointermove', (e) => speaking() && talk.point(...screenPoint(e)));
addEventListener('click', (e) => {
  if (!speaking() || !(e.target instanceof HTMLCanvasElement)) return;
  if (talk.point(...screenPoint(e)) || !talk.answering(options())) talk.next(options());
});
let finger: [number, number] = [0, 0];
const steer = (e: PointerEvent) => {
  if (e.pointerType === 'mouse' || speaking() || !(e.target instanceof HTMLCanvasElement)) return;
  const [x, y] = [e.clientX - innerWidth / 2, e.clientY - innerHeight / 2];
  finger = Math.hypot(x, y) > 30 ? [x, y] : [0, 0];
};
addEventListener('pointerdown', steer);
addEventListener('pointermove', (e) => finger.some(Boolean) && steer(e));
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => (finger = [0, 0]));
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
addEventListener('resize', () => {
  if (flat) sizeFlat();
  else renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
});

// ---------- Loop ----------

// Sharp sprites: cancel the perspective size change, then move the sprite onto the nearest whole screen pixel.
const view3 = new THREE.Vector3();
function fitToPixels(mesh: THREE.Mesh, dir: number, dist: number, px: number, push: number) {
  view3.copy(mesh.position).applyMatrix4(camera.matrixWorldInverse);
  const k0 = -view3.z / dist;
  // Feet that are nearer to the camera are drawn below the origin. Move the sprite toward the camera, or the floor hides them.
  const k = k0 - push / dist;
  view3.multiplyScalar(k / k0);
  mesh.scale.set(dir * k, k, 1);
  const el = surface;
  const snap = (v: number, size: number) => (Math.round(v / k / px - (size % 2) / 2) + (size % 2) / 2) * px * k;
  view3.x = snap(view3.x, el.width);
  view3.y = snap(view3.y, el.height);
  mesh.position.copy(view3.applyMatrix4(camera.matrixWorld));
}

const timer = new THREE.Timer();
const target = new THREE.Vector3(0, 0.8, 0.4);
let fps = 60;
let viewNow = 0; // JK-23: the camera moves closer in steps of whole sprite pixels, with a short transition
let backend = '';
function frame() {
  timer.update();
  const dt = THREE.MathUtils.clamp(timer.getDelta(), 0, 0.1);
  if (dt) fps += (1 / dt - fps) * 0.05;
  const on = (...c: string[]) => (c.some((k) => keys.has(k)) ? 1 : 0);
  const arrow = (code: string) => (speaking() ? '' : code); // the arrows select an answer
  const dx = on('KeyD', arrow('ArrowRight')) - on('KeyA', arrow('ArrowLeft')) || finger[0];
  const dz = on('KeyS', arrow('ArrowDown')) - on('KeyW', arrow('ArrowUp')) || finger[1];
  if (speaking()) {
    gamepad();
    tickSpeech(dt);
  }
  const dirs: number[] = [];

  actors.forEach((a, i) => {
    const marching = speaking() && state.moment === 'walk';
    const moving = marching || (i === active && (dx !== 0 || dz !== 0));
    if (moving !== a.moving) a.clock = 0;
    a.moving = moving;
    if (moving) {
      a.attacking = false;
      const [gx, gz] = marching ? [march, 0] : [dx, dz];
      const l = Math.hypot(gx, gz);
      const speed = a.dino ? 1.1 + a.dino.scale * 0.5 : marching ? 1.6 : 2.4;
      const far = speaking() ? 14 : 8;
      a.x = THREE.MathUtils.clamp(a.x + (gx / l) * speed * dt, -far, far);
      a.z = THREE.MathUtils.clamp(a.z + (gz / l) * speed * dt, speaking() ? -7 : -4, 5);
      const goal = norm((Math.atan2(gz, gx) * 180) / Math.PI);
      a.heading = norm(a.heading + THREE.MathUtils.clamp(diff(goal, a.heading), -400 * dt, 400 * dt));
    } else if (state.turn === 'on' && (a.dino || turned())) a.heading = norm(a.heading + 40 * dt);
    a.yaw = drawnYaw(a);
    a.clock += dt;

    let [mx, mz] = [0, 0];
    if (!a.dino) {
      const view = a.yaw > 180 ? 'back' : 'front';
      const h = HEROES[a.old];
      const w = weaponOf(h.id);
      const name = moving ? 'walk' : a.attacking ? 'attack' : state.anim;
      const dur = animFor(name, w.hold).dur;
      if (a.attacking && a.clock >= dur) a.attacking = false;
      const sec = a.clock % (name === 'attack' ? dur + 0.8 : dur);
      const [n2, s2] = sec < dur ? ([name, sec] as const) : (['idle', 0] as const);
      if (speaking()) {
        const line = talk.line?.who === h.id ? talk.line : undefined;
        const pic = drawWithFace(h, w, a.yaw, n2, s2, RES, { style: state.style, expr: line?.expr ?? 'calm', mouth: line && talk.mouth(), blink: blinks(performance.now() / 1000, a.old) }, a.shown);
        if (pic) show(a, pic as Sprite);
        if (a.attacking && !a.yelled && faceAt(animFor('attack', w.hold), s2 / dur) === 'shout') {
          a.yelled = true;
          talk.shout = { who: h.id, text: SHOUTS[h.id], sec: 0 };
        }
      } else if (withFaces()) {
        // The selected character speaks. In the sheet, all of them do. Walking, speech and blinking run on their own clocks.
        const now = performance.now() / 1000;
        const mouth = state.cast === 'sheet' || i === active ? speech(state.talk, LINES[h.id], now) : undefined;
        const still = state.cast === 'sheet' && n2 === 'idle'; // 32 characters at once: only the faces move
        const pic = drawWithFace(h, w, a.yaw, n2, still ? 0 : s2, RES, { style: state.style, expr: a.expr ?? state.expr, mouth, blink: state.blink === 'on' && blinks(now, a.old + (a.expr ? EXPRS.indexOf(a.expr) * 4 : 0)) }, a.shown);
        if (pic) show(a, pic as Sprite);
      } else show(a, (turned() ? drawTurned(h, w, a.yaw, n2, s2, RES, state.face) : draw('A', h, w, view, n2, s2, RES)) as Sprite);
      dirs.push(!turned() && a.yaw > 90 && a.yaw < 270 ? -1 : 1);
    } else {
      const fight = !moving && (a.attacking || state.anim === 'attack');
      let zone = 0;
      a.flash.value = 0;
      if (fight) {
        const { an, sec, hit, warn } = attackOf(a);
        if (a.attacking && a.clock >= an.dur) a.attacking = false;
        const t = Math.min(0.9999, sec / an.dur);
        dirs.push(sec < an.dur ? showDino(a, 'attack', t) : showDino(a, 'idle', 0));
        const move = sec < an.dur ? ((pose3(an, Math.floor(t * steps(an)) / steps(an)).move ?? 0) * a.dino.scale) / U : 0;
        mx = Math.cos(THREE.MathUtils.degToRad(a.heading)) * move;
        mz = Math.sin(THREE.MathUtils.degToRad(a.heading)) * move;
        if (sec > warn && sec < hit + 0.12) zone = Math.min(1, (sec - warn) / (hit - warn));
        if ((state.warn === 'flash' || state.warn === 'both') && hit - sec > 0 && hit - sec < DODGE) a.flash.value = 0.55 * ((hit - sec) / DODGE);
      } else {
        const name = moving ? 'walk' : state.anim;
        dirs.push(showDino(a, name, (a.clock / anim3(a.dino, name).dur) % 1));
      }
      if (a.zone && a.cone && a.dino.zone) {
        a.zone.visible = zone > 0 && (state.warn === 'zone' || state.warn === 'both');
        a.zone.position.set(a.x, 0.03, a.z);
        a.zone.rotation.y = -THREE.MathUtils.degToRad(a.heading);
        const [, rx, rz] = a.dino.zone.map((v) => (v * a.dino!.scale) / U);
        a.zone.children[1].scale.set(rx * zone || 0.001, 1, rz * zone || 0.001);
        a.cone.visible = state.cones === 'on' && !fight && !speaking();
        a.cone.position.set(a.x, 0.02, a.z);
        a.cone.rotation.y = -THREE.MathUtils.degToRad(a.heading);
        (a.cone.material as THREE.MeshBasicNodeMaterial).opacity = i === active ? 0.34 : 0.2;
      }
    }
    a.mesh.position.set(a.x + mx, 0.05, a.z + mz);
    a.proxy.scale.x = dirs[i];
    a.mesh.rotation.y = 0;
    a.mesh.rotation.x = -PITCH;
    a.proxy.position.copy(a.mesh.position);
    a.proxy.rotation.y = Math.atan2(sun.position.x, sun.position.z);
  });
  if (performance.now() > verdictUntil) {
    const line = state.cast === 'faces' && state.talk !== 'off' ? LINES[HEROES[actors[active].old].id] : '';
    $('dodge').textContent = line.slice(0, said(line, performance.now() / 1000) + 1); // only to judge the mouth. JK-23 decides how speech looks.
    $('dodge').style.color = '#e8e2d4';
  }

  // The camera height follows the window, so one sprite pixel is a whole number of screen pixels: 2 at 1080p.
  const H = surface.height;
  const narrow = surface.width < H; // a phone: show at least 7 world units, and follow the selected character
  const byHeight = Math.max(state.zoom === 'game' ? 1 : 2, Math.round(H / 48 / (state.zoom === 'game' ? 11 : 5.6)));
  const near = speaking() && state.cam === 'closer' && !!talk.line && state.moment !== 'walk';
  const goalH = H / 48 / (narrow ? Math.max(1, Math.min(byHeight, Math.floor(surface.width / 48 / (state.zoom === 'game' ? 7 : 3.5)))) : byHeight + (near ? 1 : 0));
  viewNow += (goalH - viewNow) * (speaking() && viewNow ? 1 - Math.exp(-dt * 7) : 1);
  if (Math.abs(goalH - viewNow) < 0.03) viewNow = goalH;
  const viewH = viewNow;
  const dist = viewH / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
  const cur = actors[active];
  const tall = cur.dino?.id === 'boss' ? 1.9 : 0.8;
  if (speaking()) {
    const mid = actors.reduce((s, a) => s + a.x, 0) / actors.length;
    // The text box needs room under the characters, and a bubble needs room above them.
    const room = near ? (state.form === 'A' ? -0.3 : 1.1) : 0;
    const goal = new THREE.Vector3(narrow ? cur.x : state.moment === 'walk' ? THREE.MathUtils.clamp(mid, -2, 2) : near && state.moment === 'edge' ? cur.x : 0, 0.8, near && state.moment === 'edge' ? cur.z + room - 0.6 : room);
    target.lerp(goal, 1 - Math.exp(-dt * 5));
  } else target.lerp(new THREE.Vector3(state.zoom === 'game' && !narrow ? (state.cast === 'sheet' ? 0 : cur.x * 0.15) : cur.x, state.zoom === 'game' ? 0.8 : tall, state.zoom === 'game' ? (state.cast === 'sheet' ? -0.7 : 0) : cur.z - 0.5), 1 - Math.exp(-dt * 5));
  camera.position.set(target.x, target.y + Math.sin(PITCH) * dist, target.z + Math.cos(PITCH) * dist);
  camera.lookAt(target);
  camera.near = dist * 0.3;
  camera.far = dist + 40;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  actors.forEach((a, i) => fitToPixels(a.mesh, dirs[i], dist, viewH / H, a.dino ? (feetBelow(a.dino) / U) * (COS / SIN) : 0));
  focus.value = dist - (state.zoom === 'game' ? 0 : 0.5);
  if (flat) drawFlat(H / viewH);
  else pipeline.render();
  if (speaking()) drawSpeech(H / viewH);
  if (state.cast === 'sheet') EXPRS.forEach((_, col) => {
    const a = actors[col * 4 + 3];
    const [x, y] = toScreen(a.x, 0, a.z);
    Object.assign(($('names').children[col] as HTMLElement).style, { left: `${(x / surface.width) * innerWidth}px`, top: `${(y / surface.height) * innerHeight + 14}px` });
  });

  const d = cur.dino;
  const each = (ms: number, n: number) => (n ? (ms / n).toFixed(1) : '-');
  const drawn = `drawn: ${faceStats.bodies} bodies (${each(faceStats.bodyMs, faceStats.bodies)} ms each), ${faceStats.patches} faces (${each(faceStats.patchMs, faceStats.patches)} ms each)`;
  if (speaking())
    $('hud').textContent =
      `PROTOTYPE - throwaway (JK-23)\n${fps.toFixed(0)} fps · ${backend}\n\n${talk.line ? `line ${talk.i + 1} of ${talk.lines.length}, page ${talk.page + 1} of ${talk.pages}` : state.moment === 'shout' ? `the Encounter runs alone${talk.shout ? `: ${talk.shout.text}` : ''}` : 'no speech. Space: start again'}\n\n` +
      `Space   all letters, then continue\n↑ ↓     select an answer\nEsc     skip the dialogue\nQ / E   form\n1 2 3 4 situation\nWASD    move the speaker\nX Z L   shout, camera, letters\nN P G   name, font, text size\nH       hide these panels\nC       scene\n(mouse and gamepad also work)`;
  else if (state.cast === 'sheet')
    $('hud').textContent = `PROTOTYPE - throwaway (JK-22) · ${fps.toFixed(0)} fps · ${backend} · 1 sprite pixel = ${((H / viewH) * (2 / RES)).toFixed(2)} screen pixels\n${drawn}\nQ / E style · M speech · B blinking · 1 2 3 idle, walk, attack · F one attack\nR turn 45° · Z close-up · Tab next character · C scene`;
  else if (state.cast === 'faces')
    $('hud').textContent =
      `PROTOTYPE - throwaway (JK-22)\n${fps.toFixed(0)} fps · ${backend}\n1 sprite pixel = ${((H / viewH) * (2 / RES)).toFixed(2)} screen pixels\n${drawn.replace(', ', '\n       ')}\n\n${HEROES[cur.old].name}\nexpression: ${EXPR[state.expr].name}\n\n` +
      `Q / E   face style\nN       next expression\nTab     next character (speaks)\nWASD    move\nM       speech\nB       blinking\n1 2 3   idle, walk, attack\nF       one attack\nR       turn 45°\nC T Z   scene, turn around, close-up`;
  else $('hud').textContent =
    `PROTOTYPE - throwaway (JK-21, JK-24)\n${fps.toFixed(0)} fps · ${backend} · last Dino frame ${lastMs.toFixed(0)} ms · ${frames.size} cached, ${queue.length + later.length} waiting\n` +
    `1 sprite pixel = ${((H / viewH) * (2 / RES)).toFixed(2)} screen pixels\n\n` +
    (d
      ? `${d.name}${cur.is2d ? ' (2D drawing)' : ''}\nskeleton: ${d.body === 'hero' ? 'Hero' : d.body + '-legged'}, ${Object.keys(d.skeleton.bones).length} bones + ${Object.keys(d.skeleton.legs).length} legs${d.skeleton.arms ? ' + 2 arms' : ''}\nattack: ${d.attack}${cur.is2d ? '' : ` · parts: ${d.parts.length}`}\ndirection ${cur.heading.toFixed(0)}°, drawn as ${cur.yaw}°\n\n`
      : `${HEROES[cur.old].name}\n${turned() ? '2D drawings on 3D joints' : '2D skeleton of the older prototype'}\ndirection ${cur.heading.toFixed(0)}°, drawn as ${cur.yaw}°\n\n`) +
    `Q / E   variant\nTab     next character\nWASD    move\nR       turn 45°\n1 2 3   idle, walk, big attack\nF       one attack\nSpace   Dodge the selected Dino\nX       next weapon (Heroes)\nC V T Z scene, cones, turn around, close-up`;
}

// ---------- No GPU: a plain 2D canvas. It has no light, depth blur or rocks, but the same characters and timing. ----------

let surface: HTMLCanvasElement = renderer.domElement;
let flat: CanvasRenderingContext2D | null = null;
const images = new Map<string, HTMLCanvasElement>();
const toImage = (key: string, data: Uint8Array, w: number, h: number) => {
  let c = images.get(key);
  if (!c) {
    c = document.createElement('canvas');
    [c.width, c.height] = [w, h];
    const px = new ImageData(w, h);
    for (let y = 0; y < h; y++) px.data.set(data.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4);
    c.getContext('2d')!.putImageData(px, 0, 0);
    if (images.size > 1500) images.clear();
    images.set(key, c);
  }
  return c;
};
function sizeFlat() {
  const r = Math.min(devicePixelRatio, 2);
  [surface.width, surface.height] = [Math.round(innerWidth * r), Math.round(innerHeight * r)];
}
const spot = new THREE.Vector3();
const toScreen = (x: number, y: number, z: number): [number, number] => {
  spot.set(x, y, z).project(camera);
  return [((spot.x + 1) / 2) * surface.width, ((1 - spot.y) / 2) * surface.height];
};
function drawFlat(perUnit: number) {
  const c = flat!;
  const { width: W, height: H } = surface;
  c.imageSmoothingEnabled = false;
  c.fillStyle = '#050407';
  c.fillRect(0, 0, W, H);
  // Floor: one texture row per thin strip of the screen.
  const tex = toImage('floor', floorTex.color.image.data as Uint8Array, 384, 256);
  const ground = (px: number, py: number) => {
    spot.set((px / W) * 2 - 1, 1 - (py / H) * 2, 0.5).unproject(camera).sub(camera.position);
    const t = -camera.position.y / spot.y;
    return [camera.position.x + spot.x * t, camera.position.z + spot.z * t];
  };
  for (let y = 0; y < H; y += 4) {
    const [x0, z] = ground(0, y + 2);
    const [x1] = ground(W, y + 2);
    if (z > -8 && z < 8) c.drawImage(tex, ((x0 + 12) / 24) * 384, Math.floor(((z + 8) / 16) * 256), ((x1 - x0) / 24) * 384, 1, 0, y, W, 4);
  }
  c.fillStyle = 'rgba(30, 14, 4, 0.35)'; // near the dark, warm grade of the real scene
  c.fillRect(0, 0, W, H);
  const area = (pts: [number, number][], fill: string, line = '') => {
    c.beginPath();
    for (const [x, z] of pts) c.lineTo(...toScreen(x, 0, z));
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (line) [c.strokeStyle, c.lineWidth] = [line, 5];
    if (line) c.stroke();
  };
  const arc = (x: number, z: number, rx: number, rz: number, turn: number, from = 0, to = Math.PI * 2): [number, number][] =>
    Array.from({ length: 33 }, (_, i) => {
      const t = from + ((to - from) * i) / 32;
      const [u, v] = [Math.cos(t) * rx, Math.sin(t) * rz];
      return [x + u * Math.cos(turn) - v * Math.sin(turn), z + u * Math.sin(turn) + v * Math.cos(turn)];
    });
  for (const a of actors) {
    const turn = THREE.MathUtils.degToRad(a.heading);
    const long = a.dino ? feetBelow(a.dino) / 22 : 0.9;
    area(arc(a.x + 0.1, a.z - 0.1, long, long * 0.7, turn), 'rgba(0, 0, 0, 0.35)');
    if (a.cone?.visible) area([[a.x, a.z], ...arc(a.x, a.z, a.dino!.id === 'boss' ? 5.5 : 3.6, a.dino!.id === 'boss' ? 5.5 : 3.6, turn, -CONE / 2, CONE / 2)], 'rgba(255, 208, 96, 0.22)');
    if (a.zone?.visible) {
      const [d, rx, rz] = a.dino!.zone!.map((v) => (v * a.dino!.scale) / U);
      const k = a.zone.children[1].scale.x / rx;
      const [x, z] = [a.x + Math.cos(turn) * d, a.z + Math.sin(turn) * d];
      area(arc(x, z, rx, rz, turn), 'rgba(255, 48, 24, 0.1)', '#ff5030');
      area(arc(x, z, rx * k, rz * k, turn), 'rgba(255, 48, 24, 0.45)');
    }
  }
  const t = (perUnit * 2) / RES; // screen pixels per sprite pixel
  for (const a of [...actors].sort((p, q2) => p.z - q2.z)) {
    if (!a.sprite) continue;
    const [x, y] = toScreen(a.mesh.position.x, a.mesh.position.y, a.mesh.position.z);
    const k = RES / 100;
    c.save();
    c.translate(Math.round(x), Math.round(y));
    c.scale(Math.sign(a.mesh.scale.x) * t, t);
    const img = toImage(a.sprite.key, a.sprite.color, a.sprite.w, a.sprite.h);
    const [ix, iy] = [-Math.round(a.frame.x0 * k), Math.round(a.frame.y0 * k) - a.sprite.h];
    c.drawImage(img, ix, iy);
    if (a.flash.value > 0) {
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = Math.min(1, a.flash.value * 1.6);
      c.drawImage(img, ix, iy);
    }
    c.restore();
  }
}

for (const k of EXPRS) $('names').append(Object.assign(document.createElement('span'), { textContent: EXPR[k].name }));

async function main() {
  try {
    await renderer.init();
    backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl';
  } catch (err) {
    console.warn('No WebGPU and no WebGL2, so this page uses a 2D canvas.', err);
    renderer.domElement.remove();
    surface = document.createElement('canvas');
    document.body.prepend(surface);
    flat = surface.getContext('2d')!;
    sizeFlat();
    backend = '2D canvas (no GPU)';
    $('note').textContent = 'No GPU here: simple view, no light';
  }
  active = +q('active', '0');
  build();
  if (speaking()) beginSpeech();
  refresh();
  if (!flat) renderer.setAnimationLoop(frame);
  else {
    const loop = () => {
      frame();
      requestAnimationFrame(loop);
    };
    loop();
  }
}
function fail(err: unknown) {
  const el = $('error');
  el.style.display = 'grid';
  el.textContent = String((err as Error)?.stack ?? err);
  console.error(err);
}
main().catch(fail);
