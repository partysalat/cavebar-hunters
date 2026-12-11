// PROTOTYPE - throwaway. Sprite art for the combat prototype (JK-6), copied from the HD-2D diorama (JK-5).
// Heroes are palette swaps of the diorama Hero. Dinos are rasterized from simple shapes into palette grids.
// One char = one pixel. '.' = transparent. Each char maps to a palette entry and a height (for the normal map).

import * as THREE from 'three/webgpu';

export type Palette = Record<string, { color: string; height: number }>;

export interface SpriteSheet {
  w: number;
  h: number;
  frames: number;
  color: THREE.DataTexture;
  normal: THREE.DataTexture;
}

// ---------- Hero (caveman / viking mix), 24x32 ----------

export const heroPalette: Palette = {
  o: { color: '#1a120d', height: 0.15 }, // outline
  w: { color: '#e8dcc0', height: 0.9 }, // horn
  W: { color: '#b8a080', height: 0.75 }, // horn shadow
  h: { color: '#7d838e', height: 0.8 }, // helmet
  H: { color: '#c9ced6', height: 0.95 }, // helmet highlight
  k: { color: '#3a2616', height: 0.5 }, // leather band / belt / boots
  g: { color: '#f0e8d0', height: 0.85 }, // bone bits (rivets, teeth necklace)
  s: { color: '#e0a070', height: 0.7 }, // skin
  S: { color: '#b07048', height: 0.6 }, // skin shadow
  b: { color: '#c8642a', height: 0.75 }, // beard
  B: { color: '#8a3e1a', height: 0.6 }, // beard dark
  f: { color: '#8b5a2b', height: 0.65 }, // fur
  F: { color: '#5e3a1a', height: 0.5 }, // fur dark
  l: { color: '#c08a52', height: 0.8 }, // fur light
  p: { color: '#5a4632', height: 0.55 }, // leg wraps
  P: { color: '#3c2e20', height: 0.45 }, // leg wraps dark
  c: { color: '#9a6a3a', height: 0.8 }, // club
  C: { color: '#6a4422', height: 0.65 }, // club dark
};

// Upper body, rows 0-25. Shared by all frames (paper-doll layer).
const heroUpper = [
  '........................',
  '..oo................oo..',
  '.owwo..............owwo.',
  '.owWo..............oWwo.',
  '.owWWo...oooooo...oWWwo.',
  '..owWWo.ohhHHhho.oWWwo..',
  '...oWWoohhHHHHhhooWWo...',
  '....ooohhhhHHhhhhooo....',
  '......ohhhhhhhhhho......',
  '......okkgkkkkgkko......',
  '......osssssssssso......',
  '......ossossssosso......',
  '......ossssSSsssso..oo..',
  '......obbssssssbbo.oCco.',
  '......obbbBBBBbbbooCccco',
  '.....obbbbbbbbbbbbooCcCo',
  '.....obbBbbbbbbBbbo.oCo.',
  '...ooffobbbBBbbbofffoCo.',
  '..oflfffobbBBbbofflfoCo.',
  '..oflfffffobbofffflfoCo.',
  '.osoffffffggggffffofsCo.',
  '.ossoffFFffffFFffosssso.',
  '.osSokkkkkkkkkkkkooSoCo.',
  '..oooffFfffffFffffooo...',
  '...ofFfFffFffFfFffo.....',
  '....oFo.oFo.oFo.oFo.....',
];

// Leg layers, rows 26-31.
const legsStand = [
  '.......ossso..ossso.....',
  '.......opppo..opppo.....',
  '.......opPpo..opPpo.....',
  '.......opppo..opppo.....',
  '......okkkko..okkkko....',
  '......oooooo..oooooo....',
];
const legsLeftUp = [
  '.......ossso..ossso.....',
  '.......opppo..opppo.....',
  '.......okkkko.opPpo.....',
  '.......oooooo.opppo.....',
  '..............okkkko....',
  '..............oooooo....',
];
const legsRightUp = [
  '.......ossso..ossso.....',
  '.......opppo..opppo.....',
  '.......opPpo.okkkko.....',
  '.......opppo.oooooo.....',
  '......okkkko............',
  '......oooooo............',
];

function compose(w: number, h: number, layers: { rows: string[]; dy: number; y0: number }[]): string[] {
  const out: string[][] = Array.from({ length: h }, () => Array(w).fill('.'));
  for (const layer of layers) {
    layer.rows.forEach((row, r) => {
      const y = layer.y0 + r + layer.dy;
      if (y < 0 || y >= h) return;
      for (let x = 0; x < w; x++) if (row[x] !== '.') out[y][x] = row[x];
    });
  }
  return out.map((r) => r.join(''));
}

const heroFrame = (legs: string[], dy: number) =>
  compose(24, 32, [
    { rows: legs, dy: 0, y0: 26 },
    { rows: heroUpper, dy, y0: 0 },
  ]);

// Frames 0-1 idle (breath = body down 1px), frames 2-5 walk.
export const heroFrames: string[][] = [
  heroFrame(legsStand, 0),
  heroFrame(legsStand, 1),
  heroFrame(legsLeftUp, 1),
  heroFrame(legsStand, 0),
  heroFrame(legsRightUp, 1),
  heroFrame(legsStand, 0),
];
export const HERO_IDLE = [0, 1];
export const HERO_WALK = [2, 3, 4, 5];

// ---------- Torch flame, 8x12, 4 frames (emissive) ----------

export const flamePalette: Palette = {
  r: { color: '#c8321a', height: 0.3 },
  o: { color: '#f07820', height: 0.6 },
  y: { color: '#ffd040', height: 0.8 },
  w: { color: '#fff4c0', height: 1 },
};
export const flameFrames: string[][] = [
  [
    '....r...',
    '...rr...',
    '...ror..',
    '..roor..',
    '..royor.',
    '.roywor.',
    '.roywyor',
    '.royyyor',
    '.rooyoor',
    '..rooor.',
    '...rrr..',
    '........',
  ],
  [
    '...r....',
    '...rr...',
    '..ror...',
    '..rory..',
    '.royyor.',
    '.roywor.',
    'roywwyor',
    '.royyyor',
    '.rooyor.',
    '..rooor.',
    '...rrr..',
    '........',
  ],
  [
    '.....r..',
    '....rr..',
    '...ror..',
    '..royr..',
    '..royor.',
    '.roywyr.',
    '.roywwor',
    '.royyyor',
    '.rooyoor',
    '..roorr.',
    '...rrr..',
    '........',
  ],
  [
    '........',
    '...r....',
    '..ror...',
    '..roor..',
    '.royor..',
    '.roywor.',
    '.roywyor',
    'rroyyyor',
    '.rooyoor',
    '..rooor.',
    '...rrr..',
    '........',
  ],
];

// ---------- Props ----------

export const propPalette: Palette = {
  o: { color: '#1c1a14', height: 0.1 },
  g: { color: '#3f7a2c', height: 0.6 }, // fern
  G: { color: '#6fae3c', height: 0.85 },
  d: { color: '#25501e', height: 0.4 },
  w: { color: '#eae0c8', height: 0.9 }, // bone
  W: { color: '#b4a88c', height: 0.7 },
  t: { color: '#567a2a', height: 0.6 }, // grass tuft
  T: { color: '#8cb044', height: 0.85 },
};

export const fernGrid = [
  '.......G........',
  '..G....G....G...',
  '..gG..GgG..Gg...',
  '...gG.GgG.Gg....',
  'G...gGGgGGg...G.',
  'gG...ggggg...Gg.',
  '.gGG..gGg..GGg..',
  '..dggGgGgGgggd..',
  'G...dgggggd...G.',
  'gGG..dgGgd..GGg.',
  '.dgGGgggggGGgd..',
  '...ddgdgdgdd....',
  '.....ddgdd......',
  '......ddd.......',
  '.......d........',
  '................',
];

export const skullGrid = [
  '...oooooo...',
  '..owwwwwwo..',
  '.owwwwwwwwo.',
  '.owwwwwwwWo.',
  '.owooWwooWo.',
  '.owooWwooWo.',
  '.oWwwwwwWWo.',
  '..owwoowWo..',
  '..owowowWo..',
  '...oooooo...',
];

export const boneGrid = [
  '.oo........oo.',
  'owwo......owwo',
  'owwwoooooowwWo',
  '.owwwwwwwwwWo.',
  'owwWWWWWWWwwWo',
  'oWWo......oWWo',
  '.oo........oo.',
];

export const tuftGrid = [
  '...T....',
  '.T.tT.T.',
  '.tTtTtT.',
  'TttttTtT',
];

// ---------- Hero palette swaps (colors picked from the reference art in assets/heroes/) ----------

export function heroPaletteFor(id: 'archer' | 'tank' | 'trapper' | 'shaman'): Palette {
  const swap: Record<string, Record<string, string>> = {
    archer: { f: '#2f4f7a', F: '#1c2f4c', l: '#5a7fb0', b: '#2a2420', B: '#120e0c', c: '#a0703a', C: '#6a4422' },
    tank: { f: '#a0281e', F: '#64140e', l: '#d0503a', b: '#8a4a22', B: '#5a2a10', c: '#e8dcc0', C: '#b8a080' },
    trapper: { f: '#d0a020', F: '#8a6a10', l: '#f0d050', b: '#f0d070', B: '#c0a040', c: '#7d838e', C: '#4a4e56' },
    shaman: { f: '#3c6a34', F: '#22401e', l: '#6a9a50', b: '#c0401a', B: '#80240c', h: '#c8b890', H: '#ece0c0' },
  };
  const out: Palette = {};
  for (const [k, v] of Object.entries(heroPalette)) out[k] = { ...v, color: swap[id][k] ?? v.color };
  return out;
}

// ---------- Dinos: shapes rasterized into palette grids ----------

type Shape =
  | { e: [number, number, number, number]; c: string; leg?: boolean } // ellipse cx, cy, rx, ry
  | { l: [number, number, number, number, number]; c: string; leg?: boolean } // line x0, y0, x1, y1, thickness
  | { p: [number, number]; c: string; leg?: boolean }; // one pixel

function rasterize(w: number, h: number, shapes: Shape[], dy: number): string[] {
  const g: string[][] = Array.from({ length: h }, () => Array(w).fill('.'));
  for (const sh of shapes) {
    const oy = sh.leg ? 0 : dy;
    if ('p' in sh) {
      const y = sh.p[1] + oy;
      if (y >= 0 && y < h) g[y][sh.p[0]] = sh.c;
      continue;
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const px = x + 0.5;
        const py = y + 0.5 - oy;
        let inside = false;
        if ('e' in sh) {
          const [cx, cy, rx, ry] = sh.e;
          inside = ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 <= 1;
        } else {
          const [x0, y0, x1, y1, t] = sh.l;
          const vx = x1 - x0;
          const vy = y1 - y0;
          const k = Math.max(0, Math.min(1, ((px - x0) * vx + (py - y0) * vy) / (vx * vx + vy * vy)));
          inside = Math.hypot(px - (x0 + vx * k), py - (y0 + vy * k)) <= t / 2;
        }
        if (inside) g[y][x] = sh.c;
      }
  }
  // Outline: transparent pixels next to a solid pixel become 'o'.
  const out = g.map((r) => r.slice());
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (g[y][x] !== '.') continue;
      const n = [g[y - 1]?.[x], g[y + 1]?.[x], g[y][x - 1], g[y][x + 1]];
      if (n.some((c) => c && c !== '.')) out[y][x] = 'o';
    }
  return out.map((r) => r.join(''));
}

export const dinoPalettes: Record<'raptor' | 'pachy' | 'rex', Palette> = {
  raptor: {
    o: { color: '#14100c', height: 0.1 },
    g: { color: '#3a9aa0', height: 0.7 },
    G: { color: '#d8e0b0', height: 0.8 },
    d: { color: '#1e5a60', height: 0.5 },
    e: { color: '#ffd040', height: 0.9 },
    t: { color: '#f0ecd8', height: 0.9 },
  },
  pachy: {
    o: { color: '#14100c', height: 0.1 },
    g: { color: '#8a5a7a', height: 0.7 },
    G: { color: '#d0a8b8', height: 0.8 },
    d: { color: '#5a3450', height: 0.5 },
    e: { color: '#ffd040', height: 0.9 },
    h: { color: '#e8dcc0', height: 1 },
    t: { color: '#b8a080', height: 0.8 },
  },
  rex: {
    o: { color: '#14100c', height: 0.1 },
    g: { color: '#9a4a28', height: 0.7 },
    G: { color: '#e0b080', height: 0.8 },
    d: { color: '#5e2a14', height: 0.5 },
    e: { color: '#ffe060', height: 0.9 },
    t: { color: '#f8f4e0', height: 0.95 },
  },
};

// All Dinos face left (head on the left). Frame 1 lifts the body by 1 px (breath).
const raptorShapes: Shape[] = [
  { l: [27, 6, 17, 10, 2.5], c: 'g' },
  { e: [15, 11, 7, 3.8], c: 'g' },
  { e: [14, 13, 5, 1.8], c: 'G' },
  { l: [10, 10, 6, 5, 3], c: 'g' },
  { e: [5, 4, 4, 2.4], c: 'g' },
  { l: [1.5, 6, 7, 6, 1.6], c: 'g' },
  { p: [2, 6], c: 't' },
  { p: [4, 6], c: 't' },
  { p: [4, 3], c: 'e' },
  { l: [13, 8, 19, 8, 1], c: 'd' },
  { l: [9, 12, 7, 14, 1.2], c: 'd' },
  { l: [17, 14, 19, 18, 2.2], c: 'd', leg: true },
  { l: [12, 14, 11, 18, 2.2], c: 'd', leg: true },
  { l: [17, 18.5, 21, 18.5, 1.2], c: 'd', leg: true },
  { l: [9, 18.5, 12, 18.5, 1.2], c: 'd', leg: true },
];
const pachyShapes: Shape[] = [
  { l: [27, 9, 20, 12, 3], c: 'g' },
  { e: [16, 13, 8, 4.8], c: 'g' },
  { e: [15, 15.5, 6, 2], c: 'G' },
  { e: [8, 10, 4, 3.5], c: 'g' },
  { e: [6, 6.5, 4.5, 3.8], c: 'h' },
  { p: [3, 5], c: 't' },
  { p: [5, 4], c: 't' },
  { p: [8, 3], c: 't' },
  { p: [5, 9], c: 'e' },
  { l: [12, 9, 20, 9, 1], c: 'd' },
  { l: [12, 17, 12, 21, 2.6], c: 'd', leg: true },
  { l: [19, 17, 20, 21, 2.6], c: 'd', leg: true },
];
const rexShapes: Shape[] = [
  { l: [47, 13, 33, 18, 5], c: 'g' },
  { e: [26, 21, 11, 9], c: 'g' },
  { e: [24, 25, 8, 4], c: 'G' },
  { l: [19, 16, 13, 11, 6], c: 'g' },
  { e: [10, 8, 8.5, 5], c: 'g' },
  { l: [2, 12, 14, 13, 3], c: 'g' },
  { l: [2.5, 10.5, 12, 10.5, 1], c: 't' },
  { p: [9, 6], c: 'e' },
  { p: [10, 6], c: 'e' },
  { l: [14, 19, 11, 23, 1.6], c: 'd' },
  { l: [20, 13, 34, 13, 1.2], c: 'd' },
  { l: [24, 15, 30, 15, 1], c: 'd' },
  { l: [21, 28, 19, 37, 4], c: 'd', leg: true },
  { l: [31, 28, 33, 37, 4], c: 'd', leg: true },
  { l: [16, 38, 22, 38, 1.6], c: 'd', leg: true },
  { l: [31, 38, 36, 38, 1.6], c: 'd', leg: true },
];

export const dinoFrames: Record<'raptor' | 'pachy' | 'rex', string[][]> = {
  raptor: [rasterize(28, 20, raptorShapes, 0), rasterize(28, 20, raptorShapes, -1)],
  pachy: [rasterize(28, 23, pachyShapes, 0), rasterize(28, 23, pachyShapes, -1)],
  rex: [rasterize(48, 40, rexShapes, 0), rasterize(48, 40, rexShapes, -1)],
};

// ---------- Decode + normal generation ----------

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function checkGrid(grid: string[], w: number, h: number, name: string) {
  if (grid.length !== h) throw new Error(`${name}: ${grid.length} rows, want ${h}`);
  grid.forEach((r, i) => {
    if (r.length !== w) throw new Error(`${name}: row ${i} has ${r.length} chars, want ${w}`);
  });
}

// Height field: per-index height plus a bevel from the distance to the nearest transparent pixel
// (the Laigter method from docs/research/in-code-art.md, with index heights instead of luminance).
function heightField(grid: string[], pal: Palette, w: number, h: number): Float32Array {
  const H = new Float32Array(w * h);
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && grid[y][x] !== '.';
  const BEVEL = 3;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue;
      let d = BEVEL;
      for (let dy = -BEVEL; dy <= BEVEL; dy++)
        for (let dx = -BEVEL; dx <= BEVEL; dx++)
          if (!solid(x + dx, y + dy)) d = Math.min(d, Math.hypot(dx, dy));
      const t = Math.min(d / BEVEL, 1);
      const bevel = Math.sqrt(1 - (t - 1) * (t - 1));
      H[y * w + x] = 0.5 * bevel + 0.5 * (pal[grid[y][x]]?.height ?? 0.5);
    }
  return H;
}

// Writes tangent-space normals (green = up) into out, rows bottom-up to match DataTexture uv.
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

function pixelTexture(data: Uint8Array, w: number, h: number, srgb: boolean) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

// Packs frames side by side into one color atlas and one normal atlas.
export function buildSheet(frames: string[][], pal: Palette, name: string, depth = 3): SpriteSheet {
  const fh = frames[0].length;
  const fw = frames[0][0].length;
  const W = fw * frames.length;
  const color = new Uint8Array(W * fh * 4);
  const normal = new Uint8Array(W * fh * 4);
  const frameNormal = new Uint8Array(fw * fh * 4);
  frames.forEach((grid, f) => {
    checkGrid(grid, fw, fh, `${name}[${f}]`);
    const H = heightField(grid, pal, fw, fh);
    heightToNormal(H, fw, fh, depth, frameNormal);
    for (let y = 0; y < fh; y++)
      for (let x = 0; x < fw; x++) {
        const ch = grid[y][x];
        const dst = ((fh - 1 - y) * W + f * fw + x) * 4;
        const src = ((fh - 1 - y) * fw + x) * 4;
        if (ch !== '.') {
          const entry = pal[ch];
          if (!entry) throw new Error(`${name}: unknown palette char '${ch}'`);
          const [r, g, b] = hexToRgb(entry.color);
          color.set([r, g, b, 255], dst);
        }
        normal.set(frameNormal.subarray(src, src + 4), dst);
      }
  });
  return {
    w: fw,
    h: fh,
    frames: frames.length,
    color: pixelTexture(color, W, fh, true),
    normal: pixelTexture(normal, W, fh, false),
  };
}

export { pixelTexture };
