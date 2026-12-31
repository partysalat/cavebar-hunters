// PROTOTYPE - throwaway (JK-25). Checks the rules of the new attacks. Fails if one is broken.
// node tools/motioncheck.ts <club|bow|staff|ram|tail|bite|nip> <A|B|C>: run the parts side by side.
import { dinos } from '../src/dinos.ts';
import { drawMotion, clipOf, reactOf, type React } from '../src/motiondraw.ts';
import { dinoClip, dinoLeap, ENDS, FEEL, FIGHTS, FLIGHT, FPS, isNew, isShot, releaseOf, thrownClip, type Clip, type Feel, type Subject, type Version } from '../src/motion.ts';

const [subject, version] = process.argv.slice(2) as [Subject, Version];
let bad = 0;
const ok = (yes: boolean, what: string) => {
  if (!yes) bad++, console.log('FAILED:', subject, version, what);
};
// The jump of the target: it is in the air when the attack passes, and it stands on the ground at both ends.
const leapRules = (c: Clip, feel: Feel, who: string) => {
  rules(c, { ...feel, hits: false }, who);
  const [first, last] = [c.drawings[0], c.drawings[c.drawings.length - 1]];
  ok(first.rise === 0 && first.move === 0 && last.rise === 0, `${who}: starts and ends on the ground`);
  ok(c.drawings.find((d) => d.phase === 'hit')!.rise > 40, `${who}: is in the air when the attack passes`);
  ok(c.drawings.every((d) => d.rise >= 0) && (FIGHTS[subject].clear === 'up' ? last.move === 0 : Math.abs(last.move) > 40), `${who}: goes up, and lands in the right place`);
  ok(c.events.length === 2 && c.drawings[c.events[1].i].rise === 0, `${who}: dust at the start and at the landing`);
};
// The cinema: the club reaches the target exactly at the hit, and the target lands on the ground and on its feet.
const cinemaRules = (feel: Feel, who: string) => {
  const c = clipOf('club', feel, true);
  rules(c, feel, who);
  const hit = c.drawings.find((d) => d.phase === 'hit')!;
  ok(hit.move === 0 && hit.rise === 0 && c.drawings[0].move < -100, `${who}: runs in, and stands in the right place at the hit`);
  ok(Math.max(...c.drawings.map((d) => d.rise)) > 40, `${who}: jumps`);
  for (const far of [false, true])
    for (const d of dinos('chibi', 2.7).filter((x) => x.body === 'two')) {
      const t = thrownClip(d, far, feel);
      const last = t.drawings[t.drawings.length - 1];
      rules(t, feel, `${who} ${d.id} ${far}`);
      ok(last.rise === 0 && last.move < -40 && (last.dino!.flip ?? 0) % 360 === 0, `${who} ${d.id} ${far}: lands on its feet, further away`);
      ok(t.drawings.filter((x) => x.phase !== 'recover').every((x) => x.move === 0), `${who} ${d.id} ${far}: does not move before the hit`);
    }
};
// The bite: nothing tells the result before the hit. On a natural 20 the target is in exactly one picture at each moment.
const biteRules = (feel: Feel, who: string) => {
  const [near, far] = [clipOf('bite', feel, true), clipOf('bite', feel, true, true)];
  rules(near, feel, who);
  rules(far, feel, `${who} far`);
  const before = (c: Clip) => JSON.stringify(c.drawings.filter((d) => d.at < c.hit - 1e-6).map((d) => [d.at, d.move, d.dino]));
  ok(before(near) === before(far), `${who}: up to the hit, the bite and the throw are the same`);
  ok(near.drawings[0].move < -100 && near.drawings.find((d) => d.phase === 'hit')!.move === 0, `${who}: runs in, and stands in the right place at the hit`);
  const [stagger, flung] = [reactOf('bite', feel, 'shove'), reactOf('bite', feel, 'tumble')];
  rules(stagger, feel, `${who} stagger`);
  rules(flung, feel, `${who} flung`);
  const held = (c: Clip) => c.drawings.filter((d) => d.held).map((d) => (d.at - c.hit).toFixed(3)).join();
  ok(held(far) !== '' && held(far) === held(flung) && !near.drawings.some((d) => d.held), `${who}: the jaws let go when the flight starts`);
  const [go, last] = [flung.drawings.find((d) => d.at >= releaseOf(far, feel) - far.hit + flung.hit - 1e-6)!, flung.drawings[flung.drawings.length - 1]];
  ok(go.rise > 100 && last.rise === 0 && last.move < go.move - 150, `${who}: flies from the height of the jaws, and lands far away`);
  ok(stagger.drawings[stagger.drawings.length - 1].move < -40 && !stagger.drawings.some((d) => d.held), `${who}: a normal hit pushes the target back`);
};
// JK-30: the other attacks
const newRules = (feel: Feel, who: string) => {
  const ends = [clipOf(subject, feel, true), clipOf(subject, feel, true, true), clipOf(subject, feel, true, false, true)];
  const before = (c: Clip) => JSON.stringify(c.drawings.filter((d) => d.at < c.hit - 1e-6).map((d) => [d.at, d.move, d.rise, d.dino, d.hero?.pose]));
  for (const c of ends) {
    rules(c, feel, who);
    ok(before(c) === before(ends[0]), `${who}: up to the hit, all results are the same`);
  }
  ok(ENDS.far.includes(subject) === (ends[1] !== ends[0]) && ENDS.miss.includes(subject) === (ends[2] !== ends[0]), `${who}: its own recovery where the data has one`);
  const [c, hit] = [ends[0], ends[0].drawings.find((d) => d.phase === 'hit')!];
  if (isShot(subject)) {
    ok(c.drawings.every((d) => Math.abs(d.move) < 30), `${who}: a shot has no run`);
    const go = c.drawings.find((d) => Math.abs(d.at - (c.hit - FLIGHT / FPS)) < 1e-6);
    ok(!!go && (subject !== 'bow' || (go.hero!.pose.draw < 0.01 && c.drawings[c.drawings.indexOf(go) - 1].hero!.pose.draw > 0.3)), `${who}: the string is empty when the arrow flies`);
  } else ok(c.drawings[0].move < -100 && hit.move === 0, `${who}: runs in, and stands in the right place at the hit`);
  if (subject === 'tail') ok(Math.abs(hit.dino!.turn - 180) < 15, `${who}: the tail points at the target at the hit`);
  for (const react of ['shove', 'tumble'] as const) {
    const t = reactOf(subject, feel, react);
    const last = t.drawings[t.drawings.length - 1];
    rules(t, feel, `${who} ${react}`);
    ok(t.drawings.filter((d) => d.at < t.hit - 1e-6).every((d) => d.move === 0 && d.rise === 0), `${who} ${react}: does not move before the hit`);
    ok(last.rise === 0 && ((last.dino?.flip ?? (last.hero?.pose as { flip?: number })?.flip ?? 0) % 360) === 0, `${who} ${react}: ends on the ground, the right way up`);
  }
  if (subject === 'staff') {
    // Orm slams the staff down at the moment when the target lands
    const t = reactOf(subject, feel, 'tumble');
    const lands = t.drawings.find((d) => d.at > t.hit + 0.5 && d.rise === 0)!;
    ok(ends[1].events.some((e) => Math.abs(e.at - ends[1].hit - (lands.at - t.hit)) < 1e-6), `${who}: the slam and the fall are at the same time`);
  }
};
const rules = (c: Clip, feel: Feel, who: string) => {
  const hit = c.drawings.find((d) => d.phase === 'hit');
  ok(!!hit && Math.abs(hit.at - c.hit) < 1e-6, `${who}: the hit pose is drawn at the time of the hit`);
  ok(c.drawings.every((d, i) => !i || d.at > c.drawings[i - 1].at) && c.drawings[c.drawings.length - 1].at < c.dur, `${who}: drawings are in order`);
  ok(c.drawings.filter((d) => d.phase === 'hold').length >= (feel.hits ? feel.hold : 0) && (feel.hits || !c.drawings.some((d) => d.phase === 'hold')), `${who}: a hit holds, a miss does not`);
  ok(Object.values(c.drawings).every((d) => Object.values(d.dino ?? {}).concat(Object.values(d.hero?.pose ?? {}).flat() as number[]).every(Number.isFinite)), `${who}: every number is finite`);
};
for (const rate of ['12', 'strike', '24', 'slow'] as const)
  for (const hits of [true, false])
    for (const overlap of [0, 1, 2.2]) {
      const feel: Feel = { ...FEEL[version], rate, hits, overlap };
      if (isNew(subject)) {
        if (hits) newRules(feel, `scene ${rate} ${overlap}`);
        leapRules(reactOf(subject, feel, 'leap'), feel, `jump ${rate} ${overlap}`);
        continue;
      }
      rules(clipOf(subject, feel), feel, `${rate} ${hits} ${overlap}`);
      leapRules(reactOf(subject, feel, 'leap'), feel, `jump ${rate} ${overlap}`);
      if (subject === 'club' && hits) cinemaRules(feel, `cinema ${rate} ${overlap}`);
      if (subject === 'bite' && hits) biteRules(feel, `scene ${rate} ${overlap}`);
      if (subject === 'club') for (const d of dinos('chibi', 2.7).filter((x) => x.body === 'two')) leapRules(dinoLeap(d, feel), feel, `jump ${d.id}`);
      if (subject === 'bite')
        for (const d of dinos('chibi', 2.7).filter((x) => x.attack === 'bite')) rules(dinoClip(d, feel), feel, d.id);
    }
let drawn = 0;
const feel: Feel = { ...FEEL[version], hits: true, overlap: 2.2, stretch: 2 }; // the widest pictures
const ALL = [0, 45, 90, 135, 180, 225, 270, 315];
type Part = { cinema?: true; far?: true; miss?: true; react?: React };
const parts: [Part, number[]][] = [...(isNew(subject) ? [] : [[{}, subject === 'club' ? ALL : [0, 45]] as [Part, number[]]]), [{ react: 'leap' }, ALL]];
if (isNew(subject)) {
  parts.push([{ cinema: true }, ALL]);
  for (const end of ['far', 'miss'] as const) if (ENDS[end].includes(subject)) parts.push([{ cinema: true, [end]: true }, ALL]);
} else if (subject === 'club') parts.push([{ cinema: true }, ALL]);
else parts.push([{ cinema: true }, [0, 45, 90]], [{ cinema: true, far: true }, [0, 45, 90, 225]]);
parts.push([{ react: 'shove' }, ALL], [{ react: 'tumble' }, ALL]);
for (const [part, yaws] of parts)
  for (const yaw of yaws)
    (part.react ? reactOf(subject, feel, part.react) : clipOf(subject, feel, part.cinema, part.far, part.miss)).drawings.forEach((_, i) => {
      const { w, h, color } = drawMotion({ subject, feel, yaw, res: 96, i, ...part });
      const solid = (x: number, y: number) => color[(y * w + x) * 4 + 3] > 0;
      let cut = false;
      for (let x = 0; x < w; x++) cut ||= solid(x, 1) || solid(x, h - 2);
      for (let y = 0; y < h; y++) cut ||= solid(1, y) || solid(w - 2, y);
      drawn++;
      ok(!cut, `cut off: ${JSON.stringify(part)} drawing ${i}, direction ${yaw}`);
    });
console.log(`${subject} ${version}: ${bad ? bad + ' problems' : 'ok'}, ${drawn} pictures`);
process.exit(bad ? 1 : 0);
