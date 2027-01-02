// The shapes of a drawing. A Hero is 100 units high, the feet are at y = 0, and y goes up.

export type V = [number, number];

// A shape is a closed smooth outline, or a stroke (open line with a radius) when `r` is set.
export interface Shape {
  pts: V[];
  mat: string;
  r?: number | [number, number]; // stroke radius, or [start, end]
  hard?: boolean; // no curve smoothing
  jag?: number; // fur edge: spike length
  tex?: 'fur' | 'hair' | 'grain' | 'net' | 'hide' | 'grass' | 'leaves';
  pivot?: V; // hair strands run away from this point
  faceOnly?: boolean; // hidden from behind
  tone?: number; // flat ramp index instead of shading
  line?: boolean; // dark inner outline (default true)
  bevel?: number;
  detail?: true; // a muscle line. Guests have none.
  slot?: Slot; // a part of the face that an expression can change
  cx?: number; // x that decides if the part is visible after a turn, so all pieces of one eye vanish together
}
export type Slot = 'eyes' | 'brows' | 'mouth' | 'beard' | 'tash';
export type Ramp = string[]; // [line, dark, mid, light, highlight]
export type Ramps = Record<string, Ramp>;

export interface Bone {
  x: number;
  y: number;
  rot: number; // radians, clockwise positive (toward +x when the bone points up)
}
export interface Placed {
  shape: Shape;
  bone: Bone;
  z: number;
  live?: boolean; // changes shape every frame (bow string, arrow, something in the jaws)
}
export interface Frame {
  x0: number; // units left of the origin
  y0: number; // units below the origin
  w: number; // units
  h: number;
}

export const ROOT: Bone = { x: 0, y: 0, rot: 0 };
export const rad = (d: number) => (d * Math.PI) / 180;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** A point of a bone in the picture */
export const at = (b: Bone, p: V): V => {
  const c = Math.cos(b.rot);
  const s = Math.sin(b.rot);
  return [b.x + p[0] * c + p[1] * s, b.y - p[0] * s + p[1] * c];
};
/** The same "random" number 0..1 for the same input */
export const hash = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const sh = (mat: string, pts: V[], o: Partial<Shape> = {}): Shape => ({ mat, pts, ...o });
export const ell = (cx: number, cy: number, rx: number, ry: number, n = 10): V[] =>
  Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((i / n) * 2 * Math.PI), cy + ry * Math.sin((i / n) * 2 * Math.PI)]);
export const mirror = (p: V[]): V[] => p.map(([x, y]) => [-x, y]);
export const scale = (s: Shape, kx: number, ky: number): Shape => ({
  ...s,
  pts: s.pts.map(([x, y]) => [x * kx, y * ky]),
  pivot: s.pivot && [s.pivot[0] * kx, s.pivot[1] * ky],
  r: typeof s.r === 'number' ? s.r * ky : s.r && [s.r[0] * ky, s.r[1] * ky],
  tone: s.detail ? 1 : s.tone,
});

// ---------- What the pictures and the scene agree on ----------

export const LOOK = 55; // degrees that the camera looks down
export const UNITS = 50; // drawing units in one meter, so a Hero is 2 m high
export const SPRITE_RES = 96; // pixels in 100 units
export const SPRITE_PIXELS = (SPRITE_RES * UNITS) / 100; // pixels in one meter
