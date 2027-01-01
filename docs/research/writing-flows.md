# LLM writing flows for short comic dialogue

**Main result:** I found no study of short comic game dialogue with a fixed cast. The nearest evidence supports two flows: "ideas first, then select" and "one precise critique". LLMs are weak judges of humor, so a human must make the final choice.

Labels: **H** = human raters. **L** = LLM judges only (weak). I read the relevant sections of each paper, unless marked "abstract only".

## 1. Critic loops

- **H/L:** Self-Refine raised the GPT-4 dialogue preference score from 25.4 to 74.6. Specific feedback helped most, and early rounds gave most gains. The dialogue test was not about humor. [Self-Refine](https://arxiv.org/abs/2303.17651)
- **H:** Writers preferred LLM-edited paragraphs (mean rank 1.99) to unedited LLM text (2.51). [Chakrabarty et al.](https://arxiv.org/abs/2409.14509)
- **H:** In all-AI chains, two review-revise rounds did not change creativity ratings significantly. AI revisers mostly paraphrased. They also reduced the diversity that a human plan or draft added. [Li et al.](https://arxiv.org/abs/2610.37916)
- Self-refinement improves fluency, but increases self-bias. The tasks were not creative. [Xu et al.](https://arxiv.org/abs/2402.11436)

**Conclusion:** One precise round can help. Evidence for more rounds is weak. Flattening is plausible, but I found no measurement for jokes.

## 2. Generate many, then select

- **H:** HumorSkills finds comic angles, writes 30 captions, and selects 5. Raters found them funnier than GPT-4o captions (+0.21 of 5 points). It used fine-tuned models and had no ablation. [Kim & Chilton](https://arxiv.org/abs/2502.07981)
- **H:** For jokes, "give 5 with probabilities" won 55% against one direct joke. A plain list of 5 won only 38%. The table has no confidence intervals. [Verbalized Sampling](https://arxiv.org/abs/2510.01171)
- **Against:** In Self-Refine, humans preferred one refined output to all 4 unrefined samples.

**LLMs as humor judges:**

- Five models matched the human choice in 13-18% of rounds (chance: 10%). All showed position bias. [Cards Against LLMs](https://arxiv.org/abs/2604.08757)
- Correlation with human funniness ratings was 0.17-0.27. LLMs overrated irrelevant answers and LLM answers. [Oogiri study](https://arxiv.org/abs/2511.09133)
- **More positive:** LLMs separated top captions from weak ones in up to 67% of pairs. Crowd workers reached about 61%. For groups of ten, one expert reached 94%. [Zhang et al.](https://arxiv.org/abs/2406.10522)
- Judges can prefer the first position, longer text and their own text. [MT-Bench](https://arxiv.org/abs/2306.05685), [Panickssery et al.](https://arxiv.org/abs/2404.13076)

**Conclusion:** An LLM can possibly remove weak candidates. Do not trust it to find the funniest one.

## 3. Several agents and sameness

- **H:** Simulated critics and audience won 75.6% of 250 monologue pairs, but aggressive humor increased. Texts had about 1,200 words. [Comedy Club](https://arxiv.org/abs/2602.14770)
- **H:** Specialized writing agents beat single-model baselines for long stories. [Agents' Room](https://arxiv.org/abs/2410.02603)
- **L:** Blind peer review beat debate and discussion. Three rounds and three agents were best. [LLM Review](https://arxiv.org/abs/2601.08003)
- **L, abstract only:** One LLM that played all roles got about 70% of the multi-agent originality gain. [Haase & Pokutta](https://icml.cc/virtual/2026/68583)
- Different models give similar answers to open questions. [Artificial Hivemind](https://arxiv.org/abs/2510.22954)

I found no study that isolates a humor / character / world reviewer split.

## 4. LLM humor

- **H:** Most of 20 comedians found LLM output bland. Many used it for structure and wrote the humor themselves. The models date from 2023. [Mirowski et al.](https://arxiv.org/abs/2405.20956)
- **H:** An expert preferred Claude 3 Opus captions to top human captions in 1.6% of cases. [Zhang et al.](https://arxiv.org/abs/2406.10522)
- **H:** Associations before the joke raised funniness from 2.56 to 2.72 of 5 (borderline significance). Known jokes fell from 27% to 18%. [Humor Mechanics](https://arxiv.org/abs/2405.07280)

## 5. Studios and the human role

- Ubisoft Ghostwriter drafts barks. The writer defines the character and situation, then selects and edits. Ubisoft gives no quality data. [Ubisoft](https://news.ubisoft.com/en-us/article/7Cm07zbBGy4Xml6WgYi25d/the-convergence-of-ai-and-creativity-introducing-ghostwriter)
- **H:** Dramatron lets writers edit each stage. 15 professionals saw missing logic and subtext. [Dramatron](https://arxiv.org/abs/2209.14958)
- **H:** Players preferred the original Disco Elysium lines to GPT-4 lines (64% to 23%). [Akoury et al.](https://aclanthology.org/2023.findings-emnlp.151/)
- **H:** A human who plans adds more diversity than a human who only reviews. [Li et al.](https://arxiv.org/abs/2610.37916)

## What this means for the test

Give all flows the same model, world file and human-written scene goal. Check bubble count and length with a script.

**Flow A: ideas first, then select**

1. A brainstormer writes 12 comic premises, with probabilities.
2. A selector with a fresh context keeps 3 different premises.
3. A writer writes one dialogue for each premise.
4. The selector compares the dialogues in two orders and picks one.

- **Rounds:** one pass, no revision.
- **Stop rule:** stop after the pick. If the orders disagree, pick at random.
- **Extra check:** later, show the human all 3 dialogues. This measures the selector.

**Flow B: writer and one critic**

1. A writer writes one draft.
2. A critic with a fresh context gives a maximum of 3 notes on humor, character or world. Each note names a line, but gives no new text.
3. The writer changes only those lines, and can reject a note.

- **Rounds:** one.
- **Stop rule:** stop after one revision, or immediately if there are no notes.
- **Extra check:** compare the draft blind with the revision to see flattening.

**Do not test now:** writers' room, debate and split reviewers. Their evidence does not fit short dialogue.

**Blind test:** Hide flow names and randomize the order. With 12 scenes, a flow must win 10 for p < 0.05 (two-sided sign test).

The counts and stop rules are my judgment, not results from a paper.
