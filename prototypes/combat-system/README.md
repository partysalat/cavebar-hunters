# PROTOTYPE - throwaway: combat system and Party control (JK-6)

This prototype answers one question. Which combat system does the slice use, and how does one player control the Party of four? Judge each variant on three things: fun to play, fun to watch, and how well the Party splits between players for local co-op.

It is not production code. Do not build on it. Keep only the decisions.

It starts from the HD-2D diorama (`prototypes/hd2d-diorama`, JK-5). The look is fixed: variant A style (strong tilt-shift DoF, bloom, warm grade, vignette) with the variant C camera (pitch 55°, FOV 15°, view height 11, sprite lean 0.5). The Heroes, Dinos and arena are the same in all variants.

## Run

```sh
npm install
npm run dev
```

Open the URL that Vite prints (default `http://localhost:5173/`).

## Variants and URL keys

- `?variant=A` **A (Lead Hero ATB)**: Break and Boost with ATB gauges and timed presses. You lead one Hero. AI runs the others (Dragon Age: Origins style). Default.
- `?variant=B` **B (Brawler)**: real-time brawler with Hero swap and AI companions. Unchanged, for comparison.
- `?variant=C` **C (Star Ocean 2)**: the battle system of Star Ocean: The Second Story (1998). Real time, one Hero per player, party tactics for the AI.
- `?backend=webgl` forces the WebGL2 backend.

The pill bar at the bottom cycles A, B and C. The tweak panel (top right, closed) has hit-stop, shake strength, camera, DoF, bloom, sprite and grade values. The old turn mode and the `&atb` key are gone: A always uses ATB gauges.

## Controls

The screen shows the controls of the current variant for P1, P2 and the gamepad.

| | P1 (left keys) | P2 (right keys) | Gamepad (P2) |
|-|-|-|-|
| Join | always in | Enter | any button |
| Move / menu cursor | WASD | arrows | stick or d-pad |
| A: ok, timed press. B: attack. C: attack | Space | Enter | A |
| A: back. B: ability 1. C: Killer Move 1 | Q | Right Shift | B |
| A: order wheel. B: ability 2. C: Killer Move 2 | E | `/` | X |
| A: switch Hero. B: swap Hero. C: next target | Left Shift | `.` | LB, RB |
| C: battle menu | Tab | `'` (quote) | Y, Back |
| Restart | Backspace (any time), R (win/lose screen) | same | Start |

The gamepad Y button is now the battle menu, not swap. Swap in B is on LB and RB.

## A (Lead Hero ATB)

- **Lead Hero.** Each player leads one Hero. Solo, P1 leads the Tank. When the lead Hero's gauge fills, its menu opens: up/down picks the ability, left/right sets the Boost (0 to 3), ok opens the target choice, ok again queues the action.
- **AI Heroes.** The other Heroes act on their own when their gauge fills. Each has a stance: aggressive, defensive or support. Start stances: Archer and Trapper aggressive, Tank defensive, Shaman support.
  - Aggressive: damage first, all Boost on a Broken Dino, heals only in an emergency.
  - Defensive: the Tank taunts, the Shaman heals at 50% HP, little Boost.
  - Support: the Shaman heals at 60% HP, the Trapper uses Bola on the big Dino, the Archer uses Multi-shot to strip shields.
- **Order wheel** (E). Left/right picks an AI Hero, up/down picks one of three one-time orders, ok gives it. The AI Hero runs the order on its next turn, then goes back to its stance. The last row changes the stance (ok cycles it). Orders per Hero:
  - Archer: Pierce Shot the big Dino, Multi-shot now, All Boost on a Broken Dino.
  - Tank: Taunt, Heavy Blow the big Dino, Heavy Blow with all Boost.
  - Trapper: Bola (stun) the big Dino, Spike Trap the big Dino, Spike Trap the weakest Dino.
  - Shaman: Heal next, Heal with all Boost, Spirit Bolt the big Dino.
- **Switch** (Left Shift). A prompt asks "switch lead Hero from X to Y?". Left/right picks, ok confirms, back cancels. No cost. A full gauge of the old lead goes to the AI. A queued AI action of the new lead comes back as a full gauge, so its menu opens. When the lead Hero goes down, the player takes the next free Hero.
- **Slow motion.** While a lead menu, the order wheel or the switch prompt is open, the whole fight runs at 25%. Each opening gets at most 3 s of real time; then the fight runs at full speed, even if the menu stays open. The badge at the top shows the time left.
- **Timed presses** only for lead Heroes: press ok when the ring closes. On an attack: +50% damage (Nice!). On a Dino hit on your lead Hero: half damage (Block!). AI Heroes get the average: +25% damage on attacks and 25% less damage taken.
- **Break and Boost** as before: shields, weaknesses, Break for 7 s with double damage. Boost +1 per full gauge, max 5, spend up to 3.

## B (Brawler)

Unchanged. Tap ability 1 or 2 to fire. Hold it to spend Boost (1 point per 0.3 s, max 3), then release. Swap moves your control to the next Hero that no other player owns.

## C (Star Ocean 2)

- **Real time.** You control one Hero. Solo, P1 controls the Tank.
- **Attack** (Space): the Hero runs to the current target and attacks. Hold to keep attacking. Moving cancels the run. The Archer and the Shaman attack from range (a change from Star Ocean 2, where normal attacks are melee).
- **Target**: Left Shift picks the next Dino. The `P1 ▼` arrow marks it.
- **Killer Moves** (Q and E): the two Role abilities. They cost MP. Single-target moves run into range first. MP does not come back during the fight. Costs: Pierce Shot 6, Multi-shot 12, Heavy Blow 6, Taunt 8, Spike Trap 7, Bola 6, Spirit Bolt 6, Heal 12. MP: Archer 36, Tank 24, Trapper 36, Shaman 60.
- **Battle menu** (Tab): Items (Blueberry +50 HP x4, Blackberry +20 MP x3, shared bag), Tactics (per Hero), Switch Hero, Close. Solo, the menu pauses the fight. In co-op it uses the same 25% slow motion with the 3 s cap as A (project rule: no global pause).
- **Tactics** (names from Star Ocean 2): Do your best attacks, Spread out and attack, Protect all friends, Save Killer Moves, Stay away from enemies. The Shaman has Focus on healing instead of Protect all friends. Start tactics: Archer best attacks, Tank protect, Trapper spread out, Shaman focus on healing.
- **No Break, no Boost, no shields.** A weakness only adds +30% damage. Dinos have 1.8× HP (Big Rex 2.6×), less than in B because C has no Break.

## Rules shared by all variants

- Four Heroes with placeholder Roles: archer (Pierce Shot, Multi-shot), tank (Heavy Blow, Taunt), trapper (Spike Trap, Bola), shaman (Spirit Bolt, Heal). B and C add a basic attack per Hero.
- Damage types: pierce, blunt, trap, spirit. Each Dino has two weaknesses. They show as `?` until a Hero hits with that type.
- Encounter: wave 1 is two Raptors and a Pachy. Wave 2 is Big Rex. Win when Big Rex is down. Lose when all four Heroes are down.

## Co-op

- All input goes through `src/input.ts` into one `PlayerInput` per player. The rules read only `Unit.owner`, the controller to Hero map.
- All variants: each player owns one Hero. P2 joins with Enter or a gamepad button and takes the first free Hero. AI runs the rest. Owned Heroes have an outer ring and a P1/P2 tag in the player color.
- A: only the owner of a Hero does its timed presses. A Dino attack on all Heroes asks both players to press, each for their own Hero. Slow motion is one shared clock; the 3 s cap counts per opening.
- No global pause in co-op. One shared camera: A frames the arena, B and C lean toward the owned Heroes.

## Files

- `src/combat/core.ts`: Heroes, Dinos, abilities, damage, shields, Break, Boost. No three.js.
- `src/combat/turn.ts`: variant A rules (Lead Hero ATB, stances, orders, switch). No three.js.
- `src/combat/realtime.ts`: variant B rules and AI. No three.js.
- `src/combat/star.ts`: variant C rules, tactics AI, battle menu. No three.js. New.
- `src/combat/slowmo.ts`: shared slow motion with the 3 s cap per opening. No three.js. New.
- `src/input.ts`: keyboard and Gamepad API, player join, on-screen controls per variant. No three.js.
- `src/main.ts`: renderer, sprites, FX, HUD. It reads the rules state and drains `state.events` for FX.
- `src/art.ts`: Hero palette swaps and Dinos rasterized from ellipses and lines into palette grids.
- `src/env.ts`: unchanged from the diorama.

## Spectacle

Hit-stop on strong hits and Break, screen shake, damage numbers, hit flash on sprites, a white screen flash and a camera punch-in on Break and on a 3-point Boost, HDR hit sparks and shots that bloom, ground circles for Dino attacks in B and C, a blue tint and a badge during slow motion.

## What changed in this round

- A: the player no longer commands all four Heroes. One lead Hero per player, AI stances, an order wheel, a confirmed switch, and slow motion instead of free menu time. ATB is always on; the turn mode and the `&atb` toggle are gone.
- A: Dinos act 1.6× faster and hit 1.7× harder than in the old A, because three AI Heroes alone won every headless fight. The AI spends at most 1 Boost on a Heal, because boosted Heals out-healed every Dino.
- C: new.
- B: no rule changes.

## Findings from the build

Headless runs of the rule modules (20 fights per mode, 60 steps per second). "Bot" presses random buttons. "Idle" presses nothing.

| Mode | Won | Lost | Fight time |
|-|-|-|-|
| A, solo bot | 17 | 3 | about 100 s |
| A, co-op bots | 10 | 10 | about 115 s |
| A, idle lead Hero | 16 | 4 | about 95 s |
| B, idle | 20 | 0 | about 37 s |
| C, solo bot (holds attack) | 20 | 0 | about 43 s |
| C, co-op bots | 20 | 0 | about 42 s |
| C, idle | 0 | 20 | about 55 s |

- A: the AI stances play better than a random player. An idle lead Hero still wins 80%. Two random co-op players do worse, because they replace two AI Heroes. So in A the lead Hero adds little unless the player is good. Taunt plus Heal is the strongest AI loop.
- A: Break and Bola take many Dino turns away. Before the tuning, the Dinos acted only about 10 times in a 90 s fight.
- A: the 3 s cap counts per opening. A player can close and open the order wheel to get a new 3 s. That is an exploit; a shared budget that refills slowly would fix it.
- A: timed presses inside slow motion are 4× easier, because the press window is in game time.
- C: the player must act. An idle player loses every fight, and holding attack wins every fight. This is the clearest "player matters" result of the three.
- C: the AI burns MP fast with "Do your best attacks". The Shaman with "Focus on healing" spends most of its MP in the first wave.
- B: the AI still wins alone (unchanged finding).

## Where TSL and WebGPU fought back

- Nothing new in TSL. The diorama pitfalls still apply (see `prototypes/hd2d-diorama/README.md`): `RenderPipeline` name, `DepthOfFieldNode` cast, `PCFShadowMap`, `THREE.Timer` without a timestamp.
- Sprite flashes use `emissiveNode = tint.mul(flash)` on the `MeshLambertNodeMaterial`, with two uniforms per sprite. This worked on both backends without changes.
- Sparks and shots are `MeshBasicNodeMaterial` with color values above 1. Bloom picks them up. No custom node was needed.
- A hidden browser tab gets no animation frames. The game then stops, so a check in a background tab shows a frozen state. That is a test pitfall, not a bug.
- Damage numbers, labels, menus and timing rings are DOM over the canvas, projected with `Vector3.project`. That was faster to build than in-scene text.
- Slow motion is a time scale in the rule modules, not in the renderer. Sparks, camera and arrows run at full speed, so the scene still feels alive in slow motion.

## Checked

- `npx tsc --noEmit` and `npm run build` pass.
- A, B and C render on the WebGPU backend in the Orca embedded browser (Chromium). No console errors.
- A: lead menu, target choice, order wheel with slow-motion badge, order given and run, switch prompt and confirm, P2 join with a P2 lead Hero.
- B: renders and plays after the switch from A with P2 joined.
- C: attack run, target arrows, battle menu in co-op (slow motion), tactics change, Hero switch through the menu, wave 2, solo menu pause, item use.
- The headless run above reaches win or lose in every mode.
- Not checked: a real gamepad, timed presses by hand at full frame rate, the forced WebGL2 backend in this round.
