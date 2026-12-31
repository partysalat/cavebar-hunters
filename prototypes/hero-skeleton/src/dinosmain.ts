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
import { ENDS, FEEL, FIGHTS, FLIGHT, FPS, FX_FRAMES, isNew, isShot, REACH, releaseOf, SUBJECTS, VERSIONS, type Clip, type Feel, type Subject, type Version } from './motion.ts';
import { biteReach, biteSpot, clipOf, reactOf, type MotionJob, type React } from './motiondraw.ts';

// ---------- State (all of it is in the URL) ----------

const VARIANTS = { A: '8 directions', B: '4 diagonals, like the Heroes', C: 'Side view only' };
type VariantKey = keyof typeof VARIANTS;
const url = new URL(location.href);
const q = (k: string, d: string) => url.searchParams.get(k) ?? d;
const version = (q('version', 'B') in VERSIONS ? q('version', 'B') : 'B') as Version;
const preset = (v: Version) => ({ tween: FEEL[v].held ? 'off' : 'on', overlap: String(FEEL[v].overlap), stretch: String(FEEL[v].stretch), hold: String(FEEL[v].hold), rate: FEEL[v].rate, fx: v === 'A' ? 'small' : 'big' });
const state = {
  variant: q('variant', 'A') as VariantKey,
  cast: q('cast', 'all') as 'all' | 'flat' | 'heroes' | 'guests' | 'faces' | 'sheet' | 'speech' | 'motion', // faces, sheet: JK-22. speech: JK-23. motion: JK-25
  subject: q('subject', 'club') as Subject, // JK-25, from here to `dir`
  version,
  speed: q('speed', '1'),
  order: q('order', 'turns') as 'turns' | 'both',
  tween: q('tween', preset(version).tween) as 'on' | 'off',
  overlap: q('overlap', preset(version).overlap),
  stretch: q('stretch', preset(version).stretch),
  hold: q('hold', preset(version).hold),
  rate: q('rate', preset(version).rate) as Feel['rate'],
  fx: q('fx', preset(version).fx) as 'off' | 'small' | 'big',
  hits: q('hits', 'roll') as Result, // a d20 decides, or always the same result
  cinema: q('cinema', 'on') as 'on' | 'off', // the attack as a small scene. The camera moves only on a natural 20 and a close miss
  solo: q('solo', matchMedia('(max-width: 1100px), (pointer: coarse)').matches ? 'new' : '') as '' | 'now' | 'new', // show one attack alone: the current version or the new one
  dir: q('dir', ''), // empty = the best direction for the attack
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
type Result = 'roll' | 'hit' | 'crit' | 'miss' | 'close'; // crit = a natural 20, close = one point is missing
const withFaces = () => state.cast === 'faces' || state.cast === 'sheet';
const speaking = () => state.cast === 'speech';
const motion = () => state.cast === 'motion';
const turned = () => state.cast === 'guests' || withFaces() || speaking() || motion() || (state.cast === 'flat' && state.views === '8');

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
// JK-25: when the camera turns, the floor must not end. The tiles are mirrored, so no edge shows.
for (const t of [floorTex.color, floorTex.normal]) t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
const wideFloor = new THREE.Mesh(new THREE.PlaneGeometry(72, 48), envMat(floorTex, 3, 3));
for (let i = 0, a = wideFloor.geometry.attributes.uv as THREE.BufferAttribute; i < a.count; i++) a.setXY(i, a.getX(i) - 1 / 3, a.getY(i) - 1 / 3); // the middle tile is the old floor
wideFloor.rotation.x = -Math.PI / 2;
wideFloor.receiveShadow = true;
scene.add(wideFloor);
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
const sharp = uniform(8); // how deep the sharp zone is
const pipeline = new THREE.RenderPipeline(renderer);
const scenePass = pass(scene, camera);
const sceneColor = scenePass.getTextureNode('output');
const dofNode = dof(sceneColor, scenePass.getViewZNode(), focus, sharp, uniform(3)) as unknown as THREE.Node<'vec4'>;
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
    const p = e.data;
    if (flat && p.key.startsWith('m|')) {
      // A phone without a GPU needs only the finished picture. This saves two thirds of the memory.
      toImage(p.key, p.color, p.w, p.h);
      p.color = p.normal = new Uint8Array(0);
    }
    frames.set(p.key, p);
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
  push?: number; // how far the sprite is in front of its place, toward the camera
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
      : motion()
      ? motionCast([nicker, cap, honey, boss])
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

// ---------- Attacks (JK-25): the current version and the new one, next to each other ----------

/** The attack for this result. Up to the hit, all results have the same drawings. */
const clipIn = (d: { feel: Feel | null; clip: Clip }, o: Outcome): Clip => (cinema() ? clipOf(state.subject, d.feel, true, o === 'tumble', missIn(o)) : d.clip);
const fight = () => FIGHTS[state.subject];
interface Side {
  shot: Actor; // JK-30: the arrow or the Spark in the air
  feel: Feel | null; // null = the current version
  clip: Clip;
  attacker: Actor;
  target: Actor;
  fx: Actor;
  dust: Actor; // the dust of the target
  start: number; // second of the loop in which this attack begins
}
let duel: Side[] = [];
let clock = 0; // seconds in the loop. Slow motion and the frame steps change only this.
let paused = false;
let startAt = q('at', ''); // open the page at this second of the loop, paused
addEventListener('hashchange', () => (startAt = location.hash.slice(1))); // #1.2 goes to this second without a reload
const dirNow = () => (state.dir ? +state.dir : fight().dir);
const feelNow = (): Feel => ({ push: FEEL[state.version].push, held: state.tween === 'off', overlap: +state.overlap, stretch: +state.stretch, hold: +state.hold, rate: cinema() && state.rate === 'strike' ? 'slow' : state.rate, tempo: FEEL[state.version].tempo, hits: true });
const ground = (deg: number, units: number): [number, number] => [(Math.cos(THREE.MathUtils.degToRad(deg)) * units) / U, (Math.sin(THREE.MathUtils.degToRad(deg)) * units) / U];
// On a phone the fight gets the room between the timeline and the buttons: [top, bottom] in CSS pixels.
const touch = matchMedia('(max-width: 1100px), (pointer: coarse)'); // the same as in dinos.html
const upright = () => innerWidth < innerHeight;
const cinema = () => state.cinema === 'on' || isNew(state.subject);
const single = () => state.solo !== '' || cinema();
const alone = () => single() || (state.subject === 'bite' && upright()); // one pair at a time, in the same place. Two bites do not fit on an upright phone.
const playing = () => duel.findLast((d) => d.start <= clock) ?? duel[0];
const room = () => !touch.matches ? [84, innerHeight - 150] : [upright() && !single() ? 94 : upright() ? 58 : 38, $('duel').getBoundingClientRect().top - 4];
/** World units for each CSS pixel, so that both pairs fit in the room. A close-up shows only the new version. */
function unitsPerPixel() {
  const [w, h] = cinema() ? fight().view : state.subject === 'club' ? (alone() ? [7.3, 4.6] : upright() ? [6.8, 6.8] : [12, 4.2]) : alone() ? [10.4, 10.6] : [20, 9.4];
  return Math.max(w / innerWidth, h / (room()[1] - room()[0])) * (state.zoom === 'close' ? 0.8 : 1);
}
const reach = () => (!cinema() ? REACH[state.subject as 'club' | 'bite'] : state.subject === 'bite' ? biteReach(feelNow()) : fight().reach); // from above, the club lands on the head and not on the back
function motionCast(all: Dino[]): Actor[] {
  const club = fight().heroAttacks; // or another Hero
  const beast = all.find((d) => d.id === fight().dino)!;
  const hero = HEROES.findIndex((h) => h.id === fight().hero);
  const narrow = innerWidth < innerHeight;
  const dir = dirNow();
  const [rx, rz] = cinema() && state.subject === 'bite' ? biteSpot(feelNow(), dir).map((v) => v / U) : ground(dir, reach());
  duel = (state.solo === 'now' && !cinema() ? [null] : single() ? [feelNow()] : [null, feelNow()]).map((feel, i): Side => {
    const s = i ? 1 : -1;
    // The middle between attacker and target is in the middle of its half of the screen.
    const [x, z] = alone() ? [-rx / 2 - (club ? 0.25 : 0), (club ? 0 : narrow ? 2 : 1.3) - rz / 2] : narrow ? [-rx / 2, s * 2 - rz / 2] : [s * (club ? 2.5 : 5) - rx / 2, (club ? 0.8 : 1.3) - rz / 2];
    const attacker = club ? actor(null, x, z, dir, hero) : actor(beast, x, z, dir, 0, true);
    const target = club ? actor(beast, x + rx, z + rz, norm(dir + 180), 0, true) : actor(null, x + rx, z + rz, norm(dir + 180), hero);
    const [fx, dust, shot] = [actor(null, x, z, dir), actor(null, target.x, target.z, dir), actor(null, x, z, dir)];
    fx.proxy.visible = dust.proxy.visible = shot.proxy.visible = shot.mesh.visible = false;
    attacker.push = club ? 60 : feetBelow(beast) + 45; // the club is in front of the target. The head of the Dino goes lower than its feet.
    for (const m of attacker.zone?.children ?? []) m.position.x = (REACH.bite - 10) / U; // the jaws land further away than the old ground area
    if (target.cone) target.cone.visible = false;
    if (target.zone) target.zone.visible = false;
    return { feel, clip: clipOf(state.subject, feel, cinema()), attacker, target, fx, dust, shot, start: 0 };
  });
  const [a, b] = duel.map((d) => d.clip);
  const all4 = () => duel.flatMap((d) => [d.attacker, d.target, d.fx, d.dust, d.shot]);
  if (!b) return all4();
  if (state.order === 'both' && !alone()) for (const d of duel) d.start = Math.max(a.hit, b.hit) - d.clip.hit; // both hits land together
  else duel[1].start = a.dur + 0.9;
  return all4();
}
function loopSec() {
  if (!cinema()) return Math.max(...duel.map((d) => d.start + d.clip.dur)) + 0.9;
  const r = reacting();
  return Math.max(duel[0].clip.dur, duel[0].clip.hit + r.dur - r.hit) + 0.5;
}
// The attack roll: d20 + hit bonus against armor class. It replaces the Dodge. The numbers are only examples.
// See FIGHTS.
const d20 = () => 1 + Math.floor(Math.random() * 20);
let die = +q('die', '') || d20(); // die=12 in the link sets the first roll
const missing = () => fight().armor - fight().bonus - rolled(); // points that the roll needs to hit
const rolled = () => (state.hits === 'crit' ? 20 : state.hits === 'close' ? fight().armor - fight().bonus - 1 : die);
const hitting = () => state.hits === 'hit' || (state.hits !== 'miss' && (rolled() === 20 || missing() <= 0));
// The die decides how big the scene gets. A natural 20 and a miss by one point get slow motion and a close-up: about one roll in ten.
const big = () => cinema() && state.hits !== 'hit' && state.hits !== 'miss' && (rolled() === 20 || missing() === 1);
type Outcome = React | 'close'; // close = the jump of a close miss
const outcome = (): Outcome => (!hitting() ? (big() ? 'close' : 'leap') : big() ? 'tumble' : 'shove');
const reactionIn = (o: Outcome): React => (o === 'close' ? 'leap' : o);
const reacting = (r = reactionIn(outcome())) => reactOf(state.subject, feelNow(), r);
const LATE = 0.06; // a close miss: the target jumps at the last moment
/** How fast the time goes. Slow before the strike, almost still in the hit. */
function pace() {
  if (!big()) return 1;
  const [left, hold] = [duel[0].clip.hit - clock, +state.hold / 12];
  if (isShot(state.subject) && left > 0.01) return left > -FREE + 0.02 ? 1 : left > FLIGHT / FPS ? 0.16 : 0.3; // almost still at the full draw, then the flight in slow motion
  if (left > 0.22) return left > 0.34 ? 1 : 0.5;
  if (!hitting()) return left > -0.2 ? 0.25 : 1;
  if (state.subject === 'bite' && left < -hold - 0.06) {
    // The Boss Dino has more to show. Slow again in the moment when it lets go.
    const go = clock - releaseOf(duel[0].clip, feelNow());
    return go > -0.1 && go < 0.3 ? 0.4 : 0.85;
  }
  return left > 0.01 ? 0.25 : left > -hold - 0.06 ? 0.35 : left > -hold - 0.45 ? 0.6 : 1;
}
const half = (x: number) => Math.abs(x * 24 - Math.round(x * 24)) > 0.01; // a drawing that only slow motion shows
/** The drawing at this time, and the place on the way to the next drawing. The 48 drawings per second show only in slow motion. */
function momentOf(c: Clip, t: number) {
  const n = Math.max(0, c.drawings.findLastIndex((x) => x.at <= t + 1e-6));
  const [p, q2] = [c.drawings[n], c.drawings[n + 1] ?? c.drawings[n]];
  const u = THREE.MathUtils.clamp((t - p.at) / (q2.at - p.at || 1), 0, 1);
  let i = n;
  while (!big() && i && half(c.drawings[i].at)) i--;
  return { i, held: c.drawings[i].held, move: p.move + (q2.move - p.move) * u, rise: p.rise + (q2.rise - p.rise) * u };
}
type CameraKey = [t: number, units: number, up: number, zoom: number, turn: number];
/** The camera of the scene. t = second from the hit, units = in front of the attacker, up = height, turn = degrees around the fight. */
function cameraPath(o: Outcome): CameraKey[] {
  const hold = +state.hold / 12;
  const r = reacting(reactionIn(o));
  if (state.subject === 'bite') return bitePath(o, start(), Math.abs(r.drawings[r.drawings.length - 1].move));
  if (isShot(state.subject)) return shotPath(o, Math.abs(r.drawings[r.drawings.length - 1].move) * (duel[0].target.dino?.scale ?? 1));
  const far = Math.abs(r.drawings[r.drawings.length - 1].move) * (duel[0].target.dino?.scale ?? 1);
  const both = (reach() + far) / 2; // attacker and target are in the picture
  const wide = Math.min(1, (8 * U) / (reach() + far + 140));
  // Every roll starts in the same still view, so the camera does not tell the result before the die stops.
  // A normal hit and a normal miss keep it. Only a natural 20 and a close miss move the camera (the user decided this).
  const still = [...fight().still, 0] as const;
  // The tail throws the target to the camera. So the camera turns the other way, and the flight goes across the screen.
  const side = state.subject === 'tail' ? -0.8 : 1;
  // The camera goes behind the shoulder, around to the side in slow motion, on while the hit stands still, and then back
  if (o === 'tumble') return [[start(), ...still], [FREE, ...still], [-0.2, 68, 36, 1.22, -38], [0, 86, 14, 1.6, 10], [hold + 0.02, 92, 14, 1.65, 38 * side], [hold + 0.24, both, 10, wide, 50 * side], [hold + 1.2, both + 8, 6, wide * 1.04, 58 * side], [hold + 2, both, 6, wide, side < 0 ? -40 : 0]];
  if (o === 'close') return [[start(), ...still], [FREE, ...still], [-0.2, 68, 36, 1.2, -32], [0, 104, 30, 1.36, 8], [0.2, 112, 34, 1.4, 34], [0.42, both, 10, wide, 44], [0.9, both + 8, 6, wide, 48], [1.4, ...still]];
  return [[start(), ...still]];
}
const start = () => -duel[0].clip.hit;
const FREE = -0.42; // second from the hit when the die stops. Before it, the camera is still.
/** JK-30: the camera of a shot. It goes to the face of the shooter, flies with the shot, and arrives together with it. */
function shotPath(o: Outcome, far: number): CameraKey[] {
  const hold = +state.hold / 12;
  const [at, go] = [reach(), -FLIGHT / FPS];
  const still = [...fight().still, 0] as const;
  if (missIn(o) && o !== 'close') return [[start(), ...still]];
  const load: CameraKey[] = [[start(), ...still], [FREE, ...still], [go - 0.03, 26, 46, 1.7, -24], [go, 40, 44, 1.65, -20]];
  if (o === 'close') return [...load, [-0.03, at - 40, 78, 1.2, 4], [0.14, at + 10, 92, 1.15, 14], [0.5, at - 30, 70, 1, 18], [1, at * 0.6, 16, 0.85, 22], [1.5, ...still]];
  if (o !== 'tumble') return [[start(), ...still]];
  const hit: CameraKey[] = [...load, [-0.03, at - 30, 36, 1.6, 6], [0, at, 32, 1.65, 12], [hold + 0.02, at + 6, 32, 1.7, 26]];
  if (state.subject === 'bow') return [...hit, [hold + 0.35, at + far * 0.8, 20, 1.3, 30], [hold + 1.1, at + far, 14, 1.2, 24], [hold + 1.9, at * 0.62, 10, fight().still[2] * 0.92, 0]];
  return [...hit, [hold + 0.45, at - 10, 96, 1.15, 34], [hold + 1.15, at - 20, 100, 1.05, -14], [hold + 1.3, at - 10, 20, 1.15, -18], [hold + 1.9, at * 0.6, 12, 0.85, -6], [hold + 2.5, ...still]];
}
/** The same rule for the Boss Dino: only a natural 20 and a close miss move the camera. */
function bitePath(o: Outcome, start: number, far: number): CameraKey[] {
  const hold = +state.hold / 12;
  const at = reach();
  const still = [at * 0.5, 40, 0.84, 0] as const;
  if (o === 'close') return [[start, ...still], [FREE, ...still], [-0.2, at * 0.32, 60, 1, -40], [0, at * 0.72, 60, 1.2, -8], [0.2, at * 0.75, 60, 1.2, 22], [0.5, at * 0.6, 50, 1, 42], [0.95, at * 0.5, 40, 0.9, 46], [1.5, ...still]];
  if (o !== 'tumble') return [[start, ...still]];
  const room2 = upright() ? 0.74 : 0.86; // both must fit next to each other
  const go = releaseOf(clipOf('bite', feelNow(), true, true), feelNow()) + start; // it lets go
  return [
    [start, ...still], [FREE, ...still],
    [-0.2, at * 0.32, 60, 1, -40], [0, at * 0.8, 60, 1.3, -8], [hold + 0.02, at * 1.02, 70, 1.3, 14], // the jaws close, and the picture stands still
    [hold + 0.3, at * 0.55, 205, 1.12, 40], [hold + 0.78, at * 0.55, 210, 1.25, 58], // from the front: it lifts and shakes
    [go - 0.12, at * 0.7, 150, 1.05, 20], [go, at * 0.8, 230, 0.92, 4], // around to the side for the throw
    [go + 0.65, (at + far) * 0.56, 60, room2, -10], [go + 1.3, (at + far) * 0.58, 50, room2 + 0.04, 0], // follows the flight, with both in the picture
  ];
}
function cameraAt(t: number, o: Outcome): number[] {
  const keys = cameraPath(o);
  const k = Math.max(0, keys.findLastIndex((x) => x[0] <= t));
  const [p, q2] = [keys[k], keys[k + 1] ?? keys[k]];
  const u = q2 === p ? 0 : THREE.MathUtils.clamp((t - p[0]) / (q2[0] - p[0]), 0, 1);
  // The turn goes on evenly around the hit. All else starts and ends softly.
  return [1, 2, 3, 4].map((n) => p[n] + (q2[n] - p[n]) * (n === 4 && p[4] && q2[4] ? u : u * u * (3 - 2 * u)));
}
/** It follows the time of the attack, so slow motion slows it too. */
function shot(): { at: THREE.Vector3; zoom: number; turn: number } {
  const [units, up, zoom, turn] = cameraAt(clock - duel[0].clip.hit, outcome());
  const [x, z] = ground(dirNow(), units);
  return { at: new THREE.Vector3(duel[0].attacker.x + x, 0.8 + up / U, duel[0].attacker.z + z), zoom, turn };
}
let camTurn = 0; // degrees that the camera has turned around the fight
const nearer = (o: { x: number; z: number }) => o.x * Math.sin(THREE.MathUtils.degToRad(camTurn)) + o.z * Math.cos(THREE.MathUtils.degToRad(camTurn)); // how near to the camera, on the ground
/** The direction to draw: the direction on the ground, seen from the camera at second `t` from the hit. */
const seen = (deg: number, t: number, o: Outcome) => (cinema() ? norm(Math.round((deg + cameraAt(t, o)[3]) / 45) * 45) : deg);
/** Second in the attack. A miss does not hold, so it leaves out the time of the hold.
 *  shortcut: the soft parts jump a little there. The game needs pictures without the hold. */
function secOf(d: Side) {
  const s = clock - d.start;
  return hitting() || s < d.clip.hit + 1 / 12 - 1e-6 ? s : s + (d.feel?.hold ?? 0) / 12;
}
const motionKey = (j: MotionJob) => 'm|' + JSON.stringify(j);
function askMotion(j: MotionJob): string {
  const key = motionKey(j);
  if (!asked.has(key)) {
    asked.add(key);
    queue.push({ key, motion: j, res: RES } as Job);
    const w = idle.pop();
    if (w) next(w);
  }
  return key;
}
const fxSize = () => (state.fx === 'big' ? 1 : 0.65);
// A Hero leaps to the side that is nearer to the camera, so the head of the Dino does not hide the jump. A Dino hops back.
const sideways = () => (Math.cos(THREE.MathUtils.degToRad(dirNow())) >= 0 ? 1 : -1);
const leapWay = () => {
  if (missIn(outcome())) return norm(dirNow() + (fight().clear === 'aside' ? 90 * sideways() : 180)); // the moves of a Dino are negative, so it hops away from the camera: the shot passes in front of it
  return norm(dirNow() + 180 + (state.subject === 'tail' ? 50 * sideways() : 0)); // the tail comes from the side, and takes the target with it
};
const missIn = (o: Outcome) => o === 'leap' || o === 'close';
/** Second from the hit in which drawing `i` begins */
const attackAt = (d: Side, i: number, o: Outcome) => {
  const x = clipIn(d, o).drawings[i];
  return x.at - d.clip.hit - (missIn(o) && x.phase === 'recover' ? (d.feel?.hold ?? 0) / 12 : 0);
};
const reactAt = (i: number, o: Outcome) => reacting(reactionIn(o)).drawings[i].at - reacting(reactionIn(o)).hit + (o === 'close' ? LATE : 0);
const attackPic = (d: Side, i: number, o = outcome(), t = attackAt(d, i, o)): MotionJob => ({ subject: state.subject, feel: d.feel, yaw: seen(dirNow(), t, o), res: RES, ...(cinema() && { cinema: true }), ...(cinema() && clipIn(d, o).drawings[i].at >= d.clip.hit - 1e-6 && { ...(o === 'tumble' && ENDS.far.includes(state.subject) && { far: true as const }), ...(missIn(o) && ENDS.miss.includes(state.subject) && { miss: true as const }) }), i });
const attackFx = (d: Side, e: Clip['events'][number], k: number, o = outcome()): MotionJob => ({ ...attackPic(d, e.i, o, attackAt(d, e.i, o) + k / FPS), fx: { kind: e.kind, k, size: fxSize() * (e.kind === 'stomp' ? 0.75 : 1), ...(e.kind === 'hit' && isNew(state.subject) && { up: fight().impact }) } });
/** The shot in the air, `t` = second from the hit. The camera turns, so its direction on the screen is exact, not one of 8. */
const shotPic = (t: number, o = outcome()): MotionJob => ({ subject: state.subject, feel: null, yaw: norm(Math.round((dirNow() + cameraAt(t, o)[3]) / 5) * 5), res: RES, i: 0, shot: Math.floor((t + 9) * 24) % 3 });
const reactPic = (i: number, o = outcome(), t = reactAt(i, o)): MotionJob => ({ subject: state.subject, feel: feelNow(), yaw: seen(norm(dirNow() + 180 - 45 * sideways() * reacting(reactionIn(o)).drawings[i].aside), t, o), res: RES, react: reactionIn(o), i });
const reactDust = (i: number, k: number, o = outcome()): MotionJob => ({ ...reactPic(i, o, reactAt(i, o) + k / FPS), fx: { kind: 'stomp', k, size: fxSize() * 0.9 } });
/** The Dino that waits: its idle drawings, in the direction for this moment */
const waiting = (b: Actor, yaw: number): string[] => (b.dino ? Array.from({ length: steps(anim3(b.dino, 'idle')) }, (_, k) => ask(b.dino!, true, 'idle', k, steps(anim3(b.dino!, 'idle')), yaw)) : []);
let wanted = new Set<string>();
let wantedFor = '';
/** Asks for all pictures of both attacks. Returns how many are ready. */
function motionReady(): [number, number] {
  const now = JSON.stringify([state.subject, feelNow(), state.version, state.solo, state.cinema, state.fx, dirNow(), state.look]);
  if (now !== wantedFor) {
    wantedFor = now;
    const each = <T,>(f: (k: number) => T) => Array.from({ length: FX_FRAMES }, (_, k) => f(k));
    // Every result of the roll, so the next roll does not have to wait
    const outcomes: Outcome[] = cinema() ? ['leap', 'close', 'shove', 'tumble'] : ['leap'];
    const ends = Array.from({ length: 100 }, (_, k) => 0.9 + k * 0.04); // seconds from the hit
    const jobs = duel.flatMap((d) =>
      outcomes.flatMap((o): MotionJob[] => {
        const r = reacting(reactionIn(o));
        const clip = clipIn(d, o);
        const quick = cinema() && (o === 'leap' || o === 'shove'); // no slow motion, so no drawings for it
        return [
          ...clip.drawings.flatMap((x, i) => ((missIn(o) && cinema() && x.phase === 'hold') || (quick && half(x.at)) ? [] : [attackPic(d, i, o)])),
          ...(cinema() ? ends.filter((t) => t >= clip.dur - clip.hit - 0.1).map((t) => attackPic(d, clip.drawings.length - 1, o, t)) : []), // stands there while the camera goes back
          ...(d.feel && state.fx !== 'off' ? clip.events.filter((e) => !cinema() || !missIn(o) || e.kind === 'stomp').flatMap((e) => each((k) => attackFx(d, e, k, o))) : []),
          ...r.drawings.flatMap((x, i) => (x.held || (quick && half(x.at)) ? [] : [reactPic(i, o)])),
          ...(cinema() && !d.target.dino ? ends.filter((t) => t >= r.dur - r.hit - 0.1).map((t) => reactPic(r.drawings.length - 1, o, t)) : []),
          ...(isShot(state.subject) ? Array.from({ length: 200 }, (_, k) => shotPic(-FLIGHT / FPS + k * 0.005, o)) : []),
          ...(state.fx !== 'off' ? r.events.filter((e) => e.kind === 'stomp').flatMap((e) => each((k) => reactDust(e.i, k, o))) : []),
        ];
      }),
    );
    const { clip, target: b } = duel[0];
    const stands = cinema() ? outcomes.flatMap((o) => [...clip.drawings.map((_, i) => attackAt(duel[0], i, o)).filter((t) => t <= -0.3), ...ends].map((t) => seen(dirNow() + 180, t, o))) : [];
    wanted = new Set([...jobs.map(askMotion), ...[...new Set(stands)].flatMap((yaw) => waiting(b, yaw))]);
    // Old settings would fill the memory: one Boss Dino attack is about 80 MB.
    if (frames.size > (state.subject === 'bite' && flat ? 140 : 700)) for (const k of [...frames.keys()]) if (k.startsWith('m|') && !wanted.has(k)) frames.delete(k), asked.delete(k), images.delete(k);
  }
  return [[...wanted].filter((k) => frames.has(k)).length, wanted.size];
}
function tickMotion(dt: number) {
  const [ready, all] = motionReady();
  const loading = ready < all;
  if (loading) {
    clock = 0;
    $('dodge').textContent = `Drawing ${ready} of ${all} pictures`;
    $('dodge').style.color = '#e8e2d4';
    verdictUntil = performance.now() + 60;
  } else if (startAt) {
    [clock, paused, startAt] = [+startAt, true, ''];
    labelButtons();
  }
  else if (!paused && (clock += dt * +state.speed * pace()) >= loopSec()) {
    [clock, die] = [0, d20()];
  }
  const dir = dirNow();
  if (cinema()) duel[0].clip = clipIn(duel[0], outcome());
  camTurn = cinema() ? shot().turn : 0;
  let shake = 0;
  for (const d of duel) {
    const { clip, attacker: a, target: b, fx, dust } = d;
    const sec = secOf(d);
    const running = sec >= 0 && sec < clip.dur;
    const missed = running && !hitting();
    const now = momentOf(clip, sec);
    const i = running || cinema() ? now.i : 0;
    const pic = frames.get(motionKey(running ? attackPic(d, i) : attackPic(d, i, outcome(), clock - d.start - clip.hit)));
    if (pic) show(a, pic);
    const scale = a.dino?.scale ?? 1;
    const oldMove = !d.feel && a.dino && running ? pose3(anim3(a.dino, 'attack'), clip.drawings[i].t).move ?? 0 : 0;
    const [mx, mz] = ground(dir, (cinema() ? now.move : d.feel ? clip.drawings[i].move : oldMove) * scale);
    const place = (o: Actor, x: number, z: number) => {
      o.mesh.position.set(x, 0.05, z);
      o.mesh.rotation.set(-PITCH, THREE.MathUtils.degToRad(camTurn), 0, 'YXZ'); // faces the camera
      o.proxy.position.copy(o.mesh.position);
      o.proxy.rotation.y = Math.atan2(sun.position.x, sun.position.z);
    };
    place(a, a.x + mx, a.z + mz);
    if (cinema()) a.mesh.position.y += now.rise / U; // the shadow stays on the ground

    // The ground area shows whom the attack can hit. The flash is gone: it marked the time for a Dodge.
    const left = clip.hit - sec;
    if (cinema() && a.zone && a.cone) a.zone.visible = a.cone.visible = false;
    else if (a.dino && a.zone && a.cone) {
      const long = Math.min(1.55, clip.hit);
      showZone(a, running && left < long && left > -0.12 ? Math.min(1, 1 - left / long) : 0);
      a.cone.visible = false;
    }

    // What the target and the camera do belongs to the effects. The attack itself does not change.
    const lands = !missed && !!d.feel && d.feel.hits && state.fx !== 'off' && !loading;
    const since = lands ? sec - clip.hit : -1;
    const hold = (d.feel?.hold ?? 0) / 12;
    const px = 2 / RES; // one sprite pixel in world units
    const power = (state.fx === 'big' ? 1 : 0.5) * (a.dino || (big() && hitting()) ? 1 : 0.5);
    let [back, jitter] = [0, 0];
    if (since >= 0) {
      if (since < hold) jitter = (Math.floor(since * 24) % 2 ? 1 : -1) * px * 2;
      const s = since - hold;
      if (s > 0) back = 50 * power * (1 - Math.exp(-11 * s)) * THREE.MathUtils.clamp(1 - (s - 0.55) / 0.45, 0, 1);
    }
    const [kx, kz] = ground(dir, back);
    place(b, b.x + kx + jitter, b.z + kz);
    b.flash.value = since >= 0 && since < 1 / 12 ? 0.3 : 0;
    b.yaw = seen(norm(dir + 180), clock - d.start - clip.hit, outcome());
    // A miss: the target jumps clear, so that the attack passes at the `hit` of the jump. Then it walks back.
    // In the cinema, a hit throws it back, and it stays there: the next loop is a new scene.
    const react = reacting();
    const air = clock - d.start - clip.hit + react.hit - (outcome() === 'close' ? LATE : 0);
    if (cinema() && !b.dino) b.push = clock > clip.hit - 0.09 && !(hitting() && (state.subject === 'nip' || (state.subject === 'tail' && clock < clip.hit + 0.2))) ? a.push! + 10 : 0; // the small jaws and the tail must be visible when they hit // from the strike on, the jaws must not hide the Hero
    const jumps = clock >= d.start && (!hitting() || cinema()) && !loading && air >= 0;
    const home = jumps && !cinema() ? THREE.MathUtils.clamp((air - react.dur) / (b.dino ? 0.5 : 0.7), 0, 1) : 0;
    const then = momentOf(react, air); // the place changes on every screen frame, the drawing does not
    if (jumps) {
      const far = (e: { move: number }) => ground(leapWay(), e.move * (b.dino?.scale ?? 1));
      const [sx, sz] = far({ move: then.move * (1 - home) });
      // The flight out of the jaws starts on the line of the attack
      const [lx, lz] = cinema() && !b.dino && outcome() === 'tumble' && air > react.hit ? ground(dir, reach()).map((v, k) => v + (k ? a.z - b.z : a.x - b.x)) : [0, 0];
      place(b, b.x + lx + sx + jitter, b.z + lz + sz);
      b.mesh.position.y += then.rise / U;
      const e = state.fx !== 'off' ? react.events.findLast((x) => x.kind === 'stomp' && air >= x.at && air < x.at + FX_FRAMES / 12) : undefined;
      const puff = e && frames.get(motionKey(reactDust(e.i, Math.floor((air - e.at) * 12), cinema() ? outcome() : 'leap')));
      dust.mesh.visible = !!puff;
      if (e && puff) {
        show(dust, puff);
        dust.push = 10;
        const [ex, ez] = far(e);
        place(dust, dust.x + lx + ex, dust.z + lz + ez);
      }
    } else dust.mesh.visible = false;
    if (!b.dino && home > 0 && home < 1) b.yaw = norm(leapWay() + 180); // looks where it walks
    const stays = cinema() && !b.dino && air >= react.dur; // it stays as it is, until the next scene
    if (jumps && (air < react.dur || stays)) {
      const o = cinema() ? outcome() : 'leap';
      const p = frames.get(motionKey(stays ? reactPic(then.i, o, clock - clip.hit) : reactPic(then.i, o)));
      if (p) show(b, p);
    } else if (b.dino && home > 0 && home < 1) showDino(b, 'walk', ((air - react.dur) / 0.8) % 1);
    else if (b.dino) {
      const n = steps(anim3(b.dino, 'idle'));
      const k = since >= 0 && since < 0.8 ? 0 : Math.floor((performance.now() / 1000) * 12) % n;
      const p = frames.get(ask(b.dino, true, 'idle', k, n, b.yaw)) ?? (b.sprite ? undefined : frames.get(ask(b.dino, true, 'idle', 0, n, b.yaw)));
      if (p) show(b, p);
    } else {
      const h = HEROES[b.old];
      const p = drawWithFace(h, weaponOf(h.id), b.yaw, home > 0 && home < 1 ? 'walk' : 'idle', home < 1 ? home * 0.7 : 0, RES, { style: 'C', expr: since >= 0 && since < 0.9 ? 'hurt' : left < 1.2 && left > 0 ? 'worried' : jumps ? 'happy' : 'calm' }, b.shown);
      if (p) show(b, p as Sprite);
    }

    // JK-30: the shot flies on after a miss
    const fly = ((clock - d.start - clip.hit) * FPS) / FLIGHT + 1; // 0 = release, 1 = the place of the target
    d.shot.mesh.visible = isShot(state.subject) && !loading && fly >= 0 && fly < (hitting() ? 1 : 2.6);
    if (d.shot.mesh.visible) {
      const p = frames.get(motionKey(shotPic(clock - d.start - clip.hit)));
      if (p) show(d.shot, p);
      const [sx, sz] = ground(dir, 50 + (reach() - 66) * fly);
      place(d.shot, d.shot.x + sx, d.shot.z + sz);
      d.shot.push = 70;
    }

    // Effects: dust, sparks, camera shake
    const e = running && d.feel && state.fx !== 'off' ? clip.events.findLast((x) => sec >= x.at && sec < x.at + FX_FRAMES / 12 && !(missed && x.kind === 'hit')) : undefined;
    const k = e ? Math.floor((sec - e.at) * 12) : 0;
    const p = e && frames.get(motionKey(attackFx(d, e, k)));
    fx.mesh.visible = !!p;
    if (e && p) {
      show(fx, p);
      fx.push = a.push! + 20 + (e.kind === 'hit' ? Math.max(0, nearer(b) - nearer(a)) * U * 0.8 : 0); // a hit is in front of the target too. More would blur it.
      const [ex, ez] = e.kind === 'hit' && isNew(state.subject) ? [b.x - a.x, b.z - a.z] : ground(dir, e.move * scale);
      place(fx, fx.x + ex, fx.z + ez);
      fx.flash.value = e.kind === 'hit' && k < 2 ? 0.35 : 0;
      const s = sec - e.at;
      if (s < 0.3) shake = (e.kind === 'hit' ? 6 : 2.5) * power * (1 - s / 0.3) * (Math.floor(s * 24) % 2 ? -1 : 1);
    }
  }
  if (alone())
    for (const d of duel) {
      const on = d === playing();
      for (const o of [d.attacker, d.target]) o.mesh.visible = o.proxy.visible = on;
      if (cinema() && momentOf(d.clip, secOf(d)).held) d.target.mesh.visible = d.target.proxy.visible = false; // it is in the picture of the Dino
      if (!on) d.fx.mesh.visible = d.dust.mesh.visible = d.attacker.zone!.visible = false; // only the old attacks have two pairs
    }
  return Math.round(shake) * (2 / RES); // whole sprite pixels, or the picture gets blurry
}
const PHASES = { start: '#d89a3c', strike: '#ff5a30', hit: '#ffffff', hold: '#c9c2b4', recover: '#5f86a8' };
function drawTimeline() {
  const c = pen.canvas;
  if (c.width !== surface.width || c.height !== surface.height) [c.width, c.height] = [surface.width, surface.height];
  pen.clearRect(0, 0, c.width, c.height);
  if (cinema() && !paused && clock) {
    // A short cut to black between two scenes
    pen.globalAlpha = THREE.MathUtils.clamp(Math.max(1 - clock / 0.12, 1 - (loopSec() - clock) / 0.18), 0, 1);
    pen.fillStyle = '#050407';
    pen.fillRect(0, 0, c.width, c.height);
  }
  const r = surface.width / innerWidth;
  const narrow = surface.width < surface.height;
  // The throw of a natural 20 is longer. The timeline must not tell it before the die stops.
  const shown = duel.map((d) => (clock < d.clip.hit + FREE ? { ...d, clip: clipIn(d, 'shove') } : d));
  const scale = Math.min((narrow ? 0.9 : 0.42) * c.width, 620 * r) / Math.max(...shown.map((d) => d.clip.dur));
  shown.forEach((d, n) => {
    const w = scale * d.clip.dur;
    const mid = narrow || single() ? c.width / 2 : c.width * (n ? 0.74 : 0.26);
    const small = touch.matches;
    const [x0, y] = [mid - (scale * Math.max(...shown.map((o) => o.clip.dur))) / 2, small ? (narrow ? 46 + n * 36 : 20) * r : c.height - 118 * r];
    pen.globalAlpha = alone() && duel[n] !== playing() ? 0.4 : 1;
    pen.fillStyle = 'rgba(0, 0, 0, 0.6)';
    pen.fillRect(x0 - 8 * r, y - (small ? 18 : 24) * r, scale * Math.max(...shown.map((o) => o.clip.dur)) + 16 * r, (small ? 34 : 50) * r);
    d.clip.drawings.forEach((p, i) => {
      const end = d.clip.drawings[i + 1]?.at ?? d.clip.dur;
      pen.fillStyle = PHASES[p.phase];
      pen.fillRect(x0 + p.at * scale + r / 2, y, (end - p.at) * scale - r, (small ? 8 : 12) * r);
    });
    const sec = secOf(d);
    if (sec >= 0 && sec < d.clip.dur) {
      pen.fillStyle = '#ffffff';
      pen.fillRect(x0 + sec * scale - r, y - 4 * r, 2 * r, (small ? 18 : 24) * r);
    }
    pen.font = `bold ${13 * r}px ui-monospace, Menlo, monospace`;
    pen.fillStyle = '#e8e2d4';
    pen.fillText(d.feel ? `${cinema() ? 'Cinema' : 'New'} ${state.version}: ${VERSIONS[state.version]}` : 'Before', x0, y - (small ? 6 : 8) * r);
    pen.textAlign = 'right';
    pen.font = `${11 * r}px ui-monospace, Menlo, monospace`;
    pen.fillText(small ? `hit ${d.clip.hit.toFixed(2)} s, all ${d.clip.dur.toFixed(2)} s` : `hit after ${d.clip.hit.toFixed(2)} s, all ${d.clip.dur.toFixed(2)} s, ${d.clip.drawings.length} drawings`, x0 + (small ? scale * Math.max(...shown.map((o) => o.clip.dur)) : Math.max(w, scale * 0.1)), y - (small ? 6 : 8) * r);
    pen.textAlign = 'left';
  });
}
/** The d20 rolls while the attacker gets ready. It stops before the strike, in time for the jump. */
function drawDie() {
  const d = playing();
  const sec = secOf(d);
  if (state.hits === 'hit' || state.hits === 'miss' || sec < 0 || sec >= d.clip.dur) return;
  const r = surface.width / innerWidth;
  const { bonus, armor } = fight();
  const left = d.clip.hit - sec;
  const done = left <= reacting('leap').hit; // the target reacts when the die stops
  const n = done ? rolled() : 1 + ((Math.floor(clock * 14) * 7) % 20);
  const good = hitting();
  const corner = cinema() && touch.matches && !upright(); // a phone on its side has no free room in the middle
  const [x, y, R] = [corner ? 40 * r : surface.width / 2 - 78 * r, (!touch.matches ? (cinema() ? 50 : innerHeight - 182) : corner ? 68 : upright() ? room()[0] + 36 : room()[1] - 30) * r, 24 * r];
  const at = (k: number, l: number): [number, number] => [x + Math.sin(k + (done ? 0 : clock * 9)) * l, y - Math.cos(k + (done ? 0 : clock * 9)) * l];
  const shape = (n2: number, l: number) => {
    pen.beginPath();
    for (let k = 0; k < n2; k++) pen.lineTo(...at((k * 2 * Math.PI) / n2, l));
    pen.closePath();
  };
  pen.globalAlpha = 1;
  pen.fillStyle = 'rgba(0, 0, 0, 0.7)';
  pen.fillRect(x - R - 8 * r, y - R - 4 * r, 232 * r, 2 * R + 8 * r);
  shape(6, R);
  pen.fillStyle = done ? (good ? '#a8301c' : '#3f6a8c') : '#5a4630';
  pen.fill();
  pen.strokeStyle = '#e8d8b0';
  pen.lineWidth = 2 * r;
  pen.stroke();
  shape(3, R * 0.72);
  pen.lineWidth = r;
  pen.stroke();
  pen.textAlign = 'center';
  pen.fillStyle = '#ffffff';
  pen.font = `bold ${17 * r}px ui-monospace, Menlo, monospace`;
  pen.fillText(String(n), x, y + 6 * r);
  pen.textAlign = 'left';
  pen.font = `${12 * r}px ui-monospace, Menlo, monospace`;
  pen.fillText(done ? `${rolled()} + ${bonus} = ${rolled() + bonus}, armor ${armor}` : `d20 + ${bonus}, armor ${armor}`, x + R + 10 * r, y - 5 * r);
  if (done) {
    pen.font = `bold ${17 * r}px ui-monospace, Menlo, monospace`;
    pen.fillStyle = rolled() === 20 ? '#ffd860' : good ? '#ff8060' : '#9cd0ff';
    pen.fillText(rolled() === 20 ? 'NATURAL 20!' : good ? 'HIT' : missing() === 1 ? 'CLOSE MISS' : 'MISS', x + R + 10 * r, y + 15 * r);
  }
}
/** Pauses, and goes to the next drawing of either attack. */
function stepMotion(d: 1 | -1) {
  paused = true;
  const times = duel
    .flatMap((s) => {
      if (hitting() && !cinema()) return s.clip.drawings.map((x) => s.start + x.at);
      const hold = hitting() ? 0 : (s.feel?.hold ?? 0) / 12;
      const attack = s.clip.drawings.filter((x) => hitting() || x.phase !== 'hold').map((x) => x.at - (x.phase === 'recover' ? hold : 0));
      return [...attack, ...reacting().drawings.map((x) => x.at + s.clip.hit - reacting().hit)].filter((t) => t >= 0).map((t) => s.start + t);
    })
    .sort((a, b) => a - b);
  clock = (d > 0 ? times.find((x) => x > clock + 1e-4) : times.findLast((x) => x < clock - 1e-4)) ?? (d > 0 ? times[0] : times[times.length - 1]);
}
function pressMotion(code: string) {
  if (code === 'KeyQ') cycle(-1);
  if (code === 'KeyE') cycle(1);
  if (code === 'Tab') set('subject', turnTo(SUBJECTS, state.subject));
  if (code === 'Digit1') set('speed', '1');
  if (code === 'Digit2') set('speed', '0.5');
  if (code === 'Digit3') set('speed', '0.2');
  if (code === 'KeyG') set('order', state.order === 'turns' ? 'both' : 'turns');
  if (code === 'KeyF') [clock, paused] = [0, false];
  if (code === 'KeyP') paused = !paused;
  if (code === 'ArrowRight') stepMotion(1);
  if (code === 'ArrowLeft') stepMotion(-1);
  if (code === 'KeyR') set('dir', String(norm(dirNow() + 45)));
  if (code === 'KeyT') set('tween', state.tween === 'on' ? 'off' : 'on');
  if (code === 'KeyO') set('overlap', turnTo(['0', '1', '2.2'], state.overlap));
  if (code === 'KeyX') set('stretch', turnTo(['0', '1', '2'], state.stretch));
  if (code === 'KeyL') set('hold', turnTo(['0', '2', '4', '6'], state.hold));
  if (code === 'KeyN') set('rate', turnTo<Feel['rate']>(['12', 'strike', '24'], state.rate));
  if (code === 'KeyB') set('fx', turnTo<'off' | 'small' | 'big'>(['off', 'small', 'big'], state.fx));
  if (code === 'KeyM') set('hits', turnTo<Result>(['roll', 'hit', 'crit', 'miss', 'close'], state.hits));
  if (code === 'KeyZ') set('zoom', state.zoom === 'game' ? 'close' : 'game');
  if (code === 'KeyV') set('cinema', cinema() ? 'off' : 'on');
  if (code === 'KeyH') menu();
  labelButtons(); // pause and the frame steps do not refresh the page
}
const menu = () => $('panel').classList.toggle('open', !document.body.classList.toggle('clean'));
// The touch buttons of this scene: the key, and the two lines on the button.
const tap = (code: string) => () => pressMotion(code);
const force = (v: Result, text: [string, string]): [() => void, () => [string, string], () => boolean] => [() => ((die = d20()), set('hits', v)), () => text, () => state.hits === v]; // plays from the start
const TOUCH: [press: () => void, text: () => [string, string], on?: () => boolean][] = [
  force('roll', ['Roll', 'd20']),
  force('hit', ['Force', 'hit']),
  force('crit', ['Force', 'nat. 20']),
  force('miss', ['Force', 'miss']),
  force('close', ['Force', 'close']),
  [() => set('solo', 'now'), () => ['Before', 'old'], () => state.solo === 'now' && !cinema()],
  [() => (set('version', 'B'), set('solo', 'new')), () => ['New', 'cartoon'], () => state.solo === 'new' && !cinema()], // B is chosen. A and C are still in the menu.
  [tap('KeyV'), () => ['Cinema', cinema() ? 'on' : 'off'], cinema],
  [() => set('solo', single() ? '' : 'new'), () => ['Compare', 'old+new'], () => !single()],
  [tap('KeyF'), () => ['Again', 'replay']],
  [tap('ArrowLeft'), () => ['Back', '\u2190 1']],
  [tap('KeyP'), () => (paused ? ['Play', '\u25b6\ufe0e'] : ['Pause', 'II'])],
  [tap('ArrowRight'), () => ['Next', '1 \u2192']],
  [() => pressMotion({ '1': 'Digit2', '0.5': 'Digit3' }[state.speed as string] ?? 'Digit1'), () => ['Speed', { '1': 'normal', '0.5': 'half' }[state.speed as string] ?? 'slow']],
  [tap('Tab'), () => ['Attack', fight().short]],
  [tap('KeyL'), () => ['Hold', state.hold === '0' ? 'off' : state.hold]],
  [tap('KeyB'), () => ['Effects', state.fx]],
  [tap('KeyR'), () => ['Turn', `${dirNow()}\u00b0`]],
  [tap('KeyH'), () => ['Menu', 'more']], // wide, see dinos.html
];
$('duel').append(
  ...TOUCH.map(([act]) => {
    const b = document.createElement('button');
    b.onclick = () => (act(), b.blur());
    return b;
  }),
);
function labelButtons() {
  TOUCH.forEach(([, text, on], i) => {
    const b = $('duel').children[i] as HTMLButtonElement;
    b.disabled = isNew(state.subject) && ['Before', 'New', 'Cinema', 'Compare'].includes(text()[0]); // JK-30: there is only the scene
    b.textContent = text().join('\n');
    b.className = on?.() ? 'on' : '';
  });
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

/** The red ground area. It fills from 0 to 1 until the hit. */
function showZone(a: Actor, fill: number) {
  a.zone!.visible = fill > 0 && (state.warn === 'zone' || state.warn === 'both');
  a.zone!.position.set(a.x, 0.03, a.z);
  a.zone!.rotation.y = -THREE.MathUtils.degToRad(a.heading);
  const [, rx, rz] = a.dino!.zone!.map((v) => (v * a.dino!.scale) / U);
  a.zone!.children[1].scale.set(rx * fill || 0.001, 1, rz * fill || 0.001);
}
function show(a: Actor, p: Sprite) {
  if (p.key === a.shown) return;
  a.shown = p.key;
  a.sprite = p;
  const size = `${p.w}x${p.h}x${p.frame?.y0}`;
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
  ['Scene (C)', 'cast', [['motion', 'Attacks'], ['speech', 'Speech'], ['faces', 'Faces'], ['sheet', 'All expressions'], ['all', 'All 3D'], ['flat', 'All 2D'], ['heroes', 'Heroes 2D + 3D'], ['guests', 'Heroes + Guests']]],
  ['Attack (Tab)', 'subject', SUBJECTS.map((s) => [s, FIGHTS[s].name])],
  ['New version (Q / E)', 'version', Object.entries(VERSIONS).map(([k, v]) => [k, `${k}: ${v}`])],
  ['Show', 'solo', [['', 'Before and new'], ['now', 'Only before'], ['new', 'Only new']]],
  ['Direction (R)', 'dir', ['0', '45', '90', '135', '180', '225', '270', '315'].map((d) => [d, d])],
  ['Speed (1 2 3)', 'speed', [['1', 'Normal'], ['0.5', 'Half'], ['0.2', 'Slow']]],
  ['Play (G)', 'order', [['turns', 'One after the other'], ['both', 'Both together']]],
  ['Frames in between (T)', 'tween', [['on', 'On'], ['off', 'Off']]],
  ['Soft parts follow (O)', 'overlap', [['0', 'Off'], ['1', 'Normal'], ['2.2', 'Strong']]],
  ['Stretch (X)', 'stretch', [['0', 'Off'], ['1', 'Small'], ['2', 'Big']]],
  ['Hit holds (L)', 'hold', [['0', 'Off'], ['2', '2 frames'], ['4', '4 frames'], ['6', '6 frames']]],
  ['Frames per second (N)', 'rate', [['12', '12'], ['strike', '24 in the strike'], ['24', '24']]],
  ['Effects (B)', 'fx', [['off', 'Off'], ['small', 'Small'], ['big', 'Big']]],
  ['Result (M)', 'hits', [['roll', 'Roll a d20'], ['hit', 'Hit'], ['crit', 'Natural 20'], ['miss', 'Miss'], ['close', 'Close miss']]],
  ['Cinema (V)', 'cinema', [['on', 'On'], ['off', 'Off']]],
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
const MOTION_ROWS = ['subject', 'version', 'solo', 'dir', 'speed', 'order', 'tween', 'overlap', 'stretch', 'hold', 'rate', 'fx', 'hits', 'cinema'];
const rowsNow = () => allRows.filter(([, k]) => (motion() ? ['cast', 'zoom', ...MOTION_ROWS].includes(k) : MOTION_ROWS.includes(k) ? false : state.cast === 'sheet' ? ['cast', 'style', 'talk'].includes(k) : state.cast === 'faces' ? ['cast', 'anim', 'turn', 'zoom', ...FACE_ROWS].includes(k) : speaking() ? ['cast', ...SPEECH_ROWS].includes(k) : ![...FACE_ROWS, ...SPEECH_ROWS].includes(k)));
function set(k: string, v: string) {
  const from = state.cast;
  (state as any)[k] = v;
  if (k === 'version') Object.assign(state, preset(v as Version)); // each version brings its own settings
  if (k === 'subject') state.dir = '';
  if (k === 'solo') state.cinema = 'off';
  if (k === 'version' && state.solo === 'now') state.solo = 'new';
  if (motion() && k !== 'cast' && k !== 'speed' && k !== 'zoom') {
    if (k !== 'fx') [clock, paused] = [0, false];
    build(false);
  }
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
  if (motion() !== document.body.classList.contains('motion')) document.body.classList.toggle('clean', motion()), $('panel').classList.remove('open'); // the panels would cover the Boss Dino
  document.body.classList.toggle('motion', motion());
  $('talk').style.display = speaking() || motion() ? '' : 'none';
  labelButtons();
  if (flat) sizeFlat(); // each attack needs another size on a phone
  $('label').textContent = motion() ? `${state.version} (${VERSIONS[state.version]})${innerWidth < innerHeight ? '' : '\n' + settings()}` : speaking() ? `${state.form} (${FORMS[state.form]})` : withFaces() ? `${state.style} (${STYLES[state.style]})` : state.cast === 'guests' ? FACES[state.face] : state.cast === 'flat' ? VIEWS[state.views] : `${state.variant} (${VARIANTS[state.variant]})`;
}
const settings = () => `soft parts ${{ '0': 'off', '1': 'normal' }[state.overlap] ?? 'strong'} · stretch ${{ '0': 'off', '1': 'small' }[state.stretch] ?? 'big'} · hold ${state.hold} · ${state.tween === 'off' ? 'no frames in between' : state.rate === 'strike' ? '12 + 24 fps' : state.rate + ' fps'} · effects ${state.fx} · ${state.hits}${cinema() ? ' · cinema' : ''}`;
const VIEWS = { '4': '2D: 4 directions, mirrored', '8': '2D + 3D: 8 directions, no mirror', '2': '2D: 2 directions, front only' };
const FACES: Record<Face, string> = { wrap: 'Side view: before', cheat: 'Side view: head turned to the camera', side: 'Side view: own drawing' };
const FACE_KEYS: Face[] = ['wrap', 'cheat', 'side'];
const turnTo = <T,>(list: T[], now: T, d = 1): T => list[(list.indexOf(now) + d + list.length) % list.length];
const cycle = (d: number) => motion() ? set('version', turnTo(Object.keys(VERSIONS) as Version[], state.version, d)) : speaking() ? set('form', turnTo(Object.keys(FORMS) as Form[], state.form, d)) : withFaces() ? set('style', turnTo(Object.keys(STYLES) as Style[], state.style, d)) : state.cast === 'guests' ? set('face', FACE_KEYS[(FACE_KEYS.indexOf(state.face) + d + 3) % 3]) : state.cast === 'flat' ? set('views', '482'[('482'.indexOf(state.views) + d + 3) % 3]) : set('variant', 'ABC'[('ABC'.indexOf(state.variant) + d + 3) % 3]);
$('prev').onclick = () => cycle(-1);
$('next').onclick = () => cycle(1);
$('more').onclick = () => (menu(), $('more').blur());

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
  judge(hit - sec, sec > warn);
}
function judge(early: number, warned: boolean) {
  if (early >= 0 && early <= DODGE) verdict('DODGE!', '#9cf07c');
  else if (early > DODGE && warned) verdict(`Too early (${(early - DODGE).toFixed(2)} s)`, '#ffc050');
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
  if (motion() && code !== 'KeyC') return pressMotion(code);
  if (code === 'KeyQ') cycle(-1);
  if (code === 'KeyE') cycle(1);
  if (code === 'Digit1') set('anim', 'idle');
  if (code === 'Digit2') set('anim', 'walk');
  if (code === 'Digit3') set('anim', 'attack');
  if (code === 'KeyV') set('cones', state.cones === 'on' ? 'off' : 'on');
  if (code === 'KeyT') set('turn', state.turn === 'on' ? 'off' : 'on');
  if (code === 'KeyZ') set('zoom', state.zoom === 'game' ? 'close' : 'game');
  if (code === 'KeyC') set('cast', { all: 'flat', flat: 'heroes', heroes: 'guests', guests: 'faces', faces: 'sheet', sheet: 'speech', speech: 'motion', motion: 'all' }[state.cast]);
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
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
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
let wasUpright = upright();
addEventListener('resize', () => {
  if (flat) sizeFlat();
  else renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  if (motion() && wasUpright !== upright()) build(false); // the pairs stand below each other, or side by side
  wasUpright = upright();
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
  const dirs: number[] = actors.map(() => 1);
  const shake = motion() ? tickMotion(dt) : 0;
  if (!motion()) dirs.length = 0;

  if (!motion()) actors.forEach((a, i) => {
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
        showZone(a, zone);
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
  viewNow += ((motion() && touch.matches ? H / 48 / Math.max(1, Math.floor(surface.width / innerWidth / 48 / unitsPerPixel() + 0.02)) : goalH) - viewNow) * (speaking() && viewNow ? 1 - Math.exp(-dt * 7) : 1);
  if (!motion() && Math.abs(goalH - viewNow) < 0.03) viewNow = goalH;
  const scenic = motion() && cinema() ? shot() : null;
  const orbit = THREE.MathUtils.degToRad(scenic?.turn ?? 0);
  wideFloor.visible = !(floor.visible = !scenic);
  if (!scenic) camTurn = 0;
  const viewH = !scenic ? viewNow : touch.matches ? viewNow / scenic.zoom : state.subject === 'bite' ? (unitsPerPixel() * innerHeight) / scenic.zoom : viewNow / scenic.zoom / 1.5;
  const dist = viewH / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
  const cur = actors[active];
  const tall = cur.dino?.id === 'boss' ? 1.9 : 0.8;
  if (speaking()) {
    const mid = actors.reduce((s, a) => s + a.x, 0) / actors.length;
    // The text box needs room under the characters, and a bubble needs room above them.
    const room = near ? (state.form === 'A' ? -0.3 : 1.1) : 0;
    const goal = new THREE.Vector3(narrow ? cur.x : state.moment === 'walk' ? THREE.MathUtils.clamp(mid, -2, 2) : near && state.moment === 'edge' ? cur.x : 0, 0.8, near && state.moment === 'edge' ? cur.z + room - 0.6 : room);
    target.lerp(goal, 1 - Math.exp(-dt * 5));
  } else if (motion()) {
    const near2 = duel[duel.length - 1].attacker; // close-up of the Boss Dino: only the new version
    const goal = state.zoom === 'close' && !alone() && (state.subject === 'bite' || touch.matches) ? new THREE.Vector3(near2.x + 1, 1.4, near2.z - 0.6) : (scenic?.at ?? new THREE.Vector3(0, 0.8, 0));
    const die = scenic && state.subject === 'bite' ? 0.15 * (room()[1] - room()[0]) : 0; // the Boss Dino is so tall that the middle of the room is too high for it
    const down = touch.matches || scenic ? (((innerHeight - room()[0] - room()[1]) / 2 - die) / innerHeight) * (viewH / SIN) : 0; // to the middle of the room
    goal.x += down * Math.sin(orbit);
    goal.z += down * Math.cos(orbit);
    target.lerp(goal, scenic ? 1 : 1 - Math.exp(-dt * 8));
  } else target.lerp(new THREE.Vector3(state.zoom === 'game' && !narrow ? (state.cast === 'sheet' ? 0 : cur.x * 0.15) : cur.x, state.zoom === 'game' ? 0.8 : tall, state.zoom === 'game' ? (state.cast === 'sheet' ? -0.7 : 0) : cur.z - 0.5), 1 - Math.exp(-dt * 5));
  camera.position.set(target.x + Math.sin(orbit) * Math.cos(PITCH) * dist, target.y + Math.sin(PITCH) * dist, target.z + Math.cos(orbit) * Math.cos(PITCH) * dist);
  camera.lookAt(target);
  camera.position.y += shake;
  camera.near = dist * 0.3;
  camera.far = dist + 40;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  actors.forEach((a, i) => fitToPixels(a.mesh, dirs[i], dist, viewH / H, ((a.push ?? (a.dino ? feetBelow(a.dino) : 0)) / U) * (COS / SIN)));
  // In a scene the camera looks at a point in the air. The two characters must be sharp, not that point.
  sharp.value = scenic ? 18 : 8;
  focus.value = scenic ? spot.copy(duel[0].attacker.mesh.position).add(duel[0].target.mesh.position).multiplyScalar(0.5).sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())) : dist - (state.zoom === 'game' ? 0 : 0.5);
  if (flat) drawFlat(H / viewH);
  else pipeline.render();
  if (speaking()) drawSpeech(H / viewH);
  if (motion()) drawTimeline(), drawDie();
  if (state.cast === 'sheet') EXPRS.forEach((_, col) => {
    const a = actors[col * 4 + 3];
    const [x, y] = toScreen(a.x, 0, a.z);
    Object.assign(($('names').children[col] as HTMLElement).style, { left: `${(x / surface.width) * innerWidth}px`, top: `${(y / surface.height) * innerHeight + 14}px` });
  });

  const d = cur.dino;
  const each = (ms: number, n: number) => (n ? (ms / n).toFixed(1) : '-');
  const drawn = `drawn: ${faceStats.bodies} bodies (${each(faceStats.bodyMs, faceStats.bodies)} ms each), ${faceStats.patches} faces (${each(faceStats.patchMs, faceStats.patches)} ms each)`;
  if (motion())
    $('hud').textContent =
      `PROTOTYPE - throwaway (JK-25, JK-30)\n${fps.toFixed(0)} fps · ${backend}${paused ? ' · paused' : ''}\n\n` +
      `Tab     next attack\nQ / E   new version\n1 2 3   normal, half, slow\nP       pause\n← →     one drawing\nF       from the start\nG       in turns, or together\nR       turn 45°\nZ       close-up\n\n` +
      `T       frames in between\nO       soft parts follow\nX       stretch\nL       hit holds\nN       frames per second\nB       effects\nM       result of the roll\nV       cinema\nH       show or hide this\nC       scene`;
  else if (speaking())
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
    if (images.size > 1500) for (const k of [...images.keys()]) if (!k.startsWith('m|')) images.delete(k); // the attacks have only this copy
    images.set(key, c);
  }
  return c;
};
function sizeFlat() {
  let r = Math.min(devicePixelRatio, 2);
  if (motion() && touch.matches) r = 48 * unitsPerPixel() * Math.ceil(1.8 / 48 / unitsPerPixel()); // a sprite pixel is a whole number of canvas pixels
  [surface.width, surface.height] = [Math.round(innerWidth * r), Math.round(innerHeight * r)];
}
const spot = new THREE.Vector3();
const toScreen = (x: number, y: number, z: number): [number, number] => {
  spot.set(x, y, z).project(camera);
  return [((spot.x + 1) / 2) * surface.width, ((1 - spot.y) / 2) * surface.height];
};
const turnedFloor = document.createElement('canvas').getContext('2d')!;
let tiles: CanvasPattern | null = null;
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
  if (wideFloor.visible) {
    // Turn the floor first, on its own canvas around the target. Then each row of it is one strip of the screen again.
    const TURNED = upright() ? 36 : 48; // world units. A wide screen shows more ground.
    const S = 16 * TURNED; // pixels. The texture has 16 for each world unit.
    if (turnedFloor.canvas.width !== S) turnedFloor.canvas.width = turnedFloor.canvas.height = S;
    const [cs, sn] = [Math.cos(THREE.MathUtils.degToRad(camTurn)), Math.sin(THREE.MathUtils.degToRad(camTurn))];
    const g = turnedFloor;
    if (!tiles) {
      const m = Object.assign(document.createElement('canvas'), { width: 768, height: 512 });
      const mc = m.getContext('2d')!;
      for (const [fx, fy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) mc.setTransform(fx, 0, 0, fy, fx < 0 ? 768 : 0, fy < 0 ? 512 : 0), mc.drawImage(tex, 0, 0);
      tiles = g.createPattern(m, 'repeat')!;
    }
    const [ox, oz] = [-12 - target.x, -8 - target.z];
    g.imageSmoothingEnabled = false;
    g.setTransform(1, 0, 0, 1, 0, 0);
    tiles.setTransform(new DOMMatrix([cs, sn, -sn, cs, (ox * cs - oz * sn + TURNED / 2) * 16, (ox * sn + oz * cs + TURNED / 2) * 16]));
    g.fillStyle = tiles;
    g.fillRect(0, 0, S, S);
    for (let y = 0; y < H; y += 4) {
      const [a, b] = [ground(0, y + 2), ground(W, y + 2)].map(([x, z]) => [(x - target.x) * cs - (z - target.z) * sn, (x - target.x) * sn + (z - target.z) * cs]);
      c.drawImage(g.canvas, (a[0] + TURNED / 2) * 16, Math.floor((a[1] + TURNED / 2) * 16), (b[0] - a[0]) * 16, 1, 0, y, W, 4);
    }
  } else for (let y = 0; y < H; y += 4) {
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
    if (!a.proxy.visible) continue; // an effect has no shadow
    const turn = THREE.MathUtils.degToRad(a.heading);
    const long = a.dino ? feetBelow(a.dino) / 22 : 0.9;
    area(arc(a.proxy.position.x + 0.1, a.proxy.position.z - 0.1, long, long * 0.7, turn), 'rgba(0, 0, 0, 0.35)');
    if (a.cone?.visible) area([[a.x, a.z], ...arc(a.x, a.z, a.dino!.id === 'boss' ? 5.5 : 3.6, a.dino!.id === 'boss' ? 5.5 : 3.6, turn, -CONE / 2, CONE / 2)], 'rgba(255, 208, 96, 0.22)');
    if (a.zone?.visible) {
      const [, rx, rz] = a.dino!.zone!.map((v) => (v * a.dino!.scale) / U);
      const d = a.zone.children[1].position.x;
      const k = a.zone.children[1].scale.x / rx;
      const [x, z] = [a.x + Math.cos(turn) * d, a.z + Math.sin(turn) * d];
      area(arc(x, z, rx, rz, turn), 'rgba(255, 48, 24, 0.1)', '#ff5030');
      area(arc(x, z, rx * k, rz * k, turn), 'rgba(255, 48, 24, 0.45)');
    }
  }
  const t = (perUnit * 2) / RES; // screen pixels per sprite pixel
  for (const a of [...actors].sort((p, q2) => nearer(p) + (p.push ?? 0) / U + (p.proxy.visible ? 0 : 9) - nearer(q2) - (q2.push ?? 0) / U - (q2.proxy.visible ? 0 : 9))) {
    if (!a.sprite || !a.mesh.visible) continue;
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
