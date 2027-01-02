// PROTOTYPE - throwaway. Environment textures from seeded noise, quantized to a small palette.

import * as THREE from 'three/webgpu';
import { pixelTexture } from '../../src/view/stage/index.ts';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Value noise with period p (so textures tile when p divides the size).
function valueNoise(x: number, y: number, seed: number, p: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const m = (v: number) => ((v % p) + p) % p;
  const a = hash2(m(xi), m(yi), seed);
  const b = hash2(m(xi + 1), m(yi), seed);
  const c = hash2(m(xi), m(yi + 1), seed);
  const d = hash2(m(xi + 1), m(yi + 1), seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x: number, y: number, seed: number, period: number, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * f, y * f, seed + i * 17, period * f);
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

// Voronoi F2 - F1 on a tiled grid of cells (cracks between stones).
function voronoiEdge(x: number, y: number, seed: number, cells: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let f1 = 9;
  let f2 = 9;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i;
      const cy = yi + j;
      const wx = ((cx % cells) + cells) % cells;
      const wy = ((cy % cells) + cells) % cells;
      const px = cx + hash2(wx, wy, seed);
      const py = cy + hash2(wx, wy, seed + 99);
      const d = Math.hypot(px - x, py - y);
      if (d < f1) {
        f2 = f1;
        f1 = d;
      } else if (d < f2) f2 = d;
    }
  return f2 - f1;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.5);

function quantize(v: number, ramp: string[], x: number, y: number, dither = 0.6) {
  const t = Math.min(0.999, Math.max(0, v + (BAYER4[(y & 3) * 4 + (x & 3)] * dither) / ramp.length));
  return ramp[Math.floor(t * ramp.length)];
}

function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

export interface EnvTexture {
  color: THREE.DataTexture;
  normal: THREE.DataTexture;
}

function finish(w: number, h: number, colors: string[], H: Float32Array, depth: number, wrap: boolean): EnvTexture {
  const c = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) c.set(hexToRgb(colors[y * w + x]), ((h - 1 - y) * w + x) * 4);
  const n = new Uint8Array(w * h * 4);
  heightToNormal(H, w, h, depth, n, wrap);
  const color = pixelTexture(c, w, h, true);
  const normal = pixelTexture(n, w, h, false);
  if (wrap)
    for (const t of [color, normal]) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
    }
  return { color, normal };
}

const ROCK = ['#141318', '#24222a', '#37323a', '#4c4448', '#665b56', '#857766'];
const DIRT = ['#3a2818', '#54391f', '#6e4c2a', '#8a6236'];
const GRASS = ['#1b2e16', '#2a4a1d', '#3f6826', '#5d8a33'];

// Floor: dirt with grass patches toward the open side. One texture over the whole floor.
export function floorTexture(w: number, h: number, seed = 7): EnvTexture {
  const colors: string[] = new Array(w * h);
  const H = new Float32Array(w * h);
  const rnd = mulberry32(seed);
  const pebbles: [number, number, number][] = Array.from({ length: 60 }, () => [rnd() * w, rnd() * h, 1 + rnd() * 2]);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const n = fbm(x / 24, y / 24, seed, 1e6, 4);
      const patch = fbm(x / 48, y / 48, seed + 5, 1e6, 3) + (y / h) * 0.35 + (x / w) * 0.15;
      let height = n;
      let col: string;
      if (patch > 0.8) {
        const blade = hash2(x, y, seed + 3) > 0.82 ? 0.25 : 0;
        col = quantize(n * 0.8 + blade + 0.15, GRASS, x, y);
        height = n + blade;
      } else {
        col = quantize(n * 0.9, DIRT, x, y);
      }
      for (const [px, py, r] of pebbles) {
        const d = Math.hypot(x - px, y - py);
        if (d < r) {
          col = quantize(0.5 + (py - y) / (r * 3), ROCK, x, y, 0.2);
          height = 1 - d / r / 2;
        }
      }
      colors[y * w + x] = col;
      H[y * w + x] = height;
    }
  return finish(w, h, colors, H, 4, false);
}

// Rock: voronoi stones with dark cracks, fBm surface. Tiles (size must be a multiple of cells).
export function rockTexture(size: number, seed = 11, cells = 6, dark = 0.05): EnvTexture {
  const colors: string[] = new Array(size * size);
  const H = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x / size) * cells;
      const v = (y / size) * cells;
      const edge = voronoiEdge(u, v, seed, cells);
      const surf = fbm((x / size) * 8, (y / size) * 8, seed, 8, 4);
      const crack = Math.min(1, edge / 0.18);
      const height = crack * 0.7 + surf * 0.5;
      const light = crack < 0.4 ? dark : surf * 0.7 + 0.25 + (crack < 0.8 ? -0.1 : 0);
      colors[y * size + x] = quantize(light, ROCK, x, y);
      H[y * size + x] = height;
    }
  return finish(size, size, colors, H, 5, true);
}

/** Packed earth, with flat rock that shows through in some places */
export function earthTexture(w: number, h: number, ramp: string[], seed: number, bare = 0.56): EnvTexture {
  const colors: string[] = [], H = new Float32Array(w * h), SLAB = ['#6a5c50', '#7d6d5e', '#8f7e6c', '#a08e7a'];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = fbm(x / 20, y / 20, seed, 1e6, 4), m = fbm(x / 42, y / 42, seed + 9, 1e6, 3);
    const crack = m > bare ? voronoiEdge(x / 17, y / 17, seed + 4, 1e6) : 0;
    const slab = crack > 0.1;
    colors.push(slab ? quantize(0.25 + n * 0.6, SLAB, x, y) : quantize(n * 1.15 - 0.08 - (m > bare ? 0.14 : 0), ramp, x, y));
    H[y * w + x] = slab ? 0.75 + n * 0.25 : n * 0.6;
  }
  return finish(w, h, colors, H, 2.2, false);
}
/** One heavy slab of grey rock for the counter: spots, a few long cracks, and a light worn place along the middle */
export function slabTexture(w: number, h: number): EnvTexture {
  const colors: string[] = [], H = new Float32Array(w * h), ramp = ['#4c4a4c', '#625f60', '#787473', '#8e8a86', '#a39f99', '#b8b4ac'];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const big = fbm(x / 24, y / 20, 31, 1e6, 3), fine = fbm(x / 4, y / 4, 8, 1e6, 2);
    const edge = voronoiEdge(x / 95 + (big - 0.5) * 0.35, y / 62 + (fine - 0.5) * 0.12, 17, 1e6), crack = edge < 0.014 && fine > 0.36;
    const worn = 0.1 * Math.sin((y / h) * Math.PI);
    colors.push(quantize(crack ? 0.02 : 0.12 + big * 0.5 + fine * 0.24 + worn, ramp, x, y, 0.5));
    H[y * w + x] = crack ? 0 : 0.6 + big * 0.5 + fine * 0.35;
  }
  return finish(w, h, colors, H, 2.6, false);
}
/** A smooth stone, worn by many hands. No cracks, only long layers. */
export function slateTexture(size: number, ramp: string[], seed: number): EnvTexture {
  const colors: string[] = [], H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const n = fbm(x / 26, y / 7, seed, 1e6, 4);
    colors.push(quantize(0.15 + n * 0.8, ramp, x, y, 0.4));
    H[y * size + x] = n;
  }
  return finish(size, size, colors, H, 2, true);
}
export { mulberry32, fbm };

export function heightToNormal(H: Float32Array, w: number, h: number, depth: number, out: Uint8Array, wrap = false) {
  const at = (x: number, y: number) => {
    if (wrap) return H[((y + h) % h) * w + ((x + w) % w)];
    return H[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dX = (at(x + 1, y) - at(x - 1, y)) * 0.5;
      const dYup = (at(x, y - 1) - at(x, y + 1)) * 0.5; // grid y goes down, uv v goes up
      let nx = -dX * depth;
      let ny = -dYup * depth;
      let nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l;
      ny /= l;
      nz /= l;
      const i = ((h - 1 - y) * w + x) * 4;
      out[i] = Math.round((nx * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
}
