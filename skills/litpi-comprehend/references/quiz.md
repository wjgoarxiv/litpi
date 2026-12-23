# The quiz

Read this before the first question. The quiz exists to find the place where the user's model stops matching the code,
while you are still there to fix it. It is a throttle and not a grade: no score, no pass mark.

## Question kinds

| Kind | Sounds like | Good for |
| --- | --- | --- |
| predict | "What happens when this input arrives?" | any change; the base of the quiz |
| break | "What goes wrong if this step is removed, or the process stops here?" | fixes, locks, retries |
| locate | "Where would you change it to do Y?" | features; the test that they could work without you |
| choose | "Why not the simpler way, Z?" | design changes |
| extend | "What else must change if we add X?" | anything with several parts |
| same | "What stayed exactly the same, and how do we know?" | refactors, moves, speed-ups |

Start with predict, end with locate or extend. Put the question in terms of a new input, not the example from the
explanation; a question answered by what you just said tests memory.

Do not ask for names, line numbers, or a number that the text only stated. Do not ask a question you could not answer
from the explanation and the code.

## One at a time, in the chat

Ask in open form, and wait. If you have an `ask` tool and want to give options: put the correct one in a different place
each time, keep all options about equally long (readers learn that the long one is right), and make each wrong option a
believable misreading of the code, not a joke. Every option, the right one included, gets a line of feedback that says
why.

## The feedback

Three parts, short:
1. what is right in the answer;
2. what is missing or wrong;
3. the place in the code that shows it (`file:symbol`), or a run of the small copy.

A wrong answer is explained in another way than before: a picture instead of words, a smaller step, the toy example with
the values written out. If the user misread because your explanation was unclear, say so; the fault was in the
explanation.

Adjust as you go. Two right answers in a row: skip the easy kinds and go to locate or extend. Two wrong answers in a
row: stop the quiz, go back to the theme, and explain a smaller piece. "I do not know" is welcome: answer it, then ask a
variation with new values.

## A worked quiz

The change (invented): a ledger file is now saved by writing a temporary file in the same folder and renaming it over
the old one (see the timeline in `teaching.md`). Four questions, in Korean for a Korean user, with the expected answers
and the feedback.

**1. predict.** "12줄짜리 `ledger.jsonl`에 13번째 줄을 저장하는 도중에 프로그램이 죽으면 파일은 어떤 상태가 되나요?"
Expected: the old 12 lines, intact; a stray `.tmp` may remain. Feedback if they say "깨진 줄이 남는다": "예전 방식(바로 이어
쓰기)이면 맞아요. 지금은 임시 파일에만 쓰고 이름을 바꾸는 순간에만 원본이 바뀌어요. `save.ts`의 `writeAtomic`을 보세요."

**2. break.** "임시 파일을 다른 폴더(다른 디스크)에 만들면 무슨 일이 생길까요?" Expected: a rename between filesystems fails (the error is usually
EXDEV), and a tool that falls back to copy and delete is no longer atomic. The temporary file must sit next to the
target. Feedback if they say "상관없다": "이름 바꾸기는 같은 파일시스템 안에서만 한 번에 일어납니다. 그래서 `tmpPathFor()`가 같은 폴더를 쓰는 거예요."

**3. choose.** "그냥 이어 쓰기(append)가 더 단순한데, 왜 바꿨을까요?"
Expected: with append, a crash can leave a half-written last line, and the next read fails to parse it. If the reason is
written nowhere in the code, say: "코드에 이유는 안 적혀 있어요. 커밋 메시지와 테스트 이름으로 보아 이 이유인 것 같아요."

**4. locate.** "나중에 저장 전에 파일을 잠가야 한다면 어디를 고칠까요?" Expected: inside `writeAtomic`, before the temporary file is made.
Feedback: confirm the place, and ask what must happen to the lock if the process dies; that opens the next question.

Suppose the user misses both question 1 and question 2. That is two wrong answers in a row on one idea, so the quiz
stops there and goes back to the timeline: "표를 다시 볼까요? 이름 바꾸기가 한 번에 일어난다는 점이 핵심이에요." After the re-explanation, ask
question 1 again with new values.
