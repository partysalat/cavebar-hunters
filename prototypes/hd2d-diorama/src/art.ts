// PROTOTYPE - throwaway. All sprite art for the HD-2D diorama test (JK-5), authored as data.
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
