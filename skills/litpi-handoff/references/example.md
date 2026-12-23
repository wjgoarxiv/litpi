# A finished note

The situation: the user is moving a service from polling to webhooks, got to the middle of it, and ends the session.
The user writes Korean, so the note is in Korean; the four headings stay as they are, because LitPi looks for
`## Next`. Plan `plans/webhook-migration.md` has 6 rows: rows 1 and 2 are ticked, row 3 (an unsigned request to the
staging server, expecting 401) carries `BLOCKED:` because the call was parked, row 4 is half done, row 6 is a push.

```
# Handoff

## Goal
폴링으로 받던 결제 상태를 웹훅으로 바꾼다. 사용자가 정한 것: 폴링은 이번 릴리스에서 지우지 않는다 (롤백용). 서명 검증은
라이브러리 없이 `src/hmac.mjs`의 기존 함수를 쓴다 (의존성을 늘리지 않기로 함).

## Now
- 계획: plans/webhook-migration.md, 6행 중 2행 완료 (행 1, 2). 행 3은 `BLOCKED:`, 행 4가 열려 있다.
- 완료: `src/webhook.mjs`와 `test/webhook.test.mjs` (커밋 a41c9e2). `node --test test/webhook.test.mjs` 통과를 이 세션에서 봤다.
- 커밋 안 된 변경: `src/router.mjs` (행 4의 절반: 라우트는 연결, 재시도 큐는 아직).
- [UNVERIFIED] 스테이징 서버가 웹훅을 실제로 받는지. 행 3의 호출이 보류되어 한 번도 확인하지 못했다.

## Next
1. `git status --short` 가 `src/router.mjs` 하나만 보여 주는지 본다. 다르면 이 노트보다 git이 맞다.
2. 행 4를 끝낸다: `src/queue.mjs`에 재시도 큐를 만든다. 재시도 간격은 1, 5, 30분. 확인: `node --test test/queue.test.mjs`
   가 실패했다가 통과해야 한다 (테스트는 아직 없다. 먼저 쓴다).
3. 행 5 (전체 확인): `npm test` 가 0으로 끝나야 한다.
4. 행 6의 `git push` 는 사용자가 승인해야 나간다. 행 3의 보류 단계도 사용자의 답을 기다린다.

## Watch out
- 막다른 길: 서명 검증에 `svix` 패키지를 써 봤다. Node 18에서 ESM 가져오기가 실패했고 (`ERR_REQUIRE_ESM`), 의존성을 늘리지
  않기로 해서 접었다. 다시 시도하지 말 것.
- 행 3의 `curl -i -X POST https://staging.example.com/hooks/payment` 가 단계 1로 보류됐다. 사용자가 `lit approve x` 로
  답했는지는 모른다 [UNKNOWN]. 계획의 행 3에 `BLOCKED:` 줄이 아직 있으면 답이 없는 것이다. 같은 요청을 다른 방법으로
  보내지 말 것.
- 재시도 큐는 메모리에만 둔다. 프로세스가 죽으면 대기 중인 재시도가 사라진다. 사용자도 알고 있으며 이번 범위 밖이다.
```

Why it is written like this:

- **Goal** keeps the decisions with their reasons. Without "do not delete polling" and "no new dependency", the next
  session would tidy up, or install the package that already failed.
- **Now** names a thing to look at for each claim, and marks the one claim nobody has seen, so the next session knows
  what to check first.
- **Next** begins with the command that tests the note itself. The first step needs no question. The steps that wait
  for the user come last and say who acts.
- **Watch out** holds the dead end with the error text. A plan row cannot hold it, and a reader who did not see it
  would try the same thing. It also says that the held request is not to be sent another way.
- It leaves out the plan's ticked rows, a token, a private address and the story of the session.
