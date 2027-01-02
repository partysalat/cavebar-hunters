// PROTOTYPE - throwaway (JK-37). The three rooms: shell, outside and where the furniture stands.
import * as THREE from 'three/webgpu';
import { hash } from '../../src/draw/index.ts';
import { earthTexture, fbm, floorTexture, rockTexture } from './env.ts';
import { bar, barrel, beam, box, cloth, emptyBowl, env, feast, fireRing, flatStone, hearth, hook, jug, lamp, live, lump, M, matte, menuBoard, mesh, pantry, pole, questThing, rock, seat, shadowOnly, shelf, spots, still, workTable, bowl, type Counter } from './props.ts';
import { guestSpot, GUEST_NAMES, isHere, ROOMS, type Room, type VariantId } from './rooms.ts';
import type { Mood } from './stage.ts';

export interface Built { group: THREE.Group; cover: THREE.Group; shown: { roof: number } }
export const MOODS: Record<VariantId, Record<'day' | 'evening', Mood>> = {
  A: {
    day: { sun: '#ffe2b4', power: 5.5, from: [-4.5, 8, 9], sky: '#b8c4e0', earth: '#8a6a50', fill: 1.9, fire: 1, lamps: 1, air: '#0b0709', tint: '#ffe8cc' },
    evening: { sun: '#8a9cff', power: 0.8, from: [6, 8, 8], sky: '#a8a0c4', earth: '#8a6450', fill: 1.85, fire: 1.35, lamps: 1.3, air: '#07060c', tint: '#ffdcc0' },
  },
  B: {
    day: { sun: '#ffd9a0', power: 4.6, from: [7, 8, 6], sky: '#d0c8c0', earth: '#a07850', fill: 1.9, fire: 0.9, lamps: 1, air: '#0e0908', tint: '#ffe8cc' },
    evening: { sun: '#8a9cff', power: 0.7, from: [7, 8, 6], sky: '#aca0b8', earth: '#8a6450', fill: 1.85, fire: 1.35, lamps: 1.4, air: '#08060a', tint: '#ffdcc0' },
  },
  get D() { return this.A; },
  C: {
    day: { sun: '#ffe6c4', power: 3.3, from: [-8, 9, 6], sky: '#dfe4f4', earth: '#a08c78', fill: 2.1, fire: 0.7, lamps: 0.7, air: '#d9b898', tint: '#fff0dc' },
    evening: { sun: '#ff9a5c', power: 1.5, from: [-10, 4.5, 5], sky: '#a8a4d0', earth: '#8c6c5c', fill: 2.0, fire: 1.3, lamps: 1.3, air: '#4c3a52', tint: '#ffe0c8' },
  },
};

const quiet = (o: THREE.Mesh) => { o.castShadow = false; return o; };
const planks = () => {
  // Boards along x, with dark gaps and nails
  const t = spots(['#6e4a2c', '#7c5634', '#644226', '#734e30'], 64, 64, 1);
  const d = t.image.data as Uint8Array;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const row = y >> 3, k = 0.82 + hash(row, 9) * 0.3, gap = y % 8 === 0 || (x + row * 23) % 64 === 0;
    const c = [[110, 76, 46], [124, 86, 52], [98, 68, 40]][Math.floor(hash(x >> 3, row * 7 + (y % 8 > 4 ? 1 : 0)) * 3)];
    d.set(gap ? [38, 24, 18, 255] : [c[0] * k, c[1] * k, c[2] * k, 255], (y * 64 + x) * 4);
  }
  t.repeat.set(4, 1.9);
  return t;
};
const ground = (into: THREE.Object3D, tint: string, bright = 1) => {
  const f = floorTexture(256, 256, 21);
  for (const t of [f.color, f.normal]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  quiet(mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), env(f, 6, 6, tint, bright), 0, -0.04, 0, into));
};
const PATH = new THREE.MeshLambertNodeMaterial({ color: '#b08658', side: THREE.DoubleSide });
/** The light earth of the path, as a band along points */
function path(pts: [number, number][], into: THREE.Object3D) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0.01, z))), n = pts.length * 10, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const p = curve.getPoint(i / n), t = curve.getTangent(i / n), [a, b] = [1 + hash(i, 1) * 0.16, 1 + hash(i, 2) * 0.16];
    pos.push(p.x + t.z * a, 0.01, p.z - t.x * a, p.x - t.z * b, 0.01, p.z + t.x * b);
    if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
  }
  const g = new THREE.BufferGeometry().setIndex(idx).setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  quiet(mesh(g, PATH, 0, 0, 0, into));
}
function tree(x: number, z: number, i: number, into: THREE.Object3D) {
  const [size, tall] = [1.1 + hash(i, 13), 1.6 + hash(i, 14) * 1.8], leaves = hash(i, 16) < 0.6 ? M.green : M.olive;
  mesh(pole(0.28 * size, tall, 6), M.dark, x, tall / 2, z, into);
  mesh(lump(size * 1.1, i, 0.5, 2), leaves, x, tall + size * 0.5, z, into);
  mesh(lump(size * 0.7, i + 1, 0.5, 2), leaves, x + size * 0.4, tall + size * 1.2, z - 0.1, into);
}
const bush = (x: number, z: number, r: number, i: number, into: THREE.Object3D) => mesh(lump(r, i, 0.5, 2), i % 2 ? M.green : M.olive, x, r * 0.5, z, into).scale.set(1.25, 0.9, 1.1);
function wilds(into: THREE.Object3D, free: (x: number, z: number) => boolean) {
  for (let i = 0, n = 0; i < 400 && n < 75; i++) {
    const [x, z] = [(hash(i, 11) - 0.5) * 70, -24 + hash(i, 12) * 66];
    if (!free(x, z)) continue;
    n++;
    if (hash(i, 15) < 0.2) mesh(lump(0.5 + hash(i, 3) * 0.7, i), M.stone, x, 0.2, z, into); else tree(x, z, i, into);
  }
}
const tusk = (x: number, z: number, s: number, h: number, into: THREE.Object3D) => { // a big bone that leans to the middle of the door
  for (let i = 0; i < 6; i++) { const [a, b] = [i / 6, (i + 1) / 6], f = (u: number): [number, number, number] => [x + s * (0.1 + Math.sin(u * 2.2) * 0.28 - u * u * 0.75), u * h, z]; beam(f(a), f(b), 0.17 * (1 - a * 0.65), M.bone, into); }
};
/** A light that is always on: a bowl with fat on a post */
const torch = (x: number, y: number, z: number, into: THREE.Object3D, power = 9) => {
  mesh(new THREE.CylinderGeometry(0.15, 0.08, 0.14, 8), M.clay, x, y, z, into);
  lamp('#ffb060', power, 6.5, [x, y + 0.35, z + 0.25], into);
  const f = quiet(mesh(new THREE.ConeGeometry(0.07, 0.26, 5), new THREE.MeshBasicNodeMaterial({ color: new THREE.Color('#ffc040').multiplyScalar(2.2) }), x, y + 0.2, z, into));
  live.push((t) => f.scale.set(1, 0.8 + 0.3 * Math.abs(Math.sin(Math.floor(t * 12) * 1.9 + x)), 1));
};

// ---------- A: the cave under the storm rock ----------
const edge = (a: number, w: number, d: number, n: number) => (Math.abs(Math.cos(a) / w) ** n + Math.abs(Math.sin(a) / d) ** n) ** (-1 / n);
/** A wall of rock around the floor: it leans over the room, and its top is solid rock that runs out into the dark */
function rockShell(r: Room, high: (sin: number, x: number) => number, m: THREE.Material, into: THREE.Object3D, wide = 7, bulge = (_a: number) => 0) {
  const [N, rows] = [120, 9], pts: number[] = [], uvs: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2, k = edge(a, r.w + 0.15, r.d + 0.1, r.round) + bulge(a), [cx, cz] = [Math.cos(a), Math.sin(a)], h = high(cz, cx * k);
    for (let j = 0; j <= rows + 4; j++) {
      const up = Math.min(1, j / rows), out = Math.max(0, j - rows), I = i % N, short = cz > 0 ? 1 - 0.9 * THREE.MathUtils.smoothstep(cz, 0.1, 0.5) : 1; // no rock over the yard
      const rough = (fbm(I * 0.33, j * 0.55, 5, 1e6, 3) - 0.5) * 0.95;
      const s = k + rough * (j === 0 ? 0.3 : 1) - Math.sin(up * 1.6) * 0.22 + [0, 0.45, 1.3, 3, wide][out] * short;
      const y = h * up * (1 + (fbm(I * 0.2, 3, 9, 1e6, 2) - 0.5) * 0.35) + (out > 1 ? rough * 0.7 + out * 0.12 : 0) * Math.min(1, h);
      pts.push(cx * s, y - 0.05, cz * s);
      uvs.push((i / N) * 15, (j < rows ? up * h : h + [0, 0.5, 1.4, 3, wide][out]) / 2.1);
    }
  }
  const R = rows + 5;
  for (let i = 0; i < N; i++) for (let j = 0; j < R - 1; j++) { const a = i * R + j, b = a + R; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry().setIndex(idx).setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return mesh(g, m, 0, 0, 0, into);
}
/** The cave without furniture, for A and D */
function cave(r: Room, g: THREE.Group, cover: THREE.Group) {
  ground(g, '#a8b488', 0.9);
  path([[r.door.x, r.door.z + 0.4], [r.door.x - 0.2, 7], [0.4, 11], [-2, 17], [0, 24], [3, 32]], g);
  quiet(mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2).scale(r.w + 0.9, 1, r.d + 0.7), env(earthTexture(230, 160, ['#5c4028', '#71502f', '#85603a', '#987046', '#a98054'], 4), 1, 1, '#ffffff', 1.15), 0, 0.02, 0, g));
  const door = (x: number) => Math.abs(x - r.door.x) < r.door.gap / 2 + 0.25;
  const wall = env(rockTexture(128, 23, 4, 0.16), 0.8, 0.8, '#c8b4a4', 1.5, THREE.DoubleSide);
  const smooth = (v: number) => THREE.MathUtils.smoothstep(v, -0.02, 0.42);
  const at = r.nook ? Math.atan2(r.nook.z, r.nook.x) + Math.PI * 2 : 0, bulge = (a: number) => (r.nook ? 2.1 * Math.exp(-(((a - at) / 0.23) ** 2)) : 0);
  const low = (s: number, x: number) => (r.nook && x > r.w + 0.4 ? 1 - 0.85 * THREE.MathUtils.smoothstep(s, -0.42, -0.3) : 1); // the camera looks over the front wall of the pantry
  rockShell(r, (s, x) => (s > 0 && door(x) ? 0.02 : 3.5 - 3.1 * smooth(s)) * low(s, x), wall, g, 7, bulge);
  // The outside, which the camera of the game never sees: the full front and the top of the rock
  rockShell(r, (s, x) => (s > 0 && door(x) ? 0.02 : s > 0 ? 3.2 : 0.3), wall, cover, 2.5, bulge);
  const dome = lump(1, 4, 0.12, 4), dp = dome.attributes.position;
  for (let i = 0; i < dp.count; i++) { const k = 1 + (fbm(dp.getX(i) * 3 + 9, dp.getZ(i) * 3 + 9, 7, 1e6, 3) - 0.5) * 0.7; dp.setXYZ(i, dp.getX(i) * k, Math.max(0, dp.getY(i) * k), dp.getZ(i) * k); }
  dome.computeVertexNormals();
  mesh(dome, env(rockTexture(128, 23, 4, 0.16), 6, 4, '#c8b4a4', 1.5, THREE.DoubleSide), -0.3, 2.9, -2.4, cover).scale.set(10.5, 4.2, 7.6);
  // The roof gives a shadow, with a hole for the smoke. The sun through the hole falls on the Menu Board.
  const roof = new THREE.Shape([[-14, -12], [14, -12], [14, r.door.z + 1], [-14, r.door.z + 1]].map(([x, z]) => new THREE.Vector2(x, z)));
  roof.holes.push(new THREE.Path(Array.from({ length: 12 }, (_, i) => new THREE.Vector2(1.6 - 0 + Math.cos(-i / 1.91) * (0.95 + hash(i, 1) * 0.35), -0.3 + Math.sin(-i / 1.91) * 0.9))));
  mesh(new THREE.ShapeGeometry(roof).rotateX(Math.PI / 2), shadowOnly, 0, 3.4, 0, g);
  for (const [x0, x1] of [[-9, r.door.x - 1.2], [r.door.x + 1.2, 9]]) mesh(box(x1 - x0, 3.6, 0.2), shadowOnly, (x0 + x1) / 2, 1.8, r.door.z + 0.5, g);
  // Door: two tusks and a hide that is pulled to the side
  for (const s of [-1, 1]) tusk(r.door.x + s * 1.25, r.door.z + 0.25, s, 2.7, g);
  cloth([[r.door.x - 1.35, 2.45, r.door.z + 0.35], [r.door.x - 0.7, 2.5, r.door.z + 0.35], [r.door.x - 1.0, 0.25, r.door.z + 0.3], [r.door.x - 1.45, 0.2, r.door.z + 0.3]], M.red, cover, -0.1);
  mesh(box(2.0, 0.03, 1.0), M.hide, r.door.x, 0.045, r.door.z - 1.1, g);
  for (let i = 0; i < 16; i++) { const a = -0.3 + (i / 16) * 3.7; if (!door(Math.cos(a) * 7.6)) bush(Math.cos(a) * (8.3 + hash(i, 5) * 2), Math.sin(a) * (r.d + 2.2 + hash(i, 6) * 1.6), 0.3 + hash(i, 7) * 0.5, i, g); }
  wilds(g, (x, z) => z > 10 && Math.abs(x) > 4.5);
  for (let i = 0; i < 9; i++) mesh(lump(0.25 + hash(i, 8) * 0.25, i), M.stone, r.door.x + (i % 2 ? 1.9 : -1.9) + hash(i, 9) * 0.4, 0.1, r.door.z + 1.1 + i * 0.5, g);
}
function roomA(r: Room, g: THREE.Group, cover: THREE.Group) {
  cave(r, g, cover);
  // Ulf: barrels in the right niche
  for (const [x, y, z] of [[5.45, 0.49, -2.3], [5.0, 0.49, -3.05], [5.25, 1.44, -2.7]]) barrel(x, y, z, g);
  jug(4.25, 0.03, -2.9, g); jug(5.9, 0.03, -1.6, g, M.clay, 1.2);
  workTable(5.2, 1.5, 0.95, 1.8, g);
  still(-5.5, -2.0, g);
  shelf(-4.3, -3.25, 1.2, 0.4, 'spirit', g);
  for (let i = 0; i < 5; i++) beam([-5.5 + i * 0.35, 2.9, -3.3], [-5.5 + i * 0.35, 2.35 - hash(i, 2) * 0.3, -3.3], 0.06, i % 2 ? M.green : M.olive, g); // herbs to dry
  for (let i = 0; i < 4; i++) { const x = -3.1 + i * 0.42; beam([x, 2.95, -3.7], [x, 2.55, -3.7], 0.015, M.dark, g); mesh(lump(0.15, i), i % 2 ? M.meat : M.bone, x, 2.4, -3.65, g).scale.y = 1.5; } // meat over the place of Borr
  beam([-3.3, 2.95, -3.7], [-1.6, 2.95, -3.7], 0.05, M.dark, g);
  torch(3.9, 2.0, -3.5, g, 12); torch(5.9, 1.5, 0.15, g, 9);
  menuBoardLight(r, g);
}
// ---------- D: the same cave with a counter, a kitchen behind it and a pantry ----------
function roomD(r: Room, g: THREE.Group, cover: THREE.Group, step: number, counter: Counter) {
  cave(r, g, cover);
  quiet(mesh(new THREE.CircleGeometry(2.7, 24).rotateX(-Math.PI / 2), env(rock, 2, 2, '#c8a888', 1.6), r.nook!.x + 0.1, 0.03, r.nook!.z, g));
  bar(r, g, counter);
  const on = 0.98, z = r.table.z;
  for (const [x, m] of [[-1.9, M.honey], [1.3, M.honey], [-0.7, undefined]] as const) bowl(x, on, z + 0.2, g, m);
  mesh(box(0.5, 0.12, 0.5), M.dark, 1.95, on + 0.05, z - 0.05, g); barrel(1.95, on + 0.4, z - 0.05, g, true, 0.28); // the barrel with the tap
  jug(-0.15, on, z - 0.15, g, M.clay, 0.8);
  // Borr, back left: the hearth, meat, a board with food for the counter, and wood for the fire
  hearth(-3.95, -3.85, g);
  beam([-5.0, 2.75, -4.05], [-2.8, 2.75, -4.2], 0.05, M.dark, g);
  for (let i = 0; i < 5; i++) { const x = -4.8 + i * 0.45; beam([x, 2.75, -4.1], [x, 2.4, -4.1], 0.015, M.dark, g); mesh(lump(0.15, i), i % 2 ? M.meat : M.bone, x, 2.25, -4.05, g).scale.y = 1.5; }
  mesh(box(0.7, 0.06, 0.4), M.pale, -3.1, 1.0, z - 0.05, g); mesh(lump(0.16, 2), M.meat, -3.05, 1.1, z - 0.05, g).scale.x = 1.5;
  for (let i = 0; i < 3; i++) bowl(-4.4 + i * 0.4, on, z - 0.05, g, i % 2 ? M.honey : undefined);
  for (let i = 0; i < 6; i++) { const y = 0.13 + Math.floor(i / 3) * 0.22, zz = -2.9 + (i % 3) * 0.27 + (i > 2 ? 0.1 : 0); beam([-5.65, y, zz], [-4.8, y, zz], 0.12, i % 2 ? M.wood : M.dark, g); }
  // Ulf, at the counter: the barrels are behind him
  mesh(box(1.9, 0.25, 0.55), M.dark, 1.9, 0.15, -3.75, g);
  for (const [x, y] of [[1.45, 0.68], [2.3, 0.68], [1.87, 1.38]]) barrel(x, y, -3.75, g, true, 0.38);
  // Orm, back right, next to the pantry: the still, his drinks and herbs
  still(4.9, -3.3, g);
  shelf(3.25, -4.05, 1.1, 0.36, 'spirit', g);
  for (let i = 0; i < 5; i++) beam([3.6 + i * 0.35, 2.9, -3.95], [3.6 + i * 0.35, 2.35 - hash(i, 2) * 0.3, -3.95], 0.06, i % 2 ? M.green : M.olive, g);
  // Tikk, at the right wall
  workTable(5.3, 1.5, 0.95, 1.8, g);
  // Pantry
  pantry(7.0, -3.5, step, g);
  jug(7.7, 0.03, -2.4, g, M.clay, 1.3); mesh(lump(0.34, 5, 0.15), M.hide, 7.75, 0.28, -2.9, g); // a big jug and a sack
  torch(6.0, 1.9, -3.75, g, 9); torch(0.2, 2.1, -4.4, g, 8); torch(-5.75, 1.5, -0.3, g, 6); torch(5.9, 1.5, 0.15, g, 9);
  menuBoardLight(r, g);
}
const menuBoardLight = (r: Room, into: THREE.Object3D) => void lamp('#ffd8a0', 3.5, 3.5, [r.board.x, 2.3, r.board.z + 1.3], into);

// ---------- B: a long hall of wood, built around the stones ----------
function roomB(r: Room, g: THREE.Group, cover: THREE.Group) {
  const { w, d, door } = r;
  ground(g, '#b0b890', 1);
  path([[8.4, 1.1], [11, 1.2], [15, 1.6], [20, 0.5], [27, 3], [36, 1]], g);
  const boards = quiet(mesh(new THREE.PlaneGeometry(w * 2 + 0.6, d * 2 + 0.6).rotateX(-Math.PI / 2), new THREE.MeshLambertNodeMaterial({ map: planks() }), 0, 0.02, 0, g));
  boards.receiveShadow = true;
  quiet(mesh(new THREE.CircleGeometry(2.5, 24).rotateX(-Math.PI / 2), env(rock, 2, 2, '#c8a888', 2), r.fire.x, 0.035, r.fire.z, g)); // stone around the fire
  // Logs. The front wall is only a low edge, so the camera sees over it.
  const log = (x: number, z: number, h: number, i: number, into: THREE.Object3D) => mesh(pole(0.19, h * (0.95 + hash(i, 2) * 0.1), 7), [M.wood, M.dark, M.wood, M.pale][Math.floor(hash(i, 5) * 3.3)], x, h / 2, z, into);
  for (let i = 0; i <= 48; i++) {
    const x = -w - 0.1 + (i / 48) * (w * 2 + 0.2);
    if (Math.abs(x - r.table.x) > 1.75) log(x, -d - 0.25, 3.3, i, g);
    log(x, d + 0.3, 0.42, i + 50, g);
    log(x, d + 0.3, 3.1, i + 50, cover);
  }
  for (let i = 0; i <= 19; i++) {
    const z = -d - 0.1 + (i / 19) * (d * 2 + 0.3);
    log(-w - 0.25, z, 3.2, i + 100, g);
    if (Math.abs(z - door.z) > door.gap / 2) log(w + 0.25, z, z > door.z ? 0.9 : 3.2, i + 130, g);
  }
  mesh(new THREE.CylinderGeometry(0.1, 0.1, w * 2 + 0.6, 6).rotateZ(Math.PI / 2), M.dark, 0, 2.6, -d - 0.02, g);
  // The rock of the storm is a part of the back wall, and the counter stands in front of it
  for (const [x, y, z, s] of [[0.1, 1.1, -3.9, 1.5], [1.7, 1.0, -3.95, 1.45], [0.9, 2.5, -4.0, 1.35], [-0.5, 0.4, -3.5, 0.7], [2.5, 0.4, -3.5, 0.75]]) mesh(lump(s, x * 7 + 3, 0.22, 3), M.stone, x, y, z, g);
  // Door in the right wall, with tusks
  for (const s of [-1, 1]) { const t = new THREE.Group(); t.position.set(w + 0.3, 0, door.z); t.rotation.y = Math.PI / 2; g.add(t); tusk(s * 1.25, 0, s, 2.9, t); }
  mesh(box(1.3, 0.03, 1.7), M.red, w - 1.0, 0.04, door.z, g);
  // Roof: it gives a shadow with gaps, so the sun makes stripes on the floor
  for (let i = 0; i < 17; i++) if (i % 4 !== 1) mesh(box(1.06, 0.1, d * 2 + 1.5), shadowOnly, -w - 0.2 + i * 1.06, 3.5, 0, g);
  mesh(box(0.1, 3.3, 3.2), shadowOnly, w + 0.3, 1.6, -1.8, g);
  const deep = d + 1.1, slope = Math.atan2(1.9, deep);
  for (const s of [-1, 1]) {
    mesh(box(w * 2 + 1.8, 0.3, deep / Math.cos(slope) + 0.2), M.straw, 0, 4.0, (s * deep) / 2, cover).rotation.x = s * slope;
    for (let i = 0; i < 9; i++) mesh(pole(0.09, deep / Math.cos(slope) + 1).rotateX(Math.PI / 2), M.dark, -w - 0.6 + (i * (w * 2 + 1.2)) / 8, 4.25, (s * deep) / 2, cover).rotation.x = s * slope;
  }
  // One colour of cloth for each Hero on the wall behind his place
  cloth([[-8.0, 2.75, -3.1], [-5.3, 2.75, -3.1], [-5.3, 1.75, -3.05], [-8.0, 1.6, -3.05]], M.green, g, 0.05, 0.12);
  cloth([[-4.9, 2.75, -3.1], [-3.0, 2.75, -3.1], [-3.0, 1.5, -3.05], [-4.9, 1.6, -3.05]], M.red, g, 0.05, 0.12);
  cloth([[3.1, 2.75, -3.1], [5.7, 2.75, -3.1], [5.7, 1.9, -3.05], [3.1, 1.8, -3.05]], M.blue, g, 0.05, 0.12);
  cloth([[6.0, 2.75, -3.1], [7.9, 2.75, -3.1], [7.9, 1.6, -3.05], [6.0, 1.7, -3.05]], M.hide, g, 0.05, 0.12);
  for (let i = 0; i < 4; i++) barrel(3.35 + i * 0.72, 0.72, -2.6, g, true, 0.34);
  for (let i = 0; i < 3; i++) barrel(3.7 + i * 0.72, 1.32, -2.65, g, true, 0.3);
  mesh(box(3, 0.3, 0.55), M.dark, 4.4, 0.18, -2.6, g);
  workTable(6.9, -2.3, 1.8, 0.8, g);
  still(-6.1, -2.3, g);
  shelf(-7.3, -2.8, 1.2, 0.4, 'spirit', g);
  for (let i = 0; i < 4; i++) { const x = -4.7 + i * 0.5; beam([x, 2.6, -3], [x, 2.2, -2.9], 0.015, M.dark, g); mesh(lump(0.15, i), i % 2 ? M.meat : M.bone, x, 2.05, -2.85, g).scale.y = 1.5; }
  // A small table for Flint and Merle
  mesh(new THREE.CylinderGeometry(0.45, 0.4, 0.1, 10), M.pale, 4.4, 0.58, 2.3, g); mesh(pole(0.2, 0.55, 8), M.dark, 4.4, 0.28, 2.3, g); bowl(4.3, 0.63, 2.3, g, M.honey);
  torch(-1.0, 2.0, -3.0, g, 7); torch(5.85, 2.1, -3.0, g, 9);
  menuBoardLight(r, g);
  for (let i = 0; i < 30; i++) bush(-11 + i * 0.75, 4.5 + hash(i, 5) * 1.5, 0.25 + hash(i, 7) * 0.4, i, g);
  for (let i = 0; i < 12; i++) bush(9.6 + hash(i, 1) * 5, i % 2 ? 4.3 + hash(i, 2) : -2.6 - hash(i, 3) * 2, 0.3 + hash(i, 7) * 0.4, i, g);
  wilds(g, (x, z) => (x < 9 ? z < -7 || z > 9 : Math.abs(z - 1.5) > 5.5));
}

// ---------- C: open to the sky, inside the ring of old stones ----------
function roomC(r: Room, g: THREE.Group) {
  ground(g, '#b6c094', 1.05);
  path([[1.4, 5], [1.2, 8], [0.2, 12], [-2, 18], [0, 25], [3, 33]], g);
  quiet(mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2).scale(r.w + 0.1, 1, r.d + 0.1), env(earthTexture(230, 190, ['#6a4c2e', '#805c38', '#956c42', '#a87c4e', '#ba8e5e'], 12, 0.6), 1, 1, '#ffffff', 1.1), 0, 0.01, 0, g));
  for (let i = 0; i < 26; i++) { // the old stones, black with soot on the side of the fire, and low in front of the camera
    const a = (i / 26) * Math.PI * 2, [x, z] = [Math.cos(a) * (r.w + 0.35), Math.sin(a) * (r.d + 0.35)];
    if (z > 0 && Math.abs(x - r.door.x) < 1.75) continue;
    const h = z > 2.2 ? 0.45 + hash(i, 3) * 0.25 : 1.1 + hash(i, 3) * 0.9;
    const s = mesh(lump(0.72, i, 0.25, 2), i % 2 ? M.stone : M.flat, x, h * 0.42, z, g);
    s.scale.set(0.95, h, 0.75);
    s.rotation.y = -a + Math.PI / 2;
    const k = 1 - 0.05, soot = mesh(lump(0.68, i, 0.25, 2), M.soot, x * k, h * 0.4, z * k, g);
    soot.scale.set(0.85, h * 0.9, 0.62);
    soot.rotation.y = -a + Math.PI / 2;
  }
  // The storm rock leans over the counter
  const big = new THREE.Group();
  big.position.set(-4.15, 0, -3.85);
  big.rotation.y = (r.table.turn * Math.PI) / 180;
  g.add(big);
  for (const [x, y, z, s, k] of [[0, 1.2, -0.3, 1.6, 1.15], [-0.9, 0.8, -0.1, 1.05, 1], [1.0, 0.8, -0.2, 1.1, 1], [0.1, 2.9, 0, 1.3, 0.95], [0.1, 3.5, 0.35, 0.95, 0.7]]) mesh(lump(s, x * 5 + y, 0.2, 3), M.stone, x, y, z, big).scale.y = k;
  for (const s of [-1, 1]) tusk(r.door.x + s * 1.35, r.door.z + 0.3, s, 3.1, g);
  // Each Hero brought the roof of his Tribe
  const post = (x: number, z: number, h: number) => mesh(pole(0.07, h, 6), M.dark, x, h / 2, z, g);
  // Ulf, Coast: a blue sail
  post(2.2, -4.6, 3.0); post(5.3, -3.9, 2.9); post(5.6, -1.9, 2.3);
  cloth([[2.2, 3.0, -4.6], [5.3, 2.9, -3.9], [5.6, 2.3, -1.9], [3.6, 2.75, -3.2]], M.blue, g, 0.25);
  for (const [x, y, z] of [[4.0, 0.49, -3.55], [4.75, 0.49, -3.1], [4.4, 1.44, -3.35], [3.1, 0.49, -3.8]]) barrel(x, y, z, g);
  jug(5.3, 0.03, -2.3, g, M.clay, 1.2);
  // Tikk, Steppe: half a tent
  for (const z of [-0.3, 2.1]) { beam([6.5, 0, z], [5.9, 2.7, 0.9], 0.06, M.dark, g); beam([7.1, 0, z + 0.2], [5.9, 2.7, 0.9], 0.05, M.dark, g); }
  cloth([[5.9, 2.65, 0.85], [5.95, 2.65, 0.95], [6.9, 0.05, 2.3], [6.9, 0.05, -0.6]], M.red, g, 0.05);
  workTable(5.85, 0.9, 0.95, 1.8, g);
  // Orm, Forest: a crooked old tree. Its crown stays at the back, so it hides nobody.
  const knots: [number, number, number][] = [[-6.5, 0, -0.9], [-6.35, 1.1, -1.1], [-6.7, 2.1, -1.5], [-6.2, 3.1, -2.1], [-6.6, 3.9, -2.8]];
  knots.slice(1).forEach((k, i) => beam(knots[i], k, 0.42 - i * 0.07, M.dark, g));
  beam(knots[2], [-5.3, 2.7, -1.4], 0.1, M.dark, g);
  for (const [x, y, z, s] of [[-6.8, 4.3, -3.2, 1.3], [-7.8, 4.0, -2.6, 1.0]]) mesh(lump(s, x + 20, 0.5, 2), M.olive, x, y, z, g);
  for (let i = 0; i < 3; i++) { beam([-5.35 - i * 0.25, 2.65, -1.4], [-5.35 - i * 0.25, 2.1 - i * 0.1, -1.35], 0.05, M.green, g); }
  still(-5.75, -0.45, g);
  shelf(-5.9, 1.45, 0.4, 1.1, 'spirit', g);
  torch(1.95, 1.7, -4.5, g, 8); post(1.95, -4.5, 1.65);
  menuBoardLight(r, g);
  for (let i = 0; i < 34; i++) { const a = hash(i, 4) * 6.3, x = Math.cos(a) * (8 + hash(i, 5) * 3), z = Math.sin(a) * (7 + hash(i, 6) * 2.5); if (z < 3 || Math.abs(x - 1.2) > 3.4) bush(x, z, 0.25 + hash(i, 7) * 0.45, i, g); }
  wilds(g, (x, z) => (z < 0 ? Math.hypot(x / 9.5, z / 8.5) > 1 : z > 10 ? Math.abs(x) > 4.5 : Math.abs(x) > 11));
  const hill = new THREE.MeshLambertNodeMaterial({ color: '#7d8a6a', flatShading: true });
  for (let i = 0; i < 11; i++) quiet(mesh(lump(12 + hash(i, 3) * 10, i, 0.25, 2), hill, (i - 5) * 17, -4, -60 - hash(i, 5) * 20, g));
}

export function buildRoom(id: VariantId, step: number, done: ReadonlySet<number>, counter: Counter): Built {
  live.length = 0;
  const r = ROOMS[id], group = new THREE.Group(), cover = new THREE.Group(), shown = { roof: 0 };
  group.add(cover);
  ({ A: () => roomA(r, group, cover), D: () => roomD(r, group, cover, step, counter), B: () => roomB(r, group, cover), C: () => roomC(r, group) })[id]();
  fireRing(r.fire, group);
  if (!r.counter) flatStone(r.table, group);
  hook(r.hook, group);
  menuBoard(r.board, [0, 4, 8, 8, 8][step], group, id === 'C');
  for (const g of GUEST_NAMES) {
    if (g === 'dash' || !(isHere(g, step) || g === 'stranger' && step === 4)) continue;
    const s = guestSpot(r, g, step, done);
    if (g === 'ash' ? !done.has(1) : g === 'mulch' || !s.sit && g !== 'stranger') continue; // these have their own seat, or stand
    if (done.has(2) && Math.hypot(r.seat[g].x - r.bench.x, r.seat[g].z - r.bench.z) < r.bench.half) continue; // the bench of Pebble
    if (r.counter && (g === 'stranger' || g === 'nettle')) continue; // stools at the counter
    if (g !== 'ash') seat(r.seat[g].x, r.seat[g].z, GUEST_NAMES.indexOf(g), group);
  }
  for (const n of done) questThing(n, r, group);
  if (step === 3) feast(r, group);
  if (step === 4) emptyBowl(r, group);
  return { group, cover, shown };
}
void matte;
