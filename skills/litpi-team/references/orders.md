# Orders, a real split, and when a team is wrong

## A goal and its split

The goal, in the user's words: "로그인 화면에 소셜 로그인 두 개를 붙이고, 문서도 고쳐 줘." The project has
`src/auth/`, `src/ui/login/`, `docs/login.md`, one `package.json`, one lock file and a test folder per area.

- **Part A, the two providers on the server.** May change `src/auth/providers/`, tests included. Result: two modules
  that follow the existing provider shape. Check: `node --test src/auth` passes.
- **Part B, the two buttons.** May change `src/ui/login/` and its tests. Result: buttons that call `/auth/<name>`.
  Check: `node --test src/ui` passes, and a screenshot at 390 px is saved.
- **Part C, the docs.** May change `docs/login.md`. Result: both providers described, with the setup steps. Check:
  every command in the file runs in a clean folder.
- **The join (you).** Owns `package.json`, the lock file and `src/auth/index.mjs`. Result: the export of the two
  providers, added in one pass (no new dependency, so the first two stay as they are). Check: the whole `npm test`,
  then one real login.

Why this split holds. A, B and C have disjoint folders, and each has a check that needs none of the others. The
package list, the lock file and the index that re-exports are the kind of file that every part may want, so the join
owns them and A only reports what it needs there. B needs the route names of A: they are fixed in FACTS from the
start (`/auth/google` and `/auth/github`), so B does not wait for A. If B had to read A's code to learn the names, B
would be a later step.

## An order for a part that writes

```
TASK: Add Google and GitHub sign-in on the server, so that the login page can offer both.
FACTS: Providers live in src/auth/providers/ and each exports { name, authorizeUrl(), exchange(code) }; see
  src/auth/providers/password.mjs for the shape. Routes are /auth/google and /auth/github. Tests: node --test
  src/auth. Tried and failed: the "passport" package; it is not installed and the user wants no new dependency.
MAY CHANGE: src/auth/providers/google.mjs, src/auth/providers/github.mjs, src/auth/providers/oauth.test.mjs,
  /tmp/team-login/a/ and nothing else. Leave package.json, the lock file and src/auth/index.mjs alone.
RESULT: the two modules and their tests.
CHECK: `node --test src/auth` exits 0, and the new tests fail while `exchange` throws in one module (a temporary
  edit; put it back).
STOP WHEN: both providers pass the shared provider test and `git status --short` shows nothing outside MAY CHANGE.
NOT ALLOWED: commit, push, publish, install, print keys or the environment.
ANSWER WITH: files written, the CHECK output, FILES TOUCHED, and what must be added to src/auth/index.mjs.
```

## An order for a part that only reads

```
TASK: Review the diff of the sign-in change for security faults. You did not write it.
FACTS: The change is `git diff main...HEAD`; if it is long, it is saved in /tmp/team-login/diff.txt. The user wanted
  two providers and no new dependency.
MAY CHANGE: nothing. Write your answer only in your reply. Use commands that read.
RESULT: findings, worst first, each as `file:line | what goes wrong with which input | the smallest fix`.
CHECK: each finding names the lines it passes through, or a command that shows it.
STOP WHEN: you have read every changed file in full.
NOT ALLOWED: edit, commit, push, install, print keys or the environment.
ANSWER WITH: the findings, or "none found" and the files you read.
```

## Checking what comes back

- Open the result, not the reply. A reply that says "all tests pass" is a claim; run the CHECK.
- A part that wrote outside MAY CHANGE, left a process running, or ran something it was not allowed to: tell it once,
  with the exact file or command, and expect a corrected answer. Clean up with it, in the open.
- A review part that returns "looks fine" with no files named read nothing. Ask for the files it read.
- Findings from two read-only parts that disagree are both kept: you decide, with the code in front of you.

## When a team is the wrong tool

- **One change in one file, or two steps where the second needs the first's result.** Do it yourself, in order.
- **A vague goal.** Clear it up first (`../../litpi-interview/SKILL.md`, then `../../litpi-plan/SKILL.md`). Parts cut
  from a vague goal each build the wrong thing.
- **Many small edits to the same files.** One worker. Splitting adds a merge and saves nothing.
- **A long run of rows already in a plan.** `lit start work`, with helpers only for rows that never touch the same
  files.
- **A question with several answers to compare.** `../../litpi-autoconference/SKILL.md`.
