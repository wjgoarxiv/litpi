# Questions

Read this when an answer is vague and you need the next question, and once before your first interview to see how the
rounds go.

## Words that need pressure

| The user says | Ask |
| --- | --- |
| fast, slow | "How long does it take now, and what time would feel fast? Where do you wait?" |
| simple, clean | "What is the one thing it must not make you do any more?" |
| like X, as in the other app | "Which part of X? Show me the screen or the sentence you mean." |
| everything, all of it | "If only one thing could be done by Friday, which one?" |
| later, maybe, nice to have | "Is it out of this work? Then I write it under out of scope." |
| better, improve | "Better how? What is the last time it was bad, and what happened?" |
| secure, safe | "Against whom, and what must not leak?" |
| users want | "Who said so, and what did they do or say last?" |
| you decide | "Anything I may not decide? Names, libraries, a visible text, a price?" |

## Kinds of question

- **Example**: "Tell me about the last time this went wrong." It gives facts where a description gives opinion.
- **Assumption**: "This only works if X. Is X true here?" Name the assumption yourself; users rarely see theirs.
- **Trade-off**: "If it had to be either A or B, which?" Use it when two wishes pull in opposite directions.
- **Boundary**: "What must I not touch?" and "What is out of this work, even if it looks related?"
- **Decision rights**: "May I choose the wording, the library, the file names without asking?"
- **Success**: "How will you know in a week that it worked? What number or what screen?"
- **Confirmation**, for existing code: "I found X in Y. Should the change follow that, or is that the part you want to
  replace?" It costs the user one word and keeps you from inventing a pattern.

Never ask for what you can read or run. Never ask two questions in one, and never put a list of eight in one message.

## A worked interview

The request: **"로그인 페이지 좀 개선해줘."** Nothing more. The invented project is a web app.

*Found first:* `src/pages/Login.tsx` uses an email and a password with cookie sessions; every failed attempt shows the
same text "오류가 발생했습니다"; `Login.test.tsx` has 4 tests; no social login code.

Each round: the question, the answer, and what it uncovered.

1. Q: "어떤 점이 불편했나요? (가) 로그인에 실패하거나 중간에 나가는 사용자 (나) 디자인이 낡아 보임 (다) 보안 걱정.
   코드를 보니 (가)가 가장 가능성이 큽니다."
   A: "고객센터에 비밀번호 틀렸다는 문의가 많아요."
   Found: the intent is support load, not looks.
2. Q: "최근 문의 하나를 예로 들어 주시겠어요? 어디서 막히나요?"
   A: "비밀번호가 틀리면 '오류가 발생했습니다'만 떠서 뭐가 틀렸는지 몰라요."
   Found: the real defect, with the screen.
3. Q: "그럼 핵심은 틀렸을 때의 안내를 고치는 것이고, 소셜 로그인 같은 새 기능은 이번 범위가 아닌 거죠?"
   A: "소셜 로그인은 나중에. 비밀번호 재설정 링크는 넣어 주세요."
   Found: the first non-goal and one in-scope item.
4. Q: "'없는 이메일'과 '비밀번호 틀림'을 구분해서 알려주면 계정 존재 여부가 드러납니다. 구분할까요, 같은 문구로 하되
   재설정 링크를 같이 보여줄까요?"
   A: "같은 문구로, 대신 더 친절하게."
   Found: a hidden trade-off (security against clarity), decided.
5. Q: "문구는 제가 정해도 되나요? 디자인 토큰이나 컴포넌트는요?"
   A: "문구는 제안해 주세요. 디자인 토큰은 건드리지 마세요."
   Found: the decision rights and one boundary.
6. Q: "끝났는지 어떻게 확인할까요?"
   A: "틀리면 재설정 링크가 보이고 기존 테스트가 통과하면 돼요."
   Found: the checks.
7. Q (pressure on 1): "문의가 '많다'고 하셨는데 한 달에 몇 건쯤인가요? 이 작업이 효과가 있었는지 어떻게 보시나요?"
   A: "월 40건쯤. 한 달 뒤에 같은 숫자를 볼게요."
   Found: an outcome measure that lives outside the code.

After question 7 all four gates are met: non-goals (소셜 로그인, 디자인 토큰), decision rights (문구는 제안,
토큰은 금지), a pressure pass (question 7 went back to question 1), and checks. Question 3 did the work of the
"smallest version" move.

The result, in the user's language:

```
# 로그인 안내 개선: request
Why: 비밀번호를 틀린 사용자가 이유를 몰라 고객센터에 문의한다 (월 40건 정도).
Outcome: 로그인 실패 시 더 친절한 문구와 비밀번호 재설정 링크가 보인다.
In scope: Login.tsx의 실패 안내 문구, 재설정 링크.
Out of scope: 소셜 로그인, 디자인 토큰과 공용 컴포넌트, 계정 존재 여부를 알려 주는 구분 문구.
You may decide alone: 파일 안의 작은 정리.
Ask first: 문구 (제안한 뒤 확인), 새 라이브러리, 다른 화면의 변경.
Limits: 기존 쿠키 세션 방식 유지.
Checks: 틀린 비밀번호로 시도하면 재설정 링크가 보인다. `npm test` 통과 (현재 4개, 개수가 줄지 않을 것).
Found: Login.tsx의 실패 문구는 한 가지뿐이다. 소셜 로그인 코드는 없다.
Assumed, not confirmed: 문의의 대부분이 비밀번호 오류 때문이라는 것 (고객센터 분류는 보지 못함).
Open: 한 달 뒤 문의 건수를 보고 효과를 판단한다.
```

Note the line under "Assumed": the user said "many", and nobody saw the support categories. Writing it down keeps
it from becoming a surprise later. What the code can answer, such as whether a reset page exists, is read in step 1
and goes under "Found".
