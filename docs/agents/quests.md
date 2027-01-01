# Quests and dialogue

Read this file before you write or change a Quest, a dialogue or other game text. [ADR 0004](../adr/0004-quests-are-data-dialogue-is-ink.md) gives the reasons. Read `docs/world.md` for the facts about the world.

Use the skill `/write-dialogue` to write or change dialogue. It has the steps from the draft to the approved German text.

This file describes the decided format. The code for it does not exist yet.

## Files

```
src/content/quests/big-soup/
  rules.ts       the data of the Quest
  dialogue.ink   the conversations with the Guest
  texts.ts       all text, in English and German
  look.ts        the picture of the Quest Item, and the thing that the Quest adds to the Cavebar
src/content/guests/pebble/
  rules.ts       Tribe, and the Hero who hears the Guest if only one does
  dialogue.ink   lines in passing
  texts.ts       name and lines
  look.ts        drawing
src/content/scenes/cliffs/
  rules.ts       when the Scene plays
  dialogue.ink
  texts.ts
```

- The folder name is the ID.
- Leave out `dialogue.ink` if a Guest has no lines in passing.
- Put each dialogue that plays one time only in `scenes`: story moments, talks between two Heroes, and first-time lines.

## The data of a Quest

```ts
export const rules: QuestRules = {
  opens: 'start',
  guest: pebble,
  goal: {
    kind: 'bringQuestItem',
    from: { place: wilds, spot: 'old-skeleton', role: 'brute' },
    madeBy: ['borr'],
  },
  reward: { xp: 100, special: { kind: 'snackBag' } },
};
```

| Field | Value |
|-|-|
| `opens` | `'start'`, or an imported Scene. The Quest then opens when the Party next comes home after this Scene. |
| `guest` | The imported Guest |
| `goal` | See the next table |
| `reward.xp` | XP for each of the four Heroes |
| `reward.special` | Equipment, a bigger Snack bag, or the seat for the dead. Leave it out if there is none. |

| Goal kind | Fields |
|-|-|
| `bringQuestItem` | `from`: `{ dino }`, or `{ place, spot, role }`. `madeBy`: the Heroes who make the Dish. |
| `bringIngredient` | `ingredient`: the Quest uses up one of high quality. `madeBy`: the Heroes who make the Dish. |

- Write only data. Do not write a function or a condition in a Quest.
- If an idea does not fit, change the idea, or ask the user for a new field or a new goal kind.
- Put the rule for a new goal kind in `src/game`, never in the Quest.
- Do not add a general language for conditions.
- Import each Guest, Dino, Ingredient, place and Scene. Do not write its ID as text.
- If something else waits for a Quest, let it refer to the Quest. For example, the rockfall opens only while the Quest for the Golden Rib is active. If the player says "later", it stays closed.

## Dialogue in Ink

```ink
=== offer ===
PEBBLE: soup_was_good #worried
* [how_many_bowls] BORR: how_many_bowls
  PEBBLE: it_was_eleven
* [nobody_leaves_hungry] BORR: nobody_leaves_hungry
- PEBBLE: maybe_a_bigger_soup #happy
-> END
```

| Part | Plays | Bubbles on each path |
|-|-|-|
| `offer` | The Guest gives the Quest. | 6–10 |
| `waiting` | The Quest is active, and the Party does not have what the Guest wants. | 1–2 |
| `served` | The Guest gets the Dish. | 4–6 |
| `later` | The Quest is done. | 1–2 |
| `after_feast` | The Quest is done, and the feast is over. | 1–2 |

- Write one bubble on each line: the speaker, a key, and an expression if necessary.
- Write only keys, never a sentence. Do not build a sentence from parts.
- Give a key a name that tells the meaning, for example `it_was_eleven`, not `line_07`.
- Write a maximum of one choice in each conversation, with 2–3 answers.
- Do not write "accept" or "later" as a choice. The game asks this question after `offer`.
- Do not store a fact in an Ink variable. Ask the game with a function, for example `hasItem("big-soup")`.
- Let only the Hero who hears a Guest answer that Guest. Only Orm hears Mulch.

## Text in two languages

```ts
export const texts = {
  name: { en: 'A soup that fills you up', de: 'Eine Suppe, die satt macht' },
  it_was_eleven: { en: 'Once, it was eleven.' },
};
```

- Put all text that the player sees in a `texts.ts`, also the names of Dinos, Dishes and abilities.
- A Quest always has the keys `name` and `dish`. It also has `item` if it has a Quest Item.
- Write a maximum of 90 characters for each bubble, in each language.
- Write the German text after the user approves the English text. Until then, leave `de` out, and the game shows English.
- Write the German text freely. Do not translate word by word.
- If you change one language, check the other.
- Only `view` knows the language. State and events hold the ID of the folder and the key.

## Progress

- The state holds one stage for each Quest that is open: `offered`, `active` or `done`.
- The Party has a list of Quest Items. Each entry is the ID of its Quest. A defeat does not change this list.
- The state holds one list of the Scenes that have played.
- Calculate everything else, for example if the Guest can get the Dish now.
- The game does not save during a conversation.

## Preview

Open one Quest with `?quest=<id>&stage=<stage>`. The game builds the state from the Quest, so a Quest needs no own start point.

| Stage | The Party stands |
|-|-|
| `offered` | In front of the Guest |
| `active` | Near the source of the Quest Item or Ingredient |
| `ready` | In front of the Guest, with everything that the Guest wants |
| `done` | In front of the Guest, after the reward |

Three handwritten start points give the state of the Heroes. Each one continues the one before.

| Start point | State |
|-|-|
| `new-game` | The start of the game |
| `after-hunt-1` | Quests 1 and 2 are done, and the Party has found the tracks |
| `after-hunt-2` | Quests 3 and 4 are also done, and the Party has heard Old Grumblegut |

- The preview uses the first of them in which the Scene from `opens` has played.
- To use a different one, add `&start=<name>`.
- Finish Quests in a start point with the real function of the game, so the rewards are always correct.
- Write XP in a start point, not a level. Estimate XP and Ingredients, and correct them after a playtest.

## Checks

`npm run check` must find these errors:

| Check | Finds |
|-|-|
| Types | A wrong Guest, Dino, Ingredient, Hero, place or Scene, and a missing field |
| Ink compiler | A jump to a missing part, and a conversation without an end |
| Dialogue | A missing part, an unknown speaker, expression or ID, more than one choice, a choice without 2–3 answers, a Hero who answers a Guest that he cannot hear |
| Texts | A key without an English text, a text that nobody uses, a bubble with more than 90 characters |
| Quests | The same name for two Quest Items, a Scene in `opens` that has played in none of the three start points |
| Test run | A conversation that fails with one of its answers, a Quest that does not go from `offered` to `done` |

A missing German text is only a warning. Make it an error before the release.
