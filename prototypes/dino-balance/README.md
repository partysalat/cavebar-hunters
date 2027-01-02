# PROTOTYPE: balance of the Dinos (JK-14)

Throwaway code. Do not build on it. It answers one question: which health and damage values make the Encounters of the slice easy or hard enough?

Run `node prototypes/dino-balance/run.mjs` in the repo root. It needs no installation and takes a few seconds. It plays 700 Encounters for each line.

| Variable | Meaning | Example |
|-|-|-|
| `N` | Encounters for each line | `N=2000` |
| `BOSS` | Values of Old Grumblegut: health, armor class, hit bonus, bite dice (count, sides, plus), rock dice (count, plus) | `BOSS=280,15,9,4,10,8,5,4` |
| `FREE` | `0`: below half health, he Rumbles or bites in his second turn, but does not do both | `FREE=0` |
| `HELP` | How often Help works on one Hero | `HELP=1` |

`sim.mjs` has the values, the rules and the computer players. `run.mjs` has the three players and the output.

The values of the Heroes come from JK-13, and the Meal comes from JK-10. The values of the Dinos are proposals. JK-14 has the decision.

## The three players

They differ in timed presses, good positions, leaving the red circles, and Bait. They always agree on targets, which real players do not.

## What it does not model

- Rocks, walls, plants and narrow places. The ground is flat and round.
- Levels and equipment. Both make the Party stronger.
- The start of an Encounter: view cones, sneaking and Surprise.
- The jump of a Dodge and the throw of a natural 20. A natural 20 only doubles the dice.
- Bola, Shove, and a push into a wall. The computer players do not use them.
- The Campfire between the Encounters.
- Plum Wine, Pickled Eggs, Fern Schnapps and Moon Liquor. The Meal is Marrow Broth, Honey Mead, Roasted Beetles and Skullcap Bitter.

The win rates compare values with each other. They do not predict how often a person wins.
