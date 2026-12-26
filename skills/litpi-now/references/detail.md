# `lit now detail`: every open plan and the note

The user wants the whole project, not only this session. LitPi's lines beside the question name the open plans with
their counts, the steps that wait and the note; without such lines, find these yourself. Only read. Change nothing, and
run no tests: that costs time and can write files. If the user wants a fresh test result, make that the next step.

## Read, in this order

1. **The plans.** Every file in `plans/` that has a row `- [ ]` at the left edge, outside a code block. A row with an
   indented `BLOCKED:` line waits for the user; one with `IMPOSSIBLE:` is given up and counts as closed. Note the date
   each plan last changed (`git log -1 --format=%cd --date=short -- plans/<name>.md`; a plan git does not track has
   only the file's own date).
2. **Git.** `git status --short`, `git log -10 --format="%h %ad %s" --date=short`, and `git worktree list`: the work may
   sit in another worktree, so look there too.
3. **`HANDOFF.md`**, its `## Next` part first. When the note is older than a commit, the commits and the plan are right
   and the note is history.

## What is done

Done means someone can look at it: a ticked row, a commit in the log, a file you found. A note that says "tests pass"
is a claim from its date: say "the note of 12-21 says". A row ticked by an earlier session is done by the plan's
account; say so when the date matters. Do not reckon how far a thing is ("about half") when there is no count.

## The one next step

Take the first that applies, and offer only that one:

1. A step that waits for approval: the user answers with `lit approve`, `lit approve x` or `lit deny`. Another
   `BLOCKED:` row holds a question for the user: that question is the next step.
2. One open plan: `lit start work plans/<name>.md`, or `lit resume` when its run is paused or open in another session.
   With several open plans, name each with its count and its date, the newest first, and ask which.
3. Changes that are not committed: look at them (`git diff --stat`) and decide.
4. The first step under `## Next` of the note that the newer work has not already done.
5. Nothing: say "nothing is open".

You never offer to push, release or delete yourself. Such a step is listed under "Waits for you" as a question, and
the user's answer is the next step.

## Answer

Short lines in the user's language:

- **Done**: the last two or three finished things.
- **Open**: each plan with its count of finished rows, and changes that are not committed. A plan untouched for
  seven days or more gets "not touched since <date>: go on or close it?".
- **Waits for you**: every question and every step that needs the user's yes.
- **Next**: one step, with the exact words to type or the file to open.

Write "not known" where the files do not say, and name what you could not read (no plan folder, no git). For example:

```
끝남: 웹훅 수신기와 그 테스트 (커밋 a41c9e2, 12-22). 계획 6행 중 3행이 체크됨.
열림: webhook-migration 3/6. docs-cleanup 0/4, 12일째 그대로 (계속할지 닫을지?). 커밋 안 된 변경: src/router.mjs.
기다리는 것: 스테이징 서버로 가는 요청 한 건 (행 3).
다음: 그 요청을 보낼지 정하기: 괜찮으면 `lit approve x`, 아니면 `lit deny`.
메모: HANDOFF.md(12-21)는 마지막 커밋(12-22)보다 오래됐음. "스테이징 확인"은 메모의 주장일 뿐 확인하지 못했음.
```

Do not start the next step. Wait for the user; only work that was running before the question goes on.
