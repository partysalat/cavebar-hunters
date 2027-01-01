---
name: write-quest
description: Create a Quest of the game, from the idea to the preview. Use to invent or build a Quest, or to change the idea, goal or reward of one. For dialogue only, use write-dialogue.
---

# Write a Quest

The user approves four things, each at its own time: the idea, the English text, the German text, and the Quest in the game. Silence or a comment is not an approval.

## 1. Collect the facts

Read `docs/world.md`, `docs/characters.md`, `GLOSSARY.md`, `docs/agents/quests.md` and the ticket. Also read `rules.ts` and the English texts of every Quest in `src/content/quests`.

Done when you know the `idea`, Guest, Dish, source, Hero and reward of every other Quest.

## 2. Let the user choose the idea

Write three short ideas. Give each one the sentence for `idea`, the name of the Quest, the Guest, the Dish, the source, the Hero and the reward.

Do the cross-check for each idea: answer each question under "Fit with the other Quests" in `docs/agents/quests.md`. Replace an idea that breaks a rule there.

Show the three ideas with the answers, and recommend one. If a ticket already has an approved idea, do the cross-check for it and show only the conflicts.

Done when the user has approved one idea.

## 3. Write the data

Write `rules.ts` as `docs/agents/quests.md` describes. If the idea does not fit the format, ask the user.

Done when `npm run types` reports no error.

## 4. Write the text

Call the skill `/write-dialogue` for the whole Quest. Show the texts for `name`, `dish` and `item` together with the conversation, in each language.

Done when the user has approved the English and the German text, and both are in `texts.ts`.

## 5. Draw the look

Write `look.ts` for the Quest Item and for the thing that the Quest adds to the Cavebar. Leave out what the Quest does not have.

## 6. Let the user play it

Run `npm run check`, and open each stage of the preview yourself. Then give the user the preview URL of the stage `offered`, and say what to look at.

Done when `npm run check` reports no error and the user has approved the Quest in the game. Merge only after that.
