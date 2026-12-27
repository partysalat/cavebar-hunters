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
- `?variant=D` **D (Baldur's Gate 3)**: BG3 turn-based combat (initiative, free movement, Action and Bonus Action, d20 rolls) plus quick-time actions (Daring Moves and Dodge).
- `&ai=1` (D only): each player leads one Hero and AI plays the others. Without it, the players control every Hero (BG3 default). The tweak panel has the same toggle.
- `?backend=webgl` forces the WebGL2 backend.

The pill bar at the bottom cycles A, B, C and D. The tweak panel (top right, closed) has hit-stop, shake strength, camera, DoF, bloom, sprite and grade values. The old turn mode and the `&atb` key are gone: A always uses ATB gauges.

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
| C: Rush Mode (gauge full) | F | `;` (semicolon) | RT |
| Restart | Backspace (any time), R (win/lose screen) | same | Start |

The gamepad Y button is now the battle menu, not swap. Swap in B is on LB and RB.

Variant D uses the same buttons with other meanings, and the mouse for P1:

| D | P1 (left keys) | P2 (right keys) | Gamepad (P2) | Mouse (P1) |
|-|-|-|-|-|
| Ground cursor | WASD | arrows | stick or d-pad | point at the floor or a Dino |
| ok: move there, use the action, QTE press | Space | Enter | A | left click |
| Previous / next action | Q / E | Right Shift / `/` | B / X | click an action button |
| Cursor to the next Dino | Left Shift | `.` | LB, RB | |
| Select the Daring Move | F | `;` | RT | |
| End turn | Tab | `'` | Y, Back | click End turn |
| Back to Move | | | | right click |

Self actions (Taunt, Heal, Dash, Snack) run at once when you click their button. With keys, select them and press ok.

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
- **Stagger.** A Dino hit staggers the Hero: no actions for 0.35 s (0.6 s on a hit of 20 or more), a small knockback, and the run to the target stops. A cast pauses. Dinos hit 1.15× harder than before the Rush round.
- **Rush gauge** (idea from Star Ocean 4: The Last Hope). Each Hero has a gauge from 0 to 100. It fills by 0.2 per point of damage the Hero deals and by 0.45 per point of damage the Hero takes. So a Hero under pressure fills it faster.
- **Rush Mode.** When the gauge is full, press Rush (F, `;` or RT). Rush Mode lasts 8 s and the gauge drains in that time. Effects: attack recovery and attack casts take 0.7× the time, damage ×1.2, run speed ×1.2, no stagger and no knockback, Killer Moves cost no MP. Heals keep their cast time and power. A Hero that goes down loses its gauge.
- **AI Rush.** AI Heroes use Rush on their own when the gauge is full, by tactic:
  - Do your best attacks, Spread out and attack: as soon as a Dino is in reach.
  - Save Killer Moves: only near Big Rex (it holds Rush for the big Dino).
  - Protect all friends: when a Hero is below 60% HP, or near Big Rex.
  - Stay away from enemies: when a Dino is very close, or a Hero is below 40% HP.
  - Focus on healing: when a Hero is below 50% HP (free Heals).
  - In Rush Mode the AI uses Killer Moves much more often and keeps no MP reserve. "Save Killer Moves" uses them too, because they are free.
- **Co-op.** Each player activates Rush only for their own Hero. A press during hit-stop is kept for the next rule frame, so it is not lost.
- **Show.** On activation: "RUSH!" text, a gold spark burst, a camera punch-in, hit-stop (0.18 s), a light screen flash and shake. In Rush Mode the Hero sprite has a pulsing gold emissive aura that bloom catches, and gold sparks rise from it. Each Hero label has a gold Rush bar under the MP bar. A full bar pulses, and for player Heroes it shows the Rush key. The panel shows the gauge per Hero and the seconds left.

## D (Baldur's Gate 3)

PROTOTYPE - throwaway. Rules in `src/combat/bg3.ts`, QTEs in `src/combat/qte.ts`.

- **Initiative.** At the start of each wave all units roll d20 + Role bonus. Archer +3, Trapper +2, Shaman +1, Tank 0, Raptor +3, Big Rex +1, Pachy 0. Ties go to the Heroes. The portrait bar (top right) shows the order, the roll, HP and the owner. Wave 2 rolls again.
- **Turn.** Movement 9 m (Tank 7.5 m), one Action, one Bonus Action, one reaction per round. Movement can be split: move, act, move again. The floor shows the movement left as a circle in the player color. A dotted line shows the path (green inside the budget, red past it) and the cost in meters. 1 world unit = 2 m.
- **Free movement.** No grid. The path is a straight line with one detour around a unit in the way. A move past the budget walks as far as the budget goes.
- **Auto-approach.** An attack on a Dino out of reach walks into reach first, if the movement left is enough (BG3 does the same).
- **Actions.** Basic attack (Arrow 1d8+3, Club 1d10+3, Hammer 1d6+3, Spark 1d6+2), the two Role abilities, the Daring Move, and Dash. Abilities have cooldowns in turns: Pierce Shot 2, Multi-shot 3 (one roll per Dino in range), Heavy Blow 2, Taunt 3 (Dinos in 12 m attack the Tank, the Tank takes half damage, until its next turn), Spike Trap 2, Bola 3 (no move next turn), Spirit Bolt 2, Heal 3 (Heroes in 10 m).
- **Dash** costs the Action, as in BG3. It adds the full movement once more.
- **Bonus Actions.** Shove (melee: d20 + 3, Tank + 6, vs 10 + Dino resist; push 4 m, Big Rex 1.5 m; a push into the wall adds 1d6) and Snack (heal self 2d4+4, shared bag of 4).
- **Rolls.** d20 + 5 against the armor class. AC: Archer 13, Tank 16, Trapper 14, Shaman 12, Raptor 13, Pachy 15, Big Rex 14. Dino hit bonus: Raptor +5, Pachy +5, Big Rex +7. Natural 1 misses, natural 20 is a crit (double dice). The action bar and the cursor tip show the hit chance before you confirm. The roll shows over the target and in the log.
- **Position.** Leaving the melee reach (1.5 m) of an enemy with a free reaction gives it an opportunity attack. Dinos, the Tank and the Trapper make them. The path preview marks the threat with a red ring and a warning. An attack from the side of the target's facing gets +2, from behind +4. Every unit faces the way it last moved or attacked.
- **Dinos.** Raptor: the weakest Hero in reach, else the nearest. Pachy and Big Rex: the nearest. A taunted Dino goes for the Tank. Big Rex uses Tail Sweep (area, 2d6+3, every 2 turns) when two or more Heroes are near it. Dino damage is ×1.5 (`D_TUNE.dinoDmg`, from the headless runs).
- **Party control.** Default: the players control every Hero on its own turn. `&ai=1`: P1 leads the Tank, P2 the first free Hero, and AI plays the rest. When a lead Hero goes down, its player takes the next AI Hero.
- **Co-op.** P2 joins with Enter or a pad button. Default: P1 keeps the Archer and Tank, P2 takes the Trapper and Shaman. `&ai=1`: P2 takes one Hero. Heroes of different players next to each other in the order share one turn and act at the same time, as in BG3. Only the owner controls a Hero.
- **No Break, Boost or Rush.** Weaknesses add +30% damage (`?` until found).

### Quick-time actions

- **Daring Move** (one per Role). It costs the Action. Cooldown 3 turns (ready at the start). I picked a cooldown over "once per Encounter" because the Encounter has two waves, and once felt too rare in the headless runs. Daring Moves do not roll d20: the QTE replaces the roll.
  - Tank **Dino Ride** (melee): three prompts (ring, ring, mash). Each success hits for 1d8+2. The third success stuns the Dino: it loses its next turn. A miss throws the Tank off: 1d6 damage, prone (half movement next turn), and the ride ends.
  - Archer **Eye Shot** (within 6 m): a marker sweeps over a bar. Press when it crosses the eye. Success: 3d8+3 and the Dino's next attack has -5 to hit.
  - Trapper **Tail Snare** (within 4.5 m): two rings. One success: 1d6+2. Both: also a pull of up to 1.5 m and no move next turn.
  - Shaman **Spirit Leap** (melee): one ring. The Shaman jumps over the Dino and lands behind it. Success: 2d6+3 and 1d6+2 heal for Heroes within 5 m of the landing spot.
- **Dodge!** When a Dino attack (also an opportunity attack or Tail Sweep) hits a player Hero, its owner gets one short ring. Success halves the damage. Tail Sweep asks each player once for all of their Heroes in the area. AI Heroes take the average: 75% damage, no prompt.
- **AI QTEs.** AI Heroes also use Daring Moves. The camera shows them, and each prompt succeeds at 60% (`QTE_TUNE.aiRate`).
- **Show.** The camera punches in on the Hero and the Dino (FOV ×0.45, ×0.7 for a dodge). The rest blurs (shorter DoF range, more bokeh) and darkens (radial vignette). World animation runs at 20% (sprites, sparks). The prompt shows the title, the step (2/3), the label, the button and a ring that closes on the target circle, a moving marker, or a mash bar with a timer. Then "Perfect!", "Nice!", "Too early!" or "Too late!". Successes give hit-stop, shake, a flash and sparks. The Tank sits on the Dino's back during the ride.
- **Timing.** All QTE times are real milliseconds. Slow motion is only a look, so it does not make presses easier (the A finding). Defaults: press window 280 ms, dodge window 240 ms, ring closes after 900 ms (dodge 650 ms), Eye Shot sweep 1800 ms (there and back), two sweeps to press, mash 6 presses in 1.5 s. The tweak panel folder "D (BG3): party + QTE" changes all of them, the slow-motion factor, the AI rate, the Daring Move cooldown, the AI think time and the Dino damage.
- **Co-op.** Only the owner presses. During any QTE the whole fight waits, also the other player's shared turn (simpler than parallel QTEs, and a QTE lasts 1 to 4 s). No other pause.
- **Lost presses.** Presses during hit-stop are kept for the next rule frame in D, so a QTE press is not lost.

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
- `src/combat/star.ts`: variant C rules, tactics AI, battle menu, Rush gauge and Rush Mode (`RUSH` holds the tuning numbers), stagger. No three.js.
- `src/combat/slowmo.ts`: shared slow motion with the 3 s cap per opening. No three.js.
- `src/combat/bg3.ts`: variant D rules: initiative, turn economy, paths, rolls, opportunity attacks, Daring Moves, Dino and Hero AI, the player cursor and the preview for the HUD (`D_TUNE`, `HERO_D`, `DINO_D` hold the numbers). No three.js. New.
- `src/combat/qte.ts`: QTE prompts (ring, marker, mash), timing and results (`QTE_TUNE`). No three.js. New.
- `src/input.ts`: keyboard and Gamepad API, player join, on-screen controls per variant. No three.js.
- `src/main.ts`: renderer, sprites, FX, HUD. It reads the rules state and drains `state.events` for FX.
- `src/art.ts`: Hero palette swaps and Dinos rasterized from ellipses and lines into palette grids.
- `src/env.ts`: unchanged from the diorama.

## Spectacle

Hit-stop on strong hits and Break, screen shake, damage numbers, hit flash on sprites, a white screen flash and a camera punch-in on Break and on a 3-point Boost, HDR hit sparks and shots that bloom, ground circles for Dino attacks in B and C, a blue tint and a badge during slow motion.

## Rush round (C only)

- C: Rush gauge and Rush Mode, stagger on Dino hits, Dino hits ×1.15.
- Input: a new `rush` button (F, `;`, gamepad RT). A and B do not read it.
- `hitHero` in `core.ts` now returns the damage. A and B ignore the value. `CombatEvent` has a new `rush` event that only C sends.
- A and B: no rule changes.

## What changed in the round before

- A: the player no longer commands all four Heroes. One lead Hero per player, AI stances, an order wheel, a confirmed switch, and slow motion instead of free menu time. ATB is always on; the turn mode and the `&atb` toggle are gone.
- A: Dinos act 1.6× faster and hit 1.7× harder than in the old A, because three AI Heroes alone won every headless fight. The AI spends at most 1 Boost on a Heal, because boosted Heals out-healed every Dino.
- C: new.
- B: no rule changes.

## Findings from the D round

Headless runs of `bg3.ts` (100 fights per row, 30 steps per second, no AI think time, Dino damage ×1.5). "Bot" plays the player Heroes with the AI Hero logic; its QTE prompts succeed at the given rate. "Idle" ends every turn at once. Game time leaves out the time spent in QTEs and the AI think time, so a browser fight takes much longer.

| Mode | Won | Lost | Rounds | Game time | Daring Moves | QTEs | Prompts ok | Opp. attacks | Heroes down |
|-|-|-|-|-|-|-|-|-|-|
| Bot, QTE 95% | 100 | 0 | 10.1 | 48 s | 11.8 | 17.9 | 95% | 0.3 | 0.0 |
| Bot, QTE 70% | 99 | 1 | 12.0 | 55 s | 13.4 | 22.1 | 70% | 0.3 | 0.3 |
| Bot, QTE 30% | 55 | 45 | 16.4 | 67 s | 15.7 | 28.4 | 30% | 0.5 | 2.5 |
| Bot, QTE 0% | 6 | 94 | 17.0 | 67 s | 14.8 | 29.0 | 0% | 0.6 | 3.9 |
| Bot, no Daring Moves, QTE 70% | 94 | 6 | 14.4 | 70 s | 0 | 10.6 | 69% | 0.5 | 0.6 |
| Co-op bots, QTE 70% | 97 | 3 | 12.0 | 47 s | 13.6 | 22.9 | 70% | 0.3 | 0.3 |
| `&ai=1`, bot lead, QTE 70% | 99 | 1 | 12.4 | 57 s | 14.0 | 18.9 | 65% | 0.4 | 0.5 |
| Idle | 0 | 100 | 8.8 | 33 s | 0 | 14.4 | 0% | 1.6 | 4.0 |

- D reaches win and lose. An idle player loses every fight.
- The QTE skill decides the fight more than anything else. From 95% to 0% good presses, the win rate drops from 100 to 6. Dodge (half damage) is most of that: it comes on every Dino hit on a player Hero. If QTEs feel too strong, make Dodge a 25% cut, or limit it to the big Dino's attacks.
- Daring Moves add about 5 wins per 100 and cut 2.4 rounds. A fight has about 13 Daring Moves (all four Heroes, cooldown 3) and 9 dodge prompts: about 22 QTEs in 12 rounds. That may be too many in play. Raise the cooldown in the tweak panel to test fewer.
- With Dino damage ×1.0 the Heroes won every bot fight with almost no Hero down. ×1.5 keeps a good player safe and lets a bad one lose.
- Co-op: 98 of 100 co-op fights had at least one shared turn (two Heroes of different players acting at the same time).
- Opportunity attacks are rare (0.3 per fight), because the AI avoids paths that leave a Dino's reach. A player who walks away from a Raptor gets hit.
- A round of 7 units with an AI think time of 0.45 s, walks and QTEs takes 20 to 40 s in the browser. Two waves take several minutes.

## Checked in the D round

- `npx tsc --noEmit` and `npm run build` pass.
- D renders on the WebGPU backend in the Orca embedded browser. No console errors.
- Solo: the portrait bar, the movement circle, the path preview with cost, the target ring and the cursor tip with the hit chance. A mouse click on the Tail Snare button and then on a Raptor walked the Trapper into reach and ran the QTE (no press: "Too late!", the snare failed).
- Dino Ride with keys (F, Left Shift, Space) and a scripted press at the right moment (key events at the ring time, from the page console): close-up, dark and blurred edges, 3 of 3 prompts, "Held on!", Raptor stunned. On the next round the Raptor lost its turn.
- Eye Shot: the marker bar rendered; no press gave "Too slow!" and a miss.
- Dodge prompts ran on Raptor hits. A Trapper opportunity attack hit a Raptor that walked past it (behind +4).
- Co-op: P2 joined with Enter mid-fight and took the Trapper and Shaman. P2's action bar and keys worked (`'` ended its turn).
- Not checked: a real gamepad, `&ai=1` in the browser, a shared turn in the browser (the order in the test had no two different-owner Heroes next to each other; the headless co-op run had them), Spirit Leap and Tail Sweep in the browser, wave 2 and the end screens in the browser.
- Cut: height advantage (the rocks are at the arena edges and not walkable, so it was not cheap). Downed Heroes and the BG3 "Help" action (a Hero at 0 HP is out). Real pathfinding.
- Known issues: in the close-up a Hero between the camera and the action can hide it. The labels and the panel overlap on small windows.
- BG3 details I am not sure about: BG3 has no flanking rule in the base game, as far as I know (the +2/+4 bonus is our addition). BG3 high ground gives a to-hit bonus; this prototype has none. Shove is a Bonus Action in BG3 (checked on bg3.wiki).

## Findings from the Rush round

Headless runs of `star.ts` (100 fights per row, 60 steps per second, solo unless the row says co-op). "Bot" holds attack, presses each Killer Move at random (1% per step) and presses Rush when the gauge is full. "Lazy bot" is the same, but attacks only every other 3 s. "Idle" presses nothing. "Rush off" turns the gauge off for all Heroes. All rows include the stagger and the 1.15× Dino hits.

| Mode | Won | Lost | Fight time | Player Rushes | AI Rushes | Heroes down at end |
|-|-|-|-|-|-|-|
| Bot, Rush | 99 | 1 | 34 s | 1.0 | 0.9 | 0.8 |
| Bot, never presses Rush (AI Rush on) | 94 | 6 | 38 s | 0 | 1.0 | 1.1 |
| Bot, Rush off | 83 | 17 | 44 s | 0 | 0 | 2.0 |
| Co-op bots, Rush | 100 | 0 | 33 s | 1.6 | 0.2 | 0.8 |
| Lazy bot, Rush | 75 | 25 | 43 s | 1.2 | 0.9 | 1.9 |
| Lazy bot, Rush off | 19 | 81 | 53 s | 0 | 0 | 3.7 |
| Idle, Rush | 0 | 100 | 47 s | 0 | 0.4 | 4.0 |
| Idle, Rush off | 0 | 100 | 46 s | 0 | 0 | 4.0 |

- C still reaches win and lose. An idle player still loses every fight. AI Rush alone does not save the Party.
- Rush matters. It cuts the fight time by about a quarter and halves the Heroes down. A player gets about one Rush per fight.
- Rush is a strong comeback tool. A lazy player goes from 19% to 75% wins. Run-to-run noise is about ±7 wins per 100 (the "Rush off" bot row read 70 in one run). If Rush feels too strong in play, lower `RUSH.dmg` or `RUSH.takeGain` first.
- A strong bot still wins almost every fight, as before. The fight is not trivial for a weaker player: the lazy bot loses a quarter of the fights even with Rush.
- Free Killer Moves are most of the Rush value. The Tank can chain Heavy Blow about every 0.6 s; in one browser check it landed four Heavy Blows in 2.2 s of game time with no MP spent.
- The AI fills its gauge more slowly than the player. Ranged Heroes and the healer take few hits, so they reach Rush late. In co-op the two player Heroes take most of the Rushes.
- Before the stagger and the 1.15× Dino hits, Rush made the bot fights trivial (40 of 40 wins, 0.1 Heroes down). The stagger also gives Rush its "cannot be staggered" value.
- Hit-stop drops rule frames, so a button press in that time was lost. The Rush press is now kept for the next rule frame. Other buttons in all variants still have this issue.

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

## Checked in the Rush round

- `npx tsc --noEmit` and `npm run build` pass.
- C renders on the WebGPU backend in the Orca embedded browser. No console errors.
- Solo: the gauge fills while P1 holds attack. F starts Rush Mode: "RUSH!", punch-in, gold aura with bloom, gauge drains, status shows the seconds left. Heavy Blow in Rush Mode spends no MP.
- Co-op: with both gauges full, `;` starts Rush only for the P2 Hero. F then starts it for the P1 Hero.
- AI Heroes start Rush on their own (the Trapper with "Spread out and attack" chained free Spike Traps).
- A full fight in the browser reached the win screen, and another reached the lose screen.
- Not checked: the gamepad RT button, the toned-down aura (the tab closed before the last screenshot), A and B in the browser (no rule changes there).
- Test pitfall: the Orca tab got no animation frames while the Orca window was not in front. A screenshot woke it for a short time.

## Checked in the round before

- `npx tsc --noEmit` and `npm run build` pass.
- A, B and C render on the WebGPU backend in the Orca embedded browser (Chromium). No console errors.
- A: lead menu, target choice, order wheel with slow-motion badge, order given and run, switch prompt and confirm, P2 join with a P2 lead Hero.
- B: renders and plays after the switch from A with P2 joined.
- C: attack run, target arrows, battle menu in co-op (slow motion), tactics change, Hero switch through the menu, wave 2, solo menu pause, item use.
- The headless run above reaches win or lose in every mode.
- Not checked: a real gamepad, timed presses by hand at full frame rate, the forced WebGL2 backend in this round.
