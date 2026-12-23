# Description, proof and report

## The description

`plans/<name>-description.md` is the only thing that crosses from the reading to the building. Its parts:

1. **Purpose.** Who uses the new thing, for what, in one or two sentences.
2. **Behaviour.** For each card you take: what the agent does differently, in the order the target's own flow needs, not
   the order of the source.
3. **Rules,** each with its reason in one clause.
4. **Inputs and outputs.** What it reads, what it produces, in what form.
5. **How to see it worked.** The marker of each taken card: a line in the output, a file, an order of steps.
6. **What it must not do.**

Leave out source URLs and names (they live in the sources file), quotes, the source's examples, headings, and section
order. If a part comes easily in the author's order, reorder it by use: what happens first in a real task goes first.

A description that could not be read by someone who never saw the source is too thin. One that reads like the source
with other words is laundered. Fix both by going back to the card's *why*.

## Overlap search

Run it on the built files and on the description.
- Examples, names, numbers, odd list orders: search each one.
- Five or six of the most specific sentences: search four or five of their distinctive words in a row.
- Command: `grep -rnF "<words>" <temporary folder of saved sources>`. Add `-i` for case.
- A hit on a common technical phrase is fine. A hit on an unusual sentence, or a run of about eight words, is a copy.

Rewrite from the card, not from the sentence you just wrote.

## Proof that behaviour changed

1. **Reach it.** Go the way a user goes: the word that opens the skill, the `/skill:<name>` command (both programs
   have it), a plain request that should match its description. See that the skill is loaded and followed. Then break
   it once (rename the folder, or blank the description) and see the probe fail. A probe that cannot fail shows nothing.
2. **Make an old copy** that cannot see the new work. Either
   `git worktree add <temporary folder> <revision before the change>`
   or a copy of the folder made before you started. It must not contain the new files, the description or the sources.
3. **One task for both,** one the description never used as an example. Run each arm twice if the output varies. A run
   that starts `pi` or `omp` from the shell is held for the user while a LitPi plan is running, so ask the user to run
   the two arms or to approve the command. For code, run the tests and the real command on both revisions.
4. **Look for the marker** of every taken card. It must be in every new run and in no old run. Both: the old copy saw
   the new work, or the gap was not real. Neither: it did not land; go back to reachability, then to the step wording.
5. **Show the outputs** side by side to the user when they are visual (a page, a figure, a document). A number is a
   number; the user's eye judges quality.

Save the outputs of both arms next to the plan so the report can point to them.

## Report

```
Taken     M1 Kept list before the first edit -> skills/litpi-refactor/SKILL.md step 2; marker seen in 2 of 2 runs
Left      M2 capital letters (opinion); M3 read the failing test (the model does it)
Sources   S1 article, author, date, terms: none stated -> ideas only | S3 talk, terms: none stated -> ideas only
Exposure  I read the sources and wrote the description. A fresh helper (or: the same session) built from it.
Credit    none needed (terms: ideas only) / a line in <file> for the MIT source
Look again in three months or at the next model change
```

Name any decision the user still has: a source whose terms need their call, a credit line, a commit.

## Signs that it did not land

| Sign | Cure |
| --- | --- |
| the description follows a source sentence by sentence | rewrite from the cards, in the target's order |
| the target's headings match the source's | restructure around the target's flow |
| files exist, tests pass, nothing changes in a real run | reachability probe, then break it |
| the old copy shows the new behaviour | rebuild the old copy from the base revision, elsewhere |
| a technique ported only because the post was popular | back to step 4: leave what the model already does |
| the rule is one paragraph nothing makes anyone follow | make it a step with a shown output or a check |
| a source without terms or date in the sources file | fill it in, or drop every card that rests on it |
| a card rests only on a source marked not used | drop the card |
