// PROTOTYPE - throwaway. Shared Hero skeleton test for Linear JK-20.
// Question: can the Heroes share one skeleton, show any weapon, and still look like good pixel art?
// Three motion variants on the same Hero data, in the look chosen in JK-5: ?variant=A|B|C. See sprite.ts.

import * as THREE from 'three/webgpu';
import { pass, uniform, texture, uv, vec2, vec3, vec4, normalMap, screenUV, smoothstep, mix, saturation } from 'three/tsl';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { floorTexture, rockTexture, fbm, type EnvTexture } from './env.ts';
import { BUILDS, heroes, WEAPONS, type BuildKey, type Weapon } from './heroes.ts';
import { animFor, type AnimName } from './anims.ts';
import { HERO_FRAME, SKELETON, type View } from './rig.ts';
import { cachedFrames, draw, lastMs, type VariantKey } from './sprite.ts';
import { pixelTexture } from './tex.ts';

// ---------- State (all of it is in the URL) ----------

const VARIANTS: Record<VariantKey, string> = { A: 'Re-drawn rig, 12 fps', B: 'Smooth puppet', C: 'Key poses only' };
const url = new URL(location.href);
const q = (k: string, d: string) => url.searchParams.get(k) ?? d;
const state = {
  variant: q('variant', 'A') as VariantKey,
  res: +q('res', '96'),
  anim: q('anim', 'idle') as AnimName,
  view: q('view', 'front') as View,
  build: q('build', 'strong') as BuildKey,
  zoom: q('zoom', 'game') as 'game' | 'close',
  lean: +q('lean', '1'),
  borr: q('borr', 'club'),
  ulf: q('ulf', 'bow'),
  tikk: q('tikk', 'hammer'),
  orm: q('orm', 'staff'),
};
if (!(state.variant in VARIANTS)) state.variant = 'A';
if (!(state.build in BUILDS)) state.build = 'strong';
const HEROES = heroes(state.build);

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
const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 16), envMat(floorTexture(384, 256), 1, 1));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const rockTex = rockTexture(64);
const rockMat = envMat(rockTex, 1, 1);
for (const [r, x, z, seed] of [[1.3, 5, -3.5, 1], [0.6, 6.3, -1.8, 2], [0.8, -6.5, -4.3, 3], [1.6, -5.5, 5.2, 5], [1.1, 6.5, 4.8, 6], [1.5, 0.5, -5.4, 8], [1.2, -3, -5.2, 9]]) {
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
const dofNode = dof(sceneColor, scenePass.getViewZNode(), focus, uniform(3), uniform(3)) as unknown as THREE.Node<'vec4'>;
const hdr = dofNode.rgb.add(bloom(sceneColor, 0.25, 0.5, 1.1).rgb);
const graded = saturation(hdr, uniform(0.95)).mul(uniform(new THREE.Color('#ffe8cc')));
const contrasted = graded.sub(0.18).mul(1.0).add(0.18).max(vec3(0));
const vig = smoothstep(0.25, 0.75, screenUV.sub(0.5).length()).mul(0.6);
pipeline.outputNode = vec4(contrasted.mul(mix(vec3(1), uniform(new THREE.Color('#3a1606')), vig)), 1);

// ---------- Hero sprites ----------

const U = 50; // rig units per world unit: a Hero is 2 world units high
const geo = new THREE.PlaneGeometry(HERO_FRAME.w / U, HERO_FRAME.h / U).translate((HERO_FRAME.w / 2 - HERO_FRAME.x0) / U, (HERO_FRAME.h / 2 - HERO_FRAME.y0) / U, 0);
const blank = () => pixelTexture(new Uint8Array(4), 1, 1, true);

const actors = HEROES.map((hero, i) => {
  const color = texture(blank());
  const normal = texture(blank());
  const mat = new THREE.MeshLambertNodeMaterial();
  mat.colorNode = color;
  mat.normalNode = normalMap(normal, uniform(new THREE.Vector2(0.45, 0.45)));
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
  return { hero, color, normal, mesh, proxy, x: (i - 1.5) * 2.9, z: 0.6, dir: 1, view: state.view, clock: i * 0.4, moving: false, shown: '', size: '' };
});
let active = 0;

function show(a: (typeof actors)[number], name: AnimName, sec: number) {
  const weapon = weaponOf(a.hero.id);
  const p = draw(state.variant, a.hero, weapon, a.view, name, sec, state.res);
  if (p.key === a.shown) return;
  a.shown = p.key;
  const size = `${p.w}x${p.h}`;
  if (a.size !== size) {
    a.size = size;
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
const weaponOf = (id: string): Weapon => WEAPONS.find((w) => w.id === (state as any)[id]) ?? WEAPONS[0];

// ---------- UI ----------

const panel = document.getElementById('panel')!;
const rows: [string, string, [string, string][]][] = [
  ['Animation', 'anim', [['idle', 'Idle (1)'], ['walk', 'Walk (2)'], ['attack', 'Attack (3)']]],
  ['View', 'view', [['front', 'Front'], ['back', 'Back (F)']]],
  ['Build (B)', 'build', Object.entries(BUILDS).map(([k, b]) => [k, b.name])],
  ['Hero height', 'res', [['64', '64 px'], ['96', '96 px'], ['128', '128 px']]],
  ['Camera', 'zoom', [['game', 'Game'], ['close', 'Close-up (Z)']]],
  ['Sprite lean', 'lean', [['0.5', 'Half'], ['1', 'Faces camera']]],
  ...HEROES.map((h) => [h.name.split(' ')[0] + "'s weapon", h.id, WEAPONS.map((w) => [w.id, w.name])] as [string, string, [string, string][]]),
];
function set(k: string, v: string) {
  (state as any)[k] = k === 'res' || k === 'lean' ? +v : v;
  if (k === 'view') for (const a of actors) a.view = state.view;
  if (k === 'build') heroes(state.build).forEach((h, i) => (actors[i].hero = h));
  if (k === 'anim') for (const a of actors) a.clock = 0;
  refresh();
}
function refresh() {
  panel.replaceChildren(
    // Only the active Hero's weapon row, or the panel covers the Heroes in a small window.
    ...rows.filter(([, k]) => k === actors[active].hero.id || !HEROES.some((h) => h.id === k)).flatMap(([label, k, opts]) => {
      const l = document.createElement('span');
      l.textContent = label;
      const box = document.createElement('div');
      for (const [v, text] of opts) {
        const b = document.createElement('button');
        b.textContent = text;
        b.className = String((state as any)[k]) === v ? 'on' : '';
        b.onclick = () => (set(k, v), b.blur());
        box.append(b);
      }
      return [l, box];
    }),
  );
  for (const [k, v] of Object.entries(state)) url.searchParams.set(k, String(v));
  try {
    history.replaceState(null, '', url);
  } catch {} // an embedded page may not change its URL
  document.getElementById('label')!.textContent = `${state.variant} (${VARIANTS[state.variant]})`;
}
const cycle = (list: string[], cur: string, d = 1) => list[(list.indexOf(cur) + d + list.length) % list.length];
document.getElementById('prev')!.onclick = () => set('variant', cycle(['A', 'B', 'C'], state.variant, -1));
document.getElementById('next')!.onclick = () => set('variant', cycle(['A', 'B', 'C'], state.variant));
const keys = new Set<string>();
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'KeyQ') set('variant', cycle(['A', 'B', 'C'], state.variant, -1));
  if (e.code === 'KeyE') set('variant', cycle(['A', 'B', 'C'], state.variant));
  if (e.code === 'Digit1') set('anim', 'idle');
  if (e.code === 'Digit2') set('anim', 'walk');
  if (e.code === 'Digit3') set('anim', 'attack');
  if (e.code === 'KeyF') set('view', actors[active].view === 'front' ? 'back' : 'front');
  if (e.code === 'KeyB') set('build', cycle(Object.keys(BUILDS), state.build));
  if (e.code === 'KeyZ') set('zoom', state.zoom === 'game' ? 'close' : 'game');
  if (e.code === 'KeyX') set(actors[active].hero.id, cycle(WEAPONS.map((w) => w.id), weaponOf(actors[active].hero.id).id));
  if (e.code === 'Tab') {
    active = (active + 1) % actors.length;
    refresh();
    e.preventDefault();
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
});

// ---------- Loop ----------

// Sharp sprites: cancel the perspective size change, then move the sprite onto the nearest whole screen pixel.
const view3 = new THREE.Vector3();
function fitToPixels(mesh: THREE.Mesh, dir: number, dist: number, px: number) {
  view3.copy(mesh.position).applyMatrix4(camera.matrixWorldInverse);
  const k = state.lean === 1 ? -view3.z / dist : 1;
  mesh.scale.set(dir * k, k, 1);
  if (state.lean !== 1 || state.variant === 'B') return;
  // The window centre is half a pixel off the grid when a side is odd.
  const el = renderer.domElement;
  const snap = (v: number, size: number) => (Math.round(v / k / px - (size % 2) / 2) + (size % 2) / 2) * px * k;
  view3.x = snap(view3.x, el.width);
  view3.y = snap(view3.y, el.height);
  mesh.position.copy(view3.applyMatrix4(camera.matrixWorld));
}

const timer = new THREE.Timer();
const target = new THREE.Vector3(0, 0.8, 0.4);
let fps = 60;
let backend = '';
function frame() {
  timer.update();
  const dt = THREE.MathUtils.clamp(timer.getDelta(), 0, 0.1);
  if (dt) fps += (1 / dt - fps) * 0.05;
  const on = (...c: string[]) => (c.some((k) => keys.has(k)) ? 1 : 0);
  const dx = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
  const dz = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp');

  actors.forEach((a, i) => {
    const moving = i === active && (dx !== 0 || dz !== 0);
    if (moving !== a.moving) a.clock = 0;
    a.moving = moving;
    if (moving) {
      const l = Math.hypot(dx, dz);
      a.x = THREE.MathUtils.clamp(a.x + (dx / l) * 2.4 * dt, -7, 7);
      a.z = THREE.MathUtils.clamp(a.z + (dz / l) * 2.4 * dt, -4, 5);
      if (dx) a.dir = dx;
      if (dz) a.view = dz < 0 ? 'back' : 'front';
    }
    a.clock += dt;
    const name = moving ? 'walk' : state.anim;
    const an = animFor(name, weaponOf(a.hero.id).hold);
    // Attack preview: play once, stand for a moment, repeat.
    const t = an.loop ? a.clock : a.clock % (an.dur + 0.6);
    if (!an.loop && t >= an.dur) show(a, 'idle', 0);
    else show(a, name, t);
    a.mesh.position.set(a.x, 0.05, a.z);
    a.proxy.scale.x = a.dir;
    a.mesh.rotation.y = 0;
    a.mesh.rotation.x = -PITCH * state.lean;
    a.proxy.position.copy(a.mesh.position);
    a.proxy.rotation.y = Math.atan2(sun.position.x, sun.position.z);
  });

  // The camera height follows the window, so one 96 px sprite pixel is a whole number of screen pixels: 2 at 1080p.
  const H = renderer.domElement.height;
  const viewH = H / 48 / Math.max(2, Math.round(H / 48 / (state.zoom === 'game' ? 11 : 4.4)));
  const dist = viewH / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
  const hero = actors[active];
  target.lerp(new THREE.Vector3(state.zoom === 'game' ? hero.x * 0.3 : hero.x, 0.8, state.zoom === 'game' ? 0.4 : hero.z - 0.9), 1 - Math.exp(-dt * 5));
  camera.position.set(target.x, target.y + Math.sin(PITCH) * dist, target.z + Math.cos(PITCH) * dist);
  camera.lookAt(target);
  camera.near = dist * 0.3;
  camera.far = dist + 40;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  for (const a of actors) fitToPixels(a.mesh, a.dir, dist, viewH / H);
  focus.value = dist - (state.zoom === 'game' ? 0 : 0.5);
  pipeline.render();

  const texel = (H / viewH) * (2 / state.res);
  document.getElementById('hud')!.textContent =
    `PROTOTYPE - throwaway (JK-20)\n${fps.toFixed(0)} fps · ${backend} · last sprite frame ${lastMs.toFixed(0)} ms · ${cachedFrames()} cached\n` +
    `1 sprite pixel = ${texel.toFixed(2)} screen pixels\n` +
    `one skeleton: hip ${SKELETON.hipY}, shoulder ${BUILDS[state.build].shoulder},${SKELETON.shoulder[1]}, arm ${SKELETON.upper}+${SKELETON.fore}, leg ${SKELETON.thigh}+${SKELETON.shin}\n\n` +
    `Q / E   variant\nWASD    move ${hero.hero.name.split(' ')[0]}\nTab     next Hero\nX       next weapon\n1 2 3   idle, walk, attack\nF       front / back\nZ       close-up\nB       build`;
}

async function main() {
  await renderer.init();
  backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl';
  refresh();
  renderer.setAnimationLoop(frame);
}
main().catch((err) => {
  const el = document.getElementById('error')!;
  el.style.display = 'grid';
  el.textContent = String(err?.stack ?? err);
  console.error(err);
});
