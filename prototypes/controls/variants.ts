// PROTOTYPE - throwaway (JK-35). Three control schemes for a Hero turn, on one page: ?variant=A, B or C.
import {
  active, alive, approach, behind, chance, check, COLS, costTo, edge, endTurn, face, field, free, g, gap, guards, guardsOn, long, pathTo, reactTo, ready, ROWS, spotFor, targets, use, walkPath,
  type Ability, type Field, type Unit,
} from './game.ts';
import { inp, type V } from './input.ts';
import { cam, D, ground, pick, W } from './stage.ts';

export interface Variant {
  name: string;
  about: string;
  layout: 'bar' | 'wheel' | 'pads';
  begin(u: Unit): void;
  update(u: Unit, dt: number): void;
  hints(): [pad: number | string, key: string, label: string][];
}
/** What the HUD shows. The variants fill this in on each frame. */
export const ui = { sel: undefined as Ability | undefined, cost: 0, label: undefined as { at: V; text: string; bad?: boolean } | undefined, note: '', wheel: -2, hold: 0, clicked: -1, end: false, msg: '', msgT: 0 };
const tell = (t: string) => { ui.msg = t; ui.msgT = 1.6; };
const [SEL, BAD, OK] = ['#ffd070', '#ff5a48', '#8dffa8'];
const digit = () => { for (let i = 0; i < 9; i++) if (inp.hit('Digit' + (i + 1))) return i; const c = ui.clicked; ui.clicked = -1; return c; };
const byScreen = (a: Unit, b: Unit) => a.x - b.x;
const nearest = (u: Unit, a: Ability) => targets(u, a).sort((p, q) => edge(u, p) - edge(u, q))[0] as Unit | undefined;
const limit = (u: V, p: V, r: number): V => { const l = gap(u, p); return l <= r ? p : { x: u.x + ((p.x - u.x) * r) / l, z: u.z + ((p.z - u.z) * r) / l }; };
const inside = (p: V): V => ({ x: Math.min(W / 2, Math.max(-W / 2, p.x)), z: Math.min(D / 2, Math.max(-D / 2, p.z)) });
/** A good first place: between the Dino and the Hero */
function firstSpot(u: Unit, a: Ability, dino?: Unit): V {
  if (a.id === 'hop') { const t = alive('dino').sort((p, q) => edge(u, p) - edge(u, q))[0]; return limit(u, { x: 2 * u.x - t.x, z: 2 * u.z - t.z }, 3); }
  if (dino && g.traps.length) return limit(u, { ...g.traps[0] }, a.range);
  const t = dino ?? alive('dino').sort((p, q) => edge(u, p) - edge(u, q))[0];
  const l = gap(u, t) || 1, s = t.r + 1.2;
  return limit(u, { x: t.x + ((u.x - t.x) * s) / l, z: t.z + ((u.z - t.z) * s) / l }, a.range);
}
/** Walks around small things: tries the direction first, then turns away from it */
function stepped(u: Unit, m: V, dist: number, may: (p: V) => boolean): V | undefined {
  const t = Math.atan2(m.z, m.x), l = Math.hypot(m.x, m.z);
  for (const off of [0, 0.35, -0.35, 0.75, -0.75, 1.15, -1.15]) {
    const s = dist * l * Math.cos(off), p = { x: u.x + Math.cos(t + off) * s, z: u.z + Math.sin(t + off) * s };
    if (may(p)) return p;
  }
}
const areas = new WeakMap<Field, HTMLCanvasElement>();
function showArea(f: Field) {
  let c = areas.get(f);
  if (!c) {
    const S = 6;
    c = Object.assign(document.createElement('canvas'), { width: COLS * S, height: ROWS * S });
    const x = c.getContext('2d')!;
    const on = (i: number, j: number) => i >= 0 && j >= 0 && i < COLS && j < ROWS && f.dist[j * COLS + i] < Infinity;
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) if (on(i, j)) {
      x.fillStyle = '#70b8ff30'; x.fillRect(i * S, j * S, S, S); x.fillStyle = '#9ad0ffd0';
      if (!on(i - 1, j)) x.fillRect(i * S, j * S, 2, S);
      if (!on(i + 1, j)) x.fillRect(i * S + S - 2, j * S, 2, S);
      if (!on(i, j - 1)) x.fillRect(i * S, j * S, S, 2);
      if (!on(i, j + 1)) x.fillRect(i * S, j * S + S - 2, S, 2);
    }
    areas.set(f, c);
  }
  ground.image(c);
}
/** Rings, lines and the hit chance. `from` = where the Hero will stand. */
function showAim(u: Unit, a: Ability, t?: Unit, p?: V, from: V = u) {
  const was = { x: u.x, z: u.z };
  Object.assign(u, from);
  if (a.range > 2) ground.ring(u, a.range + u.r, '#ffffff80', 0.07, [0.35, 0.25]);
  const all = a.aim === 'self' ? (a.id === 'round' ? alive('hero') : a.range ? alive('dino') : [u]) : a.aim === 'ground' ? [] : targets(u, a);
  for (const o of all) ground.ring(o, o.r + 0.15, edge(u, o) <= a.range + 0.01 || !a.range ? (a.aim === 'self' ? SEL : '#ffffffb0') : '#ffffff38', 0.07);
  if (a.aim === 'self') ui.label = { at: u, text: a.name };
  if (t) {
    const no = check(u, a, t), { p: c, adv } = chance(u, a, t);
    ground.ring(t, t.r + 0.25, no ? BAD : SEL, 0.17);
    const l = gap(u, t) || 1, dir = { x: (t.x - u.x) / l, z: (t.z - u.z) / l }, push = t.heavy ? 1.5 : a.push;
    if (!no && a.push) ground.arrow({ x: t.x + dir.x * t.r, z: t.z + dir.z * t.r }, { x: t.x + dir.x * (t.r + push!), z: t.z + dir.z * (t.r + push!) }, SEL);
    if (!no && a.id === 'snare') ground.arrow(t, { x: u.x + dir.x * (u.r + t.r), z: u.z + dir.z * (u.r + t.r) }, SEL);
    const hit = a.aim !== 'dino' ? '' : a.presses ? ' · Daring Move' : ` · ${Math.round(c * 100)}%${adv > 0 ? (behind(u, t) ? ' from behind' : ' ▲') : adv < 0 ? ' ▼ Disadvantage' : ''}`;
    if (!p) ui.label = { at: t, text: no || a.name + hit, bad: !!no };
  }
  if (p) {
    const no = check(u, a, t, p);
    if (t) ground.line([t, p], SEL, 0.1, [0.3, 0.2]);
    ground.ring(p, a.id === 'trap' ? 0.6 : 0.45, no ? BAD : OK, 0.12, [], no ? '#ff5a4840' : '#8dffa840');
    ground.cross(p, no ? BAD : OK);
    ui.label = { at: p, text: no || a.name, bad: !!no };
  }
  Object.assign(u, was);
}
const warn = (list: Unit[]) => { for (const e of list) { ground.ring(e, e.r + 1.6, BAD, 0.1, [0.2, 0.15]); ui.note = `${list.map((x) => x.name).join(', ')} gets an opportunity attack`; } };
const busy = async (f: () => Promise<unknown>) => { g.busy = true; await f(); g.busy = false; if (!active().hp && !g.over) void endTurn(); };
const under = (c: V, mouse: boolean) => {
  const list = g.units.filter((t) => t.hp > 0 || t.side === 'hero');
  const q = mouse ? pick(inp.mouse, 0.8) : c;
  return list.filter((t) => Math.min(gap(t, c), gap(t, q)) < t.r + 0.35).sort((a, b) => gap(a, q) - gap(b, q))[0] as Unit | undefined;
};

// ================= A: walk and bar =================
function walkAndBar(): Variant {
  let f: Field, sel = 0, tgt: Unit | undefined, auto = true, spot: V | undefined, asked = false, pan: V = { x: 0, z: 0 };
  const choose = (i: number) => { sel = i === sel ? -1 : i; auto = true; spot = undefined; };
  async function go(u: Unit, a?: Ability, t?: Unit, p?: V) {
    await busy(async () => {
      const path = gap(f.start, u) > 0.05 ? pathTo(f, { x: u.x, z: u.z }, u) : null;
      if (path) {
        g.moveLeft = Math.max(0, g.moveLeft - Math.min(long(path), costTo(f, u) || long(path)));
        for (const e of guardsOn(u, path)) { const end = { x: u.x, z: u.z }; await reactTo(u, { x: e.x + e.r + u.r, z: e.z }, end); }
      }
      if (a && u.hp && !check(u, a, t, p)) await use(u, a, t, p); // a natural 20 can throw the Hero out of range
    });
    if (a) { f = field(u, g.moveLeft); sel = -1; spot = undefined; }
  }
  return {
    name: 'Walk and bar', layout: 'bar',
    about: 'You walk the Hero inside the blue area. The walk is free until you act: <b>Back</b> returns the Hero. You choose an ability on the bar, then a target.',
    begin(u) { f = field(u, g.moveLeft); sel = 0; auto = true; spot = undefined; asked = false; pan = { x: 0, z: 0 }; },
    hints: () => spot ? [['L-stick', 'WASD / mouse', 'move the mark'], [0, 'Space', 'place'], [1, 'Esc', 'back']]
      : [['L-stick', 'WASD', 'walk'], ['LB RB', 'Q E / 1–9', 'ability'], ['D-pad ◂▸', '◂ ▸ / mouse', 'target'], [0, 'Space', 'use'], [1, 'Esc', 'undo walk'], [3, 'Enter', 'end turn'], ['R-stick', 'Shift+WASD', 'camera']],
    update(u, dt) {
      const step = +inp.hit('KeyE', 'pad5') - +inp.hit('KeyQ', 'pad4'), d = digit();
      if (d >= 0) choose(d);
      else if (step) { let i = sel; for (let k = 0; k < 9; k++) { i = (i + step + 9) % 9; if (!ready(u, u.kit[i])) break; } if (i !== sel) choose(i); }
      const a = u.kit[sel] as Ability | undefined;
      const shift = inp.down('ShiftLeft', 'ShiftRight'), look = shift ? inp.move : inp.look;
      pan = { x: pan.x + look.x * 12 * dt, z: pan.z + look.z * 12 * dt };
      u.walking = false;
      if (spot && a) {
        if (inp.mouseMode) spot = limit(u, pick(inp.mouse), a.range);
        else if (!shift) { const k = 9 * Math.hypot(inp.move.x, inp.move.z) * dt; spot = limit(u, inside({ x: spot.x + inp.move.x * k, z: spot.z + inp.move.z * k }), a.range); }
      } else if (!shift && (inp.move.x || inp.move.z)) {
        const p = stepped(u, inp.move, 4.5 * dt, (q) => free(q, u) && costTo(f, q) < Infinity);
        if (p) { face(u, p); Object.assign(u, p); u.walking = true; asked = false; }
        pan = { x: 0, z: 0 };
      }
      showArea(f);
      ui.cost = gap(f.start, u) < 0.05 ? 0 : Math.min(g.moveLeft, costTo(f, u));
      if (ui.cost > 0.3) { const path = pathTo(f, u, u); ground.ring(f.start, 0.4, '#9ad0ff', 0.08, [0.15, 0.1]); if (path) { ground.line(path, '#9ad0ff', 0.08, [0.2, 0.15]); warn(guardsOn(u, path)); } }
      // target
      if (a && !spot && a.aim !== 'self' && a.aim !== 'ground') {
        const list = targets(u, a).sort(byScreen);
        const hover = inp.mouseMode ? under(pick(inp.mouse), true) : undefined;
        const s = +inp.hit('ArrowRight', 'pad15', 'Tab') - +inp.hit('ArrowLeft', 'pad14');
        if (hover && list.includes(hover)) { tgt = hover; auto = false; }
        else if (s && list.length) { tgt = list[(list.indexOf(tgt!) + s + list.length) % list.length]; auto = false; }
        else if (auto || !list.includes(tgt!)) tgt = nearest(u, a);
      } else if (!spot) tgt = undefined;
      ui.sel = a;
      if (a) showAim(u, a, tgt, spot);
      const see = inp.mouseMode ? u : spot ?? (tgt ? limit(u, tgt, 12) : u); // the camera shows the Hero and the target
      cam.want = { x: (u.x + see.x) / 2 + pan.x, z: (u.z + see.z) / 2 + pan.z };
      if (inp.hit('Space', 'pad0', 'mouse0') && a) {
        const no = spot || a.aim === 'ground' ? ready(u, a) || (spot ? check(u, a, tgt, spot) : '') : check(u, a, tgt);
        if (no) return tell(no);
        if (!spot && (a.aim === 'ground' || a.aim === 'bait')) spot = firstSpot(u, a, tgt);
        else void go(u, a, tgt, spot);
      } else if (inp.hit('Escape', 'pad1', 'mouse2')) {
        if (spot) spot = undefined;
        else if (ui.cost) { Object.assign(u, f.start); tell('Back to the start of the walk'); }
      } else if (ui.end || inp.hit('Enter', 'pad3')) {
        if (g.action && !asked) { asked = true; return tell('The Action is not used. Press again to end the turn.'); }
        void go(u).then(() => { if (u.hp && !g.over) void endTurn(); });
      }
    },
  };
}

// ================= B: cursor =================
function cursor(): Variant {
  let f: Field, c: V = { x: 0, z: 0 }, a: Ability | undefined, dino: Unit | undefined, open = false, pan: V = { x: 0, z: 0 };
  const reset = (u: Unit) => { a = ready(u, u.kit[0]) ? undefined : u.kit[0]; dino = undefined; };
  async function go(u: Unit, path: V[] | null, b?: Ability, t?: Unit, p?: V) {
    await busy(async () => {
      if (path && path.length > 1) { g.moveLeft = Math.max(0, g.moveLeft - long(path));
        const blow = b?.aim === 'dino' && b.dice && !b.presses && b.range <= 2;
        if (!(await (blow ? approach(u, path, t!) : walkPath(u, path)))) return;
      }
      if (b && u.hp) await use(u, b, t, p);
    });
    f = field(u, g.moveLeft); reset(u); pan = { x: 0, z: 0 };
  }
  return {
    name: 'Cursor', layout: 'wheel',
    about: '<b>Left click</b>: walk, attack, place. <b>Right click</b>: back. Keys <b>1–9</b> or the bar: ability. Move the mouse to the screen edge, or press WASD, to move the camera. <b>Space</b>: camera back to the Hero. First walk, then act: the Action ends the walk.',
    begin(u) { f = field(u, g.moveLeft); c = { x: u.x, z: u.z }; pan = { x: 0, z: 0 }; open = false; reset(u); },
    hints: () => open ? [['L-stick', '', 'choose'], [2, '', 'release: take it'], [1, '', 'close']]
      : [['L-stick', 'mouse', 'cursor'], ['R-stick', 'WASD', 'camera'], [0, 'Click', a && (a.aim === 'ground' || dino) ? 'place' : 'walk / use'], [2, '1–9', inp.device === 'pad' ? 'hold: abilities' : 'ability'], ['LB RB', 'Tab', 'next target'], [1, 'Right click', 'back'], [3, 'Enter', 'end turn']],
    update(u, dt) {
      u.walking = false;
      const d = digit();
      const take = (i: number) => { const no = ready(u, u.kit[i]); if (no) return tell(no); a = u.kit[i]; dino = undefined; if (a.aim === 'ground' && !inp.mouseMode) c = firstSpot(u, a); };
      if (d >= 0) take(d);
      if (inp.hit('pad2')) { open = true; ui.wheel = -1; }
      if (open) {
        if (Math.hypot(inp.move.x, inp.move.z) > 0.5) ui.wheel = Math.round((Math.atan2(inp.move.x, -inp.move.z) / (2 * Math.PI)) * 9 + 9) % 9;
        if (inp.hit('pad1')) open = false;
        else if (inp.up('pad2') || inp.hit('pad0')) { open = false; if (ui.wheel >= 0) take(ui.wheel); }
        if (!open) ui.wheel = -2;
        showArea(f);
        return;
      }
      const keys = inp.device === 'keys', m = keys ? inp.arrows : inp.move, look = keys ? inp.move : inp.look; // with a keyboard, WASD moves the camera and the arrows move the cursor
      if (inp.mouseMode && inp.hit('Space')) pan = { x: 0, z: 0 };
      let t = under(c, inp.mouseMode);
      const l = Math.hypot(m.x, m.z);
      if (inp.mouseMode) {
        c = inside(pick(inp.mouse)); t = under(c, true);
        const { x, y } = inp.mouse, e = 30;
        pan = { x: pan.x + (+(x > innerWidth - e) - +(x < e)) * 10 * dt, z: pan.z + (+(y > innerHeight - e) - +(y < e)) * 10 * dt };
      } else if (l) { const s = (inp.device === 'pad' ? 3 + 11 * l * l : 9) * (t ? 0.5 : 1) * dt; c = inside({ x: c.x + m.x * s, z: c.z + m.z * s }); }
      else if (t && !(a && (a.aim === 'ground' || dino))) c = { x: c.x + (t.x - c.x) * Math.min(1, dt * 12), z: c.z + (t.z - c.z) * Math.min(1, dt * 12) }; // the cursor snaps
      if (a && dino) t = undefined;
      const s = +inp.hit('Tab', 'pad5') - +inp.hit('pad4');
      if (s) {
        const list = targets(u, a && a.aim !== 'self' && a.aim !== 'ground' ? a : u.kit[0]).sort(byScreen);
        if (list.length) { t = list[(list.indexOf(t!) + s + list.length) % list.length]; c = { x: t.x, z: t.z }; inp.mouseMode = false; }
      }
      pan = { x: pan.x + look.x * 12 * dt, z: pan.z + look.z * 12 * dt };
      cam.want = inp.mouseMode ? { x: u.x + pan.x, z: u.z + pan.z } : { x: u.x + (c.x - u.x) * 0.6 + pan.x, z: u.z + (c.z - u.z) * 0.6 + pan.z };
      showArea(f);
      ui.sel = a;
      const ok = inp.hit('pad0', 'mouse0') || (!inp.mouseMode && inp.hit('Space'));
      if (inp.hit('Escape', 'pad1', 'mouse2')) { reset(u); return; }
      if (ui.end || inp.hit('Enter', 'pad3')) { void endTurn(); return; }
      if (a && (a.aim === 'ground' || dino)) { // place
        showAim(u, a, dino, c);
        if (ok) { const no = check(u, a, dino, c); if (no) tell(no); else void go(u, null, a, dino, { ...c }); }
        return;
      }
      if (a?.aim === 'self') { showAim(u, a); if (ok) void go(u, null, a); return; }
      if (a && t && targets(u, a).includes(t)) { // walk there and use it
        const spot = ready(u, a) ? null : spotFor(f, u, t, a.range), path = spot && pathTo(f, spot, u);
        if (path && long(path) > 0.05) { ui.cost = long(path); ground.line(path, '#ffffff', 0.12, [0.25, 0.15]); ground.ring(spot!, 0.35, '#ffffff', 0.1); warn(guardsOn(u, path)); }
        showAim(u, a, t, undefined, spot ?? u);
        if (ok) {
          if (!path) return tell(ready(u, a) || check(u, a, t) || 'Too far');
          if (a.aim === 'bait') { dino = t; if (!inp.mouseMode) c = firstSpot(u, a, t); const walk = long(path) > 0.05 ? path : null; if (walk) { const [b, x] = [a, t]; void go(u, walk).then(() => { a = b; dino = x; }); } return; }
          void go(u, path, a, t);
        }
        return;
      }
      if (t) { ground.ring(t, t.r + 0.2, '#ffffff', 0.08); ui.label = { at: t, text: t === u ? 'This Hero' : a || t.side === 'hero' ? t.name : `${t.name}: choose an ability`, bad: t.side === 'dino' }; if (ok && t !== u) tell(t.side === 'dino' ? 'Action is used' : `${t.name} stands here`); return; }
      const path = pathTo(f, c, u);
      if (path) { ui.cost = long(path); ground.line(path, '#ffffff', 0.12, [0.25, 0.15]); warn(guardsOn(u, path)); }
      ground.ring(c, 0.4, path ? '#ffffff' : BAD, 0.1); ground.cross(c, path ? '#ffffff' : BAD, 0.2);
      if (gap(c, u) > 0.5) ui.label = { at: c, text: path ? `${long(path).toFixed(1)} m` : g.action ? 'Too far' : 'No walk after the Action', bad: !path };
      if (ok) { if (path) void go(u, path); else tell(g.action ? 'Too far to walk' : 'The Action ended the walk'); }
    },
  };
}

// ================= C: hold and aim =================
export const FACE = [2, 3, 1, 0], KEYS = ['KeyJ', 'KeyI', 'KeyL', 'KeyK']; // left, top, right, bottom
export const padSlots = (u: Unit) => [0, 1, 2, 3, 6, 7, 8, g.units.some((o) => o.side === 'hero' && !o.hp && edge(u, o) <= 1.2) ? 5 : 4];
function holdAndAim(): Variant {
  let slot = -1, code = '', p: V | undefined, t: Unit | undefined, dino: Unit | undefined, second = -1;
  const clear = () => { slot = -1; p = t = undefined; };
  return {
    name: 'Hold and aim', layout: 'pads',
    about: 'Each ability has its own button. <b>Hold</b> it, aim with the left stick, <b>release</b> it to use the ability. A short press takes the nearest target. Walking spends the movement at once.',
    begin() { clear(); dino = undefined; second = -1; ui.hold = 0; },
    hints: () => slot >= 0 ? [['L-stick', 'WASD / mouse', 'aim'], ['release', 'release', 'use'], [6, 'Esc', 'cancel']]
      : [['L-stick', 'WASD', 'walk'], ['X Y B A', 'J I L K / 1–8', 'hold: ability'], ['LB +', 'Shift +', 'Bonus Actions'], [5, 'Enter', 'hold: end turn']],
    update(u, dt) {
      const slots = padSlots(u);
      if (slot < 0) {
        const more = inp.down('pad4', 'ShiftLeft', 'ShiftRight') ? 4 : 0;
        for (let i = 0; i < 4; i++) for (const k of ['pad' + FACE[i], KEYS[i]]) if (inp.hit(k)) [slot, code] = [i + more, k];
        for (let i = 0; i < 8; i++) if (inp.hit('Digit' + (i + 1))) [slot, code] = [i, 'Digit' + (i + 1)];
        if (slot >= 0) {
          const no = ready(u, u.kit[slots[slot]]);
          if (no) { tell(no); clear(); }
          else if (second !== slots[slot]) { dino = undefined; second = -1; }
        }
      }
      u.walking = false;
      const near = alive('dino').filter((e) => e.opp && e.react && edge(u, e) < 3);
      if (slot >= 0) { // aim
        ui.hold = 0;
        const a = u.kit[slots[slot]], place = a.aim === 'ground' || !!dino, m = inp.move, l = Math.hypot(m.x, m.z);
        ui.sel = a;
        if (inp.hit('Escape', 'pad6', 'mouse2')) { clear(); dino = undefined; second = -1; return; }
        if (place) {
          p ??= firstSpot(u, a, dino);
          if (inp.mouseMode) p = limit(u, pick(inp.mouse), a.range);
          else if (inp.device === 'pad') { // the stick is the place: half way out = half the range
            if (l) { const w = inside({ x: u.x + m.x * a.range, z: u.z + m.z * a.range }), k = 1 - Math.exp(-dt * 10); p = { x: p.x + (w.x - p.x) * k, z: p.z + (w.z - p.z) * k }; }
          } else if (l) p = limit(u, inside({ x: p.x + m.x * 9 * dt, z: p.z + m.z * 9 * dt }), a.range);
        } else if (a.aim !== 'self') {
          const list = targets(u, a), dir = inp.mouseMode ? { x: pick(inp.mouse).x - u.x, z: pick(inp.mouse).z - u.z } : m;
          const off = (o: Unit) => o === u ? 2 : Math.abs(((Math.atan2(o.z - u.z, o.x - u.x) - Math.atan2(dir.z, dir.x) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) + edge(u, o) * 0.02;
          if (inp.mouseMode) t = list.sort((x, y) => gap(x, pick(inp.mouse, 0.8)) - gap(y, pick(inp.mouse, 0.8)))[0];
          else if (l > 0.3) t = list.sort((x, y) => off(x) - off(y))[0];
          else t ??= nearest(u, a);
        }
        const at = p ?? t;
        if (at && at !== u) face(u, at);
        showAim(u, a, dino ?? t, p);
        cam.want = at && !inp.mouseMode ? { x: (u.x + at.x) / 2, z: (u.z + at.z) / 2 } : { x: u.x, z: u.z };
        if (!inp.down(code)) {
          const no = check(u, a, dino ?? t, p);
          if (no) tell(no);
          else if (a.aim === 'bait' && !dino) { dino = t; second = slots[slot]; tell('Hold the button again and aim at a place'); }
          else { const [x, y] = [dino ?? t, p]; dino = undefined; second = -1; void use(u, a, x, y).then(() => { if (!u.hp && !g.over) void endTurn(); }); }
          clear();
        }
        return;
      }
      ui.sel = undefined;
      ground.ring(u, u.r + g.moveLeft, '#9ad0ffc0', 0.1, [], '#70b8ff18');
      for (const e of near) ground.ring(e, e.r + 1.2 + u.r, '#ff5a48b0', 0.07, [0.2, 0.15]);
      if (dino) ground.ring(dino, dino.r + 0.25, SEL, 0.17);
      if ((inp.move.x || inp.move.z) && g.moveLeft > 0) {
        const q = stepped(u, inp.move, Math.min(g.moveLeft, 4.5 * dt), (x) => free(x, u));
        if (q) {
          const was = { x: u.x, z: u.z };
          face(u, q);
          if (guards(u, was, q).length) void busy(() => reactTo(u, was, q));
          g.moveLeft = Math.max(0, g.moveLeft - gap(was, q));
          Object.assign(u, q); u.walking = true;
        }
      }
      const n = alive('dino').sort((x, y) => edge(u, x) - edge(u, y))[0];
      cam.want = n ? (({ x, z }) => ({ x: u.x + (x - u.x) * 0.35, z: u.z + (z - u.z) * 0.35 }))(limit(u, n, 9)) : { x: u.x, z: u.z };
      ui.hold = ui.end ? 1 : inp.down('Enter', 'pad5') ? ui.hold + dt / 0.6 : 0;
      if (ui.hold >= 1) { ui.hold = 0; void endTurn(); }
    },
  };
}
export const VARIANTS: Record<string, Variant> = { A: walkAndBar(), B: cursor(), C: holdAndAim() };
