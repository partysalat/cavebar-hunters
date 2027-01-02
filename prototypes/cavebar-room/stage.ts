// PROTOTYPE - throwaway (JK-37). Renderer, the look of JK-5, camera and sprites.
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { cameraProjectionMatrix, mix, modelViewMatrix, normalMap, pass, positionLocal, saturation, screenUV, smoothstep, texture, uniform, vec3, vec4 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { HERO_FRAME, LOOK, SPRITE_PIXELS, UNITS, type Picture } from '../../src/draw/index.ts';
import { pixelTexture } from '../../src/view/stage/index.ts';
import { createSoft, type SoftSprite } from './soft.ts';

const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGPURenderer({ canvas: document.querySelector<HTMLCanvasElement>('#scene')!, antialias: false, forceWebGL: q.get('backend') === 'webgl' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
export const scene = new THREE.Scene();
scene.background = new THREE.Color('#0b0709');
scene.fog = new THREE.Fog('#0b0709', 40, 110);

// ---------- Light ----------
export interface Mood { sun: string; power: number; from: [number, number, number]; sky: string; earth: string; fill: number; fire: number; lamps: number; air: string; tint: string }
let soft: ReturnType<typeof createSoft> | undefined; // draws without WebGPU and WebGL2
const softSprites: SoftSprite[] = [];
const sky = new THREE.HemisphereLight();
const sun = new THREE.DirectionalLight();
sun.castShadow = true;
sun.shadow.mapSize.set(3072, 3072);
Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 80 });
sun.shadow.bias = -0.0008;
scene.add(sky, sun, sun.target);
export const sunFrom = new THREE.Vector3(-5, 8, 9);
export const light = { fire: 1, lamps: 1, tint: uniform(new THREE.Color('#ffe8cc')) };
export function setMood(m: Mood) {
  sun.color.set(m.sun);
  sun.intensity = m.power;
  sunFrom.set(...m.from);
  sun.position.copy(sunFrom).multiplyScalar(2.6);
  sky.color.set(m.sky);
  sky.groundColor.set(m.earth);
  sky.intensity = m.fill;
  [light.fire, light.lamps] = [m.fire, m.lamps];
  light.tint.value.set(m.tint);
  (scene.background as THREE.Color).set(m.air);
  (scene.fog as THREE.Fog).color.set(m.air);
  soft?.changed();
}

// ---------- Camera ----------
export interface Cam { x: number; y: number; z: number; pitch: number; yaw: number; dist: number; fov: number } // x, y, z = what it looks at
export const camera = new THREE.PerspectiveCamera(15, 1, 0.3, 320);
const turn = new THREE.Euler();
const far = (high: number, fov: number) => high / 2 / Math.tan((fov * Math.PI) / 360); // distance that shows `high` meters
const screen = () => renderer.domElement.height / SPRITE_PIXELS;
const whole = (high: number, closer = 0) => { const n = Math.max(1, Math.round(screen() / high)); return screen() / (n + (n > 1 ? closer : closer / 2)); }; // one sprite pixel is a whole number of screen pixels, but not closer up on a very small picture
export const gameCam = (x: number, z: number, closer = 0): Cam => ({ x, y: 1, z: z - closer * 0.3, pitch: LOOK, yaw: 0, dist: far(whole(7.5, closer), 15), fov: 15 });
export const tiltCam = (x: number, z: number, yaw = 0): Cam => ({ x, y: 1.1, z: z - 0.3, pitch: 32, yaw: yaw * 0.5, dist: far(whole(5), 24), fov: 24 });
export const lowCam = (x: number, z: number, yaw: number): Cam => ({ x, y: 1.35, z, pitch: 12, yaw, dist: far(whole(3.9), 36), fov: 36 }); // JK-40
export const camAt = (c: Cam) => {
  const [p, y] = [c.pitch, c.yaw].map(THREE.MathUtils.degToRad);
  return new THREE.Vector3(c.x + Math.sin(y) * Math.cos(p) * c.dist, c.y + Math.sin(p) * c.dist, c.z + Math.cos(y) * Math.cos(p) * c.dist);
};
const U = { focus: uniform(10), range: uniform(8), tan: uniform(1) };
export function look(c: Cam) {
  camera.position.copy(camAt(c));
  turn.set(-THREE.MathUtils.degToRad(c.pitch), THREE.MathUtils.degToRad(c.yaw), 0, 'YXZ');
  camera.rotation.copy(turn);
  camera.fov = c.fov;
  camera.near = Math.max(0.2, c.dist * 0.05);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  [U.focus.value, U.range.value, U.tan.value] = [c.dist, Math.max(5, c.dist * 0.5), Math.tan(THREE.MathUtils.degToRad(c.pitch))];
}

// ---------- Sprites ----------
interface Pic { color: THREE.DataTexture; normal: THREE.DataTexture; x: number; y: number; w: number; h: number }
const pics = new Map<string, Pic>();
const flip = (d: Uint8ClampedArray, w: number, h: number) => {
  const out = new Uint8Array(d.length);
  for (let y = 0; y < h; y++) out.set(d.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4);
  return out;
};
/** The part of a picture that is not empty */
const used = ({ w, h, color }: Picture) => {
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (color[(y * w + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
  return [x0, y0, x1, y1];
};
export const budget = { now: true }; // true = the page waits for each picture, at the start and for screenshots
const workers = Array.from({ length: Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) }, () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));
const ordered = new Set<string>();
for (const w of workers) w.onmessage = (e: MessageEvent<{ key: string; p: Picture }>) => void keep(e.data.key, e.data.p);
export function picture(key: string, make: () => Picture, args: unknown[]): Pic | undefined {
  const p = pics.get(key);
  if (p) return p;
  if (budget.now) return keep(key, make());
  if (!ordered.has(key)) { ordered.add(key); workers[ordered.size % workers.length].postMessage(args); } // until it comes, the old picture stays
  return undefined;
}
function keep(key: string, all: Picture): Pic {
  const [x0, y0, x1, y1] = used(all), w = x1 - x0, h = y1 - y0, m = SPRITE_PIXELS;
  const cut = (d: Uint8ClampedArray) => { const out = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) out.set(d.subarray(((y + y0) * all.w + x0) * 4, ((y + y0) * all.w + x1) * 4), y * w * 4); return flip(out, w, h); };
  const p: Pic = { color: pixelTexture(cut(all.color), w, h, true), normal: pixelTexture(cut(all.normal), w, h, false), x: x0 / m - HERO_FRAME.x0 / UNITS, y: (all.h - y1) / m - HERO_FRAME.y0 / UNITS, w: w / m, h: h / m };
  pics.set(key, p);
  return p;
}
const quad = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
const empty = pixelTexture(new Uint8Array(4), 1, 1, false);
export function createSprite(faint = false) {
  const [color, normal] = [texture(empty), texture(empty)];
  const flat = { colorNode: color, alphaTest: 0.5, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide };
  const m = Object.assign(new THREE.MeshLambertNodeMaterial(), flat, { normalNode: normalMap(normal, uniform(new THREE.Vector2(0.45, 0.45))) });
  if (faint) Object.assign(m, { transparent: true, alphaTest: 0.2, emissiveNode: color.rgb.mul(0.3) }); // a Spirit has its own light, so the evening does not hide him
  // The picture leans back to the camera, but its depth is the one of a person who stands upright. So a wall or a shelf close behind never cuts through it.
  const foot = uniform(new THREE.Vector3());
  const near = modelViewMatrix.mul(vec4(positionLocal, 1));
  const clip = cameraProjectionMatrix.mul(near);
  const upright = cameraProjectionMatrix.mul(vec4(near.xy, near.z.add(near.y.sub(foot.y).max(0).mul(U.tan)), 1));
  m.vertexNode = vec4(clip.xy, upright.z.div(upright.w).mul(clip.w), clip.w);
  const body = new THREE.Mesh(quad, m);
  const shade = new THREE.Mesh(quad, Object.assign(new THREE.MeshLambertNodeMaterial(), flat, { colorWrite: false, depthWrite: false }));
  shade.castShadow = !faint;
  const [a, b] = [new THREE.Group().add(body), new THREE.Group().add(shade)];
  const group = new THREE.Group().add(a, b);
  body.userData.sprite = shade.userData.sprite = true;
  scene.add(group);
  const flatOne: SoftSprite = { group, faint };
  softSprites.push(flatOne);
  return {
    group,
    show(key: string, make: () => Picture, args: unknown[], x: number, z: number, y = 0) {
      const p = picture(key, make, args);
      if (p) {
        [color.value, normal.value] = [p.color, p.normal];
        flatOne.pic = p;
        for (const o of [body, shade]) { o.position.set(p.x, p.y, 0); o.scale.set(p.w, p.h, 1); }
      }
      a.rotation.copy(turn);
      b.rotation.y = Math.atan2(sunFrom.x, sunFrom.z);
      group.position.set(x, 0.05 + y, z);
      foot.value.set(x, 0.05 + y, z).applyMatrix4(camera.matrixWorldInverse);
      group.visible = Math.hypot(camera.position.x - x, camera.position.z - z) > 1.8 || camera.position.y > 5;
    },
  };
}
export function onScreen(x: number, y: number, z: number): [number, number] {
  const v = new THREE.Vector3(x, y, z).project(camera);
  return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
}

// ---------- Picture ----------
const pipeline = new THREE.RenderPipeline(renderer);
{
  const main = pass(scene, camera), color = main.getTextureNode('output');
  const soft = dof(color, main.getViewZNode(), U.focus, U.range, uniform(2.5)) as unknown as THREE.Node<'vec4'>;
  const hdr = soft.rgb.add(bloom(color, 0.25, 0.5, 1.1).rgb);
  const graded = saturation(hdr, 0.95).mul(light.tint).max(vec3(0));
  pipeline.outputNode = vec4(graded.mul(mix(vec3(1), uniform(new THREE.Color('#3a1606')), smoothstep(0.35, 0.85, screenUV.sub(0.5).length()).mul(0.6))), 1);
}
const plain = q.get('post') === 'off';
export const render = () => void (soft ? soft.render() : plain ? renderer.render(scene, camera) : pipeline.render());
export async function startStage() {
  const canvas = renderer.domElement;
  try {
    if (q.get('backend') === '2d') throw new Error('The URL asks for 2D');
    await renderer.init();
  } catch (e) {
    if (q.get('backend') !== '2d' && canvas.getContext('webgl2')) throw e;
    soft = createSoft(canvas, scene, camera, { sky, sun, sunFrom, tint: light.tint.value, sprites: softSprites });
    addEventListener('resize', soft.size);
    soft.size();
    return '2D without WebGL: no blur, no glow';
  }
  const size = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
  };
  addEventListener('resize', size);
  size();
  return (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL2';
}
