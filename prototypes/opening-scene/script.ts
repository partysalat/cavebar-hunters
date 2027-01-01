// PROTOTYPE - throwaway (JK-40). The text, the three camera flights and the clock of the scene. No three.js here.
import { LOOK, SPRITE_PIXELS, type Expr } from '../../src/draw/index.ts';

export type Who = 'borr' | 'ulf' | 'tikk' | 'orm' | 'ash';
export interface Beat { who: Who; expr: Expr; text: string }
// Draft text. The user approves the real text during the build.
export const BEATS: Beat[] = [
  { who: 'borr', expr: 'worried', text: 'The door opens soon, and my pot is empty. A host with an empty pot is just a man with a pot.' },
  { who: 'ulf', expr: 'happy', text: 'So I tell them about the storm again. I can make it last until evening.' },
  { who: 'tikk', expr: 'calm', text: 'My beetle trap is ready. Nine knots, and only one flaw: no beetles.' },
  { who: 'orm', expr: 'calm', text: 'The Spirits looked into my still. Empty, they say. They enjoyed saying it.' },
  { who: 'borr', expr: 'fierce', text: 'Nobody leaves my fire hungry! Today we only have to... Oh. Good morning!' },
  { who: 'ash', expr: 'happy', text: 'Good morning! I will not sit down, I am only passing. So, what is there to eat?' },
];

// ---------- The place ----------
export const ROOM = { w: 12, d: 8, door: 1, gap: 2.6 }; // the door is in the south wall, in front of the camera
export const SPOT: Record<Exclude<Who, 'ash'>, { x: number; z: number; heading: number }> = {
  borr: { x: -1.4, z: -1.6, heading: 90 }, // behind the fire
  ulf: { x: -4.2, z: -1.7, heading: 45 }, // barrels
  tikk: { x: 4.3, z: 0.9, heading: 135 }, // worktable
  orm: { x: 3.4, z: -2.4, heading: 90 }, // still
};
export const pathX = (z: number) => ROOM.door + Math.sin((z - 4) / 9) * 4.5 * Math.min(1, Math.max(0, (z - 4) / 12));

// ---------- Cameras ----------
export interface Cam { x: number; y: number; z: number; pitch: number; yaw: number; dist: number; fov: number } // x, y, z = what it looks at
type Key = Cam & { t: number; cut?: boolean };
type Step = [x: number, y: number, z: number, pitch: number, yaw: number, dist: number, fov: number];
const cam = ([x, y, z, pitch, yaw, dist, fov]: Step): Cam => ({ x, y, z, pitch, yaw, dist, fov });
const far = (high: number, fov: number) => high / 2 / Math.tan((fov * Math.PI) / 360); // distance that shows `high` meters
// The camera of the game, as in src/view/stage: 55 degrees, FOV 15, and one sprite pixel is a whole number of screen pixels.
// `turn` and `closer` are the moves of the hero-skeleton prototype: around the Hero, and nearer in whole pixel steps.
let screen = 1080;
export const setScreen = (h: number) => void (screen = h);
const game = (x: number, z: number, high = 7.5, closer = 0, turn = 0): Step => {
  const h = screen / SPRITE_PIXELS;
  const back = closer * 0.3; // looks a bit behind the Hero, so the bubble has room over the head
  return [x - Math.sin((turn * Math.PI) / 180) * back, 1, z - Math.cos((turn * Math.PI) / 180) * back, LOOK, turn, far(h / (Math.max(1, Math.round(h / high)) + closer), 15), 15];
};

export type CamId = 'A' | 'B' | 'C' | 'D' | 'E';
interface Flight {
  name: string;
  flight: [t: number, ...Step][]; // seconds from the start
  shots: { travel: number; from: Step; to?: Step; cut?: boolean }[]; // one for each bubble. `to` = a slow move while the Hero speaks
  out: number; // seconds to the normal camera at the end
  ash: 'late' | 'led' | 'ahead'; // ahead = led, at the speed of a walk for each length of the flight. Granny Ash comes in at the end, or the camera follows her from the start
}
/** In front of a Hero, low, at the height of his chest. One sprite pixel is a whole number of screen pixels here too. */
const low = (x: number, z: number, turn: number): Step => {
  const h = screen / SPRITE_PIXELS;
  return [x, 1.35, z, 12, turn, far(h / Math.max(1, Math.round(h / 3.9)), 36), 36];
};
/** E = behind Granny Ash as in C, but calm first and then fast: past her, through the door, up to Borr. Inside there is no cut: the camera stays low in front of each Hero, and climbs when Granny Ash comes in. */
export const CAMS = (): Record<CamId, Flight> => {
  const all = shots();
  return { ...all, E: {
    name: 'Behind Granny Ash, then low in front of each Hero', out: 1, ash: 'ahead',
    flight: [
      [0, pathX(34), 3, 34, 24, -16, 28, 36],
      [2.6, pathX(19), 3.1, 19, 14, -8, 11, 36], // looks over Granny Ash, so the logo has room above her
      [5.5, pathX(13), 2.4, 13, 11, 4, 8.5, 36],
      [7, 1, 1.5, 5, 10, 0, 7, 36],
      [8, -0.4, 1.4, -1, 10, 3, 5.6, 36],
    ],
    shots: [
      { travel: 0.5, from: low(-1.3, -1.6, 2), to: low(-1.4, -1.6, 0) },
      { travel: 0.5, from: low(-4.2, -1.7, 14), to: low(-4.2, -1.7, 10) },
      { travel: 0.6, from: low(4.2, 0.9, -48), to: low(4.2, 0.9, -44) },
      { travel: 0.5, from: low(3.4, -2.4, -30), to: low(3.4, -2.4, -26) },
      { travel: 0.6, from: low(-1.4, -1.6, 4), to: low(-1.4, -1.6, 0) },
      { travel: 1.3, from: game(-0.1, -0.1) },
    ],
  } };
};
const shots = (): Record<Exclude<CamId, 'E'>, Flight> => ({
  A: {
    name: 'One shot, low through the door',
    flight: [
      [0, -6, 3, 62, 13, 24, 30, 38],
      [3.2, 3, 2.5, 40, 20, -12, 21, 38],
      [6.4, 0, 2, 18, 17, 7, 15, 38],
      [8.6, 1, 1.7, 5, 8, 2, 7.5, 38],
    ],
    // Each Hero is seen from a bit higher, until the camera is the one of the game
    shots: [
      { travel: 2.4, from: [-1.4, 1.3, -1.6, 14, 14, 6.4, 36], to: [-1.4, 1.3, -1.6, 15, 8, 6.2, 36] },
      { travel: 2, from: [-4.3, 1.25, -1.9, 24, 16, 8.2, 30], to: [-4.3, 1.25, -1.9, 25, 24, 8, 30] },
      { travel: 2.6, from: [4.1, 1.15, 0.9, 34, -14, 11, 25], to: [4.1, 1.15, 0.9, 35, -22, 10.8, 25] },
      { travel: 2, from: [3.3, 1.1, -2.3, 44, -8, 15, 20], to: [3.3, 1.1, -2.3, 45, 0, 15, 20] },
      { travel: 2.2, from: game(-1.2, -1.3, 7.5, 1) },
      { travel: 1.6, from: game(-0.1, -0.1) },
    ],
    out: 1.2,
    ash: 'late',
  },
  B: {
    name: 'Camera of the game, the roof opens',
    flight: [
      [0, ...game(pathX(58), 58, 17)],
      [3, ...game(pathX(40) * 0.9, 40, 17)],
      [6.2, ...game(pathX(20) * 0.8, 20, 16)],
      [8.8, ...game(0.4, 3, 13)],
    ],
    shots: [
      { travel: 2.4, from: game(-1.4, -1.6, 7.5, 1) },
      { travel: 1.5, from: game(-4.3, -1.7, 7.5, 1) },
      { travel: 2.2, from: game(4.1, 0.9, 7.5, 1) },
      { travel: 1.5, from: game(3.3, -2.2, 7.5, 1) },
      { travel: 1.8, from: game(-1.2, -1.2, 7.5, 1) },
      { travel: 1.6, from: game(-0.1, -0.1) },
    ],
    out: 1.2,
    ash: 'late',
  },
  C: {
    name: 'Behind Granny Ash, then cuts',
    flight: [
      [0, pathX(38), 3, 38, 24, -16, 34, 36],
      [3.4, pathX(21.5), 1.6, 21.5, 22, -8, 13, 36],
      [7.6, pathX(13), 1.5, 13, 15, 4, 8.5, 36],
      [9.6, 1, 1.5, 5, 10, 0, 7, 36],
      [12, -0.2, 1.4, -1, 10, 4, 5.4, 36], // past her, through the door
    ],
    shots: [
      // Cuts, each with its own side. The camera turns slowly while the Hero speaks.
      { travel: 0.4, cut: true, from: game(-1.3, -1.4, 7.5, 1, 20), to: game(-1.4, -1.5, 7.5, 2, 8) },
      { travel: 0.4, cut: true, from: game(-4.4, -1.8, 7.5, 2, 38), to: game(-4.4, -1.8, 7.5, 2, 24) },
      { travel: 0.4, cut: true, from: game(4.2, 0.9, 7.5, 2, -38), to: game(4.2, 0.9, 7.5, 2, -24) },
      { travel: 0.4, cut: true, from: game(3.4, -2.3, 7.5, 2, -16), to: game(3.4, -2.3, 7.5, 2, 0) },
      { travel: 0.4, cut: true, from: game(-1.4, -1.5, 7.5, 2, -16), to: game(-1.4, -1.5, 7.5, 2, -16) },
      { travel: 0.9, cut: true, from: game(0.9, 1.2, 7.5, 1, 14), to: game(0.3, 0.4, 7.5, 1, 4) },
    ],
    out: 1.2,
    ash: 'led',
  },
  D: {
    name: 'Fast and low, then whip pans',
    flight: [
      [0, -6, 3, 62, 13, 24, 30, 38],
      [2.4, 3, 2.3, 38, 12, -16, 15, 38],
      [4.5, 0.2, 1.8, 17, 9, 9, 9, 38],
      [6, 1, 1.5, 3.5, 7, 0, 6, 38],
    ],
    shots: [
      { travel: 0.4, cut: true, from: game(-1.3, -2.2, 7.5, 1, 16), to: game(-1.4, -2.3, 7.5, 1, 10) },
      { travel: 0.45, from: game(-4.3, -2.4, 7.5, 1, 24), to: game(-4.3, -2.4, 7.5, 1, 18) },
      { travel: 0.55, from: game(4.1, 0.2, 7.5, 1, -24), to: game(4.1, 0.2, 7.5, 1, -18) },
      { travel: 0.45, from: game(3.3, -3, 7.5, 1, -6), to: game(3.3, -3, 7.5, 1, 0) },
      { travel: 0.5, from: game(-1.2, -2, 7.5, 1) },
      { travel: 1.4, from: game(-0.1, -0.1) },
    ],
    out: 1.2,
    ash: 'late',
  },
});

// ---------- The freeze (card D): the Hero says his line, then the time stops ----------
export const FREEZE = 2.3; // seconds
export const LEAVE = 0.25; // then the picture goes back while the camera already moves on
export const SIDE: Record<Who, 1 | -1> = { borr: 1, ulf: -1, tikk: 1, orm: -1, ash: 1 }; // the Hero stands on this side, the name on the other
/** From any camera to a close picture of the Hero. One sprite pixel is a whole number of screen pixels again. */
export function crash(c: Cam, who: Exclude<Who, 'ash'>, aspect: number, u: number): Cam {
  const high = screen / SPRITE_PIXELS / Math.max(1, Math.round(screen / SPRITE_PIXELS / 3.1));
  const [p, y, side] = [(c.pitch * Math.PI) / 180, (c.yaw * Math.PI) / 180, -SIDE[who] * 0.25 * high * aspect];
  const to = {
    x: SPOT[who].x - Math.sin(y) * Math.sin(p) * 1.05 + Math.cos(y) * side,
    y: 0.08 + Math.cos(p) * 1.05,
    z: SPOT[who].z - Math.cos(y) * Math.sin(p) * 1.05 - Math.sin(y) * side,
  };
  const go = (a: number, b: number) => a + (b - a) * u;
  return { ...c, x: go(c.x, to.x), y: go(c.y, to.y), z: go(c.z, to.z), dist: c.dist ** (1 - u) * far(high, c.fov) ** u };
}

// ---------- The rail: the whole scene on one time line ----------
export const READ = (text: string) => Math.max(1.4, text.length / 14) + 0.7; // seconds, the same rule as for lines on the way (JK-23)
const EARLY = 0.5; // a bubble opens a bit before the camera has arrived
export interface Rail {
  keys: Key[];
  flight: number; // when the flight ends and the first Hero is in the picture
  open: number[]; // when each bubble opens
  close: number[]; // when it closes without a press
  end: number;
  ash: { t: number; x: number; z: number }[];
}
export const homeCam = (x: number, z: number) => cam(game(x, z)); // as in src/app/main.ts: the middle of the picture is the Hero
export function buildRail(id: CamId, flightSeconds: number): Rail {
  const c = CAMS()[id];
  const k = flightSeconds / c.flight.at(-1)![0];
  const keys: Key[] = c.flight.map(([t, ...s]) => ({ t: t * k, ...cam(s) }));
  let t = flightSeconds;
  const [open, close]: number[][] = [[], []];
  c.shots.forEach((s, i) => {
    t += s.travel;
    keys.push({ t: s.cut ? t - s.travel + 0.15 : t, ...cam(s.from), cut: s.cut });
    open.push(s.cut ? t : t - Math.min(EARLY, s.travel / 2));
    t = open[i] + READ(BEATS[i].text);
    keys.push({ t, ...cam(s.to ?? s.from) });
    close.push(t);
  });
  const end = t + c.out;
  keys.push({ t: end, ...homeCam(SPOT.borr.x, SPOT.borr.z) });
  const inside = { x: 1.1, z: 0.9 };
  const at = (time: number, z: number) => ({ t: time, x: pathX(z), z });
  const inFront = Array.from({ length: 7 }, (_, i) => at(flightSeconds * 0.675 * (i / 6), 9 + 1.38 * flightSeconds * (1 - i / 6)));
  const ash = c.ash === 'late'
    ? [{ t: close[4] - 1.4, x: 1, z: 7.5 }, { t: close[4] + 0.4, x: 1, z: 3.6 }, { t: open[5] + 0.6, ...inside }]
    : [...(c.ash === 'ahead' ? inFront : [at(0, 27), ...[23, 20, 17, 14, 11.5, 9].map((z, i) => at((flightSeconds * (i + 1)) / 8.4, z))]), { t: flightSeconds * (c.ash === 'ahead' ? 0.875 : 0.8), x: 3.1, z: 6.6 }, { t: close[4] - 2, x: 3, z: 6.5 }, { t: close[4] - 0.6, x: 1.1, z: 5.2 }, { t: open[5] + 0.9, ...inside }]; // she waits next to the door and listens
  return { keys, flight: flightSeconds, open, close, end, ash };
}

const CHANNELS = ['x', 'y', 'z', 'pitch', 'yaw', 'dist', 'fov'] as const;
/** A smooth line through the keys that never goes past a key. A cut jumps. */
export function camAt(keys: Key[], t: number): Cam {
  let i = 0;
  while (i < keys.length - 2 && t >= keys[i + 1].t) i++;
  const [a, b] = [keys[i], keys[i + 1]];
  if (b.cut) return t >= b.t ? b : a;
  const h = b.t - a.t || 1;
  const u = Math.min(1, Math.max(0, (t - a.t) / h));
  const slope = (p: Key, q: Key, ch: (typeof CHANNELS)[number]) => (q[ch] - p[ch]) / (q.t - p.t || 1);
  const tangent = (j: number, ch: (typeof CHANNELS)[number]) => {
    const [p, q, r] = [keys[j - 1], keys[j], keys[j + 1]];
    if (!p || !r || q.cut || r.cut) return 0;
    const [m, n] = [slope(p, q, ch), slope(q, r, ch)];
    return m * n <= 0 ? 0 : (2 * m * n) / (m + n);
  };
  const at = Object.fromEntries(CHANNELS.map((ch) => {
    const [m, n] = [tangent(i, ch) * h, tangent(i + 1, ch) * h];
    const [u2, u3] = [u * u, u * u * u];
    return [ch, (2 * u3 - 3 * u2 + 1) * a[ch] + (u3 - 2 * u2 + u) * m + (3 * u2 - 2 * u3) * b[ch] + (u3 - u2) * n];
  })) as unknown as Cam;
  // When the lens changes, the size of the picture changes evenly, not the distance
  const wide = (c: Cam) => c.dist * Math.tan((c.fov * Math.PI) / 360);
  if (a.fov !== b.fov) at.dist = (wide(a) + (wide(b) - wide(a)) * u * u * (3 - 2 * u)) / Math.tan((at.fov * Math.PI) / 360);
  return at;
}

// ---------- The clock ----------
const CPS = 28; // letters per second (JK-23)
export class Clock {
  rail!: Rail;
  head = 0; // seconds on the rail
  rate = 1;
  beat = -1; // the open bubble, or the last one
  talking = false;
  sec = 0; // since the bubble opened
  full = false;
  real = 0; // seconds since the start, for the person who judges the length
  done = false;
  card: { who: Who; sec: number } | null = null;
  press: 'wait' | 'alone' = 'wait';
  freezes = false; // card D
  frozen: { who: Exclude<Who, 'ash'>; beat: number; sec: number; from: number } | null = null; // from = place on the rail when the time stopped
  get held() { return !!this.frozen && this.frozen.sec < FREEZE; }
  start(rail: Rail) { Object.assign(this, { rail, head: 0, rate: 1, beat: -1, talking: false, sec: 0, full: false, real: 0, done: false, card: null, frozen: null }); }
  get letters() { return this.full ? Infinity : Math.floor(this.sec * CPS); }
  get ready() { return this.letters >= (BEATS[this.beat]?.text.length ?? 0); }
  /** The bubble goes. After the first line of a Hero the time stops. */
  shut() {
    this.talking = false;
    const { who } = BEATS[this.beat];
    if (!this.freezes || who === 'ash' || BEATS.findIndex((b) => b.who === who) !== this.beat) return;
    this.frozen = { who, beat: this.beat, sec: 0, from: this.head };
    [this.head, this.rate] = [this.rail.close[this.beat], 1];
  }
  next() {
    if (this.held && this.frozen!.sec > 0.5) this.frozen!.sec = FREEZE;
    if (!this.talking) return;
    if (!this.ready) this.full = true;
    else this.shut();
  }
  /** To the question of Granny Ash, which starts the game. She already stands in the room. */
  skip() { Object.assign(this, { beat: 5, head: this.rail.ash.at(-1)!.t, rate: 1, talking: true, sec: 0, full: false, card: null, frozen: null }); }
  tick(dt: number) {
    if (this.card && (this.card.sec += dt) > 2.6) this.card = null;
    if (this.done) return;
    this.real += dt;
    if (this.frozen && (this.frozen.sec += dt) > FREEZE + LEAVE) this.frozen = null;
    if (this.held) return;
    this.sec += dt;
    const { open, close, end } = this.rail;
    const stop = this.talking ? close[this.beat] : Infinity;
    // Before a stop the camera gets slower. After an early press it catches up.
    const want = this.talking ? (this.press === 'wait' ? Math.min(1, Math.max(0, (stop - this.head) / 0.9)) : 1) : this.beat >= 0 && this.head < close[this.beat] ? 3.5 : 1;
    this.rate += (want - this.rate) * (1 - Math.exp(-dt * 5));
    this.head = Math.min(this.head + this.rate * dt, this.press === 'wait' ? stop : Infinity, end);
    if (this.talking && this.press === 'alone' && this.head >= stop) { this.shut(); if (this.held) return; }
    if (!this.talking && this.head >= (open[this.beat + 1] ?? Infinity)) {
      this.beat++;
      Object.assign(this, { talking: true, sec: 0, full: false });
      const { who } = BEATS[this.beat];
      if (!this.freezes && who !== 'ash' && BEATS.findIndex((b) => b.who === who) === this.beat) this.card = { who, sec: -0.35 };
    }
    if (this.head >= end) this.done = true;
  }
}
