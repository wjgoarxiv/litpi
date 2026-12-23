# A finished premortem

The plan, `plans/timeout-rename.md`, has 5 rows and no tick. Its goal: rename the `timeout` setting to `timeoutMs`,
keep the old name for one release, update the docs. Its rows, as the reader found them:

1. Pin today's behaviour in `test/config.test.mjs`. 2. Read `timeoutMs`, fall back to `timeout`. 3. Update README and
`examples/config.json`; check: "docs are updated". 4. Set the version to 1.2.0 in `package.json` and `npm publish`.
5. Run `npm test`. There is no `Run charter:` line, and no row commits.

The reply, in Korean because the user writes Korean:

```
lit crucible, premortem, plans/timeout-rename.md

실패할 가능성이 큰 이유
1. 행 4는 끝낼 수 없다. package.json의 version 수정은 LitPi가 거부하고, `npm publish`는 사용자의 답을 기다리는
   보류 단계가 된다 (행 4). 확인: 거부된 행은 BLOCKED로 남고, 계획은 사용자가 그 행을 정리할 때까지 끝나지 않는다.
   행 4를 계획에서 빼고 마무리 메시지에 "버전과 릴리스는 사용자 몫"이라고 쓴다.
2. 행 3의 확인 "docs are updated"는 실패할 수 없다 (행 3). 확인: `grep -rnw "timeout" README.md examples` 가
   "Deprecated" 문단 밖에서 아무 줄도 보여 주지 않아야 통과로 한다 (`-w`가 `timeoutMs`를 걸러 낸다).
3. 행 2에는 `timeout`과 `timeoutMs`가 둘 다 있을 때 어느 쪽이 이기는지가 없다 (행 2). 확인: 두 키를 다 가진 설정
   파일로 `node bin/cli.mjs --print-config`를 돌려 본 결과가 계획에 적혀 있지 않다. 행 2의 `Check:`가 이 경우를
   포함해야 한다.

사용자의 답을 기다릴 곳
- 행 4: 버전 변경과 릴리스 (거부와 보류가 겹침)
- 커밋: `Run charter:` 줄이 없어서, 커밋 행을 넣으면 사용자 답을 기다린다

이럴 때 멈춘다
- 행 2의 테스트를 쓰다가 두 키가 충돌할 때의 규칙을 정할 수 없으면: 계획에 규칙이 없다는 신호이니 사용자에게 묻는다.

좋은 점, 그대로 둘 것: 행 1이 현재 동작을 먼저 고정하고, 마지막 행이 전체 확인이다.
판정: go with these changes. 행 4를 빼고, 행 3의 확인을 grep으로 바꾸고, 행 2에 "둘 다 있을 때" 경우를 넣으면 간다.
```

What this shows:

- Each cause starts from a row or a missing line, so no story floats free. The first one comes from LitPi's own rules
  (a version edit is refused, a publish is held), which a reader of the plan alone would not know.
- Each cause carries a way to settle it, and a change to the plan that would remove it.
- The plan's good part is named, so the repair leaves it alone.
- Three causes, not five: the reader stopped when no more could name a source.
- `--print-config` in the example is the example project's own command, not a LitPi one.
