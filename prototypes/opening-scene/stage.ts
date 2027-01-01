// PROTOTYPE - throwaway (JK-40). Renderer, the look of JK-5, a stand-in for the Wilds and for the Cavebar, and the sprites.
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { mix, normalMap, pass, saturation, screenUV, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { draw, frameOf, hash, SPRITE_RES, UNITS, type Drawn } from '../../src/draw/index.ts';
import { pixelTexture } from '../../src/view/stage/index.ts';
import { floorTexture, rockTexture, type EnvTexture } from './env.ts';
import { startFlat, type FlatSprite } from './flat.ts';
import { pathX, ROOM, SPOT, type Cam } from './script.ts';

const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGPURenderer({ canvas: document.querySelector<HTMLCanvasElement>('#scene')!, antialias: false, forceWebGL: q.get('backend') === 'webgl' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
const MIST = new THREE.Color('#e9b98c');
const DARK = new THREE.Color('#0b0709');
scene.background = MIST.clone();
scene.fog = new THREE.Fog(MIST.clone(), 40, 120);
const sky = new THREE.HemisphereLight('#dfe4f4', '#a08c78', 2.5);
const SUN = new THREE.Vector3(-11, 8, 6); // low, in the morning
const sun = new THREE.DirectionalLight('#ffd2a0', 3.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 90 });
sun.shadow.bias = -0.0008;
scene.add(sky, sun, sun.target);

// ---------- Materials ----------
const rock = rockTexture(96), ground = floorTexture(34 * 12, 90 * 12);
function env(tex: EnvTexture, rx: number, ry: number, color = '#ffffff', light = 1) {
  const m = new THREE.MeshLambertNodeMaterial();
  const at = uv().mul(vec2(rx, ry));
  m.colorNode = texture(tex.color, at).mul(uniform(new THREE.Color(color).multiplyScalar(light)));
  m.normalNode = normalMap(texture(tex.normal, at));
  m.userData = { map: tex.color, tint: new THREE.Color(color).multiplyScalar(light) }; // for the 2D fallback
  return m;
}
/** A few colors as hard pixels */
function spots(colors: string[], w = 32, h = 32, streak = 1) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = new THREE.Color(colors[Math.floor(hash(x, Math.floor(y / streak)) * colors.length)]).convertLinearToSRGB();
    data.set([c.r * 255, c.g * 255, c.b * 255, 255], (y * w + x) * 4);
  }
  return pixelTexture(data, w, h, true);
}
const matte = (map: THREE.Texture) => new THREE.MeshLambertNodeMaterial({ map, flatShading: true });
const wood = matte(spots(['#6a4022', '#7d4d2a', '#5b361c'], 16, 32, 6)), bark = matte(spots(['#4a3020', '#5c3d28', '#3c2618'], 12, 24, 5));
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, into: THREE.Object3D = scene) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  into.add(o);
  return o;
};
/** A lump: a ball with a rough surface */
function lump(r: number, seed: number, rough = 0.35, detail = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + (hash(Math.round(x * 50) + seed * 31, Math.round(y * 50) * 7 + Math.round(z * 50)) - 0.5) * rough;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}

// ---------- The Wilds ----------
{
  const floor = mesh(new THREE.PlaneGeometry(34, 90).rotateX(-Math.PI / 2), env(ground, 1, 1), 0, 0, 30);
  floor.castShadow = false;
  const wide = floorTexture(256, 256, 21);
  for (const t of [wide.color, wide.normal]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const around = mesh(new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), env(wide, 12, 12, '#b9c49a'), 0, -0.06, 0);
  around.castShadow = false;
  // The path: flat, light earth
  const [pts, idx]: number[][] = [[], []];
  for (let i = 0; i <= 130; i++) {
    const z = 4 + i * 0.55, x = pathX(z);
    const [a, b] = [1.1 + hash(i, 1) * 0.5, 1.1 + hash(i, 2) * 0.5];
    pts.push(x - a, 0.03, z, x + b, 0.03, z);
    if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
  }
  const g = new THREE.BufferGeometry().setIndex(idx).setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.computeVertexNormals();
  mesh(g, new THREE.MeshLambertNodeMaterial({ color: '#b98d5c' }), 0, 0, 0).userData.skip = true;
  // Hills far away
  const hills = new THREE.Group();
  hills.name = 'hills';
  scene.add(hills);
  const hill = new THREE.MeshLambertNodeMaterial({ color: '#7d8a6a', flatShading: true });
  for (let i = 0; i < 15; i++) mesh(lump(13 + hash(i, 3) * 14, i, 0.25, 2), hill, (i - 7) * 17, -4, -62 - hash(i, 5) * 30, hills).scale.y = 0.55 + hash(i, 4) * 0.5;
}
/** Trees and rocks, except where a camera flies */
export function plant(way: { x: number; y: number; z: number }[]) {
  const green = [['#3d6b2a', '#4c8032', '#2f5623'], ['#5a7d2c', '#6e9436', '#47652a'], ['#8a8a30', '#a39a3a', '#6d7428']].map((c) => matte(spots(c)));
  const stone = env(rock, 1, 1);
  const crowns = [0, 1, 2, 3].map((i) => lump(1, i, 0.5, 2));
  const trunk = new THREE.CylinderGeometry(0.16, 0.34, 1, 6);
  const near = (x: number, z: number, r: number, top: number) => way.some((p) => p.y < top + 1.5 && Math.hypot(p.x - x, p.z - z) < r + 1.8);
  let n = 0;
  for (let i = 0; i < 620 && n < 210; i++) {
    const [x, z] = [(hash(i, 11) - 0.5) * 74, -26 + hash(i, 12) * 98];
    const size = 1.3 + hash(i, 13) * 1.3, tall = 1.6 + hash(i, 14) * 2.2;
    if (Math.abs(x) < ROOM.w / 2 + 3.4 && Math.abs(z) < ROOM.d / 2 + 3.4) continue;
    if (z > 0 && Math.abs(x - pathX(z)) < (z < 15 ? 4.5 : 1.9) + size) continue;
    if (near(x, z, size, tall + size * 1.6)) continue;
    n++;
    if (hash(i, 15) < 0.16) { mesh(lump(size * 0.7, i), stone, x, size * 0.2, z).scale.y = 0.75; continue; }
    mesh(trunk, bark, x, tall / 2, z).scale.set(size, tall, size);
    const leaves = green[Math.floor(hash(i, 16) ** 1.5 * 3)];
    mesh(crowns[i % 4], leaves, x, tall + size * 0.5, z).scale.set(size * 1.15, size, size * 1.15);
    mesh(crowns[(i + 1) % 4], leaves, x + size * 0.4, tall + size * 1.25, z - size * 0.1).scale.setScalar(size * 0.68);
  }
  for (let i = 0; i < 150; i++) { // small bushes along the path
    const z = 7 + hash(i, 21) * 60, x = pathX(z) + (hash(i, 22) < 0.5 ? -1 : 1) * (1.9 + hash(i, 23) * 4), r = 0.18 + hash(i, 24) * 0.3;
    mesh(crowns[i % 4], green[i % 3], x, r * 0.5, z).scale.set(r * 1.3, r, r * 1.3);
  }
}

// ---------- A stand-in for the Cavebar. JK-37 decides the real room. ----------
const roof = new THREE.Group(), front = new THREE.Group();
scene.add(roof, front);
const fadeable: [THREE.Group, THREE.NodeMaterial[]][] = [[roof, []], [front, []]];
const flames: THREE.Mesh[] = [], puffs: THREE.Mesh[] = [];
const fire = new THREE.PointLight('#ffa860', 0, 13, 1.4), still = new THREE.PointLight('#7dffb0', 0, 5, 1.6), lamp = new THREE.PointLight('#ffb060', 0, 8, 1.5);
{
  const { w, d, door, gap } = ROOM;
  mesh(new THREE.PlaneGeometry(w + 0.6, d + 0.6).rotateX(-Math.PI / 2), env(rock, 5, 3.4, '#d8b690', 2.4), 0, 0.05, 0).castShadow = false;
  const wall = (x0: number, z0: number, x1: number, z1: number, high: number, into: THREE.Object3D, m: THREE.Material) => {
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / 0.95);
    for (let row = 0; row * 0.8 < high; row++) for (let i = 0; i <= n; i++) {
      const u = (i + (row % 2) * 0.5) / n;
      if (u > 1.01) continue;
      const s = mesh(lump(0.72, i * 7 + row * 13 + x0), m, x0 + (x1 - x0) * u, 0.3 + row * 0.8, z0 + (z1 - z0) * u, into);
      s.rotation.set(hash(i, row) * 6, hash(row, i) * 6, 0);
      s.scale.y = 0.85;
    }
  };
  const stone = env(rock, 0.9, 0.9, '#d9c3ae', 1.9), [fs, rw] = [env(rock, 0.9, 0.9, '#d9c3ae', 1.9), matte(spots(['#8a6a3c', '#a07c48', '#77592f', '#b08c56'], 48, 24, 2))];
  const [hx, hz] = [w / 2 + 0.55, d / 2 + 0.55];
  wall(-hx, -hz, hx, -hz, 3.1, scene, stone);
  wall(-hx, -hz, -hx, hz, 3.1, scene, stone);
  wall(hx, -hz, hx, hz, 3.1, scene, stone);
  wall(-hx, hz, door - gap / 2 - 0.5, hz, 3.1, front, fs);
  wall(door + gap / 2 + 0.5, hz, hx, hz, 3.1, front, fs);
  const post = matte(spots(['#6a4022', '#7d4d2a', '#5b361c'], 16, 32, 6));
  for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.16, 0.2, 3.1, 7), post, door + s * (gap / 2 + 0.05), 1.55, hz + 0.1, front);
  mesh(new THREE.CylinderGeometry(0.2, 0.2, gap + 1.4, 7).rotateZ(Math.PI / 2), post, door, 3.05, hz + 0.15, front);
  // The sign: a big bone over the door
  const bone = new THREE.MeshLambertNodeMaterial({ color: '#f0e4c4', flatShading: true });
  mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.5, 7).rotateZ(Math.PI / 2), bone, door, 3.55, hz + 0.45, front);
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) mesh(new THREE.IcosahedronGeometry(0.2, 1), bone, door + a * 0.8, 3.55 + b * 0.14, hz + 0.45, front);
  // The roof: two slopes of hide and straw, with poles
  const deep = d / 2 + 1.5, slope = Math.atan2(2.1, deep);
  for (const s of [-1, 1]) {
    mesh(new THREE.BoxGeometry(w + 2.6, 0.28, deep / Math.cos(slope) + 0.3, 12, 1, 5), rw, 0, 4.05, (s * deep) / 2, roof).rotation.x = s * slope;
    for (let i = 0; i < 8; i++) mesh(new THREE.CylinderGeometry(0.09, 0.11, deep / Math.cos(slope) + 1.2, 6).rotateX(Math.PI / 2), post, -w / 2 - 0.7 + (i * (w + 1.4)) / 7, 4.3, (s * deep) / 2, roof).rotation.x = s * slope;
  }
  fadeable[0][1].push(rw, post);
  fadeable[1][1].push(fs, post, bone);

  // Borr: the old fire ring with an empty pot
  const at = SPOT.borr, fz = at.z + 1.5;
  for (let i = 0; i < 13; i++) mesh(lump(0.3, i), stone, at.x + Math.cos((i / 13) * 6.283) * 1.05, 0.14, fz + Math.sin((i / 13) * 6.283) * 0.85);
  for (let i = 0; i < 5; i++) mesh(new THREE.CylinderGeometry(0.08, 0.1, 1, 6).rotateZ(1.4), bark, at.x, 0.14 + i * 0.03, fz).rotation.y = i * 1.3;
  fire.position.set(at.x, 1.1, fz + 0.25);
  for (let i = 0; i < 7; i++) {
    const f = mesh(new THREE.ConeGeometry(0.17, 0.62, 5), new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(i % 2 ? '#ff7a1c' : '#ffc040').multiplyScalar(2.2) }), at.x + Math.cos(i * 2.4) * 0.34, 0.45, fz + Math.sin(i * 2.4) * 0.24);
    f.castShadow = f.receiveShadow = false;
    flames.push(f);
  }
  const clay = new THREE.MeshLambertNodeMaterial({ color: '#6a5a50', side: THREE.DoubleSide });
  mesh(new THREE.SphereGeometry(0.46, 10, 6, 0, 6.3, 1.15, 2), clay, at.x + 1.5, 0.42, fz - 0.5); // the empty pot
  mesh(new THREE.TorusGeometry(0.42, 0.06, 5, 12).rotateX(1.57), clay, at.x + 1.5, 0.62, fz - 0.5);
  // Ulf: barrels
  for (const [x, y, z] of [[-5.75, 0.5, -2.9], [-5.75, 1.45, -2.9], [-5.75, 0.5, -1.9], [-5.6, 0.5, -0.3]]) {
    mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.95, 9), wood, x, y, z);
    for (const s of [-0.25, 0.25]) mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.08, 9), bark, x, y + s, z);
  }
  // Tikk: a worktable with knots and sticks
  mesh(new THREE.BoxGeometry(1, 0.14, 1.7), wood, 5.5, 0.86, 1);
  for (const [a, b] of [[5.1, 0.3], [5.1, 1.7], [5.9, 0.3], [5.9, 1.7]]) mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.86, 5), bark, a, 0.43, b);
  mesh(new THREE.TorusGeometry(0.24, 0.06, 5, 9).rotateX(1.57), bark, 5.4, 0.98, 0.7);
  mesh(new THREE.ConeGeometry(0.22, 0.4, 5), bone, 5.6, 1.12, 1.4);
  lamp.position.set(5.2, 2.2, 1.5);
  // Orm: his still
  mesh(lump(0.55, 3, 0.15), new THREE.MeshLambertNodeMaterial({ color: '#b0683a', flatShading: true }), 4.8, 0.75, -3);
  mesh(new THREE.ConeGeometry(0.3, 0.7, 7), new THREE.MeshLambertNodeMaterial({ color: '#c27a46', flatShading: true }), 4.8, 1.5, -3);
  mesh(new THREE.TorusGeometry(0.45, 0.06, 5, 9, 2.6), new THREE.MeshLambertNodeMaterial({ color: '#c27a46' }), 5.3, 1.7, -3);
  for (let i = 0; i < 4; i++) mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.34, 6), new THREE.MeshLambertNodeMaterial({ color: '#5cc48a', emissive: '#1f6a40' }), 5.5 + (i % 2) * 0.28, 1.1, -2.4 + i * 0.3);
  mesh(new THREE.BoxGeometry(0.7, 0.12, 1.5), wood, 5.65, 0.86, -2);
  still.position.set(5, 1.5, -2);
  // The long flat stone: the table, still empty
  mesh(lump(1, 5, 0.12), env(rock, 0.9, 0.9, '#e6d6c4', 3.4), 1, 0.55, -2.2).scale.set(1.25, 0.28, 0.5);
  for (const s of [-1, 1]) mesh(lump(0.4, 8), stone, 1 + s * 0.8, 0.15, -2.2);
  scene.add(fire, still, lamp);
  // Smoke: it shows the way from far
  for (let i = 0; i < 12; i++) {
    const p = mesh(lump(0.5, i, 0.3), new THREE.MeshLambertNodeMaterial({ color: '#efe2d6', transparent: true, depthWrite: false }), 0, 0, 0);
    p.castShadow = false;
    puffs.push(p);
  }
  for (const [, ms] of fadeable) for (const m of ms) m.transparent = true;
}

// ---------- Camera ----------
const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 320);
const turn = new THREE.Euler();
export const view = { yaw: 0, inside: 0 };
export const shown = { roof: 1, front: 1 };
const U = { focus: uniform(10), range: uniform(8), bokeh: uniform(3), vignette: uniform(0.6) };
export const cameraOf = (c: Cam) => {
  const [p, y] = [c.pitch, c.yaw].map(THREE.MathUtils.degToRad);
  return { x: c.x + Math.sin(y) * Math.cos(p) * c.dist, y: c.y + Math.sin(p) * c.dist, z: c.z + Math.cos(y) * Math.cos(p) * c.dist };
};
let lastCam: Cam;
export function look(c: Cam, time: number, dt: number) {
  lastCam = c;
  const at = cameraOf(c);
  camera.position.set(at.x, at.y, at.z);
  turn.set(-THREE.MathUtils.degToRad(c.pitch), THREE.MathUtils.degToRad(c.yaw), 0, 'YXZ');
  camera.rotation.copy(turn);
  camera.fov = c.fov;
  camera.near = Math.max(0.2, c.dist * 0.05);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  view.yaw = c.yaw;
  [U.focus.value, U.range.value] = [c.dist, Math.max(5, c.dist * 0.55)];

  // The roof and the front wall go away when they are between the camera and the room.
  const over = (c.pitch > 40 || at.y > 3.6) && c.z < ROOM.d / 2 + 0.5; // from above the door the camera looks into the room
  const room = over || at.z < ROOM.d / 2 + 1.2 || (shown.front < 0.5 && c.z < ROOM.d / 2); // or the camera is in the door, or was inside and still looks in
  const go = (k: 'roof' | 'front', want: number) => (shown[k] += Math.max(-dt * 2.2, Math.min(dt * 2.2, want - shown[k])));
  // Inside, the roof goes and stays away, so the camera can climb later
  go('roof', over || (room && (at.y > 3.3 || at.z < ROOM.d / 2 + 0.4 || shown.roof < 0.5)) ? 0 : 1);
  go('front', room ? 0 : 1);
  fadeable.forEach(([g, ms], i) => {
    const o = i ? shown.front : shown.roof;
    g.visible = o > 0.02;
    for (const m of ms) [m.opacity, m.depthWrite] = [o, o > 0.5];
  });
  view.inside += ((room ? 1 : 0) - view.inside) * (1 - Math.exp(-dt * 2.5));
  const n = view.inside;
  sun.intensity = 3.4 - 2.5 * n;
  sky.intensity = 2.5 + 0.1 * n;
  const flicker = 0.88 + 0.12 * Math.sin(time * 11) * Math.sin(time * 7.3);
  fire.intensity = (26 - 8 * n) * flicker;
  [still.intensity, lamp.intensity] = [6, 9];
  (scene.background as THREE.Color).copy(MIST).lerp(DARK, n);
  (scene.fog as THREE.Fog).color.copy(scene.background as THREE.Color);
  const [fx, fz] = [Math.round(c.x / 2) * 2, Math.round(c.z / 2) * 2]; // whole steps, so the shadows do not swim
  sun.target.position.set(fx, 0, fz);
  sun.position.copy(SUN).multiplyScalar(3).add(sun.target.position);

  flames.forEach((f, i) => { const s = 0.7 + 0.5 * Math.abs(Math.sin(Math.floor(time * 12) * 1.7 + i * 2)); f.scale.set(1, s, 1); f.position.y = 0.2 + s * 0.3; });
  puffs.forEach((p, i) => {
    const u = (time * 0.07 + i / puffs.length) % 1;
    p.position.set(SPOT.borr.x + u * 3.2 + Math.sin(i * 2) * 0.3, 5.3 + u * 9, -0.2);
    p.scale.setScalar(0.7 + u * 2.6);
    (p.material as THREE.Material).opacity = Math.sin(Math.min(1, u * 1.15) * Math.PI) * 0.5 * shown.roof;
  });
}
/** Meters to pixels of the canvas */
export function onScreen(x: number, y: number, z: number): [number, number] {
  const v = new THREE.Vector3(x, y, z).project(camera);
  return [((v.x + 1) / 2) * renderer.domElement.width, ((1 - v.y) / 2) * renderer.domElement.height];
}

// ---------- Sprites ----------
interface Pic { img?: HTMLCanvasElement; color: THREE.DataTexture; normal: THREE.DataTexture; x: number; y: number; w: number; h: number }
const pics = new Map<string, Pic>();
const flip = (d: Uint8ClampedArray, w: number, h: number) => {
  const out = new Uint8Array(d.length);
  for (let y = 0; y < h; y++) out.set(d.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4);
  return out;
};
export function picture(key: string, make: () => Drawn): Pic {
  let p = pics.get(key);
  if (!p) {
    const d = make(), f = frameOf(d.items);
    const { w, h, color, normal } = draw(d.items, d.ramps, SPRITE_RES, f);
    pics.set(key, (p = { color: pixelTexture(flip(color, w, h), w, h, true), normal: pixelTexture(flip(normal, w, h), w, h, false), x: -f.x0 / UNITS, y: -f.y0 / UNITS, w: f.w / UNITS, h: f.h / UNITS }));
  }
  return p;
}
/** The picture as a canvas, for the 2D fallback */
function canvasOf(p: Pic) {
  if (p.img) return p.img;
  const { width, height, data } = p.color.image as { width: number; height: number; data: Uint8Array };
  p.img = Object.assign(document.createElement('canvas'), { width, height });
  p.img.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(flip(new Uint8ClampedArray(data), width, height)), width, height), 0, 0);
  return p.img;
}
const flatSprites: FlatSprite[] = [];
const quad = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
export function createSprite(key: string, make: () => Drawn) {
  const first = picture(key, make);
  const [color, normal] = [texture(first.color), texture(first.normal)];
  const flat = { colorNode: color, alphaTest: 0.5, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide };
  const body = new THREE.Mesh(quad, Object.assign(new THREE.MeshLambertNodeMaterial(), flat, { normalNode: normalMap(normal, uniform(new THREE.Vector2(0.45, 0.45))) }));
  const shade = new THREE.Mesh(quad, Object.assign(new THREE.MeshLambertNodeMaterial(), flat, { colorWrite: false, depthWrite: false }));
  shade.castShadow = true;
  const [a, b] = [new THREE.Group(), new THREE.Group()];
  a.add(body);
  b.add(shade);
  b.rotation.y = Math.atan2(SUN.x, SUN.z);
  body.userData.skip = shade.userData.skip = true;
  const flat2d = {} as FlatSprite;
  flatSprites.push(flat2d);
  const group = new THREE.Group().add(a, b);
  scene.add(group);
  return {
    show(key: string, make: () => Drawn, x: number, z: number) {
      const p = picture(key, make);
      [color.value, normal.value] = [p.color, p.normal];
      for (const m of [body, shade]) { m.position.set(p.x, p.y, 0); m.scale.set(p.w, p.h, 1); }
      a.rotation.copy(turn); // the flat picture faces the camera at every height of the flight
      group.position.set(x, 0.08, z);
      group.visible = Math.hypot(camera.position.x - x, camera.position.z - z) > 2.2 || camera.position.y > 5;
      if (drawFlat) Object.assign(flat2d, { img: canvasOf(p), x: p.x, y: p.y, w: p.w, h: p.h, at: group.position, visible: group.visible });
    },
  };
}

// ---------- Picture ----------
const pipeline = new THREE.RenderPipeline(renderer);
{
  const main = pass(scene, camera), color = main.getTextureNode('output');
  const soft = dof(color, main.getViewZNode(), U.focus, U.range, U.bokeh) as unknown as THREE.Node<'vec4'>;
  const hdr = soft.rgb.add(bloom(color, 0.25, 0.5, 1.1).rgb);
  const graded = saturation(hdr, 0.95).mul(uniform(new THREE.Color('#ffe8cc'))).max(vec3(0));
  pipeline.outputNode = vec4(graded.mul(mix(vec3(1), uniform(new THREE.Color('#3a1606')), smoothstep(0.3, 0.8, screenUV.sub(0.5).length()).mul(U.vignette))), 1);
}
const plain = q.get('post') === 'off';
let drawFlat: ReturnType<typeof startFlat> | undefined;
export const render = () => void (drawFlat ? drawFlat(lastCam, view.inside) : plain ? renderer.render(scene, camera) : pipeline.render());
export async function startStage(resized: (w: number, h: number) => void) {
  const canvas = renderer.domElement as HTMLCanvasElement;
  try {
    if (q.get('backend') === '2d') throw new Error('The URL asks for it');
    await renderer.init();
  } catch (e) {
    console.warn('No WebGPU and no WebGL2, so the scene uses a 2D canvas.', e);
    drawFlat = startFlat(canvas, scene, camera, [...flames, ...puffs], flatSprites);
  }
  const size = () => {
    const ratio = Math.min(devicePixelRatio, 2);
    if (drawFlat) [canvas.width, canvas.height] = [Math.round(innerWidth * ratio), Math.round(innerHeight * ratio)];
    else {
      renderer.setPixelRatio(ratio);
      renderer.setSize(innerWidth, innerHeight);
    }
    camera.aspect = innerWidth / innerHeight;
    resized(canvas.width, canvas.height);
  };
  addEventListener('resize', size);
  size();
  if (drawFlat) return '2D canvas: no WebGPU and no WebGL2 here';
  return (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2';
}
