---
name: write-dialogue
description: Write, review and approve dialogue and other spoken text of the game, in English and German. Use to write or change a conversation of a Quest, a Scene, or the lines of a Guest or Hero.
---

# Write dialogue

One agent writes, a fresh agent reviews one time, and the user approves. You are the writer. Your own opinion about a joke is weak evidence, so the user always makes the final choice.

Work on one whole Quest at a time, with all its parts. Put short lines in passing together in one list.

## 1. Collect the facts

Read `docs/world.md`, `docs/characters.md`, `GLOSSARY.md`, `docs/agents/quests.md` and the decisions of the ticket. Also read the approved English texts in `src/content/{quests,guests,scenes}/*/texts.ts`.

Write a brief in your scratchpad: the speakers and their characters, what happens, and what each conversation must tell the player.

Done when each fact in the brief has a source. Ask the user for a missing fact.

## 2. Write the English draft

Write the draft as full text in your scratchpad, in the format of [example.md](example.md). The user selected this text as the best of a test. Use its clarity as the standard, and find new jokes.

Apply each check in [review.md](review.md) while you write. Then run:

```
node .claude/skills/write-dialogue/check-draft.ts <draft>
```

Done when the command reports no error.

## 3. Get one review

Start one fresh subagent. Give it the paths of `review.md`, the brief and the draft, and tell it to follow `review.md`. Do not tell it what you think of the draft.

## 4. Revise one time

Change only what the notes need. Reject a note if the draft is better. Keep the lines that must stay. Run the command of step 2 again.

Done when each note is accepted or rejected with a reason. Do not start a second review.

## 5. Let the user approve the English text

Show the full conversation in your message, with the speakers, the expressions and all answers. Add the rejected notes, with one reason for each.

Change the text until the user approves it. Silence or a comment is not an approval.

## 6. Write the game files

Move the approved text into `dialogue.ink` and `texts.ts`, as `docs/agents/quests.md` describes. Leave `de` out.

Done when each bubble of the approved text has a key, and the words are the same.

## 7. Repeat for German

Write the German text freely from the approved English text. Keep the meaning, the character and the joke, not the words. If a joke does not work in German, write a different one for the same place.

Do steps 2 to 5 for the German draft. Give the reviewer the approved English text too. Then add `de` to `texts.ts`.
