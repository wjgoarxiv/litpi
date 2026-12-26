---
name: litpi-now
description: Say where this session stands and what the user has to do now. `lit now`, `lit adhd` or "what do I do now?".
disable-model-invocation: true
---

# `lit now`: the state of this session

The user looked away for a while. After ten seconds with your answer they know how far this session is and whether it
waits for them.

Only look. Do not start, write, approve, push, pause or end anything because of the question, and do not take it as the
answer to a step or a question that is still open. It is no stop sign either: work that was running goes on after the
answer, in the same turn. A plan that LitPi calls paused stays paused.

What you may use: this conversation, the lines LitPi put beside the question, the rows of the running plan, and helpers
or commands of yours that still run. Look again at what is cheap to look at, with at most two quick commands that change
nothing. Other sessions and other plans do not belong here; `lit now detail` shows those. If this session has done
nothing yet, or the user comes back after days and asks about the whole project, follow `references/detail.md` instead.

## Five parts, at most about 25 lines, in the user's language

1. One sentence in bold: how it stands.
2. A block of plain text with one line per stage: its name, a bar of ten cells, and done, now, waits for you or not
   started; `<<<` marks the current one. A bar needs something counted, such as ticked rows or passed checks. Without a
   count there is no bar, only the word.
3. What happens now, in one to three short sentences. If something went wrong, that comes first, in plain words.
4. **What you do now**: the words to type, or the one thing to decide, or "nothing, you can wait". Two choices at most,
   and say which you would take. This part is never missing.
5. How long it still takes, only when that was measured or a tool says so. Otherwise say what it waits for.

When the user asked for one thing ("내가 뭐하면 돼?", "ETA?"), begin with that part. With one stage, part 2 can go.

Use everyday words. File paths, commit ids, test counts and internal names stay out unless the user has to type them.
Something is done when you saw that it is; say what nobody has checked yet.

## In Korean

**날짜 오류는 고쳤고, 지금 전체 검사를 돌리고 있어요.**

```
원인 찾기   ██████████  끝
고치기      ██████████  끝
검사        ███████░░░  지금 (10개 중 7개 통과)  <<<
올리기                  기다리는 중 (답이 필요해요)
```

검사 하나가 시간대 때문에 실패해서 같이 고쳤어요. 나머지 세 개가 돌고 있습니다.

**지금 할 일:** 없어요, 기다리면 됩니다. 검사가 끝나면 올릴지 여쭤볼게요.

남은 시간은 재 보지 않았어요. 검사 세 개가 끝나기를 기다리고 있습니다.

## In English

**The export works, but the last step needs a word from you.**

```
Write the export   ██████████  done
Test it            ██████████  done
Push it                        waits for you  <<<
```

Nothing is running. The push was held back, because pushes always wait for you.

**What you do now:** type `lit approve x` to push, or `lit deny` to leave it out. I would push; all checks passed.

It waits only for your answer.
