// PROTOTYPE - throwaway (JK-41). A line-up in motion. Click a person for all 8 directions.
import type { Picture } from '../../src/draw/index.ts';
import { ANIMS, CAST, motionOf, pictureAt } from './cast.ts';

const FPS = 12, W = 138, H = 156; // the part of a picture that the page shows, in pixels
const url = new URLSearchParams(location.search);
const state = { anim: url.get('anim') ?? 'own', yaw: +(url.get('yaw') ?? 90), zoom: +(url.get('zoom') ?? 2), dark: url.has('dark'), turn: url.has('turn'), place: url.get('place') ?? 'day', pick: url.get('who') ?? '' };
const main = document.querySelector('main')!, nav = document.querySelector('nav')!;
const cache = new Map<string, Picture>();
function picture(id: string, anim: string, yaw: number, frame: number, frames: number, until: number) {
  const key = [id, anim, yaw, frame].join();
  let p = cache.get(key);
  if (!p && performance.now() < until) cache.set(key, (p = pictureAt(id, anim, yaw, frame / frames)));
  return p;
}
interface Cell { id: string; yaw?: number; ctx: CanvasRenderingContext2D }
let cells: Cell[] = [];
function cell(id: string, caption: string, small: string, yaw?: number) {
  const f = document.createElement('figure'), c = document.createElement('canvas');
  [c.width, c.height] = [W, H];
  c.style.width = W * state.zoom + 'px';
  f.append(c);
  if (CAST[id].spirit) c.className = 'spirit';
  f.insertAdjacentHTML('beforeend', `<figcaption>${caption}<small>${small}</small></figcaption>`);
  f.classList.toggle('on', yaw === undefined && state.pick === id);
  f.onclick = () => { state.pick = state.pick === id ? '' : id; build(); };
  cells.push({ id, yaw, ctx: c.getContext('2d')! });
  return f;
}
function build() {
  cells = [];
  main.replaceChildren();
  main.className = state.dark ? 'dark' : '';
  document.body.className = state.place;
  const row = (title: string, items: HTMLElement[]) => {
    const [h, d] = [document.createElement('h2'), document.createElement('div')];
    h.textContent = title; d.className = 'row'; d.append(...items); main.append(h, d);
  };
  if (state.pick) row(`${CAST[state.pick].name}, all directions`, [90, 45, 0, 315, 270, 225, 180, 135].map((y) => cell(state.pick, { 90: 'front', 270: 'back' }[y] ?? '', '', y)));
  const all = (title: string, ids: string[], notes = true) => row(title, ids.map((id) => cell(id, CAST[id].name, notes ? CAST[id].note : '')));
  const ids = (set: string) => Object.keys(CAST).filter((id) => CAST[id].set === set);
  all('The ten Guests', ids('new'));
  all('Mulch: three ways to be a Spirit', ['mulch', ...ids('ghost')]);
  for (const t of ['Mountain', 'Coast', 'Steppe', 'Forest']) all(`Tribe: ${t}`, [...ids('heroes'), ...ids('new')].filter((id) => CAST[id].note.startsWith(t)), false);
  all('Old drawings', ids('old'));
  const q = new URLSearchParams({ anim: state.anim, yaw: `${state.yaw}`, zoom: `${state.zoom}`, place: state.place, ...(state.turn && { turn: '' }), ...(state.dark && { dark: '' }), ...(state.pick && { who: state.pick }) });
  history.replaceState(null, '', '?' + q);
}
// Plain buttons, because select boxes do not open in every phone browser. A tap on a name opens its choices.
const choices = document.createElement('div'), bar = document.createElement('div');
nav.append(choices, bar);
let open = '';
const button = (text: string, on: boolean, tap: () => void) => {
  const b = document.createElement('button');
  b.textContent = text; b.ariaPressed = `${on}`; b.onclick = tap;
  return b;
};
function choice(label: string, options: [string, string][], value: string, set: (v: string) => void) {
  const now = options.find(([v]) => v === value)?.[1] ?? value;
  bar.append(button(`${label}: ${now}`, open === label, () => { open = open === label ? '' : label; controls(); }));
  if (open === label) choices.append(...options.map(([v, t]) => button(t, v === value, () => { set(v); open = ''; build(); controls(); })));
}
function controls() {
  choices.replaceChildren(); bar.replaceChildren();
  bar.append(button('⟳ Rotate', false, () => { turn(); build(); }));
  choice('Motion', [['own', 'own motion'], ...Object.keys(ANIMS).map((a): [string, string] => [a, a])], state.anim, (v) => (state.anim = v));
  choice('Direction', [['90', 'front'], ['45', 'half right'], ['0', 'right'], ['315', 'back right'], ['270', 'back'], ['225', 'back left'], ['180', 'left'], ['135', 'half left']], `${state.yaw}`, (v) => { state.yaw = +v; since = performance.now(); });
  choice('Size', [['1', '1'], ['2', '2'], ['3', '3 (game)'], ['4', '4']], `${state.zoom}`, (v) => (state.zoom = +v));
  choice('Light', [['day', 'day'], ['bar', 'evening']], state.place, (v) => (state.place = v));
  bar.append(
    button('Turn every 5 s', state.turn, () => { state.turn = !state.turn; since = performance.now(); build(); controls(); }),
    button('Silhouettes', state.dark, () => { state.dark = !state.dark; build(); controls(); }),
  );
}
let since = performance.now(); // start of the current direction
function turn() {
  since = performance.now();
  state.yaw = (state.yaw + 315) % 360;
  controls();
}
controls();
build();

function tick(ms: number) {
  requestAnimationFrame(tick);
  const until = performance.now() + 14;
  const sec = ms / 1000;
  if (state.turn && ms - since > 5000) {
    turn();
  }
  for (const { id, yaw, ctx } of cells) {
    const anim = motionOf(id, state.anim);
    const frames = Math.round(ANIMS[anim].dur * FPS);
    const y = yaw ?? state.yaw;
    const p = picture(id, anim, y, Math.floor(sec * FPS) % frames, frames, until);
    if (!p) continue;
    ctx.clearRect(0, 0, W, H);
    ctx.putImageData(new ImageData(p.color as Uint8ClampedArray<ArrayBuffer>, p.w, p.h), -Math.round((p.w - W) / 2), -(p.h - H));
  }
}
requestAnimationFrame(tick);
