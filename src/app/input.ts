// Keyboard and gamepads. Each frame they give the direction in which the player wants to walk.
const KEYS: Record<string, [x: number, z: number]> = {
  KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0],
  ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowRight: [1, 0],
};
const PAD: Record<number, [x: number, z: number]> = { 12: [0, -1], 13: [0, 1], 14: [-1, 0], 15: [1, 0] }; // d-pad of the standard layout
const DEAD = 0.2; // a stick at rest is not exactly in the middle

export interface Pad {
  axes: readonly number[];
  buttons: readonly { pressed: boolean }[];
}
/** The keys come first, then the first gamepad that is used. */
export function direction(keys: ReadonlySet<string>, pads: readonly (Pad | null)[]): { x: number; z: number } {
  const sum = (all: [number, number][]) => all.reduce((a, b) => ({ x: a.x + b[0], z: a.z + b[1] }), { x: 0, z: 0 });
  const fromKeys = sum([...keys].map((k) => KEYS[k]));
  if (fromKeys.x || fromKeys.z) return { x: Math.sign(fromKeys.x), z: Math.sign(fromKeys.z) };
  for (const pad of pads) {
    if (!pad) continue;
    const [x = 0, z = 0] = pad.axes;
    if (Math.hypot(x, z) > DEAD) return { x, z };
    const cross = sum(Object.entries(PAD).filter(([i]) => pad.buttons[+i]?.pressed).map(([, d]) => d));
    if (cross.x || cross.z) return cross;
  }
  return { x: 0, z: 0 };
}

export function listenToInput(): () => { x: number; z: number } {
  const keys = new Set<string>();
  addEventListener('keydown', (e) => {
    if (!(e.code in KEYS) || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLSelectElement) return;
    e.preventDefault(); // the arrow keys must not scroll
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear()); // the browser does not report a key that is released in another window
  return () => direction(keys, navigator.getGamepads());
}
