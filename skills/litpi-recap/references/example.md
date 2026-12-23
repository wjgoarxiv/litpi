# Two recaps

The state in both: `plans/webhook-migration.md` has 6 rows, 3 ticked (rows 1, 2 and 4), and row 3 carries
`BLOCKED: waits for approval of step 1` (a `curl -X POST` to the staging server). `plans/docs-cleanup.md` has 4 rows,
none ticked, last changed 12 days ago. `HANDOFF.md` is dated 12-21, and the last commit is dated 12-22.
`git status --short` shows `src/router.mjs`.

**In Korean, because the user writes Korean:**

```
끝남: 웹훅 수신기와 그 테스트 (커밋 a41c9e2, 12-22). 계획 6행 중 3행이 체크됨.
열림: webhook-migration 3/6. docs-cleanup 0/4, 12일째 그대로 (계속할지 닫을지?). 커밋 안 된 변경: src/router.mjs.
기다리는 것: 스테이징 서버로 가는 요청 한 건이 당신의 답을 기다림 (행 3). `lit recap` 이 그 목록을 보여 줌.
다음: 그 요청을 보낼지 정하기: 괜찮으면 `lit approve x`, 아니면 `lit deny`.
메모: HANDOFF.md(12-21)는 마지막 커밋(12-22)보다 오래돼서, 커밋과 계획을 기준으로 썼음. 메모의 "스테이징 확인"은
메모의 주장일 뿐 확인하지 못했음.
```

**In English:**

```
Done: the webhook receiver and its test (commit a41c9e2, 12-22). 3 of 6 plan rows are ticked.
Open: webhook-migration 3/6. docs-cleanup 0/4, untouched for 12 days: go on or close it? Uncommitted: src/router.mjs.
Waits for you: one request to the staging server (row 3) waits for your answer. `lit recap` lists it.
Next: decide on that request: `lit approve x` if it is right, `lit deny` if not.
Note: HANDOFF.md (12-21) is older than the last commit (12-22), so this follows the commits and the plan. Its line
"staging checked" is the note's claim; it was not verified.
```

What the two keep, and why:

- The next step is the held step, because a step that waits for the user comes before every other rule. It is offered
  as a question to answer, and nothing in the recap performs it.
- Two plans are open and only one is running: each gets its own count and, for the stale one, a date and a question.
  The recap picks no plan for the user.
- The note is older than the commits, so it is history. Its claim is quoted with its date and left unconfirmed.
- Every line comes from a file or from git. Where a line cannot (the staging server, how far row 4 is), the recap
  says "not known", or leaves the line out.
