// PROTOTYPE - throwaway (JK-35). Question: how does the player control an Encounter with a keyboard, a gamepad and a mouse?
// Three variants on one page: ?variant=A | B | C. `&hero=tikk|borr|orm|ulf` picks the first Hero.
import { look as capskull } from '../../src/content/dinos/capskull/look.ts';
import { look as honeyback } from '../../src/content/dinos/honeyback/look.ts';
import { look as nestNicker } from '../../src/content/dinos/nest-nicker/look.ts';
import {
  DINO_ANIMS, dinoAttackClip, dinoPicture, dinoPoseAt, HERO_ANIMS, HERO_ATTACKS, heroAttackClip, heroPicture, heroPoseAt, HEROES, placeDino, placeHero, UNITS, WEAPONS,
  type DinoLook, type Drawn, type HeroAttack, type Weapon,
} from '../../src/draw/index.ts';
import type { HeroId } from '../../src/game/index.ts';
import { active, fx, g, gap, ready, startGame, type Unit } from './game.ts';
import { glyph, inp, type V } from './input.ts';
import { cam, createSprite, ground, moveCamera, onScreen, render, startStage } from './stage.ts';
import { FACE, KEYS, padSlots, ui, VARIANTS } from './variants.ts';

const url = new URL(location.href);
let key = (url.searchParams.get('variant') ?? 'A').toUpperCase();
if (!VARIANTS[key]) key = 'A';
const DINOS: Record<string, DinoLook> = { capskull, honeyback, 'nest-nicker': nestNicker };
const WEAPON: Record<HeroId, Weapon> = { borr: WEAPONS.club, ulf: WEAPONS.bow, tikk: WEAPONS.hammer, orm: WEAPONS.staff };
const ATTACK: Record<HeroId, HeroAttack> = { borr: HERO_ATTACKS.club, ulf: HERO_ATTACKS.bow, tikk: HERO_ATTACKS.club, orm: HERO_ATTACKS.staff };

// ---------- Sprites ----------
const yawOf = (u: Unit) => ((Math.round(u.heading / 45) + 16) % 8) * 45;
const clips = new Map<string, () => Drawn>();
function pictureOf(u: Unit, time: number): [string, () => Drawn] {
  const yaw = yawOf(u);
  if (u.clip) return [`${u.clip.key},${yaw},${u.clip.i}`, clips.get(u.clip.key + ',' + u.clip.i)!];
  const name = u.walking ? 'walk' : 'idle', fps = u.walking ? 12 : 4;
  if (u.side === 'hero') {
    const id = u.id as HeroId, anim = HERO_ANIMS[name], n = Math.round(anim.dur * fps), i = u.hp ? Math.floor(time * fps) % n : 0;
    return [`${id},${name},${yaw},${i}`, () => ({ items: placeHero(HEROES[id], WEAPON[id], yaw, heroPoseAt(anim, WEAPON[id].hold, i / n), { expr: 'calm' }).items, ramps: HEROES[id].ramps })];
  }
  const look = DINOS[u.id], anim = DINO_ANIMS[name][look.body], n = Math.round(anim.dur * look.tempo * fps), i = Math.floor(time * fps) % n;
  return [`${u.id},${name},${yaw},${i}`, () => ({ items: placeDino(look, dinoPoseAt(anim, i / n), i / n, yaw), ramps: look.ramps })];
}
const sprites = new Map<string, ReturnType<typeof createSprite>>();
function showUnits(time: number, dt: number) {
  for (const u of g.units) {
    let s = sprites.get(u.id);
    const gone = u.side === 'dino' && !u.hp && !u.clip && u.shake <= 0;
    if (gone) { s?.remove(); sprites.delete(u.id); continue; }
    const [k, make] = pictureOf(u, time);
    if (!s) sprites.set(u.id, (s = createSprite(k, make)));
    u.shake = Math.max(0, u.shake - dt);
    s.show(k, make, u.x + u.off.x + (u.shake > 0 ? Math.sin(time * 90) * 0.12 : 0), u.lift, u.z + u.off.z, !u.hp);
  }
}

// ---------- What the rules ask the picture to do ----------
let waiting: ((dt: number) => void)[] = [];
fx.frame = () => new Promise((r) => waiting.push(r));
const shots: { a: V; b: V; t: number }[] = [];
fx.attack = async (u, t, hit, missed) => {
  const hero = u.side === 'hero', id = u.id as HeroId;
  const who = { hero: HEROES[id], weapon: WEAPON[id] };
  const [attack] = hero ? [] : Object.values(DINOS[u.id].attacks);
  const c = hero ? heroAttackClip(ATTACK[id], who, missed ? 'miss' : 'hit') : dinoAttackClip(DINOS[u.id], attack, missed ? 'miss' : 'hit');
  const most = Math.max(1, ...c.drawings.map((d) => d.move)), l = gap(u, t) || 1;
  const reach = l > 3.2 ? 0 : Math.max(0, l - u.r - t.r) + 0.2; // the drawings run further than these distances
  const name = `${u.id},attack,${missed}`;
  c.drawings.forEach((d, i) => clips.set(`${name},${i}`, () => hero ? heroPicture(who, d as never, i, yawOf(u)) : dinoPicture(DINOS[u.id], d as never, i, yawOf(u))));
  let [time, done] = [0, false];
  let reaction: void | Promise<void> = undefined;
  while (time < c.dur) {
    let i = c.drawings.findIndex((d) => d.at > time) - 1;
    if (i < -1) i = c.drawings.length - 1;
    i = Math.max(0, i);
    u.clip = { key: name, i };
    const k = (c.drawings[i].move / most) * reach;
    u.off = { x: ((t.x - u.x) / l) * k, z: ((t.z - u.z) / l) * k };
    u.lift = c.drawings[i].rise / UNITS;
    if (!done && time >= c.hit) { done = true; if (l > 3.2) shots.push({ a: { x: u.x, z: u.z }, b: { x: t.x, z: t.z }, t: 0.15 }); reaction = hit(); }
    time += await fx.frame();
  }
  if (!done) reaction = hit();
  u.clip = undefined; u.off = { x: 0, z: 0 }; u.lift = 0;
  await reaction;
};
const box = document.querySelector<HTMLElement>('#ui')!;
const el = (id: string, cls = 'box') => { const e = document.createElement('div'); e.id = id; e.className = cls; box.append(e); return e; };
fx.pop = (at, text, color = '#fff') => {
  const e = document.createElement('div');
  e.className = 'pop'; e.textContent = text; e.style.color = color;
  box.append(e);
  const p = { x: at.x, z: at.z + Math.random() * 0.4 };
  let t = 0;
  const go = async () => { while (t < 1.1) { const [x, y] = onScreen(p.x, 2.4 + t, p.z); e.style.transform = `translate(${x}px,${y}px) translateX(-50%)`; t += await fx.frame(); } e.remove(); };
  void go();
};
fx.press = async (t, label) => {
  const [ring, goal, text] = [0, 1, 2].map(() => { const e = document.createElement('div'); e.className = 'ring'; box.append(e); return e; });
  text.className = 'pop';
  const zoom = cam.zoom;
  cam.zoom = Math.min(1, zoom + 1);
  cam.want = { x: t.x, z: t.z };
  const [time, near] = [1, 0.13];
  let [s, ok] = [-0.35, false];
  inp.swallow();
  for (; s < time + near; s += await fx.frame()) {
    const [x, y] = onScreen(t.x, 1, t.z), r = 46 + Math.max(0, time - s) * 150;
    const put = (e: HTMLElement, q: number, c: string, w: number) => Object.assign(e.style, { width: `${q * 2}px`, height: `${q * 2}px`, border: `${w}px solid ${c}`, transform: `translate(${x - q}px,${y - q}px)` });
    const good = Math.abs(time - s) < near;
    put(ring, r, good ? '#8dffa8' : '#fff', 5); put(goal, 50, good ? '#8dffa8' : '#ffd070', 8);
    text.innerHTML = `${label}<br>${glyph(0, key === 'C' ? 'K' : 'Space')}`;
    text.style.transform = `translate(${x}px,${y - 130}px) translateX(-50%)`;
    if (inp.hit('Space', 'KeyK', 'pad0', 'mouse0')) { ok = good; break; }
  }
  text.textContent = ok ? 'Hit!' : 'Missed';
  text.style.color = ok ? '#8dffa8' : '#ff7060';
  for (let w = 0.3; w > 0; ) w -= await fx.frame();
  for (const e of [ring, goal, text]) e.remove();
  cam.zoom = zoom;
  return ok;
};

// ---------- Numbers for the comparison ----------
const stats: Record<string, { turns: number; time: number; presses: number }> = {};
let [since, presses] = [0, 0];
let begun = false;
fx.turn = () => { count(); begun = false; cam.want = { x: active().x, z: active().z }; };
function count() {
  if (!since) return;
  const s = (stats[key] ??= { turns: 0, time: 0, presses: 0 });
  s.turns++; s.time += (performance.now() - since) / 1000; s.presses += inp.presses - presses;
  since = 0;
}

// ---------- HUD ----------
const E = { order: el('order', ''), help: el('help'), log: el('log'), turn: el('turn'), bar: el('bar', ''), pads: el('pads', ''), wheel: el('wheel', ''), hints: el('hints'), msg: el('msg', ''), sw: el('switch', '') };
const html = new Map<HTMLElement, string>();
const set = (e: HTMLElement, s: string) => { if (html.get(e) !== s) { html.set(e, s); e.innerHTML = s; } };
const abButton = (u: Unit, i: number, badge: string, style = '') => {
  const a = u.kit[i], no = ready(u, a);
  return `<div class="ab ${a.cost} ${no ? 'off' : ''} ${ui.sel === a ? 'sel' : ''}" data-i="${i}" title="${a.text}" style="${style}">${badge} ${a.name}<br><small>${no || (a.cost === 'bonus' ? 'Bonus Action' : a.range > 2 ? a.range + ' m' : 'Action')}</small></div>`;
};
const TASKS = ['Tikk: put a Spike Trap in front of Capskull.', 'Tikk: Bait, so that a Dino walks into the trap.', 'Borr: walk behind a Dino and attack, or Shove it into a rock.', 'Ulf: Hop Back, and shoot a Dino far away.', 'Use a Daring Move.', 'Try each variant with the gamepad AND the keyboard.'];
const plates = new Map<string, HTMLElement>();
const aimText = el('aim', 'pop');
function showHud(dt: number) {
  const u = active(), v = VARIANTS[key], mine = !!u && u.side === 'hero' && !g.busy && !g.over;
  set(E.order, g.units.map((x) => `<span class="${x.side} ${x === u ? 'now' : ''} ${x.hp ? '' : 'out'}">${x.name}</span>`).join(''));
  const s = Object.entries(stats).sort().map(([k, x]) => `${k}: ${x.turns} turns, ${(x.time / x.turns).toFixed(1)} s and ${(x.presses / x.turns).toFixed(1)} presses each`).join('<br>');
  set(E.help, `<b>${key}: ${v.name}</b><br>${v.about}<ul>${TASKS.map((t) => `<li>${t}</li>`).join('')}</ul>${glyph(11, 'Z / wheel')} zoom &nbsp; ${glyph(9, 'R')} restart &nbsp; <kbd>H</kbd> hide${s ? `<br><br>${s}` : ''}`);
  set(E.log, g.log.join('<br>'));
  E.log.hidden = !g.log.length;
  for (const k of ['turn', 'hints'] as const) E[k].hidden = !mine;
  E.bar.style.display = mine && (v.layout === 'bar' || (v.layout === 'wheel' && inp.device === 'keys')) ? 'flex' : 'none';
  E.pads.hidden = !(mine && v.layout === 'pads');
  E.wheel.hidden = !(mine && ui.wheel > -2);
  if (ui.wheel > -2) E.turn.hidden = true;
  if (inp.hit('KeyH')) E.help.hidden = !E.help.hidden;
  E.turn.classList.toggle('low', v.layout === 'pads');
  if (mine) {
    const left = Math.max(0, g.moveLeft - (ui.cost || 0)), n = Math.round(left * 2), m = Math.round(Math.max(g.moveLeft, u.move) * 2);
    set(E.turn, `<b>${u.name}</b> &nbsp; <span style="color:#9ad0ff">${'▮'.repeat(n)}<span style="opacity:.3">${'▮'.repeat(Math.max(0, m - n))}</span> ${left.toFixed(1)} m</span> &nbsp; <span style="opacity:${g.action ? 1 : 0.25}">● Action</span> &nbsp; <span style="color:#7ad0d8;opacity:${g.bonus ? 1 : 0.25}">▲ Bonus</span>${ui.note ? `<br><span style="color:#ff7a60">${ui.note}</span>` : ''}${ui.hold ? `<br>End turn ${'▰'.repeat(Math.ceil(ui.hold * 10))}` : ''}${v.layout === 'wheel' && inp.device === 'pad' ? `<br>${ui.sel?.name ?? 'Walk only'}` : ''}`);
    set(E.bar, u.kit.map((_, i) => abButton(u, i, inp.device === 'keys' ? `<kbd>${i + 1}</kbd>` : '')).join(''));
    if (!E.pads.hidden) {
      const at = [[0, 50], [56, 0], [112, 50], [56, 100]], more = inp.down('pad4', 'ShiftLeft', 'ShiftRight');
      set(E.pads, padSlots(u).map((i, n) => {
        const k = n % 4, side = n < 4 ? 0 : 1, dim = +more !== side ? 'opacity:.45;' : '';
        return abButton(u, i, glyph(FACE[k], KEYS[k].slice(3)), `${dim}left:${at[k][0] * 0.95 + side * 222}px;top:${at[k][1]}px;`);
      }).join('') + `<div style="position:absolute;left:280px;top:-26px">${glyph(4, 'Shift')} +</div>`);
    }
    if (ui.wheel > -2) set(E.wheel, `<p>${ui.wheel >= 0 ? `<b>${u.kit[ui.wheel].name}</b><br>${u.kit[ui.wheel].text}` : 'Choose with the stick'}</p>` + u.kit.map((_, i) => {
      const t = (i / 9) * 2 * Math.PI;
      return abButton(u, i, '', `left:${Math.sin(t) * 210}px;top:${-Math.cos(t) * 165}px;${i === ui.wheel ? 'outline:3px solid #ffd070;' : ''}`);
    }).join(''));
    set(E.hints, v.hints().filter((h) => inp.device === 'pad' || h[1]).map(([p, k, t]) => `<span>${glyph(p, k)} ${t}</span>`).join(''));
  }
  ui.msgT -= dt;
  set(E.msg, g.over ? `${g.over}. Press ${glyph(9, 'R')}` : ui.msgT > 0 ? ui.msg : '');
  set(E.sw, `<button data-go="-1">◀</button><b>${key} (${v.name})</b><button data-go="1">▶</button><small>${inp.device === 'pad' ? 'View' : 'V'}: next</small>`);
  for (const x of g.units) {
    let e = plates.get(x.id);
    if (!e) { e = document.createElement('div'); plates.set(x.id, e); box.prepend(e); }
    e.className = `unit ${x.side}`;
    e.hidden = x.side === 'dino' && !x.hp;
    const st = [x.st.root && 'held', x.st.stun && 'stunned', x.st.taunt && 'taunted', x.st.bait && 'baited', x.st.smoke && 'smoke', x.st.guard && 'protected', x.st.haunt && 'haunted', !x.hp && 'Downed'].filter(Boolean).join(', ');
    set(e, `${x.name}<i><b style="width:${(x.hp / x.max) * 100}%"></b></i>${st}`);
    const [a, b] = onScreen(x.x + x.off.x, 0, x.z + x.off.z);
    e.style.transform = `translate(${a}px,${b + 10}px) translateX(-50%)`;
  }
  aimText.hidden = !mine || !ui.label;
  if (ui.label) {
    aimText.textContent = ui.label.text;
    aimText.style.color = ui.label.bad ? '#ff7060' : '#ffe9a0';
    const isUnit = 'hp' in ui.label.at, [a, b] = onScreen(ui.label.at.x, isUnit ? 2.3 : 0.6, ui.label.at.z);
    aimText.style.transform = `translate(${a}px,${b - 26}px) translateX(-50%)`;
  }
}
function change(by: number) {
  const all = Object.keys(VARIANTS);
  since = 0; // a turn with two variants does not count
  key = all[(all.indexOf(key) + by + all.length) % all.length];
  url.searchParams.set('variant', key);
  history.replaceState(null, '', url);
  begun = false;
}
box.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-go], [data-i]');
  if (b?.dataset.go) change(+b.dataset.go);
  else if (b?.dataset.i && key !== 'C') ui.clicked = +b.dataset.i;
});

// ---------- Loop ----------
async function main() {
  await startStage();
  startGame(url.searchParams.get('hero') ?? 'tikk');
  cam.x = cam.want.x = -3;
  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    inp.poll();
    if (inp.hit('KeyV', 'pad8')) change(1);
    if (inp.hit('KeyR', 'pad9')) return location.reload();
    if (inp.hit('KeyZ', 'pad11')) cam.zoom = cam.zoom === 1 ? -1 : cam.zoom + 1;
    if (inp.wheel) cam.zoom = Math.min(1, Math.max(-1, cam.zoom - Math.sign(inp.wheel)));
    const go = waiting;
    waiting = [];
    go.forEach((r) => r(dt));
    queueMicrotask(() => queueMicrotask(() => {
      ground.clear();
      for (const t of g.traps) { ground.ring(t, 0.5, '#ffb040', 0.1, [0.12, 0.1], '#00000060'); for (let i = 0; i < 6; i++) ground.line([{ x: t.x + Math.cos(i) * 0.1, z: t.z + Math.sin(i) * 0.1 }, { x: t.x + Math.cos(i * 1.05) * 0.4, z: t.z + Math.sin(i * 1.05) * 0.4 }], '#e0e0e0', 0.06); }
      for (const s of shots) { ground.line([s.a, s.b], '#ffffff', 0.08); s.t -= dt; }
      while (shots[0]?.t < 0) shots.shift();
      const u = active();
      Object.assign(ui, { sel: undefined, cost: 0, label: undefined, note: '' });
      if (u) ground.ring(u, u.r + 0.12, u.side === 'hero' ? '#ffffff' : '#ff8070', 0.1);
      if (u && u.side === 'hero' && !g.busy && !g.over) {
        if (!begun) { begun = true; ui.wheel = -2; VARIANTS[key].begin(u); since = performance.now(); presses = inp.presses; }
        else VARIANTS[key].update(u, dt);
      }
      if (u?.side === 'dino') cam.want = { x: u.x, z: u.z };
      moveCamera(dt);
      showUnits(now / 1000, dt);
      showHud(dt);
      render();
      requestAnimationFrame(loop);
    }));
  };
  requestAnimationFrame(loop);
  Object.assign(globalThis, { proto: { g, ui, cam, inp, active, screen: onScreen } });
}
main().catch((e) => { document.body.append(Object.assign(document.createElement('pre'), { textContent: String(e.stack ?? e), style: 'position:fixed;top:0;background:#400' })); throw e; });
