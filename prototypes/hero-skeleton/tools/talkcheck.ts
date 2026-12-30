// PROTOTYPE - throwaway (JK-23). Checks the dialogue logic without a browser: node tools/talkcheck.ts
import assert from 'node:assert/strict';
import { FORMS, glyph, MOMENTS, SCRIPTS, SHOUTS, Talk, wrap, type Form, type Line, type Options } from '../src/talk.ts';

const all = (l: Line): Line[] => [l, ...(l.answers?.options.flatMap((o) => [{ who: '', text: o.text }, ...all(o.reply)]) ?? [])];
const texts = [...Object.values(SCRIPTS).flat().flatMap(all).map((l) => l.text), ...Object.values(SHOUTS)];
for (const t of texts) {
  for (const ch of t) assert(glyph(ch), `no letter for ${ch}`);
  for (const max of [60, 168, 380]) assert.equal(wrap(t, max, 'pixel').map(([a, b]) => t.slice(a, b)).join(' '), t);
}
for (const form of Object.keys(FORMS) as Form[])
  for (const letters of ['one', 'all'] as const)
    for (const pick of [0, 1, 2]) {
      const o: Options = { form, letters, names: 'on', shout: 'own', font: 'pixel', size: 3 };
      const talk = new Talk();
      talk.start('talk');
      let presses = 0;
      const seen: string[] = [];
      for (; talk.line && presses < 60; presses++) {
        talk.layout(o);
        seen.push(talk.line.text);
        if (talk.answering(o)) talk.choose(pick, o);
        talk.next(o);
      }
      const reply = SCRIPTS.talk.at(-1)!.answers!.options[pick].reply.text;
      assert.equal(talk.line, undefined, 'the dialogue ends');
      assert.equal(seen.at(-1), reply, 'the selected answer gives its reply');
      assert.equal(new Set(seen).size, SCRIPTS.talk.length + 1, 'each line is shown');
      assert.equal(SCRIPTS.talk.length, 5, 'the script itself stays unchanged');
    }
// On the way, the lines go on without a press.
const walk = new Talk();
const o: Options = { form: 'A', letters: 'one', names: 'on', shout: 'own', font: 'pixel', size: 3 };
walk.start('walk');
const heard = new Set<string>();
for (let t = 0; t < 30; t += 0.05) {
  walk.layout(o);
  if (walk.line) heard.add(walk.line.text);
  walk.tick(0.05, o);
}
assert.equal(heard.size, SCRIPTS.walk.length);
console.log(`ok: ${texts.length} texts, ${Object.keys(FORMS).length} forms, ${Object.keys(MOMENTS).length} situations`);
