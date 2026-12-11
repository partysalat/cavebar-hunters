# PROTOTYPE - throwaway: combat system and Party control (JK-6)

This prototype answers one question. Which combat system does the slice use, and how does one player control the Party of four? Judge each variant on three things: fun to play, fun to watch, and how well the Party splits between players for local co-op.

It is not production code. Do not build on it. Keep only the decisions.

It starts from the HD-2D diorama (`prototypes/hd2d-diorama`, JK-5). The look is fixed: variant A style (strong tilt-shift DoF, bloom, warm grade, vignette) with the variant C camera (pitch 55°, FOV 15°, view height 11, sprite lean 0.5).

## Run

```sh
npm install
npm run dev
```

Open the URL that Vite prints (default `http://localhost:5173/`).

## URL keys

- `?variant=A` turn-based Break and Boost with timed hits (default).
- `?variant=A&atb=1` the same fight with ATB time gauges ("active": gauges keep running while menus are open).
- `?variant=B` real-time brawler with Hero swap and AI companions.
- `?backend=webgl` forces the WebGL2 backend.

The pill bar at the bottom switches A and B. The tweak panel (top right, closed) has the ATB toggle, hit-stop, shake strength, camera, DoF, bloom, sprite and grade values.

## Controls

| | P1 (left keys) | P2 (right keys) | Gamepad (P2) |
|-|-|-|-|
| Join | always in | Enter | any button |
| Move / menu | WASD | arrows | stick or d-pad |
| Confirm, attack, timed press | Space | Enter | A |
| Back (A) / ability 1 (B) | Q | Right Shift | B |
| Ability 2 (B) | E | `/` | X |
| Swap Hero (B) / next ready Hero (A, ATB) | Left Shift | `.` | Y, LB, RB |
| Restart | Backspace (any time), R (win/lose screen) | same | Start |

- **A:** In the menu, up/down picks the ability, left/right sets the Boost to spend (0 to 3), confirm opens target choice. When a ring closes on a target, press confirm. On a Hero attack that gives +50% damage (Nice!). On a Dino attack, the owner of the hit Hero blocks for half damage (Block!). A press that is too early locks out that hit.
- **B:** Tap ability 1 or 2 to fire. Hold it to spend Boost (1 point per 0.3 s, max 3), then release. Swap moves your control to the next Hero that no other player owns.

## Rules in short

- Four Heroes with placeholder Roles: archer (Pierce Shot, Multi-shot), tank (Heavy Blow, Taunt), trapper (Spike Trap, Bola), shaman (Spirit Bolt, Heal). Variant B adds a basic attack per Hero.
- Damage types: pierce, blunt, trap, spirit. Each Dino has shields and two weaknesses. Weaknesses show as `?` until a Hero hits with that type.
- A weak hit removes one shield. At 0 shields the Dino is Broken: it loses its next turn (A: until the end of the next round; ATB: 7 s; B: 5 s) and takes double damage. Then the shields come back.
- Boost: +1 per round (A), per full gauge (ATB) or per 4 s (B). Max 5, spend up to 3. Boost adds one hit per point on single-target attacks (one more shield per point on a weak hit). On Multi-shot and Heal it adds power, so one Multi-shot cannot strip all shields.
- Encounter: wave 1 is two Raptors and a Pachy. Wave 2 is Big Rex (6 shields, weak to blunt and trap). Win when Big Rex is down. Lose when all four Heroes are down.

## Co-op

- All input goes through `src/input.ts` into one `PlayerInput` per player. The rules read only `Unit.owner`, the controller to Hero map.
- A: solo P1 owns all four Heroes. When P2 joins, P2 owns the trapper and the shaman. Each player picks actions and does the timed presses for their own Heroes. A Dino attack on all Heroes asks both players to press.
- B: P1 starts on the tank. P2 takes the next free Hero. AI runs the rest. Owned Heroes have an outer ring and a P1/P2 tag in the player color.
- No global pause. In ATB, gauges keep running while a player is in a menu. One shared camera: A frames the arena, B leans toward the owned Heroes.

## Files

- `src/combat/core.ts`: Heroes, Dinos, abilities, damage, shields, Break, Boost. No three.js.
- `src/combat/turn.ts`: variant A and ATB rules. No three.js.
- `src/combat/realtime.ts`: variant B rules and AI. No three.js.
- `src/input.ts`: keyboard and Gamepad API, player join. No three.js.
- `src/main.ts`: renderer, sprites, FX, HUD. It reads the rules state and drains `state.events` for FX.
- `src/art.ts`: Hero palette swaps (colors picked from `assets/heroes/`, the PNGs are not used) and Dinos rasterized from ellipses and lines into palette grids.
- `src/env.ts`: unchanged from the diorama.

## Spectacle

Hit-stop on strong hits and Break, screen shake, damage numbers, hit flash on sprites, a white screen flash and a camera punch-in (FOV and target) on Break and on a 3-point Boost, HDR hit sparks and shots that bloom, ground circles for Dino attacks in B.

## Findings from the build

- A headless run of the rules with a bot that only presses confirm wins A about half the time. So Heal, Taunt and Boost matter. A fight takes about 100 s.
- B can be won by the AI alone, also with an idle player (about 40 s). The AI is too good, mainly because the shaman heals. This is the main pitfall from the research: the AI companions need a lot of tuning.
- In A, co-op feels natural: each player owns two Heroes and presses for them. In B, co-op is simple (one Hero each), but the screen gets busy with four Heroes and AI.

## Where TSL and WebGPU fought back

- Nothing new in TSL. The diorama pitfalls still apply (see `prototypes/hd2d-diorama/README.md`): `RenderPipeline` name, `DepthOfFieldNode` cast, `PCFShadowMap`, `THREE.Timer` without a timestamp.
- Sprite flashes use `emissiveNode = tint.mul(flash)` on the `MeshLambertNodeMaterial`, with two uniforms per sprite. This worked on both backends without changes.
- Sparks and shots are `MeshBasicNodeMaterial` with color values above 1. Bloom picks them up. No custom node was needed.
- A hidden browser tab gets no animation frames. The game then stops, so a check in a background tab shows a frozen state. That is a test pitfall, not a bug.
- Damage numbers, labels, menus and timing rings are DOM over the canvas, projected with `Vector3.project`. That was faster to build than in-scene text.

## Checked

- `npx tsc --noEmit` and `npm run build` pass.
- Both variants render on the WebGPU backend, and A renders on the forced WebGL2 backend (Orca embedded browser, Chromium). No console errors.
- A: menus, Boost, Multi-shot Break, P2 join (Enter), P2 menus for trapper and shaman, ATB gauges. Played through to wave 2 with keys.
- B: movement, attack, held ability, P2 join, Hero swap, AI companions, Dino telegraphs, wave 2.
- A headless run of the rule modules (16 fights per mode) reaches win or lose in A, ATB and B.
- Not checked: a real gamepad, timed presses by hand at full frame rate.
