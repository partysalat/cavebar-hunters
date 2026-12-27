// PROTOTYPE - throwaway. Combat system and Party control test for Linear JK-6.
// Question: which combat system does the slice use, and how does one player control the Party of four?
// Variants: ?variant=A (Lead Hero ATB, Break and Boost) | ?variant=B (real-time brawler) | ?variant=C (Star Ocean 2)
// | ?variant=D (Baldur's Gate 3 turns plus quick-time actions; &ai=1: AI plays the Heroes the players do not lead).
// Backend: ?backend=webgl forces the WebGL2 backend.
// This file is the renderer. Combat rules live in src/combat/ and do not import three.js.

import * as THREE from 'three/webgpu';
import { pass, uniform, texture, uv, vec2, vec3, vec4, normalMap, screenUV, smoothstep, mix, saturation } from 'three/tsl';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import GUI from 'lil-gui';
import {
  buildSheet,
  heroFrames,
  heroPaletteFor,
  dinoFrames,
  dinoPalettes,
  HERO_IDLE,
  HERO_WALK,
  flameFrames,
  flamePalette,
  propPalette,
  fernGrid,
  skullGrid,
  boneGrid,
  tuftGrid,
  type SpriteSheet,
} from './art';
import { floorTexture, rockTexture, fbm, mulberry32, type EnvTexture } from './env';
import { Input, CONTROLS } from './input';
import { HEROES, HERO_IDS, DAMAGE_TYPES, MAX_BOOST, type Unit, type CombatEvent, type HeroId, type DinoKind, type PlayerIndex } from './combat/core';
import { createTurn, updateTurn, setCoopA, timingCue, leadOf, ORDERS, WIN_EARLY, WIN_LATE, type TurnState } from './combat/turn';
import { createRt, updateRt, setCoopB, dangerZones, cooldowns, type RtState } from './combat/realtime';
import {
  createStar,
  updateStar,
  setCoopC,
  dangerZonesC,
  controlledBy,
  tacticsFor,
  TACTIC_NAME,
  KM_COST,
  ITEMS,
  MAIN_MENU,
  rushInfo,
  type StarState,
} from './combat/star';
import { SLOW_CAP } from './combat/slowmo';
import {
  createBg3,
  updateBg3,
  setCoopD,
  previewFor,
  activeHeroOf,
  actOf,
  uiSelect,
  uiConfirm,
  uiCancel,
  uiPointer,
  cooldownOf,
  blockAt,
  meters,
  radiusOf,
  ACT_BAR,
  D_TUNE,
  type Bg3State,
  type DFx,
} from './combat/bg3';
import { QTE_TUNE, qteView } from './combat/qte';

// ---------- Params: variant A look of the diorama + variant C camera ----------

const params = {
  pitch: 55,
  fov: 15,
  viewHeight: 11,
  focusOffset: 0,
  focalLength: 3,
  bokehScale: 6,
  bloomStrength: 0.9,
  bloomThreshold: 0.55,
  bloomRadius: 0.5,
  pixelScale: 1 / 16,
  normalStrength: 1,
  spriteLean: 0.5,
  shadowProxy: true,
  exposure: 1,
  saturation: 1.15,
  contrast: 1.08,
  tint: '#ffe8cc',
  vignette: 0.6,
  vignetteColor: '#3a1606',
  torch: 14,
  moon: 2.6,
  ambient: 0.7,
  hitStop: true,
  shake: 1,
};

type VariantKey = 'A' | 'B' | 'C' | 'D';
const VARIANTS: VariantKey[] = ['A', 'B', 'C', 'D'];
const VARIANT_NAMES: Record<VariantKey, string> = { A: 'A (Lead Hero ATB)', B: 'B (Brawler)', C: 'C (Star Ocean 2)', D: "D (Baldur's Gate 3)" };

const url = new URL(location.href);
const urlVariant = url.searchParams.get('variant');
let variant: VariantKey = urlVariant === 'B' || urlVariant === 'C' || urlVariant === 'D' ? urlVariant : 'A';
// Variant D party control: false = the players control every Hero (BG3 default), true = AI plays the others.
const party = { ai: url.searchParams.get('ai') === '1' };
const forceWebGL = url.searchParams.get('backend') === 'webgl';

const PLAYER_COLOR = ['#ff6ad8', '#48e8ff'];
const HERO_COLOR: Record<HeroId, string> = { archer: '#6a7aff', tank: '#ff4a3a', trapper: '#ffd040', shaman: '#50e070' };

// ---------- Renderer ----------

const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap is removed in WebGPURenderer
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#050407');
const camera = new THREE.PerspectiveCamera(params.fov, innerWidth / innerHeight, 0.5, 200);

// ---------- Sprite material ----------
// Lit node material on a plane. Color + generated normal map come from one atlas each.
// flash/tint drive an emissive term for hit flashes, Break glow and Boost glow.

const normalScale = uniform(new THREE.Vector2(1, 1));

function spriteMaterial(sheet: SpriteSheet, frame = uniform(0), emissive?: THREE.Node<'float'>) {
  const fuv = uv().add(vec2(frame, 0)).div(vec2(sheet.frames, 1));
  const col = texture(sheet.color, fuv);
  const flash = uniform(0);
  const tint = uniform(new THREE.Color(1, 1, 1));
  let mat: THREE.NodeMaterial;
  if (emissive) {
    const m = new THREE.MeshBasicNodeMaterial();
    m.colorNode = vec4(col.rgb.mul(emissive), col.a);
    mat = m;
  } else {
    const m = new THREE.MeshLambertNodeMaterial();
    m.colorNode = col;
    m.normalNode = normalMap(texture(sheet.normal, fuv), normalScale);
    m.emissiveNode = tint.mul(flash);
    mat = m;
  }
  mat.alphaTest = 0.5;
  mat.side = THREE.DoubleSide;
  mat.shadowSide = THREE.DoubleSide;
  return { mat, frame, flash, tint };
}

const spriteGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);

interface Billboard {
  mesh: THREE.Mesh;
  sheet: SpriteSheet;
  lean: boolean;
}
const billboards: Billboard[] = [];

function addBillboard(sheet: SpriteSheet, mat: THREE.Material, pos: THREE.Vector3, opts: { lean?: boolean; shadow?: boolean } = {}) {
  const mesh = new THREE.Mesh(spriteGeo, mat);
  mesh.position.copy(pos);
  mesh.rotation.order = 'YXZ';
  mesh.castShadow = opts.shadow ?? true;
  mesh.receiveShadow = true;
  mesh.scale.set(sheet.w * params.pixelScale, sheet.h * params.pixelScale, 1);
  scene.add(mesh);
  const b = { mesh, sheet, lean: opts.lean ?? true };
  billboards.push(b);
  return b;
}

// ---------- Environment (from the diorama, rocks moved to the edges) ----------

const flameSheet = buildSheet(flameFrames, flamePalette, 'flame');
const fernSheet = buildSheet([fernGrid], propPalette, 'fern');
const skullSheet = buildSheet([skullGrid], propPalette, 'skull');
const boneSheet = buildSheet([boneGrid], propPalette, 'bone');
const tuftSheet = buildSheet([tuftGrid], propPalette, 'tuft');
const heroSheets = Object.fromEntries(HERO_IDS.map((id) => [id, buildSheet(heroFrames, heroPaletteFor(id), id)])) as Record<HeroId, SpriteSheet>;
const dinoSheets: Record<DinoKind, SpriteSheet> = {
  raptor: buildSheet(dinoFrames.raptor, dinoPalettes.raptor, 'raptor'),
  pachy: buildSheet(dinoFrames.pachy, dinoPalettes.pachy, 'pachy'),
  rex: buildSheet(dinoFrames.rex, dinoPalettes.rex, 'rex'),
};

const FLOOR_W = 16;
const FLOOR_D = 12;
const TEXELS = 16;
const floorTex = floorTexture(FLOOR_W * TEXELS, FLOOR_D * TEXELS);
const rockTex = rockTexture(64);

const envNormal = uniform(new THREE.Vector2(1, 1));
function envMaterial(tex: EnvTexture, repeat: THREE.Vector2) {
  const m = new THREE.MeshLambertNodeMaterial();
  const ruv = uv().mul(vec2(repeat.x, repeat.y));
  m.colorNode = texture(tex.color, ruv);
  m.normalNode = normalMap(texture(tex.normal, ruv), envNormal);
  return m;
}

{
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_W, FLOOR_D), envMaterial(floorTex, new THREE.Vector2(1, 1)));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
}

function rockWall(w: number, h: number, seed: number) {
  const geo = new THREE.PlaneGeometry(w, h, w * 3, h * 3);
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const t = (y + h / 2) / h;
    const n = fbm(x * 0.6 + 50, y * 0.6 + 50, seed, 1e6, 3) - 0.5;
    p.setZ(i, n * 1.6 + t * t * 1.5 - (1 - t) * (1 - t) * 0.4);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, envMaterial(rockTex, new THREE.Vector2(w / 4, h / 4)));
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}
{
  const back = rockWall(FLOOR_W + 2, 7, 3);
  back.position.set(0, 3.2, -FLOOR_D / 2 - 0.3);
  scene.add(back);
  const left = rockWall(FLOOR_D + 2, 7, 4);
  left.rotation.y = Math.PI / 2;
  left.position.set(-FLOOR_W / 2 - 0.3, 3.2, 0);
  scene.add(left);
}

const rockMat = envMaterial(rockTex, new THREE.Vector2(1, 1));
function rock(r: number, pos: THREE.Vector3, seed: number, squash = 0.7) {
  const geo = new THREE.DodecahedronGeometry(r, 1);
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const k = 1 + (fbm(v.x * 2 + v.z * 1.3 + seed * 7, v.y * 2 + v.z * 0.7, seed, 1e6, 2) - 0.5) * 0.7;
    p.setXYZ(i, v.x * k, v.y * k * squash, v.z * k);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, rockMat);
  m.position.copy(pos);
  m.castShadow = true;
  m.receiveShadow = true;
  scene.add(m);
}
rock(1.3, new THREE.Vector3(6.6, 0.5, -5), 1);
rock(0.6, new THREE.Vector3(7.4, 0.2, -3.2), 2);
rock(0.8, new THREE.Vector3(-6.8, 0.3, -5), 3);
rock(0.4, new THREE.Vector3(1, 0.1, -5.4), 4);
rock(1.6, new THREE.Vector3(-4.5, 0.2, 6.6), 5, 0.9);
rock(1.1, new THREE.Vector3(5.5, 0.1, 6.3), 6, 1);

const prop = (sheet: SpriteSheet, pos: THREE.Vector3) => addBillboard(sheet, spriteMaterial(sheet).mat, pos);
prop(fernSheet, new THREE.Vector3(-7.2, 0, -3.5));
prop(fernSheet, new THREE.Vector3(7.4, 0, 2.5));
prop(skullSheet, new THREE.Vector3(0.6, 0, -4.6));
{
  const bone = new THREE.Mesh(spriteGeo, spriteMaterial(boneSheet).mat);
  bone.scale.set(boneSheet.w / 16, boneSheet.h / 16, 1);
  bone.rotation.set(-Math.PI / 2, 0, 0.5);
  bone.position.set(-1.2, 0.01, 4.4);
  bone.receiveShadow = true;
  scene.add(bone);
}
{
  const rnd = mulberry32(42);
  for (let i = 0; i < 12; i++) prop(tuftSheet, new THREE.Vector3(rnd() * 14 - 7, 0, rnd() * 1.2 + 4.6));
}

const flameGlow = uniform(5);
const torchPos = new THREE.Vector3(-2, 2.4, -FLOOR_D / 2 + 0.45);
{
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1, 6), new THREE.MeshLambertNodeMaterial({ color: '#4a2e18' }));
  stick.position.copy(torchPos).add(new THREE.Vector3(0, -0.45, -0.15));
  stick.rotation.x = 0.35;
  stick.castShadow = true;
  scene.add(stick);
}
const flame = (() => {
  const { mat, frame } = spriteMaterial(flameSheet, uniform(0), flameGlow);
  const b = addBillboard(flameSheet, mat, torchPos, { lean: false, shadow: false });
  b.mesh.receiveShadow = false;
  return { b, frame };
})();

// ---------- Lights ----------

const ambient = new THREE.HemisphereLight('#5a6a9a', '#2a1a10', params.ambient);
scene.add(ambient);
const moon = new THREE.DirectionalLight('#a8bcff', params.moon);
moon.position.set(7, 11, 5);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
Object.assign(moon.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 });
moon.shadow.bias = -0.0005;
moon.shadow.normalBias = 0.02;
scene.add(moon);
scene.add(moon.target);
const torchLight = new THREE.PointLight('#ff9040', params.torch, 0, 2);
torchLight.position.copy(torchPos).add(new THREE.Vector3(0, 0.3, 0.3));
scene.add(torchLight);

// ---------- Post-processing (TSL RenderPipeline) ----------

const U = {
  focus: uniform(10),
  focalLength: uniform(params.focalLength),
  bokeh: uniform(params.bokehScale),
  exposure: uniform(params.exposure),
  saturation: uniform(params.saturation),
  contrast: uniform(params.contrast),
  tint: uniform(new THREE.Color(params.tint)),
  vignette: uniform(params.vignette),
  vignetteColor: uniform(new THREE.Color(params.vignetteColor)),
};

const pipeline = new THREE.RenderPipeline(renderer);
const scenePass = pass(scene, camera);
const sceneColor = scenePass.getTextureNode('output');
const sceneViewZ = scenePass.getViewZNode();
const dofNode = dof(sceneColor, sceneViewZ, U.focus, U.focalLength, U.bokeh);
const bloomNode = bloom(sceneColor, params.bloomStrength, params.bloomRadius, params.bloomThreshold);
// @types/three types DepthOfFieldNode as an untyped Node (no swizzles), so cast it.
const hdr = (dofNode as unknown as THREE.Node<'vec4'>).rgb.add(bloomNode.rgb).mul(U.exposure);
const graded = saturation(hdr, U.saturation).mul(U.tint);
const contrasted = graded.sub(0.18).mul(U.contrast).add(0.18).max(vec3(0));
const vigAmount = smoothstep(0.25, 0.75, screenUV.sub(0.5).length()).mul(U.vignette);
pipeline.outputNode = vec4(contrasted.mul(mix(vec3(1), U.vignetteColor, vigAmount)), 1);

// ---------- Unit views ----------

interface UnitView {
  id: string;
  b: Billboard;
  proxy: THREE.Mesh;
  frame: { value: number };
  flash: { value: number };
  tint: { value: THREE.Color };
  ring: THREE.Mesh;
  ownerRing: THREE.Mesh;
  ownerMat: THREE.MeshBasicNodeMaterial;
  label: HTMLDivElement;
  labelHtml: string;
  hit: number;
  anim: number;
  lastX: number;
  lastZ: number;
  artFacing: number;
  height: number;
  scale: number;
}
const views = new Map<string, UnitView>();
const overlay = document.getElementById('overlay')!;

function flatRing(inner: number, outer: number, color: THREE.Color) {
  const m = new THREE.MeshBasicNodeMaterial({ color });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 40), m);
  mesh.rotation.x = -Math.PI / 2;
  scene.add(mesh);
  return { mesh, m };
}

function createView(u: Unit): UnitView {
  const sheet = u.side === 'hero' ? heroSheets[u.def as HeroId] : dinoSheets[u.def as DinoKind];
  const sm = spriteMaterial(sheet);
  const b = addBillboard(sheet, sm.mat, new THREE.Vector3(u.x, 0, u.z));
  b.mesh.castShadow = false;
  b.mesh.receiveShadow = false; // the shadow proxy would shadow the sprite (see README)
  const proxyMat = spriteMaterial(sheet, sm.frame).mat;
  proxyMat.colorWrite = false;
  proxyMat.depthWrite = false;
  const proxy = new THREE.Mesh(spriteGeo, proxyMat);
  proxy.castShadow = true;
  scene.add(proxy);
  const size = u.side === 'hero' ? 0.4 : u.def === 'rex' ? 1.2 : 0.6;
  const ringColor = u.side === 'hero' ? new THREE.Color(HERO_COLOR[u.def as HeroId]) : new THREE.Color(0.25, 0.04, 0.02);
  const ring = flatRing(size, size + 0.08, ringColor).mesh;
  const own = flatRing(size + 0.13, size + 0.18, new THREE.Color(1, 1, 1));
  const label = document.createElement('div');
  label.className = `ulabel ${u.side}`;
  overlay.appendChild(label);
  const v: UnitView = {
    id: u.id,
    b,
    proxy,
    frame: sm.frame,
    flash: sm.flash,
    tint: sm.tint,
    ring,
    ownerRing: own.mesh,
    ownerMat: own.m,
    label,
    labelHtml: '',
    hit: 0,
    anim: Math.random() * 3,
    lastX: u.x,
    lastZ: u.z,
    artFacing: u.side === 'hero' ? 1 : -1,
    height: sheet.h * params.pixelScale * (u.side === 'dino' && u.def !== 'rex' ? 1.3 : 1),
    scale: u.side === 'dino' && u.def !== 'rex' ? 1.3 : 1,
  };
  views.set(u.id, v);
  return v;
}

function removeView(v: UnitView) {
  scene.remove(v.b.mesh, v.proxy, v.ring, v.ownerRing);
  billboards.splice(billboards.indexOf(v.b), 1);
  v.label.remove();
  views.delete(v.id);
}

// ---------- FX: sparks, shots, zones, traps, numbers, shake, hit-stop, flash, punch-in ----------

const sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
interface Spark {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicNodeMaterial;
  v: THREE.Vector3;
  life: number;
  max: number;
}
const sparks: Spark[] = [];
for (let i = 0; i < 180; i++) {
  const mat = new THREE.MeshBasicNodeMaterial({ color: '#fff' });
  const mesh = new THREE.Mesh(sparkGeo, mat);
  mesh.visible = false;
  scene.add(mesh);
  sparks.push({ mesh, mat, v: new THREE.Vector3(), life: 0, max: 1 });
}
let sparkNext = 0;
function burst(pos: THREE.Vector3, n: number, color: THREE.Color, speed = 4, up = 2) {
  for (let i = 0; i < n; i++) {
    const s = sparks[sparkNext++ % sparks.length];
    s.mesh.visible = true;
    s.mesh.position.copy(pos);
    s.v.set((Math.random() - 0.5) * speed, Math.random() * up + 0.5, (Math.random() - 0.5) * speed);
    s.max = s.life = 0.3 + Math.random() * 0.35;
    s.mat.color.copy(color).multiplyScalar(0.6 + Math.random() * 0.8);
  }
}

// Projectiles (shots in A, projectiles in B), trap markers and Dino attack zones use small pools.
function pool(n: number, make: () => THREE.Mesh) {
  const items = Array.from({ length: n }, () => {
    const m = make();
    m.visible = false;
    scene.add(m);
    return m;
  });
  let used = 0;
  return {
    begin: () => (used = 0),
    get: () => {
      const m = items[Math.min(used++, n - 1)];
      m.visible = true;
      return m;
    },
    end: () => items.forEach((m, i) => (m.visible = i < used)),
  };
}
const SHOT_COLOR: Record<string, THREE.Color> = {
  arrow: new THREE.Color(5, 4, 2.4),
  spirit: new THREE.Color(1.2, 5, 2.6),
  trap: new THREE.Color(4, 3, 0.6),
  bola: new THREE.Color(3.5, 2.2, 1.2),
};
const shotPool = pool(40, () => new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicNodeMaterial({ color: '#fff' })));
const zoneMat = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(1, 0.1, 0.05), transparent: true, opacity: 0.22, depthWrite: false });
const zoneFillMat = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(2, 0.2, 0.05), transparent: true, opacity: 0.45, depthWrite: false });
const zoneGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const zonePool = pool(6, () => new THREE.Mesh(zoneGeo, zoneMat));
const zoneFillPool = pool(6, () => new THREE.Mesh(zoneGeo, zoneFillMat));
const trapPool = pool(16, () => {
  const m = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.25, 5), new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(1.6, 1.1, 0.25) }));
  return m;
});

interface Num {
  el: HTMLDivElement;
  pos: THREE.Vector3;
  age: number;
  life: number;
}
const nums: Num[] = [];
function floatText(pos: THREE.Vector3, text: string, color: string, size = 18) {
  const el = document.createElement('div');
  el.className = 'num';
  el.textContent = text;
  el.style.color = color;
  el.style.fontSize = `${size}px`;
  overlay.appendChild(el);
  nums.push({ el, pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0, 0)), age: 0, life: size > 24 ? 1.4 : 0.9 });
}

let shake = 0;
let hitStop = 0;
let flashAmt = 0;
let punch = 0;
const punchPos = new THREE.Vector3();
const flashEl = document.getElementById('flash')!;
const bannerEl = document.getElementById('banner')!;
let bannerT = 0;

function unitPos(u: Unit | undefined, y = 1): THREE.Vector3 {
  if (!u) return new THREE.Vector3(0, y, 0);
  return new THREE.Vector3(u.x + u.ox, y, u.z + u.oz);
}

function doPunch(pos: THREE.Vector3, amount: number) {
  punch = Math.max(punch, amount);
  punchPos.copy(pos);
}

function handleEvent(e: CombatEvent, units: Unit[]) {
  const find = (id: string) => units.find((u) => u.id === id);
  switch (e.t) {
    case 'damage': {
      const u = find(e.target);
      const v = views.get(e.target);
      const p = unitPos(u, (v?.height ?? 1.5) * 0.6);
      const hero = u?.side === 'hero';
      const color = hero ? '#ff5a4a' : e.weak ? '#ffe040' : '#ffffff';
      floatText(p, `${e.amount}${e.weak ? ' WEAK' : ''}${e.blocked ? ' (block)' : ''}`, color, e.strong ? 24 : 18);
      burst(p, e.strong ? 18 : 9, hero ? new THREE.Color(5, 0.8, 0.4) : e.weak ? new THREE.Color(5, 4, 1) : new THREE.Color(4, 4, 4), e.strong ? 6 : 4);
      if (v) {
        v.hit = 1;
        v.tint.value.set(1, 1, 1);
      }
      shake = Math.max(shake, e.strong ? 0.14 : 0.05);
      if (e.strong && params.hitStop) hitStop = Math.max(hitStop, 0.07);
      break;
    }
    case 'heal': {
      if (e.amount <= 0) break;
      const p = unitPos(find(e.target), 1.4);
      floatText(p, `+${e.amount}`, '#7dff8a', 18);
      burst(p, 8, new THREE.Color(1, 5, 1.5), 1.5, 3);
      break;
    }
    case 'break': {
      const p = unitPos(find(e.target), 1.2);
      floatText(p.clone().add(new THREE.Vector3(0, 0.8, 0)), 'BREAK!', '#d890ff', 34);
      burst(p, 50, new THREE.Color(3.5, 1.5, 6), 8, 4);
      burst(p, 20, new THREE.Color(6, 6, 6), 6, 3);
      flashAmt = 0.65;
      doPunch(p, 1);
      shake = Math.max(shake, 0.3);
      if (params.hitStop) hitStop = Math.max(hitStop, 0.16);
      break;
    }
    case 'recover':
      floatText(unitPos(find(e.target), 2), 'shields up', '#b0b8c8', 14);
      break;
    case 'boostMax': {
      const p = unitPos(find(e.hero), 1.2);
      floatText(p.clone().add(new THREE.Vector3(0, 1, 0)), 'MAX BOOST', '#ffc040', 28);
      burst(p, 30, new THREE.Color(6, 4, 0.8), 5, 4);
      flashAmt = Math.max(flashAmt, 0.4);
      doPunch(p, 0.8);
      const v = views.get(e.hero);
      if (v) {
        v.hit = 1.5;
        v.tint.value.set(1.5, 1, 0.2);
      }
      break;
    }
    case 'timed': {
      const p = unitPos(find(e.target), 2.6);
      floatText(p, e.text, e.ok ? PLAYER_COLOR[e.player] : '#888', e.ok ? 22 : 13);
      if (e.ok) burst(p.setY(1.2), 10, new THREE.Color(PLAYER_COLOR[e.player]).multiplyScalar(4), 3);
      break;
    }
    case 'ko': {
      const p = unitPos(find(e.target), 0.8);
      floatText(p, 'KO', '#aaa', 22);
      burst(p, 25, new THREE.Color(2, 2, 2), 5);
      break;
    }
    case 'cast': {
      const u = find(e.actor);
      const v = views.get(e.actor);
      floatText(unitPos(u, (v?.height ?? 2) + 0.9), e.text, '#f0e0c0', 13);
      break;
    }
    case 'rush': {
      // Rush Mode (variant C). PROTOTYPE - throwaway. Activation: punch-in, hit-stop, gold burst.
      const u = find(e.hero);
      const v = views.get(e.hero);
      const p = unitPos(u, 1.1);
      if (!e.on) {
        floatText(p.clone().setY((v?.height ?? 2) + 0.9), 'Rush over', '#c0a060', 13);
        break;
      }
      const color = u?.owner != null ? PLAYER_COLOR[u.owner] : '#ffc040';
      floatText(p.clone().setY((v?.height ?? 2) + 1.1), 'RUSH!', color, 34);
      burst(p, 40, new THREE.Color(6, 3.6, 0.6), 7, 5);
      burst(p, 16, new THREE.Color(6, 6, 6), 4, 3);
      flashAmt = Math.max(flashAmt, 0.35);
      doPunch(p, 1);
      shake = Math.max(shake, 0.22);
      if (params.hitStop) hitStop = Math.max(hitStop, 0.18);
      if (v) {
        v.hit = 1.5;
        v.tint.value.set(2, 1.4, 0.4);
      }
      break;
    }
    case 'wave':
      bannerEl.textContent = e.text;
      bannerT = 1.8;
      break;
    case 'end':
      bannerEl.textContent = e.won ? 'VICTORY\nR or Backspace: restart' : 'DEFEAT\nR or Backspace: restart';
      bannerT = 1e9;
      flashAmt = 0.5;
      break;
  }
}

// ---------- Game ----------

const input = new Input();
type Game = TurnState | RtState | StarState | Bg3State;
let game: Game;
const rushLatch = [false, false];
// Variant D: presses during hit-stop are kept for the next rule frame (QTE presses must not get lost).
type Pressed = (typeof input.players)[0]['pressed'];
const dLatch: Partial<Pressed>[] = [{}, {}];
let mouseQtePress = false; // P1 clicked during a QTE

function newGame() {
  for (const v of [...views.values()]) removeView(v);
  for (const n of nums) n.el.remove();
  nums.length = 0;
  bannerEl.textContent = '';
  const coop = input.players[1].joined;
  game = variant === 'A' ? createTurn(coop) : variant === 'B' ? createRt(coop) : variant === 'C' ? createStar(coop) : createBg3(coop, party.ai);
}

function step(dt: number) {
  if (input.joinedNow !== null) {
    if (game.variant === 'A') setCoopA(game, true);
    else if (game.variant === 'B') setCoopB(game, true);
    else if (game.variant === 'C') setCoopC(game, true);
    else setCoopD(game, true);
    floatText(new THREE.Vector3(0, 2, 0), 'P2 joined', PLAYER_COLOR[1], 26);
  }
  const ended = game.phase === 'won' || game.phase === 'lost';
  if (input.restartPressed || (ended && input.rPressed)) newGame();
  // Hit-stop skips rule frames, so a press in that time is lost. Keep Rush presses (variant C) for the
  // next rule frame: in a busy fight hit-stop is on often. PROTOTYPE - throwaway.
  input.players.forEach((p, i) => (rushLatch[i] ||= p.pressed.rush));
  if (mouseQtePress) input.players[0].pressed.a = true;
  mouseQtePress = false;
  if (game.variant === 'D')
    input.players.forEach((p, i) => {
      for (const [k, v] of Object.entries(p.pressed)) if (v) dLatch[i][k as keyof Pressed] = true;
    });
  if (hitStop > 0) {
    hitStop -= dt;
    return;
  }
  if (game.variant === 'A') updateTurn(game, dt, input.players);
  else if (game.variant === 'B') updateRt(game, dt, input.players);
  else if (game.variant === 'D') {
    input.players.forEach((p, i) => Object.assign(p.pressed, dLatch[i]));
    dLatch[0] = {};
    dLatch[1] = {};
    updateBg3(game, dt, input.players);
    for (const f of game.fx) handleFx(f, game);
    game.fx.length = 0;
  } else {
    input.players.forEach((p, i) => (p.pressed.rush = rushLatch[i]));
    updateStar(game, dt, input.players);
  }
  rushLatch.fill(false);
  for (const e of game.events) handleEvent(e, game.units);
  game.events.length = 0;
}

// ---------- HUD ----------

const hudEl = document.getElementById('hud')!;
const keysEl = document.getElementById('keys')!;
const panelEl = document.getElementById('panel')!;
const logEl = document.getElementById('log')!;
const menuEls = [document.getElementById('menu0')!, document.getElementById('menu1')!];
const labelEl = document.getElementById('label')!;
const slowEl = document.getElementById('slow')!;
let backendName = '?';

const pips = (n: number, max: number, on = '●', off = '○') => on.repeat(Math.max(0, Math.floor(n))) + off.repeat(Math.max(0, max - Math.floor(n)));
const bar = (k: number, w = 10) => '█'.repeat(Math.round(Math.max(0, Math.min(1, k)) * w)) + '░'.repeat(w - Math.round(Math.max(0, Math.min(1, k)) * w));
const pad = (s: string, n: number) => (s + ' '.repeat(n)).slice(0, n);
const weakText = (u: Unit) => DAMAGE_TYPES.filter((t) => u.weak.includes(t) && u.revealed.includes(t)).join(' ') + (u.weak.some((t) => !u.revealed.includes(t)) ? ' ?' : '');
const ownerTag = (u: Unit) => (u.owner === null ? 'AI' : `P${u.owner + 1}`);

function slowText(): string {
  if (game.variant === 'B' || game.variant === 'D') return '';
  const sm = game.slow;
  if (sm.paused) return 'PAUSED (battle menu)';
  if (sm.scale < 1) return `SLOW MOTION ${Math.round(sm.scale * 100)}% · ${sm.remaining.toFixed(1)} of ${SLOW_CAP} s left`;
  if (sm.open[0] || sm.open[1]) return 'menu open · full speed';
  return '';
}

function updatePanel() {
  const lines: string[] = [];
  if (game.variant === 'D') {
    // Variant D panel: wave, round, party mode, then one line per unit. PROTOTYPE - throwaway.
    const s = game;
    lines.push(`Baldur's Gate 3 · wave ${s.wave + 1} · round ${s.round} · snacks ${s.snacks} · ${s.ai ? 'AI plays the other Heroes (&ai=1)' : 'players control all Heroes'}`);
    lines.push('');
    for (const u of s.units) {
      const e = s.x[u.id];
      const hp = `HP ${pad(`${u.hp}/${u.maxHp}`, 8)}`;
      const turn = s.active.includes(u.id) && !e.ended && u.alive ? ' ◀ turn' : '';
      if (u.side === 'hero') {
        const cd = cooldownOf(s, u, 'daring');
        const dare = `${actOf(u, 'daring').name} ${cd ? `in ${cd}` : 'READY'}`;
        lines.push(`${pad(ownerTag(u), 3)} ${pad(u.name, 8)} ${hp} AC ${e.ac} · move ${pad(meters(e.base), 6)} · ${pad(dare, 18)} ${u.alive ? u.status.replace(/^AC \d+ ?·? ?/, '') : 'DOWN'}${turn}`);
      } else lines.push(`    ${pad(u.name, 8)} ${hp} AC ${e.ac} · weak: ${weakText(u)} ${u.alive ? u.status.replace(/^AC \d+ ?·? ?/, '') : 'DOWN'}${turn}`);
    }
    panelEl.textContent = lines.join('\n');
    logEl.textContent = game.log.slice(-7).join('\n');
    slowEl.style.display = 'none';
    document.body.classList.remove('slowmo');
    return;
  }
  if (game.variant === 'A') {
    const s = game;
    lines.push(`Lead Hero ATB · wave ${s.wave + 1}`);
    for (const u of s.units.filter((x) => x.alive))
      lines.push(`${pad(u.name, 8)} ${u.side === 'dino' && u.broken ? 'BROKEN    ' : bar(s.gauges[u.id] ?? 0)} ${u.status}`);
  } else if (game.variant === 'B') {
    const s = game;
    lines.push(`Real time · wave ${s.wave + 1}`);
    for (const u of s.units.filter((x) => x.side === 'hero' && x.owner !== null)) {
      const cd = cooldowns(s, u);
      const def = HEROES[u.def as HeroId];
      const slot = (i: number, name: string) => `${name} ${cd[i] <= 0 ? 'ready' : bar(1 - cd[i], 5)}`;
      lines.push(`P${u.owner! + 1} ${pad(u.name, 8)} ${slot(1, def.abilities[0].name)} · ${slot(2, def.abilities[1].name)} ${u.status}`);
    }
  } else {
    const s = game;
    lines.push(`Star Ocean 2 · wave ${s.wave + 1} · bag: Blueberry x${s.bag.blueberry}, Blackberry x${s.bag.blackberry}`);
    for (const p of [0, 1] as PlayerIndex[]) {
      const h = controlledBy(s, p);
      if (!h) continue;
      const [k1, k2] = HEROES[h.def as HeroId].abilities;
      const km = (ab: typeof k1) => `${ab.name} ${KM_COST[ab.name]} MP${h.mp < KM_COST[ab.name] ? ' (no MP)' : ''}`;
      const t = s.units.find((u) => u.id === s.hx[h.id].target);
      const r = rushInfo(s, h.id);
      const rush = r.on ? `RUSH ${r.left.toFixed(1)} s (free KMs)` : r.ready ? `RUSH READY [${KEYNAMES[p].rush}]` : `Rush ${Math.floor(r.k * 100)}%`;
      lines.push(`P${p + 1} ${pad(h.name, 8)} target ${t?.name ?? '-'} · KM1 ${km(k1)} · KM2 ${km(k2)} · ${rush}`);
    }
  }
  lines.push('');
  for (const u of game.units) {
    if (u.side === 'hero') {
      const hp = `HP ${pad(`${u.hp}/${u.maxHp}`, 8)}`;
      if (game.variant === 'C') {
        const tac = u.owner === null ? TACTIC_NAME[game.hx[u.id].tactic] : 'player';
        const r = rushInfo(game, u.id);
        const rush = `Rush ${r.on ? 'ON  ' + bar(r.k, 6) : bar(r.k, 6) + (r.ready ? ' ✦' : '  ')}`;
        lines.push(`${pad(ownerTag(u), 3)} ${pad(u.name, 8)} ${hp} MP ${pad(`${u.mp}/${u.maxMp}`, 6)} ${rush} ${u.alive ? tac : 'DOWN'}`);
      } else {
        let extra = '';
        if (game.variant === 'A' && u.owner === null) {
          const o = game.orders[u.id];
          extra = `${game.stances[u.id]}${o ? ` · order: ${o.label}` : ''}`;
        }
        lines.push(`${pad(ownerTag(u), 3)} ${pad(u.name, 8)} ${hp} Boost ${pips(u.boost, MAX_BOOST)} ${u.alive ? extra : 'DOWN'}`);
      }
    } else if (game.variant === 'C') lines.push(`    ${pad(u.name, 8)} HP ${pad(`${u.hp}/${u.maxHp}`, 8)} weak: ${weakText(u)}`);
    else
      lines.push(`    ${pad(u.name, 8)} HP ${pad(`${u.hp}/${u.maxHp}`, 8)} Shield ${pips(u.shields, u.maxShields, '◆', '◇')} weak: ${weakText(u)} ${u.broken ? 'BROKEN' : ''}`);
  }
  panelEl.textContent = lines.join('\n');
  logEl.textContent = game.log.slice(-7).join('\n');
  const st = slowText();
  slowEl.textContent = st;
  slowEl.style.display = st ? 'block' : 'none';
  document.body.classList.toggle('slowmo', (game.variant === 'A' || game.variant === 'C') && game.slow.scale < 1);
}

const KEYNAMES = [
  { ud: 'W/S', lr: 'A/D', ok: 'Space', back: 'Q', wheel: 'E', swap: 'L-Shift', menu: 'Tab', rush: 'F' },
  { ud: 'Up/Down', lr: 'Left/Right', ok: 'Enter', back: 'R-Shift', wheel: '/', swap: '.', menu: "'", rush: '; or RT' },
];

function menuLinesA(s: TurnState, p: PlayerIndex): string[] | null {
  const keys = KEYNAMES[p];
  const name = (id: string | null) => s.units.find((u) => u.id === id)?.name ?? '-';
  if (s.switches[p] !== null) {
    const lead = leadOf(s, p);
    return [
      `P${p + 1} · <b>Switch lead Hero?</b>`,
      `  from ${lead?.name ?? '-'} to <b>&lt; ${name(s.switches[p])} &gt;</b>`,
      `[${keys.lr}] pick [${keys.ok}] switch [${keys.back}] cancel`,
    ];
  }
  const w = s.wheels[p];
  if (w) {
    const h = s.units.find((u) => u.id === w.hero)!;
    const orders = ORDERS[h.def as HeroId];
    const lines = [`P${p + 1} · Order wheel: <b>&lt; ${h.name} &gt;</b> (${s.stances[h.id]})`];
    orders.forEach((o, i) => lines.push(`${i === w.option ? '<b>&gt;</b>' : ' '} ${o.label}`));
    lines.push(`${w.option === orders.length ? '<b>&gt;</b>' : ' '} Stance: ${s.stances[h.id]} (ok = next stance)`);
    const pending = s.orders[h.id];
    lines.push(`  pending: ${pending ? pending.label : '-'}`);
    lines.push(`[${keys.lr}] Hero [${keys.ud}] pick [${keys.ok}] give [${keys.back}] close`);
    return lines;
  }
  const m = s.menus[p];
  if (!m) return null;
  const h = s.units.find((u) => u.id === m.hero)!;
  const def = HEROES[h.def as HeroId];
  const lines = [`P${p + 1} · <b>${def.name}</b> (lead)  Boost ${pips(h.boost, MAX_BOOST)}`];
  if (m.stage === 'ability') {
    def.abilities.forEach((ab, i) => {
      const what = ab.effect === 'attack' ? `${ab.type}, ${ab.target === 'one' ? '1 Dino' : 'all Dinos'}${ab.stun ? ', delays' : ''}` : ab.effect === 'heal' ? 'heal all' : 'Dinos hit Tank, half dmg';
      lines.push(`${i === m.ability ? '<b>&gt;</b>' : ' '} ${pad(ab.name, 12)} ${what}`);
    });
    const ab = def.abilities[m.ability];
    lines.push(`  spend Boost: <b>${m.boost}</b> ${m.boost ? `(${ab.effect === 'attack' && ab.target === 'one' ? `+${m.boost} hits` : 'more power'})` : ''}`);
    lines.push(`[${keys.ud}] pick [${keys.lr}] Boost [${keys.ok}] ok`);
    lines.push(`[${keys.wheel}] order wheel [${keys.swap}] switch Hero`);
  } else {
    const ts = s.units.filter((u) => u.side === 'dino' && u.alive);
    lines.push(`Target: <b>${ts[m.target]?.name ?? '-'}</b>`);
    lines.push(`[${keys.lr}] target [${keys.ok}] ok [${keys.back}] back`);
  }
  return lines;
}

function menuLinesC(s: StarState, p: PlayerIndex): string[] | null {
  const m = s.menus[p];
  if (!m) return null;
  const keys = KEYNAMES[p];
  const h = s.units.find((u) => u.id === m.hero);
  const lines = [`P${p + 1} · <b>Battle menu</b> ${s.slow.paused ? '(paused)' : ''}`];
  if (m.stage === 'main') {
    MAIN_MENU.forEach((o, i) => lines.push(`${i === m.idx ? '<b>&gt;</b>' : ' '} ${o}`));
    lines.push(`[${keys.ud}] pick [${keys.ok}] ok [${keys.back}/${keys.menu}] close`);
  } else if (m.stage === 'items') {
    lines.push(`Use on: <b>&lt; ${h?.name ?? '-'} &gt;</b> HP ${h?.hp}/${h?.maxHp} MP ${h?.mp}/${h?.maxMp}`);
    ITEMS.forEach((it, i) => lines.push(`${i === m.idx ? '<b>&gt;</b>' : ' '} ${pad(it.name, 11)} x${s.bag[it.id]}  ${it.text}`));
    lines.push(`[${keys.lr}] Hero [${keys.ud}] item [${keys.ok}] use [${keys.back}] back`);
  } else if (m.stage === 'tactics') {
    const list = tacticsFor(h!.def as HeroId);
    const cur = s.hx[h!.id].tactic;
    lines.push(`Tactics for: <b>&lt; ${h?.name} &gt;</b>${h?.owner !== null ? ' (player now; used when AI)' : ''}`);
    list.forEach((t, i) => lines.push(`${i === m.idx ? '<b>&gt;</b>' : ' '} ${t === cur ? '●' : '○'} ${TACTIC_NAME[t]}`));
    lines.push(`[${keys.lr}] Hero [${keys.ud}] pick [${keys.ok}] set [${keys.back}] back`);
  } else {
    lines.push(`Switch to: <b>&lt; ${h?.name ?? '-'} &gt;</b>`);
    lines.push(`[${keys.lr}] pick [${keys.ok}] switch [${keys.back}] back`);
  }
  return lines;
}

function updateMenus() {
  updateHudD();
  for (const p of [0, 1] as PlayerIndex[]) {
    const el = menuEls[p];
    const lines = game.variant === 'A' ? menuLinesA(game, p) : game.variant === 'C' ? menuLinesC(game, p) : null;
    if (!lines) {
      el.style.display = 'none';
      continue;
    }
    el.innerHTML = lines.join('\n');
    el.style.display = 'block';
  }
}

const HINTS: Record<VariantKey, string> = {
  A: 'You lead one Hero. Its menu opens when its gauge fills. AI runs the others. Press ok when the ring closes: bonus hit / block.',
  B: 'Hold ability 1/2 to spend Boost (0.3 s per point), release to fire.',
  C: 'Attack runs to the target. Killer Moves cost MP. The battle menu has items, tactics and Hero switch. Full Rush gauge: press Rush for 8 s of Rush Mode.',
  D: 'Turn-based. Per turn: move (circle on the floor), one Action, one Bonus Action. Attacks roll d20 vs AC. Daring Moves and "Dodge!" are quick-time prompts: press ok when the ring closes.',
};

function updateHud(fps: number) {
  const p2 = input.players[1];
  const lines = [
    `PROTOTYPE - throwaway (JK-6) · ${fps.toFixed(0)} fps · ${backendName}`,
    p2.joined ? `P2 joined (${p2.device})` : 'P2: press Enter or any gamepad button to join',
    HINTS[variant],
  ];
  hudEl.textContent = lines.join('\n');
  const c = CONTROLS[variant];
  keysEl.textContent = [c.p1, c.p2, c.pad, ...(c.mouse ? [c.mouse] : []), 'Backspace: restart · Start (pad): restart · pill bar: switch variant'].join('\n');
}

// Labels, timing cues and target arrows follow units on screen.
const tmpV = new THREE.Vector3();
function toScreen(p: THREE.Vector3) {
  tmpV.copy(p).project(camera);
  return { x: (tmpV.x * 0.5 + 0.5) * innerWidth, y: (-tmpV.y * 0.5 + 0.5) * innerHeight };
}
const cueEls: HTMLDivElement[] = [];
const arrowEls: HTMLDivElement[] = [];
function domPool(arr: HTMLDivElement[], i: number, cls: string) {
  if (!arr[i]) {
    const el = document.createElement('div');
    el.className = cls;
    overlay.appendChild(el);
    arr[i] = el;
  }
  arr[i].style.display = 'block';
  return arr[i];
}

// Rush gauge above a Hero (variant C). Full: it pulses. In Rush Mode: it drains. PROTOTYPE - throwaway.
function rushBar(s: StarState, u: Unit): string {
  const r = rushInfo(s, u.id);
  const cls = r.on ? 'rush on' : r.ready ? 'rush ready' : 'rush';
  const key = r.ready && u.owner !== null ? `<div class="rushkey">RUSH [${KEYNAMES[u.owner].rush}]</div>` : '';
  return `<div class="bar ${cls}"><i style="width:${Math.round(r.k * 100)}%"></i></div>${key}`;
}

function updateOverlay(dt: number) {
  for (const u of game.units) {
    const v = views.get(u.id);
    if (!v) continue;
    const s = toScreen(unitPos(u, v.height + 0.25));
    v.label.style.left = `${s.x}px`;
    v.label.style.top = `${s.y}px`;
    const own = u.side === 'hero' && u.owner !== null ? ` <span class="tag p${u.owner}">P${u.owner + 1}</span>` : '';
    const extra =
      game.variant === 'D'
        ? u.side === 'hero'
          ? `<div>${cooldownOf(game, u, 'daring') ? '' : '<span class="dare">✦ Daring</span>'}</div>`
          : `<div>${weakText(u)}</div>`
        : game.variant === 'C'
        ? u.side === 'hero'
          ? `<div class="bar mp"><i style="width:${(100 * u.mp) / Math.max(1, u.maxMp)}%"></i></div>${rushBar(game, u)}`
          : `<div>${weakText(u)}</div>`
        : u.side === 'hero'
          ? `<div>${pips(u.boost, MAX_BOOST)}</div>`
          : `<div>${pips(u.shields, u.maxShields, '◆', '◇')} ${weakText(u)}</div>`;
    const html = `<div>${u.name}${own}</div><div class="bar"><i style="width:${(100 * u.hp) / u.maxHp}%"></i></div>${extra}<div>${u.status}</div>`;
    if (html !== v.labelHtml) {
      v.label.innerHTML = html;
      v.labelHtml = html;
    }
    v.label.style.opacity = u.alive ? '1' : '0.4';
  }
  // Timing cue: a ring that closes on the target at the moment of impact (variant A).
  let ci = 0;
  if (game.variant === 'A') {
    const cue = timingCue(game);
    if (cue && cue.dt < 0.9) {
      for (const id of cue.targets) {
        const u = game.units.find((x) => x.id === id);
        const v = views.get(id);
        if (!u || !v) continue;
        const s = toScreen(unitPos(u, v.height * 0.5));
        const el = domPool(cueEls, ci++, 'cue');
        const size = 46 + Math.max(0, cue.dt) * 220;
        const inWin = cue.dt <= WIN_EARLY && cue.dt >= -WIN_LATE;
        el.style.width = el.style.height = `${size}px`;
        el.style.left = `${s.x}px`;
        el.style.top = `${s.y}px`;
        el.style.color = inWin ? '#ffffff' : PLAYER_COLOR[cue.pressers.length > 1 ? (Math.floor(game.time * 6) % 2) : cue.pressers[0]];
        el.style.borderWidth = inWin ? '5px' : '3px';
      }
    }
  }
  for (let i = ci; i < cueEls.length; i++) cueEls[i].style.display = 'none';
  // Arrows over units: open menus (A, C) and the current target of each player (C).
  let ai = 0;
  const rt = performance.now() / 1000; // real time, so arrows bob at full speed in slow motion
  const arrow = (id: string | null | undefined, text: string, p: PlayerIndex, up = 1.1) => {
    const u = game.units.find((x) => x.id === id);
    const v = u && views.get(u.id);
    if (!u || !v) return;
    const s = toScreen(unitPos(u, v.height + up));
    const el = domPool(arrowEls, ai++, 'arrow');
    el.textContent = text;
    el.style.color = PLAYER_COLOR[p];
    el.style.left = `${s.x}px`;
    el.style.top = `${s.y + Math.sin(rt * 9 + p) * 4}px`;
  };
  if (game.variant === 'A') {
    const g = game;
    for (const p of [0, 1] as PlayerIndex[]) {
      if (g.switches[p] !== null) arrow(g.switches[p], `P${p + 1} switch? ▼`, p);
      else if (g.wheels[p]) arrow(g.wheels[p]!.hero, `P${p + 1} order ▼`, p);
      const m = g.menus[p];
      if (!m) continue;
      arrow(m.hero, '▼', p, 1.5);
      if (m.stage === 'target') arrow(g.units.filter((u) => u.side === 'dino' && u.alive)[m.target]?.id, `P${p + 1} ▼`, p, 1);
    }
  } else if (game.variant === 'D') {
    const g = game;
    for (const id of g.active) {
      const u = g.units.find((x) => x.id === id);
      if (!u?.alive || g.x[id].ended || g.phase !== 'fight' || g.qte) continue;
      arrow(id, u.side === 'dino' ? 'Dino turn ▼' : u.owner === null ? 'AI ▼' : `P${u.owner + 1} turn ▼`, u.owner ?? 0, 1.2);
    }
  } else if (game.variant === 'C') {
    const g = game;
    for (const p of [0, 1] as PlayerIndex[]) {
      const h = controlledBy(g, p);
      if (h && g.phase === 'fight') arrow(g.hx[h.id].target, `P${p + 1} ▼`, p, 1 + p * 0.5);
      const m = g.menus[p];
      if (m && m.stage !== 'main') arrow(m.hero, `P${p + 1} ${m.stage === 'switch' ? 'switch?' : m.stage} ▼`, p, 1.5);
    }
  }
  for (let i = ai; i < arrowEls.length; i++) arrowEls[i].style.display = 'none';
  // Floating numbers.
  for (let i = nums.length - 1; i >= 0; i--) {
    const n = nums[i];
    n.age += dt;
    if (n.age >= n.life) {
      n.el.remove();
      nums.splice(i, 1);
      continue;
    }
    const s = toScreen(n.pos.clone().add(new THREE.Vector3(0, n.age * 1.2, 0)));
    n.el.style.left = `${s.x}px`;
    n.el.style.top = `${s.y}px`;
    n.el.style.opacity = String(Math.min(1, (n.life - n.age) * 3));
  }
}

// ---------- Variant D: Baldur's Gate 3 turns plus quick-time actions. PROTOTYPE - throwaway. ----------

let qteK = 0; // 0..1: how far the camera is in the QTE close-up (real time)
const qteZoom = () => (game.variant === 'D' && game.qte?.kind === 'dodge' ? 0.3 : 0.55);

function handleFx(f: DFx, s: Bg3State) {
  const find = (id: string) => s.units.find((u) => u.id === id);
  if (f.t === 'roll') {
    const u = find(f.at);
    const v = views.get(f.at);
    floatText(unitPos(u, (v?.height ?? 1.5) + 0.7), `d20 ${f.text}`, f.crit ? '#ffd040' : f.hit ? '#ffffff' : '#9aa0aa', f.crit ? 20 : 15);
  } else if (f.t === 'qte') {
    const p = unitPos(find(f.at), 1.4);
    floatText(p.clone().setY(2.8), f.text, f.ok ? '#ffe060' : '#ff8a7a', f.big ? 28 : 18);
    if (f.big) {
      burst(p, 30, new THREE.Color(6, 4.5, 1), 6, 4);
      shake = Math.max(shake, 0.25);
      flashAmt = Math.max(flashAmt, 0.3);
      if (params.hitStop) hitStop = Math.max(hitStop, 0.12);
    }
  } else {
    for (const u of s.units) if (u.alive) floatText(unitPos(u, (views.get(u.id)?.height ?? 1.5) + 0.4), `init ${s.x[u.id].init}`, '#ffd890', 15);
  }
}

// Camera: frame the arena like A, lean toward the unit that acts. QTE: close-up on the Hero and the Dino.
function cameraWantD(s: Bg3State, base: THREE.Vector3): THREE.Vector3 {
  const q = s.qte;
  if (q) {
    const h = s.units.find((u) => u.id === q.hero);
    const d = s.units.find((u) => u.id === q.dino);
    if (h && d) return new THREE.Vector3((h.x + d.x) / 2, 1, (h.z + d.z) / 2);
  }
  const a = s.units.find((u) => u.id === s.active[0] && u.alive);
  return a ? base.clone().lerp(new THREE.Vector3(a.x, 1, a.z), 0.3) : base;
}

// Floor: movement area, path preview, ground cursor, threat rings.
function floorMesh(geo: THREE.BufferGeometry, color: THREE.Color, opacity: number) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicNodeMaterial({ color, transparent: true, opacity, depthWrite: false }));
  m.visible = false;
  scene.add(m);
  return m;
}
const PCOL = PLAYER_COLOR.map((c) => new THREE.Color(c));
const flatCircle = (r: number, seg = 64) => new THREE.CircleGeometry(r, seg).rotateX(-Math.PI / 2);
const flatRingGeo = (a: number, b: number, seg = 64) => new THREE.RingGeometry(a, b, seg).rotateX(-Math.PI / 2);
const moveDisc = [0, 1].map((p) => floorMesh(flatCircle(1), PCOL[p], 0.1));
const moveEdge = [0, 1].map((p) => floorMesh(flatRingGeo(0.975, 1), PCOL[p].clone().multiplyScalar(1.6), 0.75));
const cursorMesh = [0, 1].map((p) => floorMesh(flatRingGeo(0.2, 0.28, 24), PCOL[p].clone().multiplyScalar(2.2), 0.95));
const dotGeo = flatCircle(0.055, 8);
const dotOk = pool(240, () => new THREE.Mesh(dotGeo, new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(1.6, 2.6, 1.4) })));
const dotBad = pool(240, () => new THREE.Mesh(dotGeo, new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(2.6, 0.5, 0.3) })));
const threatPool = pool(6, () => new THREE.Mesh(flatRingGeo(0.94, 1), new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(2.4, 0.3, 0.1), transparent: true, opacity: 0.8, depthWrite: false })));

function syncFloorD(s: Bg3State) {
  dotOk.begin();
  dotBad.begin();
  threatPool.begin();
  for (const p of [0, 1] as PlayerIndex[]) {
    const pv = previewFor(s, p);
    const show = !!pv && !s.qte;
    moveDisc[p].visible = moveEdge[p].visible = cursorMesh[p].visible = show;
    if (!pv || !show) continue;
    const h = pv.hero;
    const e = s.x[h.id];
    const r = Math.max(0.01, e.move);
    moveDisc[p].position.set(h.x, 0.02 + p * 0.002, h.z);
    moveDisc[p].scale.setScalar(r);
    moveEdge[p].position.set(h.x, 0.025 + p * 0.002, h.z);
    moveEdge[p].scale.setScalar(r);
    moveEdge[p].visible = e.move > 0.05;
    const ui = s.ui[p];
    cursorMesh[p].position.set(ui.cx, 0.035, ui.cz);
    cursorMesh[p].scale.setScalar(pv.target ? radiusOf(pv.target) * 3 + 0.5 : 1);
    if (pv.target) cursorMesh[p].position.set(pv.target.x, 0.035, pv.target.z);
    if (pv.path) {
      const pts = pv.path.pts;
      let walked = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const l = Math.hypot(b.x - a.x, b.z - a.z);
        for (let d = 0.12; d < l; d += 0.2) {
          const m = walked + d <= e.move + 1e-3 ? dotOk.get() : dotBad.get();
          m.position.set(a.x + ((b.x - a.x) * d) / l, 0.04, a.z + ((b.z - a.z) * d) / l);
        }
        walked += l;
      }
    }
    for (const t of pv.threats) {
      const m = threatPool.get();
      m.position.set(t.x, 0.045, t.z);
      m.scale.setScalar(radiusOf(t) + radiusOf(h) + 0.75);
    }
  }
  dotOk.end();
  dotBad.end();
  threatPool.end();
}

// Portraits for the initiative bar: the top of the first sprite frame, as a data URL.
const portraitCache = new Map<string, string>();
function portrait(u: Unit): string {
  const key = String(u.def);
  const hit = portraitCache.get(key);
  if (hit) return hit;
  const sheet = u.side === 'hero' ? heroSheets[u.def as HeroId] : dinoSheets[u.def as DinoKind];
  const img = sheet.color.image as unknown as { data: Uint8Array; width: number; height: number };
  const rows = Math.round(sheet.h * (u.side === 'hero' ? 0.5 : 1));
  const cv = document.createElement('canvas');
  cv.width = sheet.w;
  cv.height = rows;
  const ctx = cv.getContext('2d')!;
  const id = ctx.createImageData(sheet.w, rows);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < sheet.w; x++) {
      const src = ((img.height - 1 - y) * img.width + x) * 4;
      id.data.set(img.data.subarray(src, src + 4), (y * sheet.w + x) * 4);
    }
  ctx.putImageData(id, 0, 0);
  const out = cv.toDataURL();
  portraitCache.set(key, out);
  return out;
}

const initEl = document.getElementById('initbar')!;
const qteEl = document.getElementById('qte')!;
const dimEl = document.getElementById('qtedim')!;
const dbarEls = [document.getElementById('dbar0')!, document.getElementById('dbar1')!];
const dtipEls = [document.getElementById('dtip0')!, document.getElementById('dtip1')!];
const dHtml = ['', '', '', ''];
const setHtml = (el: HTMLElement, i: number, html: string) => {
  if (dHtml[i] === html) return;
  dHtml[i] = html;
  el.innerHTML = html;
};

function updateInitBar(s: Bg3State) {
  if (!s.order.length) {
    setHtml(initEl, 0, `<div class="round">Roll initiative…</div>`);
    return;
  }
  const parts: string[] = [`<div class="round">Round ${s.round}</div>`];
  for (let i = 0; i < s.order.length; ) {
    const block = blockAt(s, i).filter((id) => s.order.indexOf(id) >= i);
    const len = Math.max(1, block.length);
    const cells = s.order.slice(i, i + len).map((id) => {
      const u = s.units.find((x) => x.id === id)!;
      const e = s.x[id];
      const on = s.active.includes(id) && u.alive;
      const col = u.side === 'dino' ? '#ff6a4a' : u.owner !== null ? PLAYER_COLOR[u.owner] : '#c8c8c8';
      const tag = u.side === 'dino' ? '' : u.owner === null ? 'AI' : `P${u.owner + 1}`;
      return `<div class="pt ${on ? 'on' : ''} ${u.alive ? '' : 'dead'} ${on && e.ended ? 'done' : ''}" style="border-color:${col}"><img src="${portrait(u)}"><div class="bar"><i style="width:${Math.round((100 * u.hp) / u.maxHp)}%"></i></div><span class="ini">${e.init}</span><span class="who" style="color:${col}">${tag}</span></div>`;
    });
    parts.push(len > 1 ? `<div class="grp" title="shared turn">${cells.join('')}</div>` : cells[0]);
    i += len;
  }
  setHtml(initEl, 0, parts.join(''));
}

const DKEYS = [
  { prev: 'Q', next: 'E', ok: 'Space', tgt: 'L-Shift', daring: 'F', end: 'Tab', cur: 'WASD' },
  { prev: 'R-Shift', next: '/', ok: 'Enter', tgt: '.', daring: ';', end: "'", cur: 'arrows' },
];
const DPAD = { prev: 'B', next: 'X', ok: 'A', tgt: 'LB/RB', daring: 'RT', end: 'Y', cur: 'stick' };
const pct = (p: number) => `${Math.round(p * 100)}%`;

function barHtml(s: Bg3State, p: PlayerIndex): string {
  const pad = p === 1 && input.players[1].device.startsWith('pad');
  const k = pad ? DPAD : DKEYS[p];
  const h = activeHeroOf(s, p);
  if (!h) {
    const now = s.active.map((id) => s.units.find((u) => u.id === id)!).filter((u) => u?.alive);
    const mine = s.units.some((u) => u.side === 'hero' && u.owner === p && u.alive);
    return `<div class="dh">P${p + 1} · ${mine ? 'waiting' : 'no Hero'} · now: ${now.map((u) => u.name).join(' + ') || '-'}</div>`;
  }
  const e = s.x[h.id];
  const ui = s.ui[p];
  const pv = previewFor(s, p);
  const lines: string[] = [];
  lines.push(`<div class="dh">P${p + 1} · <b>${h.name}</b> · HP ${h.hp}/${h.maxHp} · AC ${e.ac} · your turn</div>`);
  const dot = (on: boolean) => (on ? '<b class="on">●</b>' : '<b class="off">○</b>');
  lines.push(
    `<div>Move <b>${meters(e.move)}</b> · Action ${dot(e.action)} · Bonus ${dot(e.bonus)} · Reaction ${dot(e.reaction)} · Snacks ${s.snacks}</div>`,
  );
  const btns = ACT_BAR.map((key) => {
    const act = actOf(h, key);
    const cd = cooldownOf(s, h, key);
    const used = (act.cost === 'action' && !e.action) || (act.cost === 'bonus' && !e.bonus);
    let sub = act.cost === 'bonus' ? 'bonus' : act.cost === 'action' ? 'action' : '';
    if (act.dice && act.kind !== 'snack') sub = `${act.dice[0]}d${act.dice[1]}+${act.dice[2]}`;
    if (key === 'daring') sub = cd ? `in ${cd}` : 'READY';
    else if (cd) sub = `cd ${cd}`;
    if (key === 'snack') sub = `x${s.snacks}`;
    if (key === 'move') sub = meters(e.move);
    const cls = ['ab', ui.sel === key ? 'sel' : '', used || cd ? 'used' : '', key === 'daring' && !cd && e.action ? 'dare' : ''].join(' ');
    return `<span class="${cls}" data-key="${key}">${act.name}<small>${sub}</small></span>`;
  });
  lines.push(`<div class="abs">${btns.join('')}</div>`);
  if (pv) {
    let info = `<b>${pv.act.name}</b>: ${pv.act.text}`;
    if (pv.target) info += ` · target <b>${pv.target.name}</b> (AC ${s.x[pv.target.id].ac})`;
    if (pv.hit) info += ` · hit <b>${pct(pv.hit.p)}</b> (d20 ≥ ${pv.hit.need}: +${pv.hit.bonus}${pv.hit.mods.length ? `, ${pv.hit.mods.join(', ')}` : ''})`;
    if (pv.shove) info += ` · shove <b>${pct(pv.shove.p)}</b> (d20+${pv.shove.bonus} vs ${pv.shove.dc})`;
    if (pv.act.kind === 'daring' && pv.target) info += ' · <b>QTE</b>: press ok on each prompt';
    if (pv.path) info += ` · walk ${meters(pv.path.cost)}`;
    if (pv.why) info += ` · <span class="bad">${pv.why}</span>`;
    if (pv.threats.length) info += ` · <span class="bad">opportunity attack: ${pv.threats.map((t) => t.name).join(', ')}</span>`;
    lines.push(`<div class="info">${info}</div>`);
  }
  if (ui.msgT > 0) lines.push(`<div class="bad">${ui.msg}</div>`);
  const mouse = p === 0 ? ' · mouse: click floor/Dino, right-click Move, click buttons' : '';
  lines.push(`<div class="hint">[${k.cur}] cursor [${k.prev}/${k.next}] action [${k.tgt}] next Dino [${k.daring}] Daring Move [${k.ok}] ok [${k.end}] end turn${mouse}</div>`);
  return lines.join('');
}

function tipText(s: Bg3State, p: PlayerIndex): { text: string; ok: boolean } | null {
  const pv = previewFor(s, p);
  if (!pv || s.qte || busyD(s, pv.hero.id)) return null;
  if (pv.act.kind === 'move') return pv.path ? { text: `${meters(pv.path.cost)} / ${meters(s.x[pv.hero.id].move)}`, ok: pv.pathOk } : null;
  if (!pv.target) return pv.act.target === 'dino' ? { text: 'pick a Dino', ok: false } : null;
  const chance = pv.hit ? pct(pv.hit.p) : pv.shove ? pct(pv.shove.p) : 'QTE';
  return { text: `${pv.act.name} ${chance}${pv.path ? ` · ${meters(pv.path.cost)}` : ''}`, ok: pv.pathOk };
}
const busyD = (s: Bg3State, id: string) => (s.q[id]?.length ?? 0) > 0;

function updateQteDom(s: Bg3State) {
  const q = s.qte;
  dimEl.style.opacity = String(qteK * 0.85);
  if (!q) {
    qteEl.style.display = 'none';
    return;
  }
  const h = s.units.find((u) => u.id === q.hero);
  const d = s.units.find((u) => u.id === q.dino);
  const mid = h && d ? new THREE.Vector3((h.x + d.x) / 2, 1.2, (h.z + d.z) / 2) : new THREE.Vector3();
  const sp = toScreen(mid);
  dimEl.style.background = `radial-gradient(circle at ${sp.x}px ${sp.y}px, rgba(0,0,0,0) 90px, rgba(0,0,0,0.85) ${Math.round(Math.min(innerWidth, innerHeight) * 0.45)}px)`;
  const v = qteView(q);
  const pad = q.owner === 1 && input.players[1].device.startsWith('pad');
  const key = q.owner === null ? 'AI' : q.owner === 0 ? 'SPACE / click' : pad ? 'A' : 'ENTER';
  const col = q.owner === null ? '#c8c8c8' : PLAYER_COLOR[q.owner];
  let body = '';
  if (v.kind === 'ring') {
    const size = 56 + Math.max(0, v.ring) * 170;
    body = `<div class="qstage"><div class="qtarget"></div><div class="qring" style="width:${size}px;height:${size}px;border-color:${v.inWindow ? '#ffffff' : col}"></div><div class="qkey">${key}</div></div>`;
  } else if (v.kind === 'marker') {
    body = `<div class="qbar"><div class="qzone" style="left:${(0.5 - v.zone) * 100}%;width:${v.zone * 200}%"></div><div class="qeye">◉</div><div class="qmark" style="left:${v.marker * 100}%;background:${v.inWindow ? '#fff' : col}"></div></div><div class="qtime"><i style="width:${v.timeLeft * 100}%"></i></div><div class="qkey">${key}</div>`;
  } else if (v.kind === 'mash') {
    body = `<div class="qkey big">${key} x${QTE_TUNE.mashNeed}</div><div class="qfill"><i style="width:${v.mash * 100}%"></i></div><div class="qtime"><i style="width:${v.timeLeft * 100}%"></i></div>`;
  } else if (v.text) body = `<div class="qres ${v.ok ? 'ok' : 'bad'}">${v.text}</div>`;
  qteEl.style.display = 'block';
  qteEl.style.left = `${sp.x}px`;
  qteEl.style.top = `${Math.max(120, sp.y - 40)}px`;
  qteEl.style.color = col;
  qteEl.innerHTML = `<div class="qt">${v.title} <small>${v.step}${q.owner === null ? ' · AI' : ` · P${q.owner + 1}`}</small></div><div class="ql">${v.kind ? v.label : ''}</div>${body}`;
}

function updateHudD() {
  const on = game.variant === 'D';
  initEl.style.display = on ? 'flex' : 'none';
  for (const el of dbarEls) el.style.display = on ? el.style.display : 'none';
  for (const el of dtipEls) el.style.display = 'none';
  if (!on) {
    qteEl.style.display = 'none';
    dimEl.style.opacity = '0';
    return;
  }
  const s = game as Bg3State;
  updateInitBar(s);
  updateQteDom(s);
  for (const p of [0, 1] as PlayerIndex[]) {
    const el = dbarEls[p];
    const show = (p === 0 || input.players[1].joined) && s.phase === 'fight' && !s.qte;
    el.style.display = show ? 'block' : 'none';
    if (show) setHtml(el, 1 + p, barHtml(s, p));
    const tip = show ? tipText(s, p) : null;
    if (tip) {
      const ui = s.ui[p];
      const pv = previewFor(s, p)!;
      const at = pv.target ? new THREE.Vector3(pv.target.x, 0, pv.target.z) : new THREE.Vector3(ui.cx, 0, ui.cz);
      const sp = toScreen(at);
      const t = dtipEls[p];
      t.style.display = 'block';
      t.style.left = `${sp.x}px`;
      t.style.top = `${sp.y + 16}px`;
      t.style.color = tip.ok ? PLAYER_COLOR[p] : '#ff7a6a';
      t.textContent = tip.text;
    }
  }
}

// Mouse (P1): the ground cursor follows the mouse on the floor. Left click: ok. Right click: back to Move.
const raycaster = new THREE.Raycaster();
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function floorAt(e: MouseEvent): THREE.Vector3 | null {
  const ndc = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = new THREE.Vector3();
  return raycaster.ray.intersectPlane(floorPlane, hit);
}
renderer.domElement.addEventListener('pointermove', (e) => {
  if (game?.variant !== 'D') return;
  const p = floorAt(e);
  if (p) uiPointer(game, 0, p.x, p.z);
});
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (game?.variant !== 'D') return;
  if (game.qte) {
    if (e.button === 0 && game.qte.owner === 0) mouseQtePress = true;
    return;
  }
  const p = floorAt(e);
  if (p) uiPointer(game, 0, p.x, p.z);
  if (e.button === 0) uiConfirm(game, 0);
  else if (e.button === 2) uiCancel(game, 0);
});
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
dbarEls[0].addEventListener('pointerdown', (e) => {
  const key = (e.target as HTMLElement).closest('[data-key]')?.getAttribute('data-key');
  if (key && game.variant === 'D') uiSelect(game, 0, key as (typeof ACT_BAR)[number]);
  e.preventDefault();
});

// ---------- Scene sync ----------

const camTarget = new THREE.Vector3(0, 1, 0.3);

function syncScene(dt: number, t: number) {
  // Variant D: world time slows during a QTE (look only; the rules wait for the QTE).
  const qteOn = game.variant === 'D' && !!game.qte;
  qteK += ((qteOn ? 1 : 0) - qteK) * (1 - Math.exp(-dt * (qteOn ? 9 : 5)));
  const wdt = qteOn ? dt * QTE_TUNE.slow : dt;
  const ids = new Set(game.units.map((u) => u.id));
  for (const v of [...views.values()]) if (!ids.has(v.id)) removeView(v);
  const s = params.pixelScale;
  for (const u of game.units) {
    const v = views.get(u.id) ?? createView(u);
    let px = u.x + u.ox;
    let pz = u.z + u.oz;
    let py = 0;
    const moving = Math.hypot(u.x - v.lastX, u.z - v.lastZ) > 0.2 * dt;
    v.lastX = u.x;
    v.lastZ = u.z;
    v.anim += wdt;
    if (game.variant === 'D') {
      py = game.lift[u.id] ?? 0;
      // Dino Ride: after the first good press the Hero sits on the Dino's back until a miss.
      const q = game.qte;
      if (q && q.kind === 'ride' && q.hero === u.id && q.results.length > 0 && !q.results.includes(false)) {
        const d = game.units.find((x) => x.id === q.dino);
        const dv = d && views.get(d.id);
        if (d && dv) {
          px = d.x - 0.15;
          pz = d.z + 0.05;
          py = dv.height * 0.45 + Math.abs(Math.sin(v.anim * 9)) * 0.15;
        }
      }
    }
    if (u.side === 'hero') {
      const seq = moving ? HERO_WALK : HERO_IDLE;
      v.frame.value = seq[Math.floor(v.anim * (moving ? 8 : 2)) % seq.length];
    } else v.frame.value = Math.floor(v.anim * 2) % 2;
    const jitter = u.side === 'dino' && u.status.endsWith('!') ? Math.sin(t * 60) * 0.04 : 0;
    v.b.mesh.position.set(Math.round(px / s) * s + jitter, py, Math.round(pz / s) * s);
    v.b.mesh.scale.set(v.b.sheet.w * s * u.facing * v.artFacing * v.scale, v.b.sheet.h * s * v.scale, 1);
    v.b.mesh.rotation.z = u.alive ? 0 : (Math.PI / 2) * 0.95 * -u.facing * v.artFacing;
    // Emissive: hit flash, Break glow (purple pulse), windup glow (red), charge glow (gold).
    v.hit = Math.max(0, v.hit - dt * 5);
    let glow = v.hit * 0.9;
    if (u.side === 'dino' && u.broken) {
      glow = Math.max(glow, 0.35 + 0.25 * Math.sin(t * 8));
      if (v.hit <= 0) v.tint.value.set(0.7, 0.3, 1);
    } else if (u.side === 'dino' && u.status.endsWith('!')) {
      glow = Math.max(glow, 0.3 + 0.3 * Math.sin(t * 20));
      if (v.hit <= 0) v.tint.value.set(1, 0.15, 0.05);
    } else if (u.side === 'hero' && game.variant === 'C' && rushInfo(game, u.id).on) {
      // Rush aura: HDR gold emissive so bloom catches it, plus rising sparks. PROTOTYPE - throwaway.
      glow = Math.max(glow, 0.55 + 0.25 * Math.sin(t * 14));
      if (v.hit <= 0) v.tint.value.set(1.7, 1.1, 0.25);
      if (Math.random() < dt * 22)
        burst(new THREE.Vector3(px + (Math.random() - 0.5) * 0.7, 0.2 + Math.random() * v.height * 0.7, pz), 1, new THREE.Color(5, 3.2, 0.6), 0.6, 3);
    } else if (u.status.startsWith('charging') || u.status.includes('…')) {
      glow = Math.max(glow, 0.3 + 0.2 * Math.sin(t * 16));
      if (v.hit <= 0) v.tint.value.set(1.4, 0.9, 0.2);
    } else if (v.hit <= 0) v.tint.value.set(1, 1, 1);
    v.flash.value = glow;
    v.proxy.position.copy(v.b.mesh.position);
    v.proxy.scale.copy(v.b.mesh.scale);
    v.proxy.rotation.set(0, Math.atan2(moon.position.x, moon.position.z), v.b.mesh.rotation.z);
    v.proxy.visible = u.alive && params.shadowProxy;
    v.b.mesh.castShadow = !params.shadowProxy;
    v.ring.position.set(px, 0.03, pz);
    v.ownerRing.position.set(px, 0.03, pz);
    v.ring.visible = u.alive;
    v.ownerRing.visible = u.alive && u.side === 'hero' && u.owner !== null;
    if (u.owner !== null) v.ownerMat.color.set(PLAYER_COLOR[u.owner]).multiplyScalar(1.5);
    const active =
      (game.variant === 'A' && (game.waiting.includes(u.id) || game.action?.actor === u.id)) ||
      (game.variant === 'D' && game.phase === 'fight' && game.active.includes(u.id) && !game.x[u.id].ended);
    const k = active ? 1 + 0.12 * Math.sin(t * 8) : 1;
    v.ring.scale.setScalar(k);
    v.ownerRing.scale.setScalar(k);
  }

  // Shots and projectiles.
  shotPool.begin();
  if (game.variant === 'A' && game.action) {
    const a = game.action;
    const actor = game.units.find((u) => u.id === a.actor);
    for (const sh of a.shots) {
      if (a.t < sh.launch || a.t > sh.at) continue;
      const tgt = game.units.find((u) => u.id === sh.target);
      const k = (a.t - sh.launch) / (sh.at - sh.launch);
      const from = unitPos(actor, 1.1);
      const to = unitPos(tgt, 0.8);
      const m = shotPool.get();
      m.position.lerpVectors(from, to, k);
      if (sh.kind === 'trap' || sh.kind === 'bola') m.position.y += Math.sin(k * Math.PI) * 1.2;
      (m.material as THREE.MeshBasicNodeMaterial).color.copy(SHOT_COLOR[sh.kind]);
    }
  } else if (game.variant === 'D') {
    for (const p of game.shots) {
      const m = shotPool.get();
      m.position.set(p.x, 1, p.z);
      (m.material as THREE.MeshBasicNodeMaterial).color.copy(SHOT_COLOR[p.kind] ?? SHOT_COLOR.arrow);
    }
  } else if (game.variant === 'B' || game.variant === 'C') {
    for (const p of game.projectiles) {
      if (p.delay > 0) continue;
      const m = shotPool.get();
      m.position.set(p.x, 1, p.z);
      (m.material as THREE.MeshBasicNodeMaterial).color.copy(SHOT_COLOR[p.kind]);
    }
  }
  shotPool.end();
  zonePool.begin();
  zoneFillPool.begin();
  trapPool.begin();
  if (game.variant !== 'A') {
    for (const z of game.variant === 'B' ? dangerZones(game) : game.variant === 'C' ? dangerZonesC(game) : game.zones) {
      const a = zonePool.get();
      a.position.set(z.x, 0.04, z.z);
      a.scale.setScalar(z.r);
      const b = zoneFillPool.get();
      b.position.set(z.x, 0.05, z.z);
      b.scale.setScalar(Math.max(0.01, z.r * Math.min(1, z.k)));
    }
    if (game.variant === 'B')
      for (const tr of game.traps) {
        const m = trapPool.get();
        m.position.set(tr.x, 0.12, tr.z);
      }
  }
  zonePool.end();
  zoneFillPool.end();
  trapPool.end();

  // Sparks.
  for (const sp of sparks) {
    if (!sp.mesh.visible) continue;
    sp.life -= wdt;
    if (sp.life <= 0) {
      sp.mesh.visible = false;
      continue;
    }
    sp.v.y -= 9 * wdt;
    sp.mesh.position.addScaledVector(sp.v, wdt);
    if (sp.mesh.position.y < 0.04) {
      sp.mesh.position.y = 0.04;
      sp.v.multiplyScalar(0.5);
    }
    sp.mesh.scale.setScalar(sp.life / sp.max);
  }

  // Torch flicker.
  flame.frame.value = Math.floor(t * 10) % flameSheet.frames;
  const flicker = 0.75 + 0.25 * fbm(t * 6, 0.5, 9, 1e6, 3) * 2 * (0.9 + 0.1 * Math.sin(t * 23));
  torchLight.intensity = params.torch * flicker;
  flameGlow.value = 4 + 2 * flicker;

  // Camera: one shared camera. A frames the arena. B and C follow the player-owned Heroes.
  let want = new THREE.Vector3(0, 1, 0.3);
  if (game.variant === 'B' || game.variant === 'C') {
    // Owned Heroes count three times, so the camera leans toward the players but keeps the fight in view.
    const c = new THREE.Vector3();
    let w = 0;
    for (const u of game.units) {
      if (!u.alive) continue;
      const k = u.side === 'hero' && u.owner !== null ? 3 : 1;
      c.add(new THREE.Vector3(u.x * k, 0, u.z * k));
      w += k;
    }
    c.divideScalar(Math.max(1, w));
    want = new THREE.Vector3(c.x * 0.6, 1, c.z * 0.4);
  }
  if (game.variant === 'D') want = cameraWantD(game, want);
  punch = Math.max(0, punch - dt * 2.2);
  const pk = punch * punch;
  want.lerp(new THREE.Vector3(punchPos.x, 1, punchPos.z), pk * 0.45);
  camTarget.lerp(want, 1 - Math.exp(-dt * (punch > 0 || qteOn ? 10 : 4)));
  const pitch = THREE.MathUtils.degToRad(params.pitch);
  const fov = params.fov * (1 - 0.22 * pk) * (1 - qteZoom() * qteK);
  const dist = params.viewHeight / 2 / Math.tan(THREE.MathUtils.degToRad(params.fov) / 2);
  shake = Math.max(0, shake - dt * 0.9);
  const sh = shake * params.shake;
  camera.position.set(
    camTarget.x + (Math.random() - 0.5) * sh,
    camTarget.y + Math.sin(pitch) * dist + (Math.random() - 0.5) * sh,
    camTarget.z + Math.cos(pitch) * dist,
  );
  camera.lookAt(camTarget);
  camera.fov = fov;
  camera.near = Math.max(0.1, dist * 0.3);
  camera.far = dist + 40;
  camera.updateProjectionMatrix();
  const forward = camera.getWorldDirection(new THREE.Vector3());
  let focusAt = camTarget.clone();
  if (game.variant === 'B' || game.variant === 'C') {
    const p1 = game.units.find((u) => u.owner === 0);
    if (p1) focusAt = new THREE.Vector3(p1.x, 1, p1.z);
  }
  U.focus.value = focusAt.sub(camera.position).dot(forward) + params.focusOffset;
  // QTE: only the action stays sharp; the rest of the arena blurs (and darkens, see #qtedim).
  U.focalLength.value = params.focalLength * (1 - 0.7 * qteK);
  U.bokeh.value = params.bokehScale * (1 + 0.8 * qteK);
  if (game.variant === 'D') syncFloorD(game);

  for (const b of billboards) {
    b.mesh.rotation.y = Math.atan2(camera.position.x - b.mesh.position.x, camera.position.z - b.mesh.position.z);
    b.mesh.rotation.x = b.lean ? -pitch * params.spriteLean : 0;
  }

  flashAmt = Math.max(0, flashAmt - dt * 3);
  flashEl.style.opacity = String(flashAmt);
  if (bannerT < 1e8) {
    bannerT -= dt;
    if (bannerT <= 0) bannerEl.textContent = '';
  }
}

// ---------- Params, GUI, variant switch ----------

function applyResolution() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}

function applyParams() {
  U.focalLength.value = params.focalLength;
  U.bokeh.value = params.bokehScale;
  bloomNode.strength.value = params.bloomStrength;
  bloomNode.threshold.value = params.bloomThreshold;
  bloomNode.radius.value = params.bloomRadius;
  normalScale.value.set(params.normalStrength, params.normalStrength);
  U.exposure.value = params.exposure;
  U.saturation.value = params.saturation;
  U.contrast.value = params.contrast;
  U.tint.value.set(params.tint);
  U.vignette.value = params.vignette;
  U.vignetteColor.value.set(params.vignetteColor);
  moon.intensity = params.moon;
  ambient.intensity = params.ambient;
  for (const b of billboards) {
    if (b === flame.b || [...views.values()].some((v) => v.b === b)) continue;
    b.mesh.scale.set(b.sheet.w * params.pixelScale, b.sheet.h * params.pixelScale, 1);
  }
  flame.b.mesh.scale.set(flameSheet.w / 16, flameSheet.h / 16, 1);
}

const gui = new GUI({ title: 'Tweaks (read off numbers)' });
const onChange = () => applyParams();
{
  const f = gui.addFolder('Combat');
  f.add(params, 'hitStop').name('hit-stop');
  f.add(params, 'shake', 0, 3, 0.1).name('screen shake');
}
{
  // Variant D: party control and QTE tuning. PROTOTYPE - throwaway.
  const f = gui.addFolder("D (BG3): party + QTE");
  f.add(party, 'ai')
    .name('AI plays other Heroes (&ai=1)')
    .onChange(() => {
      if (party.ai) url.searchParams.set('ai', '1');
      else url.searchParams.delete('ai');
      history.replaceState(null, '', url);
      if (variant === 'D') newGame();
    });
  f.add(QTE_TUNE, 'window', 60, 700, 10).name('QTE press window (ms)');
  f.add(QTE_TUNE, 'dodgeWindow', 60, 700, 10).name('Dodge window (ms)');
  f.add(QTE_TUNE, 'ringLead', 300, 2000, 50).name('ring close time (ms)');
  f.add(QTE_TUNE, 'dodgeLead', 200, 1500, 50).name('Dodge ring time (ms)');
  f.add(QTE_TUNE, 'markerPeriod', 400, 3000, 50).name('Eye Shot sweep (ms)');
  f.add(QTE_TUNE, 'mashNeed', 2, 15, 1).name('mash presses');
  f.add(QTE_TUNE, 'mashTime', 500, 4000, 50).name('mash time (ms)');
  f.add(QTE_TUNE, 'slow', 0.05, 1, 0.05).name('QTE slow motion (world)');
  f.add(QTE_TUNE, 'aiRate', 0, 1, 0.05).name('AI QTE success rate');
  f.add(D_TUNE, 'daringCd', 1, 10, 1).name('Daring Move cooldown (turns)');
  f.add(D_TUNE, 'aiThink', 0, 2, 0.05).name('AI think time (s)');
  f.add(D_TUNE, 'dinoDmg', 0.5, 3, 0.05).name('Dino damage x');
}
{
  const f = gui.addFolder('Camera');
  f.add(params, 'pitch', 10, 80, 1).name('pitch °').onChange(onChange);
  f.add(params, 'fov', 5, 60, 1).name('FOV °').onChange(onChange);
  f.add(params, 'viewHeight', 4, 20, 0.5).name('view height (units)').onChange(onChange);
  f.close();
}
{
  const f = gui.addFolder('Depth of field');
  f.add(params, 'focusOffset', -10, 10, 0.1).name('focus offset').onChange(onChange);
  f.add(params, 'focalLength', 0.5, 40, 0.5).name('focal range').onChange(onChange);
  f.add(params, 'bokehScale', 0, 15, 0.1).name('bokeh (strength)').onChange(onChange);
  f.close();
}
{
  const f = gui.addFolder('Bloom');
  f.add(params, 'bloomStrength', 0, 3, 0.05).name('strength').onChange(onChange);
  f.add(params, 'bloomThreshold', 0, 2, 0.01).name('threshold').onChange(onChange);
  f.add(params, 'bloomRadius', 0, 1, 0.05).name('radius').onChange(onChange);
  f.close();
}
{
  const f = gui.addFolder('Sprites');
  f.add(params, 'pixelScale', 1 / 48, 1 / 6, 0.001).name('units per texel').onChange(onChange);
  f.add(params, 'normalStrength', 0, 3, 0.05).name('normal strength').onChange(onChange);
  f.add(params, 'spriteLean', 0, 1, 0.05).name('lean back (× pitch)').onChange(onChange);
  f.add(params, 'shadowProxy').name('shadow proxy faces sun').onChange(onChange);
  f.close();
}
{
  const f = gui.addFolder('Grade + light');
  f.add(params, 'exposure', 0.2, 3, 0.05).onChange(onChange);
  f.add(params, 'saturation', 0, 2, 0.05).onChange(onChange);
  f.add(params, 'contrast', 0.5, 2, 0.02).onChange(onChange);
  f.addColor(params, 'tint').onChange(onChange);
  f.add(params, 'vignette', 0, 1, 0.05).onChange(onChange);
  f.addColor(params, 'vignetteColor').name('vignette color').onChange(onChange);
  f.add(params, 'torch', 0, 80, 1).name('torch intensity').onChange(onChange);
  f.add(params, 'moon', 0, 5, 0.05).name('moon intensity').onChange(onChange);
  f.add(params, 'ambient', 0, 2, 0.05).name('ambient').onChange(onChange);
  f.close();
}
gui.add({ log: () => console.log(JSON.stringify(params, null, 2)) }, 'log').name('log values to console');
gui.close();

function setLabel() {
  labelEl.textContent = `${VARIANT_NAMES[variant]} · ${backendName}`;
  updateHud(0);
}
function setVariant(v: VariantKey) {
  variant = v;
  url.searchParams.set('variant', v);
  history.replaceState(null, '', url);
  newGame();
  setLabel();
}
const cycle = (d: number) => setVariant(VARIANTS[(VARIANTS.indexOf(variant) + d + VARIANTS.length) % VARIANTS.length]);
document.getElementById('prev')!.onclick = (e) => {
  cycle(-1);
  (e.currentTarget as HTMLElement).blur(); // keep Space/Enter for the game, not the button
};
document.getElementById('next')!.onclick = (e) => {
  cycle(1);
  (e.currentTarget as HTMLElement).blur();
};
addEventListener('resize', applyResolution);

// ---------- Loop ----------

const timer = new THREE.Timer();
let fpsFrames = 0;
let fpsTime = 0;

function frame() {
  // No timestamp: the loop time and Timer's performance.now() can differ, which gave a negative first delta.
  timer.update();
  const dt = THREE.MathUtils.clamp(timer.getDelta(), 0, 0.1);
  const t = timer.getElapsed();
  input.poll();
  step(dt);
  syncScene(dt, t);
  updateOverlay(dt);
  updateMenus();
  updatePanel();
  pipeline.render();
  fpsFrames++;
  fpsTime += dt;
  if (fpsTime >= 0.5) {
    updateHud(fpsFrames / fpsTime);
    fpsFrames = 0;
    fpsTime = 0;
  }
}

// Debug hook for automated checks in a browser (read-only use).
(window as unknown as { __combat: () => Game }).__combat = () => game;

async function main() {
  await renderer.init();
  const isWebGPU = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true;
  backendName = isWebGPU ? 'webgpu' : forceWebGL ? 'webgl (forced)' : 'webgl (fallback)';
  applyParams();
  applyResolution();
  setVariant(variant);
  updateHud(0);
  updatePanel();
  renderer.setAnimationLoop(frame);
}

main().catch((err) => {
  const el = document.getElementById('error')!;
  el.style.display = 'grid';
  el.textContent = String(err?.stack ?? err);
  console.error(err);
});
