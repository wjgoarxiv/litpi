# Texts with a fixed form

Each form has a reader who wants one thing first. Fit the text to that, in the language it is written in. Facts come
from the text or the diff, never from you.

## README

Start with what it is and how to run it. Praise for the project in its own README goes. A badge row, an install block
and a license line stay as they are.

> Before: `Welcome to FooCache, a blazing-fast, developer-friendly caching solution that empowers teams to scale.`
> After: `FooCache is an in-memory cache for Node. It stores values for a set time and drops them afterwards.`

The second line is possible only if the text says it. If the text has only the praise, ask what the project does.

## Commit message

Subject line: what changed, about 50 letters, no full stop. Body: why, and what a reviewer might miss. Read the diff.
The message must follow from it.

> Before: `Updated the parser code to improve the handling of various edge cases`
> After: `Fix parser crash on empty input`

Follow the language and style of the repository's own log (`git log --oneline -20`): `fix:` prefixes, Korean, or plain.
Korean: `수정: 로그인 후 빈 화면이 나오던 문제`, and drop `로그인 기능의 개선을 진행하였습니다`.

## Pull request

What changed for a user, why, how it was checked, what to look at first. The diff already lists the files, so skip the
tour. Name what was left untested.

## Changelog and release notes

One line per change a user can notice: what they can do now, or what stopped breaking. `Various improvements and bug
fixes` says nothing, so name the changes or drop the line. Keep the project's own order (added, changed, fixed).

> `검색이 빨라지고 첨부파일을 미리 볼 수 있습니다.` replaces `사용자 경험이 전반적으로 향상되었습니다.`

## Slide text

Fragments are right here. The title carries the point (`Churn fell after the redesign`, and drop `Results`). Cut the
second bullet when it repeats the first. Korean slides use `~함` or a noun ending as a matter of course, so keep them
and leave sentences for the speaker notes. A slide with a number carries its unit and base.

## Mail and chat messages

Lead with the ask or the decision and the date it is needed. The greeting and sign-off in the house form stay, once.
Korean business mail expects the polite opening and `감사합니다`; cut a pile of them and keep the form. A firm message
stays firm and a careful one stays careful.

## Code comments and docstrings

Cut a comment that repeats the next line. Keep why, units, invariants, links to a bug, and surprises.

```js
// Before: Increment the retry counter.
retries += 1;
// After: The server counts the first call as retry 0, so this is retry n + 1 on the wire.
retries += 1;
```

This is prose only. A check, a guard or an error path stays even when its removal would make the code shorter; that is
a code change and needs its own reason.

## Abstracts and papers

Claims keep their strength. Keep `suggest`, `in this sample` and `associated with` as written, and leave `show`, `in
general` and `causes` to authors who measured that. Skip novelty words (`novel`, `first`) unless the author wrote them.
Citation markers stay on the same claims.

## New prose built from source documents

When the user asks for a report, brief or slide text written from documents, the documents are the meaning.

1. Read every source first. List each fact you will use: counts, amounts, dates, who may access what, how it was
   measured, and the limits each source states.
2. Write each figure with the source's own noun and base. Visits stay visits. A part of a whole stays `118 of 312`.
3. Put a limit in its own sentence next to the figure it limits, in the source's terms.
4. When there are several outputs of different length (a page, a slide, a mail), every one keeps the decision-relevant
   facts. Move detail to the longer one and keep the limits in all of them.
5. After drafting, tick each listed fact in each output. Restore what was lost or reworded out of its meaning.
6. A claim that no source supports is left out, or put to the user as a question.
