// PROTOTYPE - throwaway. Combat system and Party control test for Linear JK-6.
// Question: which combat system does the slice use, and how does one player control the Party of four?
// Variants: ?variant=A (turn-based Break and Boost, &atb=1 for ATB gauges) | ?variant=B (real-time brawler).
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
import { Input, CONTROLS_TEXT } from './input';
import { HEROES, HERO_IDS, DAMAGE_TYPES, MAX_BOOST, type Unit, type CombatEvent, type HeroId, type DinoKind, type PlayerIndex } from './combat/core';
import { createTurn, updateTurn, setCoopA, timingCue, WIN_EARLY, WIN_LATE, type TurnState } from './combat/turn';
import { createRt, updateRt, setCoopB, dangerZones, cooldowns, type RtState } from './combat/realtime';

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
  atb: false,
};

type VariantKey = 'A' | 'B';
const VARIANTS: VariantKey[] = ['A', 'B'];
const VARIANT_NAMES: Record<VariantKey, string> = { A: 'Turn-based Break + Boost', B: 'Real-time brawler + swap' };

const url = new URL(location.href);
let variant: VariantKey = url.searchParams.get('variant') === 'B' ? 'B' : 'A';
params.atb = url.searchParams.get('atb') === '1';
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
type Game = TurnState | RtState;
let game: Game;

function newGame() {
  for (const v of [...views.values()]) removeView(v);
  for (const n of nums) n.el.remove();
  nums.length = 0;
  bannerEl.textContent = '';
  const coop = input.players[1].joined;
  game = variant === 'A' ? createTurn(params.atb, coop) : createRt(coop);
}

function step(dt: number) {
  if (input.joinedNow !== null) {
    if (game.variant === 'A') setCoopA(game, true);
    else setCoopB(game, true);
    floatText(new THREE.Vector3(0, 2, 0), 'P2 joined', PLAYER_COLOR[1], 26);
  }
  const ended = game.phase === 'won' || game.phase === 'lost';
  if (input.restartPressed || (ended && input.rPressed)) newGame();
  if (hitStop > 0) {
    hitStop -= dt;
    return;
  }
  if (game.variant === 'A') updateTurn(game, dt, input.players);
  else updateRt(game, dt, input.players);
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
let backendName = '?';

const pips = (n: number, max: number, on = '●', off = '○') => on.repeat(Math.max(0, Math.floor(n))) + off.repeat(Math.max(0, max - Math.floor(n)));
const bar = (k: number, w = 10) => '█'.repeat(Math.round(Math.max(0, Math.min(1, k)) * w)) + '░'.repeat(w - Math.round(Math.max(0, Math.min(1, k)) * w));
const pad = (s: string, n: number) => (s + ' '.repeat(n)).slice(0, n);
const weakText = (u: Unit) => DAMAGE_TYPES.filter((t) => u.weak.includes(t) && u.revealed.includes(t)).join(' ') + (u.weak.some((t) => !u.revealed.includes(t)) ? ' ?' : '');
const ownerTag = (u: Unit) => (u.owner === null ? 'AI' : `P${u.owner + 1}`);

function updatePanel() {
  const lines: string[] = [];
  if (game.variant === 'A') {
    const s = game;
    if (s.atb) {
      lines.push(`ATB (active) · wave ${s.wave + 1}`);
      for (const u of s.units.filter((x) => x.alive))
        lines.push(`${pad(u.name, 8)} ${u.side === 'dino' && u.broken ? 'BROKEN    ' : bar(s.gauges[u.id] ?? 0)} ${u.status}`);
    } else {
      const cur = s.current ? s.units.find((u) => u.id === s.current)?.name : '-';
      const next = s.queue.map((id) => s.units.find((u) => u.id === id)).filter((u) => u?.alive).map((u) => u!.name);
      lines.push(`Round ${s.round} · wave ${s.wave + 1}`);
      lines.push(`Turn: [${cur}]  next: ${next.join(' > ') || '(new round)'}`);
    }
  } else {
    const s = game;
    lines.push(`Real time · wave ${s.wave + 1}`);
    for (const u of s.units.filter((x) => x.side === 'hero' && x.owner !== null)) {
      const cd = cooldowns(s, u);
      const def = HEROES[u.def as HeroId];
      const slot = (i: number, name: string) => `${name} ${cd[i] <= 0 ? 'ready' : bar(1 - cd[i], 5)}`;
      lines.push(`P${u.owner! + 1} ${pad(u.name, 8)} ${slot(1, def.abilities[0].name)} · ${slot(2, def.abilities[1].name)} ${u.status}`);
    }
  }
  lines.push('');
  for (const u of game.units) {
    if (u.side === 'hero')
      lines.push(`${pad(ownerTag(u), 3)} ${pad(u.name, 8)} HP ${pad(`${u.hp}/${u.maxHp}`, 8)} Boost ${pips(u.boost, MAX_BOOST)} ${u.alive ? '' : 'DOWN'}`);
    else
      lines.push(`    ${pad(u.name, 8)} HP ${pad(`${u.hp}/${u.maxHp}`, 8)} Shield ${pips(u.shields, u.maxShields, '◆', '◇')} weak: ${weakText(u)} ${u.broken ? 'BROKEN' : ''}`);
  }
  panelEl.textContent = lines.join('\n');
  logEl.textContent = game.log.slice(-7).join('\n');
}

function updateMenus() {
  for (const p of [0, 1] as PlayerIndex[]) {
    const el = menuEls[p];
    const m = game.variant === 'A' ? game.menus[p] : null;
    if (!m || game.variant !== 'A') {
      el.style.display = 'none';
      continue;
    }
    const h = game.units.find((u) => u.id === m.hero)!;
    const def = HEROES[h.def as HeroId];
    const keys = p === 0 ? { ud: 'W/S', lr: 'A/D', ok: 'Space', back: 'Q', swap: 'L-Shift' } : { ud: 'Up/Down', lr: 'Left/Right', ok: 'Enter', back: 'R-Shift', swap: '.' };
    const lines = [`P${p + 1} · <b>${def.name}</b>  Boost ${pips(h.boost, MAX_BOOST)}`];
    if (m.stage === 'ability') {
      def.abilities.forEach((ab, i) => {
        const what = ab.effect === 'attack' ? `${ab.type}, ${ab.target === 'one' ? '1 Dino' : 'all Dinos'}${ab.stun ? ', delays' : ''}` : ab.effect === 'heal' ? 'heal all' : 'Dinos hit Tank, half dmg';
        lines.push(`${i === m.ability ? '<b>&gt;</b>' : ' '} ${pad(ab.name, 12)} ${what}`);
      });
      const ab = def.abilities[m.ability];
      lines.push(`  spend Boost: <b>${m.boost}</b> ${m.boost ? `(${ab.effect === 'attack' && ab.target === 'one' ? `+${m.boost} hits` : 'more power'})` : ''}`);
      lines.push(`[${keys.ud}] pick [${keys.lr}] boost [${keys.ok}] ok${game.atb ? ` [${keys.swap}] other Hero` : ''}`);
    } else {
      const ts = game.units.filter((u) => u.side === 'dino' && u.alive);
      lines.push(`Target: <b>${ts[m.target]?.name ?? '-'}</b>`);
      lines.push(`[${keys.lr}] target [${keys.ok}] ok [${keys.back}] back`);
    }
    el.innerHTML = lines.join('\n');
    el.style.display = 'block';
  }
}

function updateHud(fps: number) {
  const p2 = input.players[1];
  const lines = [
    `PROTOTYPE - throwaway (JK-6) · ${fps.toFixed(0)} fps · ${backendName}`,
    p2.joined ? `P2 joined (${p2.device})` : 'P2: press Enter or any gamepad button to join',
  ];
  if (variant === 'A') lines.push('Press confirm when the ring closes: bonus hit / block.');
  else lines.push('Hold ability 1/2 to spend Boost (0.3 s per point), release to fire.');
  hudEl.textContent = lines.join('\n');
  keysEl.textContent = [CONTROLS_TEXT.p1, CONTROLS_TEXT.p2, CONTROLS_TEXT.pad, 'Backspace: restart · pill bar: switch variant'].join('\n');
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

function updateOverlay(dt: number) {
  for (const u of game.units) {
    const v = views.get(u.id);
    if (!v) continue;
    const s = toScreen(unitPos(u, v.height + 0.25));
    v.label.style.left = `${s.x}px`;
    v.label.style.top = `${s.y}px`;
    const own = u.side === 'hero' && u.owner !== null ? ` <span class="tag p${u.owner}">P${u.owner + 1}</span>` : '';
    const extra =
      u.side === 'hero'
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
  // Target arrows for open menus.
  let ai = 0;
  if (game.variant === 'A') {
    for (const p of [0, 1] as PlayerIndex[]) {
      const m = game.menus[p];
      if (!m) continue;
      const heroV = views.get(m.hero);
      const hero = game.units.find((u) => u.id === m.hero);
      if (heroV && hero) {
        const s = toScreen(unitPos(hero, heroV.height + 1.1));
        const el = domPool(arrowEls, ai++, 'arrow');
        el.textContent = '▼';
        el.style.color = PLAYER_COLOR[p];
        el.style.left = `${s.x}px`;
        el.style.top = `${s.y + Math.sin(game.time * 8) * 4}px`;
      }
      if (m.stage === 'target') {
        const t = game.units.filter((u) => u.side === 'dino' && u.alive)[m.target];
        const tv = t && views.get(t.id);
        if (t && tv) {
          const s = toScreen(unitPos(t, tv.height + 1));
          const el = domPool(arrowEls, ai++, 'arrow');
          el.textContent = `P${p + 1} ▼`;
          el.style.color = PLAYER_COLOR[p];
          el.style.left = `${s.x}px`;
          el.style.top = `${s.y + Math.sin(game.time * 10) * 5}px`;
        }
      }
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

// ---------- Scene sync ----------

const camTarget = new THREE.Vector3(0, 1, 0.3);

function syncScene(dt: number, t: number) {
  const ids = new Set(game.units.map((u) => u.id));
  for (const v of [...views.values()]) if (!ids.has(v.id)) removeView(v);
  const s = params.pixelScale;
  for (const u of game.units) {
    const v = views.get(u.id) ?? createView(u);
    const px = u.x + u.ox;
    const pz = u.z + u.oz;
    const moving = Math.hypot(u.x - v.lastX, u.z - v.lastZ) > 0.2 * dt;
    v.lastX = u.x;
    v.lastZ = u.z;
    v.anim += dt;
    if (u.side === 'hero') {
      const seq = moving ? HERO_WALK : HERO_IDLE;
      v.frame.value = seq[Math.floor(v.anim * (moving ? 8 : 2)) % seq.length];
    } else v.frame.value = Math.floor(v.anim * 2) % 2;
    const jitter = u.side === 'dino' && u.status.endsWith('!') ? Math.sin(t * 60) * 0.04 : 0;
    v.b.mesh.position.set(Math.round(px / s) * s + jitter, 0, Math.round(pz / s) * s);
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
    } else if (u.status.startsWith('charging')) {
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
    const active = game.variant === 'A' && (game.waiting.includes(u.id) || game.action?.actor === u.id);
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
  } else if (game.variant === 'B') {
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
  if (game.variant === 'B') {
    for (const z of dangerZones(game)) {
      const a = zonePool.get();
      a.position.set(z.x, 0.04, z.z);
      a.scale.setScalar(z.r);
      const b = zoneFillPool.get();
      b.position.set(z.x, 0.05, z.z);
      b.scale.setScalar(Math.max(0.01, z.r * Math.min(1, z.k)));
    }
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
    sp.life -= dt;
    if (sp.life <= 0) {
      sp.mesh.visible = false;
      continue;
    }
    sp.v.y -= 9 * dt;
    sp.mesh.position.addScaledVector(sp.v, dt);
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

  // Camera: one shared camera. A frames the arena. B follows the player-owned Heroes.
  let want = new THREE.Vector3(0, 1, 0.3);
  if (game.variant === 'B') {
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
  punch = Math.max(0, punch - dt * 2.2);
  const pk = punch * punch;
  want.lerp(new THREE.Vector3(punchPos.x, 1, punchPos.z), pk * 0.45);
  camTarget.lerp(want, 1 - Math.exp(-dt * (punch > 0 ? 10 : 4)));
  const pitch = THREE.MathUtils.degToRad(params.pitch);
  const fov = params.fov * (1 - 0.22 * pk);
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
  if (game.variant === 'B') {
    const p1 = game.units.find((u) => u.owner === 0);
    if (p1) focusAt = new THREE.Vector3(p1.x, 1, p1.z);
  }
  U.focus.value = focusAt.sub(camera.position).dot(forward) + params.focusOffset;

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
  f.add(params, 'atb')
    .name('ATB gauges (variant A)')
    .onChange(() => {
      if (params.atb) url.searchParams.set('atb', '1');
      else url.searchParams.delete('atb');
      history.replaceState(null, '', url);
      if (variant === 'A') newGame();
      setLabel();
    });
  f.add(params, 'hitStop').name('hit-stop');
  f.add(params, 'shake', 0, 3, 0.1).name('screen shake');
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
  const extra = variant === 'A' ? (params.atb ? ' (ATB)' : ' (turns)') : '';
  labelEl.textContent = `${variant}: ${VARIANT_NAMES[variant]}${extra} · ${backendName}`;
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
