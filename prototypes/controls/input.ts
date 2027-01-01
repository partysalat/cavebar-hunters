// PROTOTYPE - throwaway (JK-35). All devices in one place. Codes: 'KeyQ', 'pad0', 'mouse0'.
const DEAD = 0.2;
export type V = { x: number; z: number };
export const inp = {
  device: 'keys' as 'keys' | 'pad',
  mouseMode: true, // the mouse moved last
  ps: false,
  wasdCamera: false, // variant B: WASD does not end the use of the mouse
  move: { x: 0, z: 0 } as V, // left stick or WASD
  look: { x: 0, z: 0 } as V, // right stick
  arrows: { x: 0, z: 0 } as V,
  mouse: { x: innerWidth / 2, y: innerHeight / 2 },
  wheel: 0,
  presses: 0,
  hit: (...c: string[]) => c.some((k) => pressed.has(k)),
  down: (...c: string[]) => c.some((k) => held.has(k)),
  up: (...c: string[]) => c.some((k) => released.has(k)),
  swallow: () => (pressed.clear(), released.clear()),
  poll,
  force: false, // a test presses the button
};
const keys = new Set<string>(), queue = new Set<string>();
let held = new Set<string>(), pressed = new Set<string>(), released = new Set<string>();
let wheel = 0;

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^(Arrow|Space|Tab|Enter|Slash|Quote)/.test(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code); queue.add(e.code);
  inp.device = 'keys';
  if (/^(Key[IJKL]|Arrow)/.test(e.code) || (/^Key[WASD]/.test(e.code) && !inp.wasdCamera)) inp.mouseMode = false;
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
addEventListener('mousemove', (e) => {
  if (Math.hypot(e.movementX, e.movementY) < 1) return;
  inp.mouse = { x: e.clientX, y: e.clientY };
  inp.device = 'keys'; inp.mouseMode = true;
});
addEventListener('mousedown', (e) => {
  if ((e.target as HTMLElement).closest('#switch, .ab, #end, .box')) return;
  inp.mouse = { x: e.clientX, y: e.clientY };
  inp.device = 'keys'; inp.mouseMode = true;
  keys.add('mouse' + e.button); queue.add('mouse' + e.button);
});
addEventListener('mouseup', (e) => keys.delete('mouse' + e.button));
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => (wheel += Math.sign(e.deltaY)));

const stick = (x = 0, z = 0): V => {
  const l = Math.hypot(x, z);
  if (l < DEAD) return { x: 0, z: 0 };
  const k = Math.min(1, (l - DEAD) / (0.95 - DEAD)) / l; // starts at 0 after the dead zone, and is full a little before the edge
  return { x: x * k, z: z * k };
};
function poll() {
  const now = new Set([...keys, ...queue]);
  if (inp.force) { now.add('pad0'); inp.force = false; }
  const k = (c: string) => +now.has(c);
  let move: V = { x: k('KeyD') - k('KeyA'), z: k('KeyS') - k('KeyW') };
  const l = Math.hypot(move.x, move.z);
  if (l > 1) move = { x: move.x / l, z: move.z / l };
  let look: V = { x: 0, z: 0 };
  for (const p of navigator.getGamepads()) {
    if (!p) continue;
    const [a, b] = [stick(p.axes[0], p.axes[1]), stick(p.axes[2], p.axes[3])];
    const any = p.buttons.some((x) => x.pressed) || a.x || a.z || b.x || b.z;
    if (!any) continue;
    inp.device = 'pad'; inp.mouseMode = false;
    inp.ps = /054c|playstation|dual/i.test(p.id);
    p.buttons.forEach((x, i) => x.pressed && now.add('pad' + i));
    if (a.x || a.z) move = a;
    if (b.x || b.z) look = b;
  }
  pressed = new Set([...now].filter((c) => !held.has(c) || queue.has(c)));
  released = new Set([...held].filter((c) => !now.has(c)));
  inp.presses += [...pressed].filter((c) => !/Key[WASD]$/.test(c)).length;
  held = now;
  Object.assign(inp, { move, look, wheel, arrows: { x: k('ArrowRight') - k('ArrowLeft'), z: k('ArrowDown') - k('ArrowUp') } });
  wheel = 0;
  queue.clear();
}

const XBOX: Record<number, string> = { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 8: 'View', 9: 'Menu', 11: 'R3' };
const PS: Record<number, string> = { 0: '✕', 1: '○', 2: '□', 3: '△', 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 8: 'Create', 9: 'Options', 11: 'R3' };
/** The picture of a button for the device in use. `pad` = button number, or text such as 'L-stick'. */
export const glyph = (pad: number | string, key: string) => {
  if (inp.device === 'keys') return `<kbd>${key}</kbd>`;
  if (typeof pad === 'string') return `<kbd class="pad">${pad}</kbd>`;
  return `<kbd class="pad ${XBOX[pad]}">${(inp.ps ? PS : XBOX)[pad] ?? pad}</kbd>`;
};
