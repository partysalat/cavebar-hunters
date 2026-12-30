// PROTOTYPE - throwaway (JK-22). A pasted face must give the same pixels as a full drawing of the character.
// node tools/facecheck.ts [character]: run the characters side by side, because the full run is slow.
import { animFor } from '../src/anims.ts';
import { EXPRS, STYLES, type FaceState, type Style } from '../src/faces.ts';
import { guests, NONE } from '../src/guests.ts';
import { heroes, WEAPONS } from '../src/heroes.ts';
import { facePatch, FRAME8, paste, placeTurned } from '../src/heroes8.ts';
import { normals, raster } from '../src/rig.ts';
import { flip, type Pixels } from '../src/sprite.ts';

const HOLDS: Record<string, string> = { borr: 'club', ulf: 'bow', tikk: 'hammer', orm: 'staff' };
let [n, bad, fullMs, patchMs] = [0, 0, 0, 0];
for (const h of [...heroes('strong'), ...guests()].filter((x) => !process.argv[2] || x.id === process.argv[2])) {
  const w = WEAPONS.find((x) => x.id === HOLDS[h.id]) ?? NONE;
  for (const name of ['idle', 'walk', 'attack'] as const)
    for (const yaw of [0, 45, 90, 135, 180])
      for (const t of [0, 0.33, 0.45, 0.7]) {
        const full = (look: FaceState): Pixels => {
          const r = raster(placeTurned(h, w, yaw, animFor(name, w.hold), t, 'cheat', look), h.ramps, 96, FRAME8);
          return { key: '', w: r.w, h: r.h, color: flip(r.color, r.w, r.h), normal: flip(normals(r, 1.5 + 96 / 40), r.w, r.h) };
        };
        const body = full({ expr: 'calm', style: 'A' });
        for (const expr of EXPRS)
          for (const style of ['C'] as Style[]) {
            const look: FaceState = { expr, style };
            const t0 = performance.now();
            const a = full(look);
            const t1 = performance.now();
            const p = facePatch(placeTurned(h, w, yaw, animFor(name, w.hold), t, 'cheat', look), h, 96)!;
            const t2 = performance.now();
            const b = paste(body, p, '');
            fullMs += t1 - t0;
            patchMs += t2 - t1;
            n++;
            const diff = (['color', 'normal'] as const).map((c) => a[c].reduce((s, v, i) => s + (v !== b[c][i] ? 1 : 0), 0));
            if (diff.some(Boolean)) if (bad++ < 12) console.log('differs:', h.id, name, yaw, t, expr, style, diff);
          }
      }
}
if (!n) throw new Error('nothing to check');
console.log(`${process.argv[2] ?? 'all'}: ${n} faces (${Object.keys(STYLES).length} styles exist, C checked), ${bad} differ. Full drawing ${(fullMs / n).toFixed(1)} ms, face only ${(patchMs / n).toFixed(1)} ms`);
process.exit(bad ? 1 : 0);
