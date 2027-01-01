# Brief: the Quest of Pebble

Cavebar Hunters is an RPG with warm comedy. Four prehistoric friends own a bar and hunt dinosaurs for the food that it serves.
First read `world.md` (facts, tone, limits) and `GLOSSARY.md` (terms), both in the folder of this file. Invent no facts about the world.

## Speakers

- **Pebble**, Guest, Mountain Tribe. A huge and shy stone hauler. He leaves no leftovers and is still hungry, but he does not say it.
- **Borr Second-Helping**, Hero, Brute and Cook, Mountain Tribe. A loud, generous host. He is hurt when a Guest leaves food.
- Other Heroes can add a line, if it is worth it: **Ulf** (vain show-off, his stories grow), **Tikk** (restless tinkerer, his plans are always too complicated), **Orm** (oldest, dry and calm, hears Spirits).

## The Quest

Pebble wants a soup that fills him up for once. For it, Borr needs the Thunder Bone. Borr smashes it out of an old skeleton on the jungle floor in the Wilds. After the Hunt, Borr cooks the soup and serves it to Pebble.
This is one of the first two Quests in the game. It takes place in the Cavebar. The player controls a Hero, but Borr always answers Pebble.
The reward is XP and a bigger Snack bag for the Party. Snacks are small food that heals on a Hunt.

## Write two conversations, in English

1. **offer**: Pebble gives the Quest. 6-10 bubbles on any one path through it. It has exactly one choice with 2-3 answers, and Borr says the answer that the player selects. Each answer gets its own reaction, then the paths join again. An answer changes nothing later. Somebody must say what the Party needs and where it is.
   The game itself asks "accept or later?" after the last bubble. Do not write this question. The conversation must also work if the player says "later".
2. **served**: the Party is back. Borr serves the soup, and Pebble reacts. 4-6 bubbles, no choice. Pebble gives the Snack bag.

## Limits

- Maximum 90 characters for each bubble, with spaces. One bubble is one press. The player reads the bubbles one at a time over the heads of the characters, so a joke can use the pause between two bubbles.
- No narration, no stage directions. Each bubble can have one expression: calm, happy, fierce, shout, hurt, surprised, worried.
- This sample comes from an earlier draft. It shows the style of the answers. Do not use its jokes again:
  Pebble: "The soup was good. I am full. Really." / Borr: "Your stomach says something else." / Borr: "How many bowls do you need?" Pebble: "Once, it was eleven."

## Output format

```
## offer
PEBBLE (worried): text
* BORR (happy): first answer
  PEBBLE (calm): reaction
* BORR (calm): second answer
  PEBBLE (surprised): reaction
PEBBLE (calm): text after the paths join

## served
BORR (shout): text
```
