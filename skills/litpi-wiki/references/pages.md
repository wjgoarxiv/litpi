# Page shapes

Read this when you write a page or a source note. Every page that is meant to last carries the block at its foot; a
small scratch page does not need it.

```
Status: active | stale | disputed
Built from: <source notes, files, a person and a date>
Checked: <date>, <how: read the code at a41c9e2, ran it, was told by Min on 2026-12-10>
Confidence: high | medium | low
See also: [Sessions](sessions.md)
```

`stale` means a source changed after `Checked`. `disputed` means two sources disagree and the page says which. Do not
tag a page `high` because it reads well; `high` means it was checked against the thing itself.

Name pages as people will look for them: `how-login-works.md`, `why-cookie-sessions.md`, not `notes.md` or `misc.md`.

## How a thing works

```
# How login works
A user logs in with an email and a password, and the server keeps a cookie session for seven days.

Flow: the form posts to `/login`; `auth/session.ts` (`createSession`) stores the session and sets the cookie. The cookie
is checked by `middleware/auth.ts` on every request below `/app`.
Limits: no refresh; after seven days the user logs in again. Passwords are checked with the library's `verify`, never
compared by hand.
Trap: tests that call `/app` need `loginAs()` from `test/helpers.ts`, or they get a redirect and pass for the wrong
reason.

Status: active
Built from: auth/session.ts, middleware/auth.ts at a41c9e2
Checked: 2026-12-20, read the code and ran `npm test -- auth`
Confidence: high
See also: [Why cookie sessions](why-cookie-sessions.md)
```

## A decision

```
# Why cookie sessions
We use cookie sessions and not tokens: the app is one web client on one domain, and a session can be revoked at once.

Considered: signed tokens (no database read, but no revoking before they expire), a hosted login service (a new
vendor, and a cost per user).
Revisit when: a mobile app or a second domain needs the login.
Decided: 2026-06-02, by the team lead, in the thread "auth again" (see the source note `sources/auth-thread.md`).
```

Write what was considered and when to revisit. A decision without its alternatives will be reopened by the next
newcomer.

## A trap or a failure

```
# The import hangs on Windows paths
Symptom: `lit import` never ends when the file path has a backslash. Cause: the glob library treats `\` as an escape.
Fix: normalise to `/` before the call (`import/paths.ts`, `toPosix`). How to notice: it hangs, with no error, and only
on Windows. Tried and failed: a longer timeout, which only hid it.
```

## A source note

```
# Source: onboarding-survey-2026-q3.pdf
What: a survey of 212 new users, made by the research team, dated 2026-09-30. Kept at `docs/research/onboarding-q3.pdf`.
Takeaways
- 41 percent say the first screen is unclear (page 6, table 2).
- The three main reasons for leaving are price, setup time and missing import (page 9, figure 4).
Partial or uncertain: the sample is from one market (page 3); the question wording is not printed.
Pages changed: why-onboarding-changed.md (added), pricing-notes.md (one line).
```

## A scientific paper

A paper needs more than a summary. Keep these fields in its source note:

```
Identity: title, authors, venue and year, DOI or arXiv number, which version was read (preprint or published)
Problem and key idea: two or three sentences
Method: the design, the data set, the apparatus, or the proof strategy
Results: the main numbers, each with its table or figure number
Limits: what the authors state, and what you infer, marked "inferred"
Claims:
  | claim | where in the paper | confidence |
  | The method cuts error by 12 percent | table 3 | high: the table, one data set |
Links: related pages, papers it cites that the wiki has, papers in the wiki that cite it
Extraction: how you read it (PDF text, the TeX source), and what is missing: figures, equations, supplements
```

The extraction line matters: if a table came out of the PDF jumbled, every number from it carries that doubt.

## The index and the log

```
index.md:  - [How login works](how-login-works.md): the flow, the cookie, the trap in tests
log.md:    2026-12-20  how-login-works: added, from reading auth/session.ts at a41c9e2
           2026-12-22  sources/onboarding-survey: added; pricing-notes updated (one line)
```
