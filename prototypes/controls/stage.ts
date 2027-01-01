// PROTOTYPE - throwaway (JK-35). Scene, sprites, a canvas on the ground for all marks, and the camera.
import { normalMap, texture, uniform } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { draw, frameOf, LOOK, SPRITE_PIXELS, SPRITE_RES, UNITS, type Drawn } from '../../src/draw/index.ts';
import { createPlace } from '../../src/view/places/index.ts';
import { pixelTexture, TO_CAMERA, TO_SUN } from '../../src/view/stage/index.ts';
import type { V } from './input.ts';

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
export const cam = { x: 0, z: 0, want: { x: 0, z: 0 } as V, zoom: 0, dist: 0 }; // zoom: -1 overview, 0 Encounter, 1 close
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
export function moveCamera(dt: number) {
  const k = 1 - Math.exp(-dt * 7);
  cam.x += (cam.want.x - cam.x) * k;
  cam.z += (cam.want.z - cam.z) * k;
  const d = distance();
  cam.dist = cam.dist ? cam.dist + (d - cam.dist) * k : d;
  if (Math.abs(d - cam.dist) < 0.05) cam.dist = d;
  const p = THREE.MathUtils.degToRad(LOOK);
  camera.position.set(cam.x, 1 + Math.sin(p) * cam.dist, cam.z + Math.cos(p) * cam.dist);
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
const pics = new Map<string, Pic>();
const flip = (d: Uint8ClampedArray, w: number, h: number) => {
  const out = new Uint8Array(d.length);
  for (let y = 0; y < h; y++) out.set(d.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4);
  return out;
};
function picture(key: string, make: () => Drawn): Pic {
  let p = pics.get(key);
  if (!p) {
    const d = make(), f = frameOf(d.items);
    const { w, h, color, normal } = draw(d.items, d.ramps, SPRITE_RES, f);
    pics.set(key, (p = { color: pixelTexture(flip(color, w, h), w, h, true), normal: pixelTexture(flip(normal, w, h), w, h, false), x: -f.x0 / UNITS, y: -f.y0 / UNITS, w: f.w / UNITS, h: f.h / UNITS }));
  }
  return p;
}
const quad = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
export function createSprite(key: string, make: () => Drawn) {
  const first = picture(key, make);
  const [color, normal] = [texture(first.color), texture(first.normal)];
  const flat = { colorNode: color, alphaTest: 0.5, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide };
  const body = new THREE.Mesh(quad, Object.assign(new THREE.MeshLambertNodeMaterial(), flat, { normalNode: normalMap(normal, uniform(new THREE.Vector2(0.45, 0.45))) }));
  const shade = new THREE.Mesh(quad, Object.assign(new THREE.MeshLambertNodeMaterial(), flat, { colorWrite: false, depthWrite: false }));
  shade.castShadow = true;
  const group = new THREE.Group();
  for (const [m, turn] of [[body, TO_CAMERA], [shade, TO_SUN]] as const) {
    const g = new THREE.Group();
    g.rotation.copy(turn); g.add(m); group.add(g);
  }
  scene.add(group);
  return {
    show(key: string, make: () => Drawn, x: number, y: number, z: number, lie = false) {
      const p = picture(key, make);
      [color.value, normal.value] = [p.color, p.normal];
      for (const m of [body, shade]) { m.position.set(p.x, p.y, 0); m.scale.set(p.w, p.h, 1); m.parent!.rotation.z = lie ? 1.4 : 0; }
      group.position.set(x, 0.05 + y, z);
    },
    remove: () => scene.remove(group),
  };
}

export async function startStage() { await renderer.init(); size(); }
export const render = () => { marks.needsUpdate = true; renderer.render(scene, camera); };
