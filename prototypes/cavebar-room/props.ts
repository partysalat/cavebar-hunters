// PROTOTYPE - throwaway (JK-37). Materials and the things that stand in all three rooms.
import { normalMap, texture, uniform, uv, vec2 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { hash } from '../../src/draw/index.ts';
import { pixelTexture } from '../../src/view/stage/index.ts';
import { rockTexture, slabTexture, slateTexture, type EnvTexture } from './env.ts';
import type { Room } from './rooms.ts';
import { light } from './stage.ts';

export const rock = rockTexture(96);
export function env(tex: EnvTexture, rx: number, ry: number, color = '#ffffff', bright = 1, side: THREE.Side = THREE.FrontSide) {
  const m = new THREE.MeshLambertNodeMaterial({ side });
  const at = uv().mul(vec2(rx, ry));
  m.colorNode = texture(tex.color, at).mul(uniform(new THREE.Color(color).multiplyScalar(bright)));
  m.normalNode = normalMap(texture(tex.normal, at));
  m.userData = { map: tex.color, repeat: [rx, ry], tint: new THREE.Color(color).multiplyScalar(bright) }; // for soft.ts
  return m;
}
/** A few colors as hard pixels */
export function spots(colors: string[], w = 32, h = 32, streak = 1, rx = 1, ry = 1) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = parseInt(colors[Math.floor(hash(x, Math.floor(y / streak)) * colors.length)].slice(1), 16);
    data.set([c >> 16, (c >> 8) & 255, c & 255, 255], (y * w + x) * 4);
  }
  const t = pixelTexture(data, w, h, true);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}
export const matte = (map: THREE.Texture, side: THREE.Side = THREE.FrontSide) => new THREE.MeshLambertNodeMaterial({ map, flatShading: true, side });
export const plainOf = (color: string, glow = '#000000') => new THREE.MeshLambertNodeMaterial({ color, emissive: glow, flatShading: true });
export const M = {
  wood: matte(spots(['#6a4022', '#7d4d2a', '#5b361c'], 16, 32, 6)),
  dark: matte(spots(['#4a3020', '#5c3d28', '#3c2618'], 12, 24, 5)),
  pale: matte(spots(['#9a7248', '#ac8354', '#8a633c'], 16, 32, 6)),
  stone: env(rock, 0.9, 0.9, '#d9c3ae', 1.9),
  soot: env(rock, 0.9, 0.9, '#9c8880', 1.15),
  flat: env(slateTexture(64, ['#8a8076', '#a0958a', '#b4a99c', '#c8bdae', '#dad0c0'], 5), 1, 1, '#fff4e4', 1.05),
  bone: plainOf('#f0e4c4'), clay: new THREE.MeshLambertNodeMaterial({ color: '#8a5e44', side: THREE.DoubleSide }), copper: plainOf('#c27a46'),
  hide: matte(spots(['#a8764a', '#b98756', '#96683f', '#a8764a'], 24, 24, 2), THREE.DoubleSide),
  red: matte(spots(['#9c3a2a', '#b04a34', '#86301f'], 24, 24, 2), THREE.DoubleSide),
  blue: matte(spots(['#3a6a7c', '#4a8094', '#2f5868'], 24, 24, 2), THREE.DoubleSide),
  fur: matte(spots(['#d8c8a8', '#c8b490', '#e8dcc0'], 24, 24, 1), THREE.DoubleSide),
  straw: matte(spots(['#b08c4e', '#c49e5c', '#9a7840', '#d0ac68'], 48, 24, 2), THREE.DoubleSide),
  green: matte(spots(['#3d6b2a', '#4c8032', '#2f5623'])), olive: matte(spots(['#5a7d2c', '#6e9436', '#47652a'])),
  spirit: plainOf('#5cc48a', '#1f6a40'), gold: plainOf('#ffcf5c', '#6a4408'), honey: plainOf('#ffb640', '#a05a10'), meat: plainOf('#a8482c'),
};
export const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, into: THREE.Object3D) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  into.add(o);
  return o;
};
/** A lump: a ball with a rough surface */
export function lump(r: number, seed: number, rough = 0.35, detail = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + (hash(Math.round((x / r) * 50) + seed * 31, Math.round((y / r) * 50) * 7 + Math.round((z / r) * 50)) - 0.5) * rough;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}
export const pole = (r: number, l: number, sides = 7) => new THREE.CylinderGeometry(r * 0.85, r, l, sides);
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
/** A pole from a to b */
export function beam(a: [number, number, number], b: [number, number, number], r: number, m: THREE.Material, into: THREE.Object3D) {
  const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const o = mesh(pole(r, p.distanceTo(q)), m, ...p.clone().add(q).multiplyScalar(0.5).toArray(), into);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize());
  return o;
}
/** Cloth between four corners. It hangs down in the middle. */
export function cloth(c: [number, number, number][], m: THREE.Material, into: THREE.Object3D, sag = 0.3, holes = 0) {
  const g = new THREE.PlaneGeometry(1, 1, 8, 8), p = g.attributes.position, [a, b, d, e] = c.map((v) => new THREE.Vector3(...v));
  for (let i = 0; i < p.count; i++) {
    const [u, v] = [p.getX(i) + 0.5, p.getY(i) + 0.5];
    const at = a.clone().lerp(b, u).lerp(e.clone().lerp(d, u), v);
    at.y -= sag * 16 * u * (1 - u) * v * (1 - v) + holes * hash(i, 3);
    p.setXYZ(i, at.x, at.y, at.z);
  }
  g.computeVertexNormals();
  return mesh(g, m, 0, 0, 0, into);
}
/** Something that only gives a shadow: the roof that the camera does not see */
export const shadowOnly = Object.assign(new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide }), { colorWrite: false, depthWrite: false, shadowSide: THREE.DoubleSide });

// ---------- Things that move ----------
type Live = (time: number) => void;
export const live: Live[] = [];
export function lamp(color: string, power: number, reach: number, at: [number, number, number], into: THREE.Object3D, kind: 'fire' | 'lamps' = 'lamps') {
  const l = new THREE.PointLight(color, power, reach, 1.5);
  l.position.set(...at);
  into.add(l);
  const s = hash(at[0], at[2]) * 9;
  live.push((t) => (l.intensity = power * light[kind] * (0.9 + 0.1 * Math.sin(t * 11 + s) * Math.sin(t * 7.3 + s))));
  return l;
}
export function flames(x: number, y: number, z: number, size: number, n: number, into: THREE.Object3D) {
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt(i / n) * 0.42 * size;
    const f = mesh(new THREE.ConeGeometry(0.19 * size, 0.75 * size, 5), new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(['#ff7a1c', '#ffc040', '#ff5410'][i % 3]).multiplyScalar(2.2) }), x + Math.cos(i * 2.4) * r, y, z + Math.sin(i * 2.4) * r, into);
    f.castShadow = f.receiveShadow = false;
    live.push((t) => { const s = (1.15 - r / size) * (0.7 + 0.5 * Math.abs(Math.sin(Math.floor(t * 12) * 1.7 + i * 2))); f.scale.set(1, s, 1); f.position.y = y + s * 0.34 * size; });
  }
}
export function smoke(x: number, y: number, z: number, into: THREE.Object3D, show: () => number) {
  for (let i = 0; i < 10; i++) {
    const m = new THREE.MeshLambertNodeMaterial({ color: '#efe2d6', transparent: true, depthWrite: false });
    const p = mesh(lump(0.35, i, 0.3), m, 0, 0, 0, into);
    p.castShadow = false;
    live.push((t) => {
      const u = (t * 0.08 + i / 10) % 1;
      p.position.set(x + u * 1.6, y + u * 6, z - u);
      p.scale.setScalar(0.5 + u * 2);
      m.opacity = Math.sin(Math.min(1, u * 1.15) * Math.PI) * 0.3 * show();
      p.visible = m.opacity > 0.01;
    });
  }
}
function embers(x: number, z: number, into: THREE.Object3D) {
  for (let i = 0; i < 12; i++) {
    const e = mesh(box(0.035, 0.035, 0.035), new THREE.MeshBasicNodeMaterial({ color: new THREE.Color('#ff9a30').multiplyScalar(3) }), 0, 0, 0, into);
    e.castShadow = false;
    live.push((t) => { const u = (t * 0.28 + hash(i, 1)) % 1; e.position.set(x + Math.sin(t + i * 2) * 0.3 * u + (hash(i, 2) - 0.5) * 0.8, 0.4 + u * 2.4, z + (hash(i, 3) - 0.5) * 0.6); e.scale.setScalar(1 - u); });
  }
}

// ---------- Furniture ----------
/** The old fire ring: much too big for one family, so the fire fills only its middle */
export function fireRing({ x, z }: { x: number; z: number }, into: THREE.Object3D) {
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2;
    const s = mesh(lump(0.34, i, 0.3), i % 3 ? M.stone : M.soot, x + Math.cos(a) * 1.4, 0.12, z + Math.sin(a) * 1.4, into);
    s.scale.set(1, 0.95 + hash(i, 4) * 0.3, 1);
  }
  mesh(new THREE.CircleGeometry(1.35, 20).rotateX(-Math.PI / 2), matte(spots(['#2c2422', '#3a302c', '#221a1a', '#4a3c36'], 32, 32)), x, 0.06, z, into).castShadow = false;
  for (let i = 0; i < 6; i++) mesh(pole(0.09, 1.15, 6).rotateZ(1.38), M.dark, x, 0.17 + i * 0.03, z, into).rotation.y = i * 1.1;
  flames(x, 0.18, z, 1, 9, into);
  embers(x, z, into);
  lamp('#ffb26a', 24, 14, [x, 2.0, z + 0.3], into, 'fire');
  // The big pot stands low at the side, so it does not hide the Hero behind the fire
  const px = x + 0.85, pz = z + 0.1, iron = new THREE.MeshLambertNodeMaterial({ color: '#4a4040', side: THREE.DoubleSide });
  mesh(new THREE.SphereGeometry(0.44, 12, 7, 0, 6.3, 1.05, 2.1), iron, px, 0.42, pz, into);
  mesh(new THREE.TorusGeometry(0.385, 0.05, 5, 14).rotateX(1.57), iron, px, 0.64, pz, into);
  mesh(new THREE.CircleGeometry(0.36, 12).rotateX(-Math.PI / 2), plainOf('#c8843a', '#3a1c04'), px, 0.58, pz, into);
}
/** The long flat stone at the height of a counter */
export function flatStone(t: Room['table'], into: THREE.Object3D) {
  const g = new THREE.Group();
  g.position.set(t.x, 0, t.z);
  g.rotation.y = (t.turn * Math.PI) / 180;
  into.add(g);
  const top = new THREE.CylinderGeometry(1, 0.93, 0.24, 14, 1), p = top.attributes.position;
  for (let i = 0; i < p.count; i++) { const [x, z] = [p.getX(i), p.getZ(i)], k = (Math.abs(x) ** 4 + Math.abs(z) ** 4) ** -0.25 || 0, l = Math.hypot(x, z); if (l > 0.5) { const s = (k * l) ** 0.75 * (0.97 + hash(Math.round(x * 9), Math.round(z * 9)) * 0.06); p.setX(i, x * s); p.setZ(i, z * s); } }
  top.computeVertexNormals();
  mesh(top, M.flat, 0, 0.86, 0, g).scale.set(t.half, 1, 0.5);
  for (const s of [-0.68, 0.05, 0.7]) mesh(lump(0.42, 8 + s, 0.25), M.stone, s * t.half, 0.35, 0, g).scale.set(1.1, 1, 0.9);
  return g;
}
export function barrel(x: number, y: number, z: number, into: THREE.Object3D, lying = false, r = 0.42) {
  const b = new THREE.Group(), pts = [0.82, 0.96, 1, 0.96, 0.82].map((k, i) => new THREE.Vector2(r * k, (i / 4 - 0.5) * r * 2.3));
  b.position.set(x, y, z);
  mesh(new THREE.LatheGeometry([new THREE.Vector2(0, pts[0].y), ...pts, new THREE.Vector2(0, pts[4].y)], 11), M.wood, 0, 0, 0, b);
  for (const h of [-0.3, 0.3]) mesh(new THREE.CylinderGeometry(r * 1.03, r * 1.03, 0.07, 11), M.dark, 0, h, 0, b);
  if (lying) { b.rotation.x = Math.PI / 2; mesh(pole(0.05, 0.2, 5).rotateX(Math.PI / 2), M.pale, 0, r * 1.15, 0.24, b); }
  into.add(b);
  return b;
}
export function jug(x: number, y: number, z: number, into: THREE.Object3D, m: THREE.Material = M.clay, s = 1) {
  mesh(new THREE.LatheGeometry([[0, 0], [0.13, 0], [0.19, 0.14], [0.15, 0.28], [0.08, 0.34], [0.1, 0.4]].map(([a, b]) => new THREE.Vector2(a * s, b * s)), 9), m, x, y, z, into);
}
export function bowl(x: number, y: number, z: number, into: THREE.Object3D, filled?: THREE.Material) {
  mesh(new THREE.LatheGeometry([[0.05, 0], [0.12, 0.03], [0.16, 0.1]].map(([a, b]) => new THREE.Vector2(a, b)), 9), M.clay, x, y, z, into);
  if (filled) mesh(new THREE.CircleGeometry(0.14, 9).rotateX(-Math.PI / 2), filled, x, y + 0.085, z, into);
}
export function still(x: number, z: number, into: THREE.Object3D) {
  for (let i = 0; i < 6; i++) mesh(lump(0.2, i), M.soot, x + Math.cos(i) * 0.42, 0.12, z + Math.sin(i) * 0.42, into);
  flames(x, 0.1, z, 0.5, 4, into);
  mesh(new THREE.LatheGeometry([[0, 0], [0.36, 0.04], [0.5, 0.28], [0.48, 0.5], [0.28, 0.72], [0.15, 0.82], [0.24, 0.95], [0.22, 1.1], [0.08, 1.28], [0, 1.3]].map(([a, b]) => new THREE.Vector2(a, b)), 14), new THREE.MeshLambertNodeMaterial({ color: '#b8683a' }), x, 0.34, z, into);
  mesh(new THREE.TorusGeometry(0.5, 0.04, 5, 16).rotateX(1.57), M.dark, x, 0.72, z, into);
  beam([x, 1.6, z], [x + 0.75, 1.5, z + 0.1], 0.06, M.copper, into);
  beam([x + 0.75, 1.5, z + 0.1], [x + 0.95, 0.95, z + 0.15], 0.05, M.copper, into);
  lamp('#7dffb0', 7, 5, [x + 0.6, 1.5, z + 0.7], into);
}
/** The bar: the cave wall runs on as a low wall, with the long flat stone on top, a foot rail and high stools */
export type Counter = 'wood' | 'stone';
export function bar(r: Room, into: THREE.Object3D, look: Counter) {
  const { from, to, stools } = r.counter!, z = r.table.z, w = to - from, mid = (from + to) / 2;
  const stone = look === 'stone', high = stone ? 0.24 : 0.16; // the stone is heavier
  const top = new THREE.BoxGeometry(w + 0.1, high, 1, 40, 1, 2), p = top.attributes.position;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i)) > 0.4) p.setZ(i, p.getZ(i) + (hash(Math.round(p.getX(i) * 20), p.getZ(i) > 0 ? 1 : 2) - 0.5) * (stone ? 0.13 : 0.07));
  top.computeVertexNormals();
  if (stone) { // one picture over the whole slab, and the sides take a narrow part of it
    const t = top.attributes.uv, n = top.attributes.normal;
    for (let i = 0; i < t.count; i++) t.setXY(i, (p.getX(i) + Math.abs(n.getX(i)) * p.getZ(i)) / (w + 0.1) + 0.5, Math.abs(n.getY(i)) > 0.5 ? 0.5 - p.getZ(i) * 0.94 : 0.1 + p.getY(i) * 0.8);
  }
  mesh(top, stone ? env(slabTexture(Math.round(w * 48), 48), 1, 1, '#fff0e0', 1.1) : env(slateTexture(64, ['#8a8076', '#a0958a', '#b4a99c', '#c8bdae', '#dad0c0'], 5), 2, 1, '#fff4e4', 1.05), mid, 0.98 - high / 2, z, into);
  mesh(new THREE.BoxGeometry(w - 0.15, 0.84, 0.72, 24, 2, 1), env(rock, 7, 0.65, '#c8b4a4', 1.7), mid, 0.41, z, into);
  for (const [x, y, dz, s] of [[0.25, 0.5, 0.1, 0.62], [0.1, 1.0, -0.35, 0.55], [0.75, 0.2, 0.4, 0.34]]) mesh(lump(s, x * 9, 0.25, 2), M.stone, from + 0.2 + x, y, z + dz, into); // here the wall becomes the counter
  beam([from + 1, 0.2, z + 0.52], [to, 0.2, z + 0.52], 0.045, M.pale, into);
  for (let x = to - 0.15; x > from + 1; x -= 1.55) beam([x, 0.2, z + 0.3], [x, 0.2, z + 0.54], 0.05, M.dark, into);
  for (const x of stools) {
    mesh(new THREE.CylinderGeometry(0.25, 0.22, 0.1, 10), M.hide, x, 0.6, z + 0.85, into);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5; beam([x + Math.cos(a) * 0.24, 0, z + 0.85 + Math.sin(a) * 0.24], [x + Math.cos(a) * 0.1, 0.57, z + 0.85 + Math.sin(a) * 0.1], 0.04, M.dark, into); }
  }
}
/** The cooking place of Borr in the kitchen: a hearth of stones with a pot and a spit. The old fire ring is for the Guests. */
export function hearth(x: number, z: number, into: THREE.Object3D) {
  for (const [dx, y, dz, r] of [[-0.75, 0.3, 0, 0.42], [0.75, 0.3, 0, 0.42], [-0.7, 0.85, -0.1, 0.36], [0.7, 0.85, -0.1, 0.36], [0, 0.5, -0.5, 0.6], [-0.4, 1.3, -0.35, 0.4], [0.4, 1.3, -0.35, 0.4]]) mesh(lump(r, dx * 5 + y, 0.25, 2), y > 0.8 ? M.soot : M.stone, x + dx, y, z + dz, into);
  flames(x, 0.1, z + 0.1, 0.75, 6, into);
  lamp('#ffa050', 11, 6, [x, 1.3, z + 1], into, 'fire');
  const iron = new THREE.MeshLambertNodeMaterial({ color: '#4a4040', side: THREE.DoubleSide });
  beam([x - 0.85, 1.15, z + 0.15], [x + 0.85, 1.15, z + 0.15], 0.035, M.dark, into);
  mesh(new THREE.SphereGeometry(0.3, 12, 7, 0, 6.3, 1.05, 2.1), iron, x - 0.25, 0.78, z + 0.15, into);
  mesh(new THREE.CircleGeometry(0.25, 12).rotateX(-Math.PI / 2), plainOf('#c8843a', '#3a1c04'), x - 0.25, 0.88, z + 0.15, into);
  mesh(lump(0.2, 3, 0.2), M.meat, x + 0.35, 1.12, z + 0.15, into).scale.x = 1.5;
}
/** The pantry. It shows the Ingredients that the Party brought home: almost empty at the start, full after Hunt 2. */
export function pantry(x: number, z: number, step: number, into: THREE.Object3D) {
  for (const y of [0.45, 0.95, 1.45]) mesh(box(1.6, 0.07, 0.42), M.wood, x, y, z, into);
  for (const a of [-1, 1]) for (const b of [-1, 1]) mesh(pole(0.045, 1.55, 5), M.dark, x + a * 0.76, 0.77, z + b * 0.17, into);
  const plum = plainOf('#a84a90'), beetle = plainOf('#3c6470'), egg = plainOf('#dcd8b8'), cap = plainOf('#c8a890'), truffle = plainOf('#8a80b8');
  // Marrow Bone, Sun Plum, Crunch Beetle, Speckled Egg after Hunt 1. Honeycomb, Skullcap, Moon Truffle after Hunt 2.
  const stock: [THREE.Material, number, number, number][] = [[M.bone, -0.5, 1.5, 1], [plum, 0.05, 1.5, 1], [beetle, 0.52, 1.5, 1], [egg, -0.5, 1.0, 1], [M.honey, 0.05, 1.0, 2], [cap, 0.52, 1.0, 2], [truffle, -0.5, 0.5, 2]];
  for (const [m, dx, y, from] of stock) {
    mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.14, 9, 1, true), M.straw, x + dx, y + 0.06, z + 0.04, into); // a basket, also if it is empty
    if (step >= from) for (let i = 0; i < 5; i++) mesh(lump(0.1, i), m, x + dx + Math.cos(i * 1.3) * (i ? 0.11 : 0), y + (i ? 0.13 : 0.2), z + 0.04 + Math.sin(i * 1.3) * (i ? 0.1 : 0), into);
  }
  beam([x - 0.9, 2.1, z], [x + 0.9, 2.1, z], 0.04, M.dark, into);
  if (step >= 1) for (let i = 0; i < 4; i++) beam([x - 0.6 + i * 0.4, 2.1, z + 0.05], [x - 0.6 + i * 0.4, 1.75, z + 0.1], 0.07, i % 2 ? M.green : M.olive, into); // Ghost Fern
}
/** A shelf with the bottles and jugs of a Hero */
export function shelf(x: number, z: number, w: number, d: number, items: 'spirit' | 'jugs' | 'snacks', into: THREE.Object3D) {
  for (const y of [0.5, 1.02]) mesh(box(w, 0.08, d), M.wood, x, y, z, into);
  for (const a of [-1, 1]) for (const b of [-1, 1]) mesh(pole(0.045, 1.05, 5), M.dark, x + a * (w / 2 - 0.06), 0.52, z + b * (d / 2 - 0.06), into);
  const n = Math.max(2, Math.round(Math.max(w, d) / 0.3));
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n - 0.5, [px, pz] = w > d ? [x + u * w, z] : [x, z + u * d];
    if (items === 'spirit') jug(px, 1.06, pz, into, i % 3 ? M.spirit : M.clay, 0.65 + hash(i, 2) * 0.3);
    else if (items === 'jugs') jug(px, 1.06, pz, into, M.clay, 0.7 + hash(i, 2) * 0.3);
    else mesh(lump(0.1, i), i % 2 ? M.meat : M.fur, px, 1.14, pz, into);
  }
}
/** The worktable of Tikk, with a plan that is too big for it */
export function workTable(x: number, z: number, w: number, d: number, into: THREE.Object3D) {
  mesh(box(w, 0.13, d), M.wood, x, 0.84, z, into);
  for (const a of [-1, 1]) for (const b of [-1, 1]) mesh(pole(0.07, 0.8, 5), M.dark, x + a * (w / 2 - 0.1), 0.4, z + b * (d / 2 - 0.1), into);
  mesh(box(w * 0.55, 0.02, d * 0.5), M.fur, x - w * 0.12, 0.92, z + d * 0.16, into);
  const c: [number, number] = [x + w * 0.2, z - d * 0.2];
  mesh(new THREE.TorusGeometry(0.17, 0.05, 5, 9).rotateX(1.57), M.straw, c[0], 0.96, c[1], into);
  for (let i = 0; i < 4; i++) beam([c[0] - 0.16 + i * 0.1, 0.94, c[1] + 0.26], [c[0] - 0.12 + i * 0.1, 1.25, c[1] + 0.2], 0.018, M.bone, into);
  mesh(lump(0.13, 2), M.stone, x - w * 0.3, 0.98, z - d * 0.3, into);
}
/** The Menu Board. Each Dish has a place, and an unknown one shows only an outline. */
export function menuBoard(b: Room['board'], known: number, into: THREE.Object3D, legs: boolean) {
  const g = new THREE.Group();
  g.position.set(b.x, 0, b.z);
  g.rotation.set(-0.1, (b.turn * Math.PI) / 180, 0);
  into.add(g);
  const c = Object.assign(document.createElement('canvas'), { width: 84, height: 56 }), p = c.getContext('2d')!;
  p.fillStyle = '#2e2420'; p.fillRect(0, 0, 84, 56);
  for (let i = 0; i < 90; i++) { p.fillStyle = i % 2 ? '#3a2e28' : '#261c1a'; p.fillRect(hash(i, 1) * 84, hash(i, 2) * 56, 5, 1); }
  const color = ['#e8dcc0', '#c86aa0', '#ffb640', '#b06a30', '#a8c8e0', '#6ad898', '#e08858', '#d8d0f0'];
  for (let i = 0; i < 8; i++) {
    const [x, y] = [5 + (i % 4) * 20, 6 + Math.floor(i / 4) * 25];
    const on = [0, 1, 3, 5, 4, 2, 6, 7].indexOf(i) < known;
    p.fillStyle = on ? color[i] : '#6a5a50';
    const px = (a: number, d: number, w: number, h: number) => p.fillRect(x + a, y + d, w, h);
    if (on) { px(3, 4, 8, 7); px(1, 6, 12, 3); p.fillStyle = '#f0e4c4'; px(1, 14, 12, 1); px(3, 16, 8, 1); }
    else { px(3, 3, 8, 1); px(3, 11, 8, 1); px(1, 5, 1, 5); px(12, 5, 1, 5); px(4, 15, 6, 1); }
  }
  const t = new THREE.CanvasTexture(c);
  Object.assign(t, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false });
  const face = new THREE.MeshLambertNodeMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.35 });
  mesh(box(1.86, 1.3, 0.1), M.wood, 0, 1.72, -0.07, g);
  mesh(new THREE.PlaneGeometry(1.68, 1.12), face, 0, 1.72, 0.01, g);
  for (const s of [-1, 1]) { mesh(pole(0.07, legs ? 2.6 : 1.5, 6), M.dark, s * 0.95, legs ? 1.3 : 1.72, 0, g); mesh(lump(0.1, 3), M.bone, s * 0.95, legs ? 2.62 : 2.5, 0, g); }
}
/** A seat at the fire: a stump, or a flat stone with a fur */
export function seat(x: number, z: number, i: number, into: THREE.Object3D) {
  if (i % 2) mesh(pole(0.27, 0.34, 9), M.dark, x, 0.17, z, into), mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.02, 9), M.pale, x, 0.35, z, into);
  else mesh(lump(0.34, i, 0.2), M.stone, x, 0.14, z, into).scale.set(1, 0.6, 0.9), mesh(new THREE.CylinderGeometry(0.28, 0.33, 0.06, 8), i % 4 ? M.hide : M.fur, x, 0.35, z, into);
}

// ---------- One visible thing for each finished Quest ----------
export const QUEST_THING: Record<number, string> = {
  1: 'Granny Ash: a soft seat with a back at the fire. She sits down now.',
  2: 'Pebble: a stone bench that only he can carry. The bigger Snack bag hangs at Tikk.',
  3: 'Sella: shell lamps over the barrels of Ulf.',
  4: 'Mulch: the seat for the dead, with a bowl that never gets empty.',
  5: 'The Stranger: the bare Golden Rib on the old hook over the counter.',
};
export type Thing = 'seat' | 'bench' | 'bag' | 'lamps' | 'bowl' | 'rib';
/** How much each thing glows, 0 to 1. main.ts sets it. */
export const glow: Record<Thing, number> = { seat: 0, bench: 0, bag: 0, lamps: 0, bowl: 0, rib: 0 };
export const shells = { on: true };
/** Where each thing is, half of its width, where a Hero stands to use it, and what happens when a Hero uses it. Without `use`, it only shines when it is new. The texts are notes for the prototype. */
export function things(r: Room): Record<Thing, { n: number; at: [number, number, number]; wide: number; use?: string; from?: [x: number, z: number] }> {
  const { mulch, ash } = r.seat, a = Math.atan2(r.fire.z - mulch.z, r.fire.x - mulch.x) + 1.25, { tikk, ulf } = r.hero;
  return {
    seat: { n: 1, at: [ash.x, 0.6, ash.z], wide: 0 },
    bench: { n: 2, at: [r.bench.x, 0.4, r.bench.z], wide: r.bench.half },
    bag: { n: 2, at: [tikk.x + 0.6, 1.4, tikk.z - 1.05], wide: 0, from: [tikk.x + 0.1, tikk.z - 0.9], use: 'Bigger Snack bag: more Snacks for each Hunt' },
    lamps: { n: 3, at: [ulf.x, 2.3, ulf.z - 1.9], wide: 1.3, from: [ulf.x, ulf.z - 0.5], use: 'Shell lamps: on and off' },
    bowl: { n: 4, at: [mulch.x + Math.cos(a) * 0.55, 0.35, mulch.z + Math.sin(a) * 0.55], wide: 0, from: [mulch.x + 0.9, mulch.z - 0.8], use: 'Seat for the dead: room for a fifth Dish at the Meal' },
    rib: { n: 5, at: [r.hook.x, r.hook.y - 0.2, r.hook.z + 0.35], wide: 1, from: [r.hook.x, r.hero.ulf.z - 0.5], use: 'The bare Golden Rib: only a trophy' },
  };
}
/** Makes all parts of a thing glow in a slow beat, with a few sparks. The sparks also work without WebGL. */
function shine(g: THREE.Group, name: Thing, r: Room) {
  const parts: [THREE.MeshLambertNodeMaterial, number][] = [];
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const { userData } = o.material, m = (o.material = o.material.clone()) as THREE.MeshLambertNodeMaterial;
    m.userData = userData; // clone() breaks the texture in it, which soft.ts needs
    const own = m.emissive.getHex() ? m.emissiveIntensity : 0;
    if (!own) m.emissive.set('#ffa53c');
    parts.push([m, own]);
  });
  const { at: [x, y, z], wide } = things(r)[name];
  const beat = (t: number) => glow[name] * (0.6 + 0.4 * Math.sin(t * 2.6));
  live.push((t) => { for (const [m, own] of parts) m.emissiveIntensity = own ? (name === 'lamps' && !shells.on ? 0.04 : own * (1 + beat(t) * 0.5)) : beat(t) * 0.3; });
  for (let i = 0; i < 5; i++) {
    const s = mesh(box(0.05, 0.05, 0.05), new THREE.MeshBasicNodeMaterial({ color: new THREE.Color('#ffe09a').multiplyScalar(2) }), x, y, z, g);
    s.castShadow = s.receiveShadow = false;
    live.push((t) => { const u = (t * 0.4 + i / 5) % 1; s.position.set(x + (hash(i, 31) - 0.5) * (0.7 + wide * 2), y - 0.1 + u * 0.8, z + 0.25 + (hash(i, 32) - 0.5) * 0.3); s.scale.setScalar(Math.sin(u * Math.PI) * Math.min(1, glow[name] * 1.6)); s.visible = glow[name] > 0.02; });
  }
}
export function questThing(n: number, r: Room, room: THREE.Object3D) {
  const into = new THREE.Group();
  room.add(into);
  questParts(n, r, into);
  shine(into, (['seat', 'bench', 'lamps', 'bowl', 'rib'] as const)[n - 1], r);
}
function questParts(n: number, r: Room, into: THREE.Group) {
  if (n === 1) {
    const { x, z, heading } = r.seat.ash, g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = (-heading * Math.PI) / 180 + Math.PI / 2;
    into.add(g); // the front is +z
    mesh(box(0.8, 0.3, 0.7), M.dark, 0, 0.15, 0, g);
    mesh(lump(0.36, 4, 0.1), M.fur, 0, 0.34, 0.05, g).scale.set(1.1, 0.4, 1);
    mesh(box(0.78, 0.62, 0.1), M.red, 0, 0.62, -0.34, g).rotation.x = -0.18;
    for (const s of [-1, 1]) { mesh(pole(0.05, 1.05, 6), M.bone, s * 0.4, 0.55, -0.36, g).rotation.x = -0.18; mesh(lump(0.1, 1), M.bone, s * 0.4, 1.08, -0.45, g); }
  } else if (n === 2) {
    const b = r.bench;
    mesh(box(b.half * 2, 0.17, 0.5), M.flat, b.x, 0.36, b.z, into).rotation.y = 0.02;
    for (const s of [-1, 1]) mesh(lump(0.28, s + 3, 0.2), M.stone, b.x + s * b.half * 0.7, 0.14, b.z, into);
    const t = r.hero.tikk, bag = new THREE.Group();
    beam([t.x + 1.05, 0, t.z - 1.1], [t.x + 1.0, 1.9, t.z - 1.1], 0.05, M.dark, into.parent!);
    beam([t.x + 1.0, 1.85, t.z - 1.1], [t.x + 0.55, 1.95, t.z - 1.05], 0.04, M.dark, into.parent!);
    mesh(lump(0.32, 6, 0.15), M.hide, t.x + 0.6, 1.4, t.z - 1.05, bag).scale.set(0.9, 1.15, 0.8);
    mesh(new THREE.TorusGeometry(0.13, 0.04, 5, 8).rotateX(1.57), M.red, t.x + 0.6, 1.74, t.z - 1.05, bag);
    into.parent!.add(bag);
    shine(bag, 'bag', r);
  } else if (n === 3) {
    const u = r.hero.ulf, [x0, x1, z0] = [u.x - 1.4, u.x + 1.3, u.z - 1.9];
    for (let i = 0; i < 7; i++) {
      const k = i / 6, x = x0 + (x1 - x0) * k, y = 2.75 - Math.sin(k * Math.PI) * 0.45;
      if (i) { const j = (i - 1) / 6; beam([x0 + (x1 - x0) * j, 2.75 - Math.sin(j * Math.PI) * 0.45, z0], [x, y, z0], 0.015, M.dark, into); }
      const s = mesh(lump(0.12, i, 0.15), new THREE.MeshLambertNodeMaterial({ color: ['#ffe0a8', '#ffc8b0', '#c8ecf0'][i % 3], emissive: ['#e08a30', '#d06848', '#48a0b0'][i % 3], emissiveIntensity: 1.6 }), x, y - 0.15, z0, into);
      s.castShadow = false;
    }
    const l = lamp('#ffc890', 11, 6, [(x0 + x1) / 2, 2, z0 + 0.7], into);
    live.push(() => { if (!shells.on) l.intensity = 0; });
  } else if (n === 4) {
    const { x, z } = r.seat.mulch;
    mesh(lump(0.38, 2, 0.15), M.soot, x, 0.15, z, into).scale.set(1, 0.6, 1);
    mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.06, 8), M.green, x, 0.38, z, into);
    const a = Math.atan2(r.fire.z - z, r.fire.x - x) + 1.25, [bx, bz] = [x + Math.cos(a) * 0.55, z + Math.sin(a) * 0.55];
    mesh(pole(0.17, 0.3, 8), M.dark, bx, 0.15, bz, into);
    bowl(bx, 0.3, bz, into, M.spirit);
    lamp('#70ffb4', 4, 3, [bx, 0.8, bz], into);
  } else if (n === 5) {
    const h = r.hook, g = new THREE.Group();
    g.position.set(h.x, h.y, h.z);
    g.rotation.y = (h.turn * Math.PI) / 180;
    into.add(g);
    mesh(new THREE.TorusGeometry(1.05, 0.11, 6, 14, 2.3), M.gold, 0, -0.95, 0.35, g).rotation.z = 0.42;
    for (const s of [-1, 1]) mesh(lump(0.17, 5, 0.2), M.gold, Math.cos(1.57 + s * 1.15) * 1.05, -0.95 + Math.sin(1.57 + s * 1.15) * 1.05, 0.35, g);
    lamp('#ffd070', 5, 4, [h.x, h.y - 0.3, h.z + 1], into);
  }
}
/** The old hook, which nobody noticed */
export function hook(h: Room['hook'], into: THREE.Object3D) {
  const g = new THREE.Group();
  g.position.set(h.x, h.y, h.z);
  g.rotation.y = (h.turn * Math.PI) / 180;
  into.add(g);
  mesh(new THREE.TorusGeometry(0.12, 0.045, 5, 8, 4), M.soot, 0, 0, 0.25, g).rotation.set(0, 1.57, 2);
}
/** The table at the feast: the King Rib and a bowl for everyone */
export function feast(r: Room, into: THREE.Object3D) {
  const g = new THREE.Group();
  g.position.set(r.table.x, 0.98, r.table.z);
  g.rotation.y = (r.table.turn * Math.PI) / 180;
  into.add(g);
  mesh(lump(0.5, 7, 0.2, 2), M.meat, 0, 0.18, 0, g).scale.set(1.5, 0.6, 0.62);
  for (let i = 0; i < 4; i++) mesh(new THREE.TorusGeometry(0.42, 0.055, 5, 9, 2.4), M.bone, -0.5 + i * 0.33, 0.14, 0, g).rotation.set(0.3, 1.45, 0);
  for (const s of [-1, 1]) for (const k of [0.68, 0.86]) bowl(s * k * r.table.half, 0, (k - 0.77) * 2.2, g, [M.honey, M.spirit, M.meat, M.fur][(s > 0 ? 2 : 0) + (k > 0.7 ? 1 : 0)]);
}
/** The empty bowl of the Stranger, after the feast */
export function emptyBowl(r: Room, into: THREE.Object3D) {
  const { x, z } = r.seat.stranger;
  if (r.counter) bowl(x, 0.98, r.table.z + 0.2, into); else bowl(x, 0.38, z, into);
}
