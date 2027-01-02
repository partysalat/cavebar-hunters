// PROTOTYPE - throwaway (JK-37). Draws the scene without WebGPU and WebGL2: triangles with a depth buffer, in plain JavaScript on a 2D canvas.
// It has textures, lamps, fog and the shadows of the sun. It has no normal maps, blur, glow or flicker, and people have only a round shadow.
// The light is calculated one time for each room. Call changed() when the room or the light changes.
import * as THREE from 'three/webgpu';
import { SPRITE_PIXELS } from '../../src/draw/index.ts';

interface Pic { color: THREE.DataTexture; x: number; y: number; w: number; h: number }
export interface SoftSprite { group: THREE.Group; faint: boolean; pic?: Pic }
interface Lights { sky: THREE.HemisphereLight; sun: THREE.DirectionalLight; sunFrom: THREE.Vector3; tint: THREE.Color; sprites: SoftSprite[] }
interface Tex { w: number; h: number; rgb: Float32Array } // linear colors
/** n points, 3 for each triangle. lit = red, green, blue of the lamps and the sky, and how much sun. */
interface Part { mesh: THREE.Mesh; n: number; at: Float32Array; uv: Float32Array; lit: Float32Array; shade: Float32Array; tex: Tex; glow: number[]; sides: boolean; ball: THREE.Sphere; moves: boolean }

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i < 11 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4));
const SCREEN = Uint8ClampedArray.from({ length: 4097 }, (_, i) => { const v = i / 4096; return 255 * (v < 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); });
const SUN = 1024, WIDE = 17; // the shadow picture: pixels, and meters from its middle to its side
const texes = new Map<THREE.Texture, Uint8ClampedArray | Uint8Array>();
function texOf(m: THREE.MeshLambertNodeMaterial): Tex {
  const map = (m.userData.map ?? m.map) as THREE.Texture | null, c: THREE.Color = m.userData.tint ?? m.color;
  if (!map) return { w: 1, h: 1, rgb: Float32Array.of(c.r, c.g, c.b) };
  const img = map.image as { width: number; height: number; data?: Uint8Array }, [w, h] = [img.width, img.height];
  let d = texes.get(map) ?? img.data;
  if (!d) { // a canvas, and its first row is the top one
    const from = (img as unknown as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, w, h).data;
    d = new Uint8Array(from.length);
    for (let y = 0; y < h; y++) d.set(from.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4);
  }
  texes.set(map, d);
  const rgb = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) { rgb[i * 3] = LINEAR[d[i * 4]] * c.r; rgb[i * 3 + 1] = LINEAR[d[i * 4 + 1]] * c.g; rgb[i * 3 + 2] = LINEAR[d[i * 4 + 2]] * c.b; }
  return { w, h, rgb };
}
const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));

export function createSoft(canvas: HTMLCanvasElement, scene: THREE.Scene, camera: THREE.PerspectiveCamera, L: Lights) {
  const ctx = canvas.getContext('2d')!;
  let [W, H] = [1, 1], out = new ImageData(1, 1), near = new Float32Array(1), rgb = new Float32Array(3), edge = new Float32Array(1), oldNear = new Float32Array(1), oldRgb = new Float32Array(3);
  const oldView = new THREE.Matrix4(); // the camera of the picture in oldNear and oldRgb, which has only the things that stand still
  let parts: Part[] = [], lamps: THREE.PointLight[] = [], stale = true, slow = false, took = 20;
  const dark = new Float32Array(SUN * SUN), right = new THREE.Vector3(), up = new THREE.Vector3(), toSun = new THREE.Vector3();

  function size() {
    // One pixel of a sprite is 1 or 2 pixels of this small picture. The browser makes it large.
    const one = Math.round(SPRITE_PIXELS * 7.5), fine = !slow && (one * one * 4 * innerWidth) / innerHeight < 330000 ? 2 : 1;
    [canvas.width, canvas.height] = [W, H] = [Math.round((one * fine * innerWidth) / innerHeight), one * fine];
    camera.aspect = innerWidth / innerHeight;
    out = ctx.createImageData(W, H);
    [near, rgb, edge, oldNear, oldRgb] = [1, 3, 1, 1, 3].map((n) => new Float32Array(W * H * n));
    oldView.elements[15] = NaN;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) edge[y * W + x] = THREE.MathUtils.smoothstep(Math.hypot((x + 0.5) / W - 0.5, (y + 0.5) / H - 0.5), 0.35, 0.85) * 0.6;
  }

  // ---------- Light, one time for each room ----------
  /** Lamps and sky at a point. Returns how much sun falls on it if nothing is in the way. */
  function lightAt(p: THREE.Vector3, n: THREE.Vector3, into: Float32Array, i: number, soft = 0) {
    const u = (n.y + 1) / 2, k = L.sky.intensity / Math.PI, { color: a, groundColor: b } = L.sky;
    let [r, g, bl] = [(b.r + (a.r - b.r) * u) * k, (b.g + (a.g - b.g) * u) * k, (b.b + (a.b - b.b) * u) * k];
    for (const l of lamps) {
      const e = l.matrixWorld.elements, [x, y, z] = [e[12] - p.x, e[13] - p.y, e[14] - p.z], d = Math.hypot(x, y, z);
      if (d > l.distance) continue;
      const face = soft || (x * n.x + y * n.y + z * n.z) / d;
      if (face <= 0) continue;
      const s = ((face * l.intensity) / Math.PI) * Math.max(d, 0.1) ** -l.decay * (1 - (d / l.distance) ** 4) ** 2;
      r += l.color.r * s; g += l.color.g * s; bl += l.color.b * s;
    }
    into[i] = r; into[i + 1] = g; into[i + 2] = bl;
    into[i + 3] = soft || Math.max(0, n.dot(toSun));
  }
  function bake() {
    stale = false;
    oldView.elements[15] = NaN;
    scene.updateMatrixWorld(true);
    toSun.copy(L.sunFrom).normalize();
    right.set(0, 1, 0).cross(toSun).normalize();
    up.copy(toSun).cross(right);
    lamps = []; parts = [];
    dark.fill(-1e9);
    const made = new Map<THREE.Material, Tex>();
    const [a, b, c, n, q] = Array.from({ length: 5 }, () => new THREE.Vector3());
    scene.traverse((o) => { if ((o as THREE.PointLight).isPointLight) lamps.push(o as THREE.PointLight); });
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh, m = mesh.material as THREE.MeshLambertNodeMaterial;
      if (!mesh.isMesh || mesh.userData.sprite || m.transparent) return;
      const g = mesh.geometry, p = g.attributes.position, nor = g.attributes.normal, tx = g.attributes.uv, count = g.index?.count ?? p.count;
      const moves = (m as unknown as { isMeshBasicNodeMaterial?: boolean }).isMeshBasicNodeMaterial === true; // flames
      const turn = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld), list: number[] = []; // x y z, normal, u v
      const [ru, rv] = m.userData.repeat ?? (m.map ? [m.map.repeat.x, m.map.repeat.y] : [1, 1]);
      const split = (t: number[][], deep: number) => {
        // Small triangles, because the light is calculated only at their corners
        const l = [0, 1, 2].map((i) => Math.hypot(...[0, 1, 2].map((k) => t[i][k] - t[(i + 1) % 3][k]))), i = l.indexOf(Math.max(...l)), [v, w, x] = [t[i], t[(i + 1) % 3], t[(i + 2) % 3]];
        const mid = v.map((e, k) => (e + w[k]) / 2);
        if (moves || deep > 16 || l[i] < Math.max(0.7, (Math.hypot(mid[0], mid[2]) - 8) * 0.4)) return void list.push(...t[0], ...t[1], ...t[2]);
        split([v, mid, x], deep + 1); split([mid, w, x], deep + 1);
      };
      for (let i = 0; i < count; i += 3) {
        const ids = [0, 1, 2].map((k) => g.index?.getX(i + k) ?? i + k), ps = [a, b, c].map((v, k) => { v.fromBufferAttribute(p, ids[k]); return moves ? v : v.applyMatrix4(mesh.matrixWorld); });
        const flat = m.flatShading || !nor ? n.copy(b).sub(a).cross(q.copy(c).sub(a)).normalize().toArray() : undefined;
        split(ps.map((v, k) => [v.x, v.y, v.z, ...(flat ?? n.fromBufferAttribute(nor, ids[k]).applyMatrix3(turn).normalize().toArray()), tx ? tx.getX(ids[k]) * ru : 0, tx ? tx.getY(ids[k]) * rv : 0]), 0);
      }
      const size = list.length / 8, part: Part = { mesh, n: size, at: new Float32Array(size * 3), uv: new Float32Array(size * 2), lit: new Float32Array(size * 4), shade: new Float32Array(size * 3), tex: made.get(m) ?? texOf(m), glow: [0, 0, 0], sides: m.side === THREE.DoubleSide, ball: new THREE.Sphere(), moves };
      made.set(m, part.tex);
      if (!moves && m.emissive) part.glow = m.emissiveMap ? [0, 0, 0] : m.emissive.clone().multiplyScalar(m.emissiveIntensity).toArray();
      const back = new Float32Array(4);
      for (let i = 0; i < size; i++) {
        const e = i * 8;
        a.set(list[e], list[e + 1], list[e + 2]); n.set(list[e + 3], list[e + 4], list[e + 5]);
        part.at.set([a.x, a.y, a.z], i * 3); part.uv.set([list[e + 6], list[e + 7]], i * 2);
        if (moves) { part.lit.set([1, 1, 1, 0], i * 4); continue; }
        lightAt(a, n, part.lit, i * 4);
        if (part.sides) { lightAt(a, n.negate(), back, 0); for (let k = 0; k < 4; k++) part.lit[i * 4 + k] = Math.max(part.lit[i * 4 + k], back[k]); }
        if (m.emissiveMap) for (let k = 0; k < 3; k++) part.lit[i * 4 + k] += m.emissiveIntensity;
        part.shade.set([(a.dot(right) / WIDE + 1) * SUN / 2, (a.dot(up) / WIDE + 1) * SUN / 2, a.dot(toSun)], i * 3);
      }
      part.ball.setFromPoints(Array.from({ length: size }, (_, i) => new THREE.Vector3().fromArray(part.at, i * 3)));
      if (mesh.castShadow && !moves && shown(mesh)) for (let i = 0; i < size; i += 3) shadow(part.shade, i * 3);
      if (m.colorWrite) parts.push(part);
    });
  }
  /** Draws a triangle as the sun sees it */
  function shadow(s: Float32Array, i: number) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = s.subarray(i, i + 9), area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!area) return;
    const [x0, x1] = [Math.max(0, Math.ceil(Math.min(ax, bx, cx))), Math.min(SUN - 1, Math.floor(Math.max(ax, bx, cx)))];
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.min(SUN - 1, Math.max(ay, by, cy)); y++) for (let x = x0; x <= x1; x++) {
      const v = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area, w = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area;
      if (v < 0 || w < 0 || v + w > 1) continue;
      const d = az + v * (bz - az) + w * (cz - az), k = y * SUN + x;
      if (d > dark[k]) dark[k] = d;
    }
  }
  const inSun = (x: number, y: number, d: number) => { const i = (x + 0.5) | 0, j = (y + 0.5) | 0; return i < 0 || j < 0 || i >= SUN || j >= SUN || dark[j * SUN + i] < d + 0.09; };

  // ---------- Each picture ----------
  const view = new THREE.Matrix4(), all = new THREE.Matrix4(), frustum = new THREE.Frustum();
  const S = new Float32Array(9); // x, y on the screen and 1 / distance, for 3 points
  function drawPart(p: Part) {
    const e = p.moves ? all.multiplyMatrices(view, p.mesh.matrixWorld).elements : view.elements, { at, uv, lit, shade, tex, glow } = p;
    const [e0, e1, e3, e4, e5, e7, e8, e9, e11, e12, e13, e15] = [e[0], e[1], e[3], e[4], e[5], e[7], e[8], e[9], e[11], e[12], e[13], e[15]];
    const { w: tw, h: th, rgb: trgb } = tex, [gr, gg, gb] = glow, sun = L.sun.color, sp = L.sun.intensity / Math.PI, [sr, sg, sb] = [sun.r * sp, sun.g * sp, sun.b * sp];
    for (let i = 0; i < p.n; i += 3) {
      let ok = true;
      for (let k = 0; k < 3; k++) {
        const j = (i + k) * 3, x = at[j], y = at[j + 1], z = at[j + 2], w = e3 * x + e7 * y + e11 * z + e15;
        if (w < camera.near) { ok = false; break; } // triangles near the camera are small, so this leaves no hole
        S[k * 3] = ((e0 * x + e4 * y + e8 * z + e12) / w + 1) * 0.5 * W;
        S[k * 3 + 1] = (1 - (e1 * x + e5 * y + e9 * z + e13) / w) * 0.5 * H;
        S[k * 3 + 2] = 1 / w;
      }
      if (!ok) continue;
      const ax = S[0], ay = S[1], bx = S[3], by = S[4], cx = S[6], cy = S[7], area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (area === 0 || (area > 0 && !p.sides)) continue; // y goes down, so the front has a negative area
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
      const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
      if (x0 > x1 || y0 > y1) continue;
      const a3 = i * 3, a2 = i * 2, a4 = i * 4, vx = (cy - ay) / area, wx = (ay - by) / area;
      for (let y = y0; y <= y1; y++) {
        const dy = y + 0.5 - ay;
        let v = ((x0 + 0.5 - ax) * (cy - ay) - dy * (cx - ax)) / area, w = ((bx - ax) * dy - (by - ay) * (x0 + 0.5 - ax)) / area;
        for (let x = x0, o = y * W + x0; x <= x1; x++, o++, v += vx, w += wx) {
          const u = 1 - v - w;
          if (v < -1e-6 || w < -1e-6 || u < -1e-6) continue;
          const d = u * S[2] + v * S[5] + w * S[8];
          if (d <= near[o]) continue;
          near[o] = d;
          let tu = u * uv[a2] + v * uv[a2 + 2] + w * uv[a2 + 4], tv = u * uv[a2 + 1] + v * uv[a2 + 3] + w * uv[a2 + 5];
          tu -= Math.floor(tu); tv -= Math.floor(tv);
          const t = (Math.min(th - 1, (tv * th) | 0) * tw + Math.min(tw - 1, (tu * tw) | 0)) * 3;
          let r = u * lit[a4] + v * lit[a4 + 4] + w * lit[a4 + 8], g = u * lit[a4 + 1] + v * lit[a4 + 5] + w * lit[a4 + 9], b = u * lit[a4 + 2] + v * lit[a4 + 6] + w * lit[a4 + 10];
          const s = u * lit[a4 + 3] + v * lit[a4 + 7] + w * lit[a4 + 11];
          if (s > 0.01 && inSun(u * shade[a3] + v * shade[a3 + 3] + w * shade[a3 + 6], u * shade[a3 + 1] + v * shade[a3 + 4] + w * shade[a3 + 7], u * shade[a3 + 2] + v * shade[a3 + 5] + w * shade[a3 + 8])) { r += s * sr; g += s * sg; b += s * sb; }
          const q = o * 3;
          rgb[q] = trgb[t] * r + gr; rgb[q + 1] = trgb[t + 1] * g + gg; rgb[q + 2] = trgb[t + 2] * b + gb;
        }
      }
    }
  }
  const foot = new THREE.Vector3(), one = new THREE.Vector3(), lit = new Float32Array(4);
  const project = (v: THREE.Vector3): [number, number, number] => { const w = -one.copy(v).applyMatrix4(camera.matrixWorldInverse).z; one.copy(v).project(camera); return [((one.x + 1) / 2) * W, ((1 - one.y) / 2) * H, w]; };
  /** A person. The picture stands upright in the depth, as in stage.ts. */
  function drawSprite({ group, pic, faint }: SoftSprite) {
    if (!pic || !shown(group)) return;
    foot.copy(group.position);
    const [x, y, far] = project(foot);
    if (far < 0.5) return;
    const meter = (H / 2) * camera.projectionMatrix.elements[5] / far, pitch = -camera.rotation.x, tan = Math.tan(pitch), { width: w, height: h } = pic.color.image, d = pic.color.image.data as Uint8Array;
    lightAt(one.copy(foot).setY(foot.y + 1).clone(), new THREE.Vector3(0, 0.3, 1).normalize(), lit, 0, 0.62);
    const at = foot.clone().setY(1), s = inSun((at.dot(right) / WIDE + 1) * SUN / 2, (at.dot(up) / WIDE + 1) * SUN / 2, at.dot(toSun)) ? (lit[3] * L.sun.intensity) / Math.PI : 0;
    const [r, g, b] = [lit[0] + L.sun.color.r * s, lit[1] + L.sun.color.g * s, lit[2] + L.sun.color.b * s].map((v) => (faint ? v + 0.3 : v));
    const [rx, ry] = [0.45 * meter, 0.45 * meter * Math.max(0.12, Math.sin(pitch))];
    if (!faint) for (let j = Math.max(0, Math.ceil(y - ry)); j < Math.min(H, y + ry); j++) for (let i = Math.max(0, Math.ceil(x - rx)); i < Math.min(W, x + rx); i++) {
      const o = j * W + i, in2 = ((i - x) / rx) ** 2 + ((j - y) / ry) ** 2;
      if (in2 < 1 && Math.abs(1 / near[o] - far) < 0.6) for (let c = 0; c < 3; c++) rgb[o * 3 + c] *= 0.5; // the shadow on the floor
    }
    const [left, top, wide, high] = [x + pic.x * meter, y - (pic.y + pic.h) * meter, pic.w * meter, pic.h * meter];
    for (let j = Math.max(0, Math.ceil(top - 0.5)); j < Math.min(H, top + high - 0.5); j++) {
      const row = h - 1 - Math.min(h - 1, Math.floor(((j + 0.5 - top) / high) * h)), depth = 1 / Math.max(0.1, far - Math.max(0, (y - j) / meter) * tan);
      for (let i = Math.max(0, Math.ceil(left - 0.5)); i < Math.min(W, left + wide - 0.5); i++) {
        const t = (row * w + Math.min(w - 1, Math.floor(((i + 0.5 - left) / wide) * w))) * 4, o = j * W + i;
        if (d[t + 3] < 128 || depth <= near[o]) continue;
        if (!faint) near[o] = depth;
        const q = o * 3, k = d[t + 3] / 255;
        rgb[q] += (LINEAR[d[t]] * r - rgb[q]) * k; rgb[q + 1] += (LINEAR[d[t + 1]] * g - rgb[q + 1]) * k; rgb[q + 2] += (LINEAR[d[t + 2]] * b - rgb[q + 2]) * k;
      }
    }
  }
  /** Fog, color grade, dark corners and the same film curve as three.js (ACES) */
  function finish() {
    const px = out.data, { near: f0, far: f1, color: f } = scene.fog as THREE.Fog, t = L.tint;
    const film = (v: number) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
    for (let o = 0, q = 0, i = 0; o < W * H; o++, q += 3, i += 4) {
      const fog = near[o] && Math.min(1, Math.max(0, (1 / near[o] - f0) / (f1 - f0))), e = edge[o] , k = 1 / 0.6;
      const r = (rgb[q] + (f.r - rgb[q]) * fog) * t.r * (1 - e * 0.958) * k, g = (rgb[q + 1] + (f.g - rgb[q + 1]) * fog) * t.g * (1 - e * 0.992) * k, b = (rgb[q + 2] + (f.b - rgb[q + 2]) * fog) * t.b * (1 - e * 0.998) * k;
      const x = film(0.59719 * r + 0.35458 * g + 0.04823 * b), y = film(0.076 * r + 0.90834 * g + 0.01566 * b), z = film(0.0284 * r + 0.13383 * g + 0.83777 * b);
      px[i] = SCREEN[Math.min(4096, Math.max(0, (1.60475 * x - 0.53108 * y - 0.07367 * z) * 4096)) | 0];
      px[i + 1] = SCREEN[Math.min(4096, Math.max(0, (-0.10208 * x + 1.10813 * y - 0.00605 * z) * 4096)) | 0];
      px[i + 2] = SCREEN[Math.min(4096, Math.max(0, (-0.00327 * x - 0.07276 * y + 1.07602 * z) * 4096)) | 0];
      px[i + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
  }

  return {
    size,
    changed: () => void (stale = true),
    render() {
      if (stale) bake();
      scene.updateMatrixWorld();
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (view.equals(oldView)) { near.set(oldNear); rgb.set(oldRgb); } else {
        near.fill(0);
        const air = scene.background as THREE.Color, away = (p: Part) => p.ball.center.distanceTo(camera.position) - p.ball.radius;
        for (let i = 0; i < rgb.length; i += 3) { rgb[i] = air.r; rgb[i + 1] = air.g; rgb[i + 2] = air.b; }
        frustum.setFromProjectionMatrix(view);
        const start = performance.now();
        // Near things first, so fewer hidden pixels get a color
        for (const p of parts.filter((p) => !p.moves && frustum.intersectsSphere(p.ball) && shown(p.mesh)).map((p) => ({ p, d: away(p) })).sort((a, b) => a.d - b.d)) drawPart(p.p);
        oldNear.set(near); oldRgb.set(rgb); oldView.copy(view);
        took += (performance.now() - start - took) * 0.1;
        if (!slow && took > 45) { slow = true; size(); return; } // a slow phone gets larger pixels from the next picture on
      }
      for (const p of parts) if (p.moves && shown(p.mesh)) drawPart(p);
      for (const faint of [false, true]) for (const s of L.sprites) if (s.faint === faint) drawSprite(s);
      finish();
    },
  };
}
