// PROTOTYPE - throwaway (JK-35). Scene, sprites, a canvas on the ground for all marks, and the camera.
import { normalMap, texture, uniform } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { LOOK, SPRITE_PIXELS, type Drawn } from '../../src/draw/index.ts';
import { createPlace } from '../../src/view/places/index.ts';
import { pixelTexture, TO_CAMERA, TO_SUN } from '../../src/view/stage/index.ts';
import type { V } from './input.ts';
import type { Done } from './worker.ts';

export const W = 26, D = 17; // meters of the place
export const ROCKS = [{ x: -3.2, z: -1.2, r: 0.9 }, { x: 2.6, z: 2.6, r: 1.1 }, { x: 4.4, z: -3.8, r: 0.8 }, { x: -6.5, z: 4.2, r: 0.7 }];
const FOV = 15, PX = 24; // PX = pixels of the marks in one meter

const renderer = new THREE.WebGPURenderer({ canvas: document.querySelector('canvas')!, antialias: false });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#050407');
scene.add(new THREE.HemisphereLight('#dfe4f4', '#a08c78', 2.7), createPlace({ width: W, depth: D }));
const sun = new THREE.DirectionalLight('#ffe6c4', 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 50 });
sun.shadow.bias = -0.0005;
sun.position.set(-9, 16.5, 10.5);
scene.add(sun);
for (const { x, z, r } of ROCKS) {
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r), new THREE.MeshLambertNodeMaterial({ color: '#8a8076', flatShading: true }));
  m.position.set(x, r * 0.25, z); m.scale.y = 0.7; m.rotation.y = x;
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
}

// ---------- Camera ----------
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 300);
camera.rotation.copy(TO_CAMERA);
export const cam = {
  x: 0, z: 0, want: { x: 0, z: 0 } as V, zoom: 0, dist: 0, // zoom: -1 overview, 0 Encounter, 1 close
  shake: 0, turn: 0, // meters, degrees
  scene: undefined as undefined | { x: number; z: number; up: number; zoom: number; turn: number }, // the camera of a natural 20 and of a close miss
};
const size = () => {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};
addEventListener('resize', size);
const distance = () => {
  const h = renderer.domElement.height / SPRITE_PIXELS;
  const px = Math.max(1, Math.round(h / 11.25)) + cam.zoom; // whole screen pixels for one sprite pixel
  return h / (px >= 1 ? px : 0.7) / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
};
const TILT = THREE.MathUtils.degToRad(LOOK);
let high = 0; // the camera looks at a point this much higher
export function moveCamera(dt: number) {
  const k = 1 - Math.exp(-dt * 7), c = cam.scene, d = distance() / (c?.zoom ?? 1);
  if (c) Object.assign(cam, { x: c.x, z: c.z, turn: c.turn, dist: d });
  else {
    cam.x += (cam.want.x - cam.x) * k;
    cam.z += (cam.want.z - cam.z) * k;
    cam.turn *= 1 - k;
    if (Math.abs(cam.turn) < 0.5) cam.turn = 0;
    cam.dist = cam.dist ? cam.dist + (d - cam.dist) * k : d;
    if (Math.abs(d - cam.dist) < 0.05) cam.dist = d;
  }
  high = c ? c.up : high * (1 - k);
  const turn = THREE.MathUtils.degToRad(cam.turn), out = Math.cos(TILT) * cam.dist;
  camera.rotation.set(-TILT, turn, 0, 'YXZ');
  camera.position.set(cam.x + Math.sin(turn) * out, 1 + high + Math.sin(TILT) * cam.dist + cam.shake, cam.z + Math.cos(turn) * out);
  camera.updateMatrixWorld();
}
const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
export function pick(m: { x: number; y: number }, up = 0): V {
  ray.setFromCamera(new THREE.Vector2((m.x / innerWidth) * 2 - 1, 1 - (m.y / innerHeight) * 2), camera);
  const at = new THREE.Vector3();
  floor.constant = -up;
  ray.ray.intersectPlane(floor, at);
  return { x: at.x, z: at.z };
}
export function onScreen(x: number, y: number, z: number): [number, number] {
  const v = new THREE.Vector3(x, y, z).project(camera);
  return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
}

// ---------- Marks on the ground ----------
const canvas = Object.assign(document.createElement('canvas'), { width: W * PX, height: D * PX });
export const g2 = canvas.getContext('2d')!;
const marks = new THREE.CanvasTexture(canvas);
marks.colorSpace = THREE.SRGBColorSpace;
marks.magFilter = THREE.NearestFilter;
const sheet = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), new THREE.MeshBasicNodeMaterial({ map: marks, transparent: true, depthWrite: false, toneMapped: false }));
sheet.position.y = 0.03;
scene.add(sheet);
/** Draw in meters. Call clear() at the start of each frame. */
export const ground = {
  clear: () => { g2.setTransform(1, 0, 0, 1, 0, 0); g2.clearRect(0, 0, W * PX, D * PX); g2.setTransform(PX, 0, 0, PX, (W / 2) * PX, (D / 2) * PX); },
  ring(p: V, r: number, color: string, width = 0.08, dash: number[] = [], fill = '') {
    g2.beginPath(); g2.arc(p.x, p.z, r, 0, 7); g2.setLineDash(dash); g2.lineWidth = width; g2.strokeStyle = color; g2.stroke();
    if (fill) { g2.fillStyle = fill; g2.fill(); }
  },
  line(pts: V[], color: string, width = 0.1, dash: number[] = []) {
    g2.beginPath(); pts.forEach((p, i) => (i ? g2.lineTo(p.x, p.z) : g2.moveTo(p.x, p.z)));
    g2.setLineDash(dash); g2.lineWidth = width; g2.strokeStyle = color; g2.stroke();
  },
  arrow(a: V, b: V, color: string) {
    ground.line([a, b], color, 0.14);
    const t = Math.atan2(b.z - a.z, b.x - a.x);
    for (const s of [2.5, -2.5]) ground.line([b, { x: b.x + Math.cos(t + s) * 0.45, z: b.z + Math.sin(t + s) * 0.45 }], color, 0.14);
  },
  cross(p: V, color: string, s = 0.35) {
    ground.line([{ x: p.x - s, z: p.z }, { x: p.x + s, z: p.z }], color, 0.1);
    ground.line([{ x: p.x, z: p.z - s }, { x: p.x, z: p.z + s }], color, 0.1);
  },
  image: (c: HTMLCanvasElement) => { g2.imageSmoothingEnabled = false; g2.drawImage(c, -W / 2, -D / 2, W, D); },
};

// ---------- Sprites ----------
interface Pic { color: THREE.DataTexture; normal: THREE.DataTexture; x: number; y: number; w: number; h: number }
const pics = new Map<string, Pic | null>(); // null = a worker draws it now
let open = 0;
const workers = Array.from({ length: Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) - 1)) }, () => {
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = ({ data: { key, color, normal, pw, ph, ...place } }: MessageEvent<Done>) => { open--; pics.set(key, { color: pixelTexture(color, pw, ph, true), normal: pixelTexture(normal, pw, ph, false), ...place }); };
  w.onerror = (e) => { throw new Error('worker: ' + e.message); };
  return w;
});
let next = 0;
export function picture(key: string, make: () => Drawn): Pic | null {
  const p = pics.get(key);
  if (p !== undefined) return p;
  pics.set(key, null);
  open++;
  const { items, ramps } = make();
  workers[next++ % workers.length].postMessage({ key, items, ramps });
  return null;
}
/** How many pictures are not ready? */
export const drawing = () => open;
const quad = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
const empty = pixelTexture(new Uint8Array(4), 1, 1, true);
export function createSprite(shadow = true, glows = false) {
  const [color, normal] = [texture(empty), texture(empty)];
  const flat = { colorNode: color, alphaTest: 0.5, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide };
  const body = new THREE.Mesh(quad, glows ? Object.assign(new THREE.MeshBasicNodeMaterial(), flat) : Object.assign(new THREE.MeshLambertNodeMaterial(), flat, { normalNode: normalMap(normal, uniform(new THREE.Vector2(0.45, 0.45))) }));
  const shade = new THREE.Mesh(quad, Object.assign(new THREE.MeshLambertNodeMaterial(), flat, { colorWrite: false, depthWrite: false }));
  shade.castShadow = true;
  const [front, sunny] = [body, shade].map((m) => { const g = new THREE.Group(); g.add(m); g.visible = false; scene.add(g); return g; });
  sunny.rotation.copy(TO_SUN);
  let low = 0;
  return {
    /** lie = radians that the picture turns over. push = meters to the camera: it covers what is there, but does not move on the screen. Without a finished picture, the old one stays. */
    show(key: string, make: () => Drawn, at: V, { y = 0, push = 0, lie = 0, plane = [0, 0] as readonly [number, number] } = {}) {
      const p = picture(key, make);
      if (p) {
        [color.value, normal.value] = [p.color, p.normal];
        for (const m of [body, shade]) { m.position.set(p.x + plane[0], p.y + plane[1], 0); m.scale.set(p.w, p.h, 1); } // plane = meters to the right and up on the picture
        front.visible = true; sunny.visible = shadow;
      }
      low = p ? Math.max(0, -p.y - plane[1]) : low;
      const k = (push * Math.cos(TILT) + low / Math.tan(TILT)) / cam.dist; // what is drawn below the feet must not go into the ground
      front.position.set(at.x, 0.05 + y, at.z).lerp(camera.position, k);
      front.scale.setScalar(1 - k);
      front.rotation.set(-TILT, THREE.MathUtils.degToRad(cam.turn), lie, 'YXZ');
      sunny.position.set(at.x, 0.05, at.z); // the shadow stays on the ground
      sunny.rotation.z = lie;
    },
    hide: () => { front.visible = sunny.visible = false; },
    remove: () => { scene.remove(front, sunny); },
  };
}

/** A rope between two points. Each point is a place on the ground, and meters to the right and up on the picture. */
export interface End { at: V; x: number; y: number }
export function createRope() {
  const parts = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicNodeMaterial({ color: '#c8a468', side: THREE.DoubleSide })); m.visible = false; scene.add(m); return m; });
  const [right, upward] = [new THREE.Vector3(), new THREE.Vector3()], n = parts.length;
  const point = (e: End) => new THREE.Vector3(e.at.x, 0.05, e.at.z).addScaledVector(right, e.x).addScaledVector(upward, e.y).lerp(camera.position, 1.6 / cam.dist);
  const lay = (m: THREE.Mesh, s: THREE.Vector3, e: THREE.Vector3) => {
    const d = e.clone().sub(s);
    m.visible = true; m.position.copy(s).add(e).multiplyScalar(0.5); m.quaternion.copy(camera.quaternion); m.rotateZ(Math.atan2(d.dot(upward), d.dot(right))); m.scale.set(d.length() * 1.1, 0.06, 1);
  };
  return {
    /** sag = how far it hangs down, loop = how far it bends to the side */
    show(a: End, b: End, sag: number, loop = 0) {
      right.set(1, 0, 0).applyQuaternion(camera.quaternion); upward.set(0, 1, 0).applyQuaternion(camera.quaternion);
      const [p, q] = [point(a), point(b)], spot = (k: number) => p.clone().lerp(q, k).addScaledVector(upward, -Math.sin(k * Math.PI) * sag).addScaledVector(right, Math.sin(k * 2 * Math.PI) * loop * 0.3);
      parts.forEach((m, i) => {
        lay(m, spot(i / n), spot((i + 1) / n));
      });
    },
    /** A loop that turns above the hand */
    swing(hand: End, turn: number) {
      const at = (k: number): End => { const a = turn + k * 2 * Math.PI; return { at: hand.at, x: hand.x + Math.cos(a) * 0.55, y: hand.y + 0.4 + Math.sin(a) * 0.2 }; };
      right.set(1, 0, 0).applyQuaternion(camera.quaternion); upward.set(0, 1, 0).applyQuaternion(camera.quaternion);
      parts.forEach((m, i) => lay(m, point(i ? at((i - 1) / (n - 1)) : hand), point(at(i / (n - 1)))));
    },
    hide: () => parts.forEach((m) => (m.visible = false)),
  };
}

export async function startStage() { await renderer.init(); size(); }
export const render = () => { marks.needsUpdate = true; renderer.render(scene, camera); };
