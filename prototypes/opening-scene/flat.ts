// PROTOTYPE - throwaway (JK-40). The last fallback: a browser with no WebGPU and no WebGL2 gets the scene on a plain 2D canvas.
// Each mesh becomes one flat shape (the outline of its points), drawn from far to near. No textures, shadows, blur or color grade.
import * as THREE from 'three/webgpu';
import { hash } from '../../src/draw/index.ts';
import { pathX, ROOM, SPOT, type Cam } from './script.ts';

export interface FlatSprite { img: HTMLCanvasElement; x: number; y: number; w: number; h: number; at: THREE.Vector3; visible: boolean }
interface Shape { mesh: THREE.Mesh; points: THREE.Vector3[]; world: THREE.Vector3[]; color: THREE.Color; moves: boolean; back: boolean; glows: boolean }
const DIRECTIONS = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => new THREE.Vector3(x, y, z)))).filter((d) => d.lengthSq());
/** The outermost points of a mesh. They are enough for its outline. */
function corners(g: THREE.BufferGeometry) {
  const p = g.attributes.position, all = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i));
  return [...new Set(DIRECTIONS.map((d) => all.reduce((a, b) => (b.dot(d) > a.dot(d) ? b : a))))];
}
function colorOf(m: THREE.MeshLambertNodeMaterial): THREE.Color {
  const map = (m.map ?? m.userData.map) as THREE.DataTexture | undefined, c = new THREE.Color(m.userData.tint ?? m.color);
  if (!map) return c;
  const d = map.image.data as Uint8Array, sum = [0, 0, 0], one = new THREE.Color();
  for (let i = 0; i < d.length; i += 4) { one.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace); sum[0] += one.r; sum[1] += one.g; sum[2] += one.b; }
  const n = d.length / 4;
  return c.multiply(one.setRGB(sum[0] / n, sum[1] / n, sum[2] / n));
}
type Point = [x: number, y: number];
/** The outline around the points */
function outline(ps: Point[]): Point[] {
  ps.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(ps), ...half([...ps].reverse())];
}

export function startFlat(canvas: HTMLCanvasElement, scene: THREE.Scene, camera: THREE.PerspectiveCamera, moving: THREE.Mesh[], sprites: FlatSprite[]) {
  const pen = canvas.getContext('2d')!;
  let shapes: Shape[] | undefined;
  const collect = () => {
    scene.updateMatrixWorld(true);
    const [out, colors, points] = [[] as Shape[], new Map<THREE.Material, THREE.Color>(), new Map<THREE.BufferGeometry, THREE.Vector3[]>()];
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData.skip || o.geometry.type === 'PlaneGeometry') return;
      const m = o.material as THREE.MeshLambertNodeMaterial;
      if (!colors.has(m)) colors.set(m, colorOf(m));
      if (!points.has(o.geometry)) points.set(o.geometry, corners(o.geometry));
      const ps = points.get(o.geometry)!;
      out.push({ mesh: o, points: ps, world: ps.map((p) => p.clone().applyMatrix4(o.matrixWorld)), color: colors.get(m)!, moves: moving.includes(o), back: o.parent?.name === 'hills', glows: m instanceof THREE.MeshBasicNodeMaterial });
    });
    return out;
  };
  // The floor of the room as single stones, and the path as single pieces
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const ground: { world: THREE.Vector3[]; color: THREE.Color }[] = [];
  for (let i = 0; i < 130; i++) {
    const z = 4 + i * 0.55, edge = (j: number, n: number) => 1.1 + hash(j, n) * 0.5;
    ground.push({ world: [V(pathX(z) - edge(i, 1), 0, z), V(pathX(z) + edge(i, 2), 0, z), V(pathX(z + 0.6) + edge(i + 1, 2), 0, z + 0.6), V(pathX(z + 0.6) - edge(i + 1, 1), 0, z + 0.6)], color: new THREE.Color('#b98d5c') });
  }
  const grout = new THREE.Color('#3a2a1e'), { w, d } = ROOM;
  for (let x = -w / 2; x < w / 2; x++) for (let z = -d / 2; z < d / 2; z++) ground.push({ world: [V(x, 0, z), V(x + 1.05, 0, z), V(x + 1.05, 0, z + 1.05), V(x, 0, z + 1.05)], color: grout });
  for (let i = 0; i < w / 0.8; i++) for (let j = 0; j < d / 0.8; j++) {
    const [x, z] = [-w / 2 + (i + 0.5 + (j % 2) * 0.4) * 0.8, -d / 2 + (j + 0.5) * 0.8];
    ground.push({ world: Array.from({ length: 7 }, (_, n) => { const r = 0.34 + hash(i * 9 + n, j) * 0.1; return V(Math.min(w / 2, x + Math.cos((n / 7) * 6.283) * r), 0, z + Math.sin((n / 7) * 6.283) * r); }), color: new THREE.Color('#8f6f55').multiplyScalar(0.75 + hash(i, j) * 0.5) });
  }

  const [eye, ahead, v, tone, fireAt] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0), new THREE.Color(), V(SPOT.borr.x, 0.6, SPOT.borr.z + 1.5)];
  return (c: Cam, inside: number) => {
    shapes ??= collect();
    const [W, H] = [canvas.width, canvas.height];
    const fog = (scene.fog as THREE.Fog).color, lens = H / 2 / Math.tan((camera.fov * Math.PI) / 360);
    eye.copy(camera.position);
    camera.getWorldDirection(ahead);
    const depth = (p: THREE.Vector3) => v.copy(p).sub(eye).dot(ahead);
    const flat = (p: THREE.Vector3): Point => { v.copy(p).project(camera); return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H]; };
    /** Morning light outside. Inside it is dark, and the fire gives warm light. */
    const light = (color: THREE.Color, at: THREE.Vector3, far: number, k = 1) => {
      const warm = Math.exp(-at.distanceTo(fireAt) / 3.5) * inside, day = 1.15 - 0.75 * inside;
      tone.setRGB(color.r * (day + warm * 1.5) * k, color.g * (day + warm * 1) * k, color.b * (day + warm * 0.6) * k);
      return `#${tone.lerp(fog, Math.min(1, Math.max(0, (far - 40) / 80))).getHexString()}`;
    };
    const fill = (ps: Point[], color: string) => { pen.fillStyle = color; pen.beginPath(); for (const p of ps) pen.lineTo(p[0], p[1]); pen.closePath(); pen.fill(); };

    pen.globalAlpha = 1;
    pen.imageSmoothingEnabled = false;
    pen.fillStyle = `#${fog.getHexString()}`;
    pen.fillRect(0, 0, W, H);
    const horizon = H / 2 - Math.tan((c.pitch * Math.PI) / 180) * lens;
    const grass = pen.createLinearGradient(0, horizon, 0, horizon + H * 0.35);
    tone.set('#6b5a34').multiplyScalar(1 - 0.75 * inside);
    grass.addColorStop(0, `#${fog.getHexString()}`);
    grass.addColorStop(1, `#${tone.getHexString()}`);
    for (const s of shapes) if (s.back && s.world.every((p) => depth(p) > 0.3)) fill(outline(s.world.map(flat)), light(s.color, s.world[0], depth(s.world[0])));
    pen.fillStyle = grass;
    pen.fillRect(0, Math.max(0, horizon), W, H);
    const seen = (ps: Point[]) => ps.some((p) => p[0] > 0) && ps.some((p) => p[0] < W) && ps.some((p) => p[1] > 0) && ps.some((p) => p[1] < H);
    for (const g of ground) {
      if (g.world.some((p) => depth(p) < 0.3)) continue;
      const ps = g.world.map(flat);
      if (seen(ps)) fill(ps, light(g.color, g.world[0], depth(g.world[0])));
    }

    const list: [far: number, draw: () => void][] = [];
    for (const s of shapes) {
      const m = s.mesh.material as THREE.Material, alpha = m.transparent ? m.opacity : 1;
      if (s.back || alpha < 0.03) continue;
      if (s.moves) { s.mesh.updateMatrixWorld(); s.points.forEach((p, i) => s.world[i].copy(p).applyMatrix4(s.mesh.matrixWorld)); }
      let far = 0, near = Infinity;
      for (const p of s.world) { const z = depth(p); far += z / s.world.length; near = Math.min(near, z); }
      if (near < 0.3) continue;
      const ps = s.world.map(flat);
      if (!seen(ps)) continue;
      list.push([far, () => {
        const shape = outline(ps), at = s.world[0], color = (k: number) => (s.glows ? `#${tone.copy(s.color).multiplyScalar(k).getHexString()}` : light(s.color, at, far, k));
        pen.globalAlpha = alpha;
        fill(shape, color(0.55));
        // The lighter side is up and to the left, where the sun is
        const [x0, y0] = [Math.min(...shape.map((p) => p[0])), Math.min(...shape.map((p) => p[1]))];
        fill(shape.map(([x, y]) => [x0 + (x - x0) * 0.9, y0 + (y - y0) * 0.86]), color(1));
        pen.globalAlpha = 1;
      }]);
    }
    for (const s of sprites) {
      const far = depth(s.at), k = lens / far;
      if (!s.visible || far < 0.3) continue;
      const [x, y] = flat(s.at);
      list.push([far - 0.5, () => pen.drawImage(s.img, Math.round(x + s.x * k), Math.round(y - (s.y + s.h) * k), s.w * k, s.h * k)]);
    }
    for (const [, draw] of list.sort((a, b) => b[0] - a[0])) draw();
  };
}
