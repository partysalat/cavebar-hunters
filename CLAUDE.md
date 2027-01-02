## Commands

- `npm install` and `npx playwright install chromium`: do this one time first.
- `npm run dev`: start the game. Open the URL that Vite prints. `?start=<name>` opens a start point from `starts/`.
- `npm run check`: run all checks. Do this before you push.
- `npm run types`, `npm run imports`, `npm run test`, `npm run e2e`: run one check.
- `npx vitest run src/game`: run the tests of one folder.

## Browsers without WebGL

Some phone browsers have no WebGPU and no WebGL2. There, `renderer.init()` of three.js fails with `getSupportedExtensions` of `null`.

- Keep each prototype live on such a phone, with touch: the user walks and judges there too. Use `prototypes/cavebar-room/soft.ts` from the branch `prototype/cavebar-room`. It draws a three.js scene on a 2D canvas.
- The game shows a message there.
- To test the fallback, start Chromium with `--disable-3d-apis`.

## Agent skills

### Issue tracker

Issues are tracked in Linear. See `docs/agents/issue-tracker.md`.

### Triage labels

Default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Architecture

Layers, modules, import rules, content folders and tests. Read `docs/agents/architecture.md` before you write game code.

### Quests and text

The files of a Quest, how it must fit the other Quests, dialogue in Ink, English and German text, preview and checks. Read `docs/agents/quests.md` before you write a Quest, a dialogue or other game text.

### World and characters

`docs/world.md` has the land, the Tribes, the backstory of the Cavebar, the tone and the questions that stay open. `docs/characters.md` has the Heroes and Guests and how each one speaks. Read both before you write a Quest, a dialogue, a name or other game text.
