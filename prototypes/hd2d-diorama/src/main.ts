// PROTOTYPE - throwaway. HD-2D diorama look test for Linear JK-5.
// Question: does WebGPURenderer + TSL give an HD-2D look we like, built only from code?
// Variants: ?variant=A|B|C. Backend: ?backend=webgl forces the WebGL2 backend.

import * as THREE from 'three/webgpu';
import { pass, uniform, texture, uv, vec2, vec3, vec4, normalMap, screenUV, smoothstep, mix, saturation } from 'three/tsl';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import GUI from 'lil-gui';
import {
  buildSheet,
  heroFrames,
  heroPalette,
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

// ---------- Variants ----------

type VariantKey = 'A' | 'B' | 'C';
const VARIANTS: VariantKey[] = ['A', 'B', 'C'];
const VARIANT_NAMES: Record<VariantKey, string> = { A: 'Octopath', B: 'Pixel diorama', C: 'Tactics' };

const params = {
  pitch: 30,
  fov: 25,
  viewHeight: 9,
  focusOffset: 0,
  focalLength: 3,
  bokehScale: 6,
  bloomStrength: 0.9,
  bloomThreshold: 0.55,
  bloomRadius: 0.5,
  pixelScale: 1 / 16,
  normalStrength: 1,
  spriteLean: 0,
  shadowProxy: true,
  exposure: 1,
  saturation: 1.15,
  contrast: 1.08,
  tint: '#ffe8cc',
  vignette: 0.6,
  vignetteColor: '#3a1606',
  pixelHeight: 0,
  torch: 14,
  moon: 2.6,
  ambient: 0.7,
};
type Params = typeof params;

const PRESETS: Record<VariantKey, Partial<Params>> = {
  A: {
    pitch: 30,
    fov: 25,
    viewHeight: 9,
    focusOffset: 0,
    focalLength: 3,
    bokehScale: 6,
    bloomStrength: 0.9,
    bloomThreshold: 0.55,
    bloomRadius: 0.5,
    pixelScale: 1 / 16,
    normalStrength: 1,
    spriteLean: 0,
    exposure: 1,
    saturation: 1.15,
    contrast: 1.08,
    tint: '#ffe8cc',
    vignette: 0.6,
    vignetteColor: '#3a1606',
    pixelHeight: 0,
  },
  B: {
    pitch: 35,
    fov: 30,
    viewHeight: 9,
    focusOffset: 0,
    focalLength: 6,
    bokehScale: 1.5,
    bloomStrength: 0.35,
    bloomThreshold: 0.75,
    bloomRadius: 0.3,
    pixelScale: 1 / 20,
    normalStrength: 1,
    spriteLean: 0.2,
    exposure: 1.05,
    saturation: 1.1,
    contrast: 1.05,
    tint: '#fff0dc',
    vignette: 0.3,
    vignetteColor: '#200c04',
    pixelHeight: 180,
  },
  C: {
    pitch: 55,
    fov: 15,
    viewHeight: 11,
    focusOffset: 0,
    focalLength: 20,
    bokehScale: 0.6,
    bloomStrength: 0.15,
    bloomThreshold: 0.9,
    bloomRadius: 0.2,
    pixelScale: 1 / 16,
    normalStrength: 0.8,
    spriteLean: 0.5,
    exposure: 1.1,
    saturation: 0.9,
    contrast: 1.12,
    tint: '#dce8ff',
    vignette: 0.15,
    vignetteColor: '#061020',
    pixelHeight: 0,
  },
};

const url = new URL(location.href);
let variant: VariantKey = (VARIANTS as string[]).includes(url.searchParams.get('variant') ?? '')
  ? (url.searchParams.get('variant') as VariantKey)
  : 'A';
const forceWebGL = url.searchParams.get('backend') === 'webgl';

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

// ---------- Sprite material (the risky part) ----------
// Lit node material on a plane. Color + generated normal map come from one atlas each.
// The frame index is a uniform; UVs select the frame. alphaTest gives the cutout,
// and the shadow pass reuses colorNode.a with the same alphaTest.

const normalScale = uniform(new THREE.Vector2(1, 1));

function spriteMaterial(sheet: SpriteSheet, frame = uniform(0), emissive?: THREE.Node<'float'>) {
  const fuv = uv().add(vec2(frame, 0)).div(vec2(sheet.frames, 1));
  const col = texture(sheet.color, fuv);
  let mat: THREE.NodeMaterial;
  if (emissive) {
    const m = new THREE.MeshBasicNodeMaterial();
    m.colorNode = vec4(col.rgb.mul(emissive), col.a);
    mat = m;
  } else {
    const m = new THREE.MeshLambertNodeMaterial();
    m.colorNode = col;
    m.normalNode = normalMap(texture(sheet.normal, fuv), normalScale);
    mat = m;
  }
  mat.alphaTest = 0.5;
  mat.side = THREE.DoubleSide;
  mat.shadowSide = THREE.DoubleSide;
  return { mat, frame };
}

const spriteGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);

interface Billboard {
  mesh: THREE.Mesh;
  sheet: SpriteSheet;
  flip: number;
  lean: boolean;
}
const billboards: Billboard[] = [];

function addBillboard(sheet: SpriteSheet, mat: THREE.Material, pos: THREE.Vector3, opts: { lean?: boolean; shadow?: boolean } = {}) {
  const mesh = new THREE.Mesh(spriteGeo, mat);
  mesh.position.copy(pos);
  mesh.rotation.order = 'YXZ';
  mesh.castShadow = opts.shadow ?? true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  const b = { mesh, sheet, flip: 1, lean: opts.lean ?? true };
  billboards.push(b);
  return b;
}

// ---------- Art ----------

const heroSheet = buildSheet(heroFrames, heroPalette, 'hero');
const flameSheet = buildSheet(flameFrames, flamePalette, 'flame');
const fernSheet = buildSheet([fernGrid], propPalette, 'fern');
const skullSheet = buildSheet([skullGrid], propPalette, 'skull');
const boneSheet = buildSheet([boneGrid], propPalette, 'bone');
const tuftSheet = buildSheet([tuftGrid], propPalette, 'tuft');

const FLOOR_W = 16;
const FLOOR_D = 12;
const TEXELS = 16; // environment texels per world unit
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

// Floor
{
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_W, FLOOR_D), envMaterial(floorTex, new THREE.Vector2(1, 1)));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
}

// Rock walls: subdivided planes pushed around by noise, so they read as rough cave rock.
function rockWall(w: number, h: number, seed: number) {
  const geo = new THREE.PlaneGeometry(w, h, w * 3, h * 3);
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const t = (y + h / 2) / h; // 0 bottom, 1 top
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

// Rocks: jittered dodecahedrons, flat normals.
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
rock(1.3, new THREE.Vector3(5, 0.5, -3.5), 1);
rock(0.6, new THREE.Vector3(6.3, 0.2, -1.8), 2);
rock(0.8, new THREE.Vector3(-6.5, 0.3, -4.3), 3);
rock(0.4, new THREE.Vector3(2.5, 0.1, -2.5), 4);
// Foreground rocks: close to the camera, so depth of field blurs them.
rock(1.6, new THREE.Vector3(-4.5, 0.2, 6.2), 5, 0.9);
rock(1.1, new THREE.Vector3(5.5, 0.1, 5.8), 6, 1);

// Props
const prop = (sheet: SpriteSheet, pos: THREE.Vector3) => {
  const b = addBillboard(sheet, spriteMaterial(sheet).mat, pos);
  b.mesh.scale.set(sheet.w * params.pixelScale, sheet.h * params.pixelScale, 1);
  return b;
};
prop(fernSheet, new THREE.Vector3(-6.6, 0, -1.5));
prop(fernSheet, new THREE.Vector3(6.8, 0, 1.5));
prop(skullSheet, new THREE.Vector3(1.8, 0, 1.4));
{
  // A bone lying flat on the floor (not a billboard).
  const bone = new THREE.Mesh(spriteGeo, spriteMaterial(boneSheet).mat);
  bone.scale.set(boneSheet.w / 16, boneSheet.h / 16, 1);
  bone.rotation.set(-Math.PI / 2, 0, 0.5);
  bone.position.set(-1.8, 0.01, 2.2);
  bone.receiveShadow = true;
  scene.add(bone);
}
{
  const rnd = mulberry32(42);
  for (let i = 0; i < 14; i++) prop(tuftSheet, new THREE.Vector3(rnd() * 12 - 4, 0, rnd() * 4 + 1.5));
}

// Hero
const hero = (() => {
  const { mat, frame } = spriteMaterial(heroSheet);
  const b = addBillboard(heroSheet, mat, new THREE.Vector3(0, 0, 0));
  // Shadow proxy: same sprite, invisible to the camera, turned to face the sun so the shadow never goes thin.
  const proxyMat = spriteMaterial(heroSheet, frame).mat;
  proxyMat.colorWrite = false;
  proxyMat.depthWrite = false;
  const proxy = new THREE.Mesh(spriteGeo, proxyMat);
  proxy.castShadow = true;
  scene.add(proxy);
  return { b, frame, proxy, pos: new THREE.Vector3(0, 0, -1.5), anim: 0, moving: false };
})();

// Torch: stick + emissive flame sprite + flickering point light.
const flameGlow = uniform(5);
const torchPos = new THREE.Vector3(-2, 2.4, -FLOOR_D / 2 + 0.45);
{
  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.08, 1, 6),
    new THREE.MeshLambertNodeMaterial({ color: '#4a2e18' }),
  );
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
const vigDist = screenUV.sub(0.5).length();
const vigAmount = smoothstep(0.25, 0.75, vigDist).mul(U.vignette);
const vignetted = contrasted.mul(mix(vec3(1), U.vignetteColor, vigAmount));
pipeline.outputNode = vec4(vignetted, 1);

// ---------- Apply params ----------

function applyResolution() {
  const canvas = renderer.domElement;
  if (params.pixelHeight > 0) {
    const scale = Math.max(1, Math.round(innerHeight / params.pixelHeight));
    renderer.setPixelRatio(1 / scale);
    canvas.style.imageRendering = 'pixelated';
  } else {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    canvas.style.imageRendering = 'auto';
  }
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
  torchBase = params.torch;
  moon.intensity = params.moon;
  ambient.intensity = params.ambient;
  hero.b.mesh.castShadow = !params.shadowProxy;
  hero.proxy.castShadow = params.shadowProxy;
  // The proxy crosses the hero plane, so the hero would shadow itself. Turn off receive while it is on.
  hero.b.mesh.receiveShadow = !params.shadowProxy;
  for (const b of billboards) {
    if (b === flame.b) continue;
    b.mesh.scale.set(b.sheet.w * params.pixelScale, b.sheet.h * params.pixelScale, 1);
  }
  flame.b.mesh.scale.set(flameSheet.w / 16, flameSheet.h / 16, 1);
  camera.fov = params.fov;
  camera.updateProjectionMatrix();
}
let torchBase = params.torch;

// ---------- UI ----------

const gui = new GUI({ title: 'Tweaks (read off numbers)' });
const onChange = () => applyParams();
{
  const f = gui.addFolder('Camera');
  f.add(params, 'pitch', 10, 80, 1).name('pitch °').onChange(onChange);
  f.add(params, 'fov', 5, 60, 1).name('FOV °').onChange(onChange);
  f.add(params, 'viewHeight', 4, 20, 0.5).name('view height (units)').onChange(onChange);
}
{
  const f = gui.addFolder('Depth of field');
  f.add(params, 'focusOffset', -10, 10, 0.1).name('focus offset').onChange(onChange);
  f.add(params, 'focalLength', 0.5, 40, 0.5).name('focal range').onChange(onChange);
  f.add(params, 'bokehScale', 0, 15, 0.1).name('bokeh (strength)').onChange(onChange);
}
{
  const f = gui.addFolder('Bloom');
  f.add(params, 'bloomStrength', 0, 3, 0.05).name('strength').onChange(onChange);
  f.add(params, 'bloomThreshold', 0, 2, 0.01).name('threshold').onChange(onChange);
  f.add(params, 'bloomRadius', 0, 1, 0.05).name('radius').onChange(onChange);
}
{
  const f = gui.addFolder('Sprites');
  f.add(params, 'pixelScale', 1 / 48, 1 / 6, 0.001).name('units per texel').onChange(onChange);
  f.add(params, 'normalStrength', 0, 3, 0.05).name('normal strength').onChange(onChange);
  f.add(params, 'spriteLean', 0, 1, 0.05).name('lean back (× pitch)').onChange(onChange);
  f.add(params, 'shadowProxy').name('shadow proxy faces sun').onChange(onChange);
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
}
{
  const f = gui.addFolder('Pixelation');
  f.add(params, 'pixelHeight', 0, 540, 10).name('target height (0 = off)').onChange(() => applyResolution());
}
gui.add({ log: () => console.log(JSON.stringify(params, null, 2)) }, 'log').name('log values to console');

const labelEl = document.getElementById('label')!;
const hudEl = document.getElementById('hud')!;
let backendName = '?';

function setVariant(v: VariantKey) {
  variant = v;
  Object.assign(params, PRESETS[v]);
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
  applyParams();
  applyResolution();
  url.searchParams.set('variant', v);
  history.replaceState(null, '', url);
  labelEl.textContent = `${v} (${VARIANT_NAMES[v]}) · ${backendName}`;
}
function cycle(d: number) {
  setVariant(VARIANTS[(VARIANTS.indexOf(variant) + d + VARIANTS.length) % VARIANTS.length]);
}
document.getElementById('prev')!.onclick = () => cycle(-1);
document.getElementById('next')!.onclick = () => cycle(1);

const keys = new Set<string>();
addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'INPUT') return;
  if (e.code === 'KeyQ') cycle(-1);
  else if (e.code === 'KeyE') cycle(1);
  keys.add(e.code);
  if (e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
addEventListener('resize', applyResolution);

// ---------- Loop ----------

const timer = new THREE.Timer();
const camTarget = new THREE.Vector3(0, 1, 0);
let fpsFrames = 0;
let fpsTime = 0;
let fps = 0;

function update(dt: number, t: number) {
  // Hero movement on the floor.
  const dir = new THREE.Vector2(
    (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0),
    (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0),
  );
  hero.moving = dir.lengthSq() > 0;
  if (hero.moving) {
    dir.normalize().multiplyScalar(3 * dt);
    hero.pos.x = THREE.MathUtils.clamp(hero.pos.x + dir.x, -FLOOR_W / 2 + 0.8, FLOOR_W / 2 - 0.8);
    hero.pos.z = THREE.MathUtils.clamp(hero.pos.z + dir.y, -FLOOR_D / 2 + 1, FLOOR_D / 2 - 1.5);
    if (dir.x !== 0) hero.b.flip = dir.x < 0 ? -1 : 1;
  }
  // Snap to the texel grid to stop pixel swim.
  const s = params.pixelScale;
  hero.b.mesh.position.set(Math.round(hero.pos.x / s) * s, 0, Math.round(hero.pos.z / s) * s);

  // Animation frames.
  hero.anim += dt;
  const seq = hero.moving ? HERO_WALK : HERO_IDLE;
  const fpsAnim = hero.moving ? 8 : 2;
  hero.frame.value = seq[Math.floor(hero.anim * fpsAnim) % seq.length];
  flame.frame.value = Math.floor(t * 10) % flameSheet.frames;

  // Torch flicker.
  const flicker = 0.75 + 0.25 * fbm(t * 6, 0.5, 9, 1e6, 3) * 2 * (0.9 + 0.1 * Math.sin(t * 23));
  torchLight.intensity = torchBase * flicker;
  flameGlow.value = 4 + 2 * flicker;
  torchLight.position.set(torchPos.x + Math.sin(t * 13) * 0.03, torchPos.y + 0.3 + Math.sin(t * 17) * 0.03, torchPos.z + 0.9);

  // Camera follows the hero at a fixed yaw.
  const pitch = THREE.MathUtils.degToRad(params.pitch);
  const dist = params.viewHeight / 2 / Math.tan(THREE.MathUtils.degToRad(params.fov) / 2);
  camTarget.lerp(new THREE.Vector3(hero.b.mesh.position.x * 0.6, 1, hero.b.mesh.position.z * 0.6), 1 - Math.exp(-dt * 4));
  camera.position.set(camTarget.x, camTarget.y + Math.sin(pitch) * dist, camTarget.z + Math.cos(pitch) * dist);
  camera.lookAt(camTarget);
  camera.near = Math.max(0.1, dist * 0.3);
  camera.far = dist + 40;
  camera.updateProjectionMatrix();

  // Focus on the hero: distance along the camera's view direction.
  const heroCenter = hero.b.mesh.position.clone().add(new THREE.Vector3(0, 1, 0));
  const forward = camera.getWorldDirection(new THREE.Vector3());
  U.focus.value = heroCenter.sub(camera.position).dot(forward) + params.focusOffset;

  // Y-axis billboards (plus optional lean back toward the camera).
  for (const b of billboards) {
    b.mesh.rotation.y = Math.atan2(camera.position.x - b.mesh.position.x, camera.position.z - b.mesh.position.z);
    b.mesh.rotation.x = b.lean ? -pitch * params.spriteLean : 0;
  }
  hero.b.mesh.scale.x = Math.abs(hero.b.mesh.scale.x) * hero.b.flip;

  // Shadow proxy faces the sun.
  hero.proxy.position.copy(hero.b.mesh.position);
  hero.proxy.scale.copy(hero.b.mesh.scale);
  hero.proxy.rotation.y = Math.atan2(moon.position.x, moon.position.z);
}

function frame() {
  // No timestamp: the loop time and Timer's performance.now() can differ, which gave a negative first delta.
  timer.update();
  const dt = THREE.MathUtils.clamp(timer.getDelta(), 0, 0.1);
  const t = timer.getElapsed();
  update(dt, t);
  pipeline.render();

  fpsFrames++;
  fpsTime += dt;
  if (fpsTime >= 0.5) {
    fps = fpsFrames / fpsTime;
    fpsFrames = 0;
    fpsTime = 0;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    hudEl.textContent =
      `PROTOTYPE - throwaway\n` +
      `${fps.toFixed(0)} fps · ${backendName} · buffer ${size.x}x${size.y}\n` +
      `WASD / arrows: move Hero\nQ / E: previous / next variant\n?backend=webgl: force WebGL2`;
  }
}

async function main() {
  await renderer.init();
  const isWebGPU = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true;
  backendName = isWebGPU ? 'webgpu' : forceWebGL ? 'webgl (forced)' : 'webgl (fallback)';
  setVariant(variant);
  renderer.setAnimationLoop(frame);
}

main().catch((err) => {
  const el = document.getElementById('error')!;
  el.style.display = 'grid';
  el.textContent = String(err?.stack ?? err);
  console.error(err);
});
