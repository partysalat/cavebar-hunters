# Architecture

Read this file before you write game code. [ADR 0002](../adr/0002-rules-calculate-at-once-view-plays-back.md) and [ADR 0003](../adr/0003-content-folders-with-data-and-functions.md) give the reasons.

## Layers

The game is one npm package. Each layer is a folder in `src/`.

| Layer | Owns | Can import |
|-|-|-|
| `game` | Rules and state | Nothing outside `game`. One exception: `game/dialogue` can import `inkjs`. |
| `draw` | Skeletons, motion, pixel drawing | Nothing outside `draw` |
| `content` | Dinos, abilities, status effects, Ingredients, Quests, Guests, Scenes, their looks and texts | `game`, `draw`, other content |
| `view` | three.js, sprites, camera, effects, HUD, speech, audio | `game` (read only), `draw` |
| `app` | Startup, main loop, input devices, content discovery | Everything |

- Use three.js and browser functions only in `view` and `app`.
- Do not import `content` in `game`. `app` passes the rules to `game` and the looks and sounds to `view` at startup.

## Modules in `game`

Import a module only through its `index.ts`. Import only the modules in the last column.

| Module | Owns | Can import |
|-|-|-|
| `core` | Dice, IDs, command and event types | None |
| `world` | Places, positions, walking, followers, paths, view cones | `core` |
| `party` | Heroes, health, gear, progression, Snacks, carried Ingredients | `core` |
| `encounter` | Turns, attack rolls, status effects, Daring Moves, Dino turns, Bonus Board | `core`, `world`, `party` |
| `hunt` | Lair, Gathering Spots, Campfire, start of an Encounter, defeat | `core`, `world`, `party`, `encounter` |
| `cavebar` | Stored Ingredients, Dishes, upgrades | `core`, `party` |
| `quests` | Quest progress and rewards | `core`, `party`, `cavebar` |
| `dialogue` | Current line, answers | `core` |

`src/game/index.ts` joins the modules. It sends each command to its module and gives each event to the modules that react to it.

A module calls only the modules that it can import. It learns about everything else from events. For example, `encounter` reports `dinoDefeated`, and `quests` reacts. `encounter` does not know that Quests exist.

## Modules in `view`

| Module | Owns |
|-|-|
| `stage` | Renderer, camera, light, post-processing |
| `places` | Scenery of the Cavebar, Wilds and Lair |
| `actors` | Sprites of Heroes, Dinos and Guests |
| `playback` | Plays events in order: animation, camera, effects, sound |
| `hud` | Health, initiative bar, ability bar, menus |
| `speech` | Bubbles and shouts |
| `audio` | Music and sound effects |

`playback` can import all the others. `places` and `actors` can import `stage`. No other imports between these modules are allowed.

## State, commands and events

- Keep the state as one tree of plain data: no classes, functions or references to three.js objects.
- Change the state only in `game`, in reaction to a command or a time step.
- Put the player in each command: `{ player: 0, type: 'useAbility', … }`.
- Do not assume that there is exactly one player or one controlled Hero.
- Use the dice in `core`. Do not use `Math.random` or `Date.now` in `game` or `content`.
- Do not put animation times in `game`. The rules calculate an attack at once and return events.
- In `view`, take health and positions in an Encounter from the played events. The state is already ahead.
- Put all information in the event that the view needs, for example the roll, the health after the hit and the end position.
- Use meters for distances in `game` and `content`.
- Keep the state safe to save. It has a version number, and a test saves and loads it without loss.

## Content

Each item has its own folder. The folder name is the ID.

```
src/content/dinos/capskull/
  rules.ts   values, abilities, turn AI
  look.ts    drawing and animations
  sound.ts   sounds
```

The files depend on the kind of content. See [quests.md](quests.md) for Quests, Guests, Scenes, dialogue and text in two languages.

- To add an item, add a folder. `app` finds it automatically, so do not edit a list.
- To refer to another item, import it. Do not write its ID as text.
- In dev mode, an error in the content stops the game at startup.

**Abilities.** An ability has data (name, cost, range, dice, cooldown) and one function. The function calls shared actions of `encounter`, such as `attack`, `push`, `heal` and `addStatus`.

**Status effects.** A status effect has functions for fixed moments, such as "choose target", "roll attack", "take damage" and "start turn". The state stores its ID, source and remaining turns. The oldest status effect goes first, unless one sets a priority. Do not check for one status effect by name in `encounter`.

## Start points

A start point is a small file in `starts/`. It can import `game` and `content`. It builds a game state, for example "Encounter with two Capskulls, Borr is Downed".

- Open one with `?start=<name>`, or select it from the list in dev mode.
- Add a start point for each feature that a person must see or try.
- Put the URL of the start point in the pull request.
- A Quest needs no own start point. See "Preview" in [quests.md](quests.md).

## Tests and checks

Run `npm run check` before you push. It runs on each pull request.

| Check | Tool | Finds |
|-|-|-|
| Types | TypeScript | Type errors. `game`, `draw` and `content` compile without browser types, so `document` is an error. |
| Imports | `dependency-cruiser` | Wrong imports between layers and modules, three.js in the wrong layer, import cycles |
| Tests | Vitest | See the next table. One test also forbids `Math.random` and `Date.now` in `game` and `content`. |
| End to end | Playwright | A main path that does not work in a real browser |

| Layer | Test |
|-|-|
| `game` | Test each module with fake content. Send commands, then check state and events. |
| `content` | One shared test checks all items: complete folder, unique ID, valid values. Write a test for each ability with special logic. |
| `draw` | Each character stays inside its frame, in each direction and animation. |
| `view` | No unit tests. A person judges the look with a start point. |

End-to-end tests:

- Cover only the main paths: walk, win an Encounter, do one Daring Move, rest, hand in a Quest.
- Open a start point, play with real key presses, then check the state and that no error occurred.
- Run the animations faster.
- Save screenshots for a person. Do not compare them automatically, because graphics cards draw small differences.
- These tests use the WebGL2 fallback on a computer without WebGPU. They do not prove that WebGPU works.

## Parallel work

- Use one branch and one pull request for each ticket.
- Stay in one module or one content folder where possible.
- Put a change to a shared part (`core`, an `index.ts`, `draw`) first, in its own small pull request.
- Do not change the import tables in this file without approval from the user.

## Code from the prototypes

- **Move and clean:** the skeletons, motion, pixel drawing, and the drawings of Heroes, Dinos, Guests and faces. Use commit `24de835` of the branch `prototype/other-attacks`. Remove the rejected variants and add tests.
- **Write new:** combat rules, input, scenes, main loop and speech display. Use the prototypes only as a reference.
- **Split:** `heroes8.ts` and `sprite.ts` use `OffscreenCanvas`. Put that part in `view`, because `draw` has no browser code.
- Make the attack animations that are missing after the move in the real game.
