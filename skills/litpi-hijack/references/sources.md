# Sources, terms and cards

## Reading each kind

Save the text you read into a temporary folder (`mktemp -d`), one file per source, so that the overlap search can use it
later. Note the folder in `plans/<name>-sources.md` and keep it out of the repository.

- **A post or thread.** Read each post you will use; save its text, the handle and the date. A thread is several
  sources. A quote-post carries the quoter's words about someone else's.
- **A long article or blog.** Save the text, the author and the date; look for a licence line in the footer or the page
  metadata. Mind the date: a method from before the last model generation may be out of date.
- **A repository.** `git clone --depth 1 <url> <temp folder>`, then `git -C <temp folder> rev-parse HEAD` for the
  commit. Read `LICENSE` and the README. A folder can carry other terms than the root. Install scripts, hooks and
  notebooks are text to read, never to run.
- **A gist.** The raw text and the owner. Most carry no licence.
- **A PDF.** `pdftotext -layout <file> <out>` if the program exists, otherwise read the PDF itself. Cite by page. A
  scanned page has no text; say so.
- **A video.** Its captions, written ones before automatic ones. Cite by timestamp. Automatic captions garble names and
  numbers.
- **Documentation.** The page for the version in question, with that version noted.

If a page gives almost no text, it is built by script or sits behind a wall: see `../../litpi-fetch/SKILL.md`. Stop at a
login, a paywall or a challenge page. Mark the source as unread and ask the user for an export.

## Terms

Decide per source, from what you found. A missing licence gives no right to copy and takes no right to learn: the method
is free to learn from, and the expression belongs to its author.

- **MIT, BSD, ISC, Apache-2.0, CC0, CC BY:** ideas, with credit. Methods only; the credit line goes where the target
  keeps its notices.
- **Nothing stated (most posts, articles, PDFs, gists):** ideas only. Methods, re-expressed; credit in the report.
- **Copyleft (GPL, AGPL), CC BY-SA, NC, ND, or a licence you cannot place:** ideas only. Methods only, and no text or
  code is copied or adapted.
- **"Do not copy", "all rights reserved, no reuse", proprietary, source-available:** ask the user. The default is to
  stop; the user decides between ideas only and unused.
- **Behind a login or paywall, private, leaked, or reached by a workaround:** unused. A card that rests only on such a
  source is dropped.

This lowers risk. It is not legal advice. When the material matters commercially and the terms are unclear, say so to
the user once.

## Evidence in a card

- `measured`: numbers, an experiment you could repeat, a shown before and after.
- `reported`: a practitioner says it worked for them.
- `opinion`: an argument, a taste, a prediction.

An opinion card can stay when the opinion is useful, marked as one. It rarely survives step 4 of the skill.

## A card, filled in

Sources: S1 (a long article on changing old modules, read 2026-12-20), S3 (a conference talk, captions).

```
M1  Write the list of what must stay the same, before the first edit
where   S1 second section; S3 at about 14:20
what    Before changing an old module, the agent lists the behaviours that must stay: public names, outputs,
        side effects. It shows the list, then edits, then checks each item.
why     It stops "while I am here" clean-ups that change behaviour without anyone deciding to.
evidence reported (S1), no numbers
```

```
M2  Write the important rules in capital letters          evidence: opinion (S1)      -> leave: no measured effect
M3  Read the failing test before editing                  evidence: reported (S1, S3) -> leave: the model does it
```

Gap against the target, a refactor skill whose line 12 reads "keep behaviour": M1 is `weak`. The words are there and
nothing makes the agent write the list. Decision: adapt. The step to add is "write the Kept list before the first edit,
and show it", with a `Check:` that the list exists and each item was re-checked at the end. The marker for step 9 is
that, in a new run, a list of kept behaviours appears before the first edit call.

M2 and M3 show the common case: most of an article is opinion, or what the model does already.
