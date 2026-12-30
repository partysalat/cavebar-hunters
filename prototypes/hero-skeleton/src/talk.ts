// PROTOTYPE - throwaway. How the game shows speech (Linear JK-23).
// Three forms with the same text in the same scene: dinos.html?cast=speech&form=A|B|C.
//   A: a bubble over the speaker. B: a text box at the bottom. C: a text box with a portrait.
// The text is on its own canvas above the scene, so the depth blur and the color grade do not touch it.
// This file does not import three.js. The scene tells it where each character is on the screen.
import { shapeOf, type Expr, type Mouth } from './faces.ts';

export const FORMS = { A: 'Bubble over the speaker', B: 'Text box', C: 'Text box with portrait' };
export type Form = keyof typeof FORMS;
export const MOMENTS = { talk: 'Dialogue', walk: 'On the way', shout: 'Encounter', edge: 'Screen edge' };
export type Moment = keyof typeof MOMENTS;

export interface Line {
  who: string;
  text: string;
  expr?: Expr;
  answers?: { by: string; options: { text: string; reply: Line }[] };
}
export const SCRIPTS: Record<Moment, Line[]> = {
  talk: [
    { who: 'tikk', expr: 'worried', text: 'Borr. The stew pot is empty. Again.' },
    { who: 'borr', text: 'It was full this morning. I looked inside. Then it was empty.' },
    { who: 'tikk', expr: 'surprised', text: 'You looked with a spoon!' },
    { who: 'borr', expr: 'happy', text: 'A big spoon. But listen, Tikk. The Guests want meat, the Guests want beer, and the Guests want it before the moon stands over the Cavebar. So we go to the Lair, we find a fat Honeyback, and we are home for supper.' },
    {
      who: 'tikk',
      text: 'Fine. Who goes into the Lair first?',
      answers: {
        by: 'borr',
        options: [
          { text: 'Me. I am the door.', reply: { who: 'tikk', expr: 'happy', text: 'Good. A door does not talk.' } },
          { text: 'You. You are quiet.', reply: { who: 'tikk', expr: 'worried', text: 'Quiet is not the same as brave.' } },
          { text: 'Ulf. He talks too much.', reply: { who: 'ulf', expr: 'surprised', text: 'I heard that!' } },
        ],
      },
    },
  ],
  walk: [
    { who: 'ulf', text: 'I smell a Nest-Nicker.' },
    { who: 'orm', expr: 'happy', text: 'That is Borr.' },
    { who: 'borr', expr: 'hurt', text: 'This is my good fur!' },
    { who: 'tikk', expr: 'worried', text: 'Quiet, all of you. The bushes have ears. And teeth.' },
  ],
  shout: [],
  edge: [
    { who: 'ulf', expr: 'surprised', text: 'I am at the edge of the world. It smells of fish.' },
    { who: 'orm', expr: 'happy', text: 'I am not lost. The path is lost.' },
    { who: 'tikk', text: 'Shh. I am a rock.' },
    { who: 'borr', expr: 'worried', text: 'Where is everybody?' },
  ],
};
export const SHOUTS: Record<string, string> = { borr: 'MEAT!', ulf: 'GOT YOU!', tikk: 'NINE KNOTS!', orm: 'SMOKE!' };

export interface Options {
  form: Form;
  letters: 'one' | 'all';
  names: 'on' | 'off';
  shout: 'own' | 'same';
  font: 'pixel' | 'plain';
  size: number; // screen pixels per text pixel at 1080p. One sprite pixel is 2.
}

// ---------- Text: a 5x7 pixel font as data, or a plain font of the system ----------

// Five columns per letter, from space to ~. The lowest bit is the top row, the highest bit is for g, j, p, q and y.
const FONT =
  '0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649562050 0000070000 001C224100 0041221C00 2A1C7F1C2A 08083E0808 0080700000 0808080808 0000606000 2010080402 ' +
  '3E5149453E 00427F4000 6251494946 2241494936 1814127F10 2745454539 3C4A494930 0171090503 3649494936 064949291E 0036360000 0080760000 0814224100 1414141414 0041221408 0201510906 ' +
  '3E415D594E 7E1111117E 7F49494936 3E41414122 7F4141413E 7F49494941 7F09090901 3E4149497A 7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F020C027F 7F0408107F 3E4141413E ' +
  '7F09090906 3E4151215E 7F09192946 4649494931 01017F0101 3F4040403F 1F2040201F 3F4038403F 6314081463 0708700807 6151494543 007F414100 0204081020 0041417F00 0402010204 4040404040 ' +
  '0001020400 2054545478 7F48444438 3844444428 384444487F 3854545418 00087E0902 18A4A4A47C 7F08040478 00447D4000 0080847D00 7F10284400 00417F4000 7C04180478 7C08040478 3844444438 ' +
  'FC24242418 18242424FC 7C08040408 4854545424 00043F4424 3C4040207C 1C2040201C 3C4030403C 4428102844 1CA0A0A07C 4464544C44 0008364100 00007F0000 0041360800 0808101008';
const GLYPHS = FONT.split(' ').map((g) => {
  const cols = g.match(/../g)!.map((c) => parseInt(c, 16));
  const used = cols.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
  return used.length ? cols.slice(used[0], used.at(-1)! + 1) : [0, 0]; // the narrow letters take less room
});
export const glyph = (ch: string): number[] | undefined => GLYPHS[ch.charCodeAt(0) - 32];
const PLAIN = '600 9px system-ui, "Segoe UI", sans-serif';
const LINE = 11; // from one row to the next, in text pixels
type Pen = CanvasRenderingContext2D;
const plainWidths = new Map<string, number>();
function widthOf(ch: string, font: Options['font'], c?: Pen): number {
  if (font === 'pixel' || !c) return (glyph(ch)?.length ?? 5) + 1;
  let w = plainWidths.get(ch);
  if (w === undefined) {
    c.font = PLAIN;
    plainWidths.set(ch, (w = c.measureText(ch).width));
  }
  return w;
}
const measure = (text: string, font: Options['font'], c?: Pen) => [...text].reduce((s, ch) => s + widthOf(ch, font, c), 0);
function write(c: Pen, text: string, x: number, y: number, color: string, font: Options['font']) {
  c.fillStyle = color;
  if (font === 'plain') {
    c.font = PLAIN;
    c.textBaseline = 'alphabetic';
  }
  for (const ch of text) {
    if (font === 'plain') c.fillText(ch, x, y + 7);
    else glyph(ch)?.forEach((col, i) => {
      for (let r = 0; r < 8; r++) if ((col >> r) & 1) c.fillRect(x + i, y + r, 1, 1);
    });
    x += widthOf(ch, font, c);
  }
}
/** Rows as [from, to] positions in the text, broken at spaces. */
export function wrap(text: string, max: number, font: Options['font'], c?: Pen): [number, number][] {
  const rows: [number, number][] = [];
  let [from, to, x] = [0, 0, 0];
  for (const word of text.matchAll(/\S+/g)) {
    const end = word.index + word[0].length;
    const w = measure(text.slice(to, end), font, c);
    if (to > from && x + w > max) {
      rows.push([from, to]);
      from = word.index;
      x = measure(word[0], font, c);
    } else x += w;
    to = end;
  }
  return [...rows, [from, to]];
}

// ---------- Which line, how many letters, which answer ----------

const CPS = 28; // letters per second. The mouth follows the same speed.
const ROWS = 3; // a longer text continues on the next page
const WIDE = { A: 168, B: 380, C: 300 }; // longest row of text, in text pixels
const SHOUT_SEC = 1.1;

export class Talk {
  moment: Moment = 'talk';
  lines: Line[] = [];
  i = 0;
  page = 0;
  sec = 0;
  full = false; // the player wants all letters now
  pick = 0;
  shout: { who: string; text: string; sec: number } | null = null;
  private lean: number | null = null; // -1, 0 or 1: how the bubble of this page sits over the speaker
  private rows: [number, number][] = [];
  private hits: { x: number; y: number; w: number; h: number; pick: number }[] = [];

  start(moment: Moment) {
    Object.assign(this, { moment, lines: SCRIPTS[moment].slice(), i: 0, shout: null });
    this.turnPage(0);
  }
  private turnPage(page: number) {
    Object.assign(this, { page, sec: 0, full: false, pick: 0, hits: [], lean: null });
  }
  get line(): Line | undefined {
    return this.lines[this.i];
  }
  /** Fits the current line into the form. The scene calls this before it asks anything else. */
  layout(o: Options, c?: Pen) {
    this.rows = this.line ? wrap(this.line.text, WIDE[o.form], o.font, c) : [];
    this.page = Math.min(this.page, Math.max(0, this.pages - 1)); // another form can have fewer pages
  }
  get pages() {
    return Math.ceil(this.rows.length / ROWS);
  }
  private get shownRows() {
    return this.rows.slice(this.page * ROWS, (this.page + 1) * ROWS);
  }
  private get spoken() {
    return (this.shownRows[0]?.[0] ?? 0) + Math.floor(this.sec * CPS);
  }
  private get end() {
    return this.shownRows.at(-1)?.[1] ?? 0;
  }
  private ready(o: Options) {
    return this.full || o.letters === 'all' || this.spoken >= this.end;
  }
  answering(o: Options) {
    return !!this.line?.answers && this.page === this.pages - 1 && this.ready(o);
  }
  tick(dt: number, o: Options) {
    this.sec += dt;
    if (this.shout && (this.shout.sec += dt) > SHOUT_SEC) this.shout = null;
    if (this.moment !== 'walk') return;
    // Short lines on the way go on alone, and then start again.
    const long = this.line ? Math.max(1.4, (this.end - (this.shownRows[0]?.[0] ?? 0)) / 14) + 0.7 : 2.5;
    if (this.sec > long) this.line ? this.next({ ...o, letters: 'all' }) : this.start('walk');
  }
  next(o: Options) {
    const l = this.line;
    if (!l) return this.start(this.moment);
    if (!this.ready(o)) return void (this.full = true);
    if (this.page < this.pages - 1) return this.turnPage(this.page + 1);
    if (l.answers) this.lines.splice(this.i + 1, 0, l.answers.options[this.pick].reply);
    this.i++;
    this.turnPage(0);
  }
  skip() {
    this.i = this.lines.length;
    this.turnPage(0);
  }
  choose(d: number, o: Options) {
    const n = this.line?.answers?.options.length;
    if (n && this.answering(o)) this.pick = (this.pick + d + n) % n;
  }
  /** Mouse or finger. Returns false if the point is not on an answer. */
  point(x: number, y: number): boolean {
    const h = this.hits.find((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
    if (h) this.pick = h.pick;
    return !!h;
  }
  mouth(): Mouth | undefined {
    const l = this.line;
    if (!l || this.full) return undefined;
    const i = (this.shownRows[0]?.[0] ?? 0) + Math.floor((Math.floor(this.sec * 6) / 6) * CPS);
    return i < this.end ? shapeOf(l.text.slice(i, i + 2).toLowerCase()) : undefined;
  }

  // ---------- Drawing ----------

  draw(c: Pen, o: Options, everybody: string[], where: (id: string) => Anchor, portrait: (id: string, side: 'left' | 'right') => Portrait) {
    const { width: W, height: H } = c.canvas;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, H);
    c.imageSmoothingEnabled = false;
    this.hits = [];
    const k = Math.max(1, Math.round((H / 1080) * o.size));
    const s = this.shout;
    if (s) {
      if (o.shout === 'own') this.burst(c, k + 2, where(s.who), s.text, s.sec, o);
      else if (o.form === 'A') this.bubble(c, k, where(s.who), [s.text], o, {});
      else this.box(c, k, s.who, [s.text], o, where, portrait, false);
    }
    const l = this.line;
    if (!l) return;
    const at = o.letters === 'all' || this.full ? Infinity : this.spoken;
    const rows = this.shownRows.map(([a, b]) => l.text.slice(a, Math.max(a, Math.min(b, at))));
    const answers = this.answering(o) ? l.answers! : undefined;
    const more = this.moment !== 'walk' && !answers && this.ready(o);
    if (o.form !== 'A') return this.box(c, k, l.who, rows, o, where, portrait, more, answers?.options.map((x) => x.text));
    // The size of the bubble is the size of the full text, so it does not grow with the letters.
    const w = Math.max(...this.shownRows.map(([a, b]) => measure(l.text.slice(a, b), o.font, c)));
    const [p, by] = [where(l.who), l.answers && this.page === this.pages - 1 ? where(l.answers.by) : undefined]; // the room for the answers is free from the start
    const mid = by && (p.x + by.x) / 2; // two bubbles: each one stays on the side of its character
    const side = (q: Anchor, other?: Anchor): [number, number] | undefined => (other && mid !== undefined ? (q.x < other.x ? [0, mid] : [mid, W]) : undefined);
    // One page keeps its place, so the bubble does not jump.
    this.lean ??= by ? 0 : leastHidden(p, (w + 16) * k, (rows.length * LINE + 11 + TAIL) * k, W, everybody.filter((id) => id !== l.who).map(where));
    this.bubble(c, k, p, rows, o, { w, more, limits: side(p, by), lean: this.lean });
    if (answers && by) this.bubble(c, k, by, answers.options.map((x) => x.text), o, { limits: side(by, p), pick: this.pick });
  }

  private bubble(c: Pen, k: number, p: Anchor, rows: string[], o: Options, q: { w?: number; more?: boolean; limits?: [number, number]; pick?: number; lean?: number }) {
    const { width: W, height: H } = c.canvas;
    const list = q.pick !== undefined;
    const w = Math.ceil(q.w ?? Math.max(...rows.map((r) => measure(r, o.font, c)))) + 16 + (list ? 8 : 0);
    const h = rows.length * LINE + 11;
    const gone = p.x < 0 || p.x > W; // the speaker is off screen
    const named = o.names === 'on' || gone;
    const [lo, hi] = (q.limits ?? [0, W]).map((v) => v / k);
    const M = 4;
    const px = p.x / k;
    const x = Math.round(clamp(px - w / 2 + (q.lean ?? 0) * (w / 2 - 14), lo + M, hi - w - M));
    // Over the head. Without room there, under the feet.
    let y = Math.round(p.top / k) - h - TAIL - 1;
    const under = y < M + (named ? 8 : 0);
    if (under) y = Math.round(clamp(p.feet / k + TAIL + 1, M, H / k - h - M));
    y = Math.min(y, Math.floor(H / k) - h - TAIL - M);
    const tip = Math.round(clamp(clamp(px, 2, W / k - 2) - x, -14, w + 14));
    c.setTransform(k, 0, 0, k, 0, 0);
    const img = blob(`b${w}|${h}|${tip}`, w + 2 * PAD, h + TAIL + 1, (i, j) => rounded(i - PAD, j, w, h) || tail(i - PAD, j, h, clamp(tip, 10, w - 10), tip), PAPER, INK);
    if (under) {
      c.save();
      c.translate(0, y + h);
      c.scale(1, -1);
      c.drawImage(img, x - PAD, 0);
      c.restore();
    } else c.drawImage(img, x - PAD, y);
    if (named) this.tag(c, x + 5, under ? y + h - 4 : y - 8, `${p.name}${gone ? (p.x < 0 ? ' <' : ' >') : ''}`);
    if (list) this.list(c, k, rows, x + 8, y + 6, w - 16, q.pick!, o);
    else rows.forEach((r, i) => write(c, r, x + 8, y + 6 + i * LINE, INK, o.font));
    if (q.more) this.arrow(c, x + w - 9, y + h - 1);
  }

  private box(c: Pen, k: number, who: string, rows: string[], o: Options, where: (id: string) => Anchor, portrait: (id: string, side: 'left' | 'right') => Portrait, more: boolean, answers?: string[]) {
    const { width: W, height: H } = c.canvas;
    const [sw, sh] = [Math.floor(W / k), Math.floor(H / k)];
    const p = where(who);
    const side = p.x <= W / 2 ? 'left' : 'right';
    const pic = o.form === 'C' ? portrait(who, side) : null;
    const pk = Math.max(1, Math.round((H / 1080) * 2)); // a portrait pixel is as large as a sprite pixel
    const [pw, ph] = pic ? [Math.ceil((pic.w * pk) / k), Math.ceil((pic.h * pk) / k)] : [0, 0];
    const inside = !!pic && !!answers; // C shows the answers under the question
    const w = Math.min(sw - 8, WIDE[o.form] + 22 + (pic ? pw + 6 : 0));
    const h = (ROWS + (inside ? answers!.length - 1 : 0)) * LINE + 14;
    const [x, y] = [Math.floor((sw - w) / 2), sh - h - 8];
    c.setTransform(k, 0, 0, k, 0, 0);
    // The box does not show where the speaker is, so a mark does.
    this.arrow(c, clamp(p.x / k, 6, sw - 6), clamp(p.top / k - 5, 6, y - 8), '#ffd470', 4);
    c.drawImage(blob(`r${w}|${h}`, w, h, (i, j) => rounded(i, j, w, h), PAPER, INK), x, y);
    let tx = x + 11;
    if (pic) {
      const fx = side === 'left' ? x + 5 : x + w - pw - 9;
      const fy = y + h - ph - 9;
      if (side === 'left') tx = fx + pw + 10;
      c.drawImage(blob(`p${pw}|${ph}`, pw + 4, ph + 4, (i, j) => rounded(i, j, pw + 4, ph + 4), '#6b4a34', INK), fx, fy);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(pic.img, pic.x, pic.y, pic.w, pic.h, (fx + 2) * k, (fy + 2) * k + (ph * k - pic.h * pk), pic.w * pk, pic.h * pk);
      c.setTransform(k, 0, 0, k, 0, 0);
    }
    this.tag(c, tx - 3, y - 7, p.name);
    rows.forEach((r, i) => write(c, r, tx, y + 8 + i * LINE, INK, o.font));
    if (more) this.arrow(c, side === 'left' || !pic ? x + w - 11 : x + w - pw - 18, y + h - 6);
    if (!answers) return;
    if (inside) return this.list(c, k, answers, tx, y + 8 + Math.max(1, rows.length) * LINE, WIDE.C, this.pick, o);
    const aw = Math.ceil(Math.max(...answers.map((a) => measure(a, o.font, c)))) + 26;
    const ah = answers.length * LINE + 11;
    c.drawImage(blob(`r${aw}|${ah}`, aw, ah, (i, j) => rounded(i, j, aw, ah), PAPER, INK), x + w - aw, y - ah - 3);
    this.list(c, k, answers, x + w - aw + 8, y - ah + 3, aw - 16, this.pick, o);
  }

  private burst(c: Pen, k: number, p: Anchor, text: string, sec: number, o: Options) {
    const { width: W } = c.canvas;
    const w = Math.ceil(measure(text, o.font, c));
    const [rx, ry] = [Math.round(w * 0.58 + 9), 12];
    const [bw, bh] = [rx * 2 + 12, ry * 2 + 10];
    const shake = sec < 0.3 ? Math.round(Math.sin(sec * 70) * 1.5) : 0;
    const x = Math.round(clamp(p.x / k - bw / 2, 2, W / k - bw - 2));
    const y = Math.max(2, Math.round(p.top / k) - bh - TAIL + 6);
    const tip = Math.round(clamp(p.x / k - x, 4, bw - 4));
    const spiky = (i: number, j: number) => {
      const [u, v] = [(i - bw / 2) / rx, (j - bh / 2) / ry];
      const a = (Math.atan2(v, u) / Math.PI / 2 + 1) * 15;
      return Math.hypot(u, v) < 0.92 + 0.34 * Math.abs((a % 1) - 0.5);
    };
    c.setTransform(k, 0, 0, k, 0, 0);
    c.drawImage(blob(`s${bw}|${tip}`, bw, bh + TAIL, (i, j) => spiky(i, j) || tail(i, j, bh - 7, clamp(tip, 20, bw - 20), tip), '#fff3c4', '#8a1f10'), x + shake, y);
    write(c, text, x + shake + Math.round((bw - w) / 2), y + Math.round(bh / 2) - 4, '#8a1f10', o.font);
  }

  private list(c: Pen, k: number, rows: string[], x: number, y: number, w: number, pick: number, o: Options) {
    rows.forEach((r, i) => {
      if (i === pick) {
        c.fillStyle = '#b5541c';
        c.fillRect(x - 3, y + i * LINE - 2, w + 6, LINE);
      }
      write(c, r, x + 8, y + i * LINE, i === pick ? '#fff3d8' : INK, o.font);
      if (i === pick) write(c, '>', x, y + i * LINE, '#fff3d8', 'pixel');
      this.hits.push({ x: (x - 3) * k, y: (y + i * LINE - 2) * k, w: (w + 6) * k, h: LINE * k, pick: i });
    });
  }
  private tag(c: Pen, x: number, y: number, name: string) {
    const w = measure(name, 'pixel') + 9;
    c.drawImage(blob(`t${w}`, w, 13, (i, j) => rounded(i, j, w, 13, 3), INK, INK), x, y);
    write(c, name, x + 5, y + 3, '#ffd99a', 'pixel');
  }
  private arrow(c: Pen, x: number, y: number, color = '#b5541c', r = 3) {
    const up = Math.floor(performance.now() / 300) % 2;
    for (const [d, fill] of [[1, INK], [0, color]] as const) {
      if (d && r === 3) continue; // only the mark over a speaker needs an outline
      c.fillStyle = fill;
      for (let i = 0; i <= r + d; i++) c.fillRect(Math.round(x) - r - d + i, Math.round(y) - r + i - up - d, (r + d - i) * 2 + 1, 1 + d * 2);
    }
  }
}

export interface Anchor {
  x: number; // screen pixels
  top: number; // just over the hair
  feet: number;
  name: string;
}
export interface Portrait {
  img: HTMLCanvasElement;
  x: number; // the part around the head
  y: number;
  w: number;
  h: number;
}

/** Which place over the speaker hides the fewest heads of the others: in the middle, to the left or to the right. */
function leastHidden(p: Anchor, w: number, h: number, W: number, others: Anchor[]): number {
  const hidden = (lean: number) => {
    const x = clamp(p.x - w / 2 + (lean * w) / 2, 0, W - w);
    return others.reduce((s, a) => {
      const r = (a.feet - a.top) * 0.25; // a head is about half as wide as the character is high
      const [u, v] = [Math.min(x + w, a.x + r) - Math.max(x, a.x - r), Math.min(p.top, a.top + r * 2) - Math.max(p.top - h, a.top)];
      return s + (u > 0 && v > 0 ? u * v : 0);
    }, 0);
  };
  return [0, -1, 1].reduce((best, l) => (hidden(l) < hidden(best) - 1 ? l : best), 0);
}
const PAPER = '#f2e4c4';
const INK = '#2c1a10';
const TAIL = 9;
const PAD = 16; // the tail can lean out of the bubble
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(Math.max(a, b), v));
const rounded = (x: number, y: number, w: number, h: number, r = 5) => {
  if (x < 0 || y < 0 || x >= w || y >= h) return false;
  const [dx, dy] = [Math.max(r - x - 0.5, x + 0.5 - (w - r), 0), Math.max(r - y - 0.5, y + 0.5 - (h - r), 0)];
  return dx * dx + dy * dy <= r * r;
};
const tail = (x: number, y: number, h: number, base: number, tip: number) => {
  const u = (y - h + 2) / (TAIL + 1);
  return u >= 0 && u <= 1 && Math.abs(x - (base + (tip - base) * u)) <= (1 - u) * 5;
};
// Any shape, drawn once on the pixel grid with an outline of one pixel.
const blobs = new Map<string, HTMLCanvasElement>();
function blob(key: string, w: number, h: number, inside: (x: number, y: number) => boolean, fill: string, line: string): HTMLCanvasElement {
  let img = blobs.get(key);
  if (img) return img;
  img = document.createElement('canvas');
  [img.width, img.height] = [w, h];
  const c = img.getContext('2d')!;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      c.fillStyle = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => inside(x + a, y + b)) ? fill : line;
      c.fillRect(x, y, 1, 1);
    }
  if (blobs.size > 400) blobs.clear();
  blobs.set(key, img);
  return img;
}
