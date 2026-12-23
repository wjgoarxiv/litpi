# Checking a wiki

Read this for `lit wiki check`, or when an answer from the wiki turned out wrong. Report first, then fix what is safe.

## What to look for, and how

| Problem | How you find it |
| --- | --- |
| a dead link | `grep -rn "](" wiki/` lists the links; check that each relative target exists |
| a page missing from the index | compare `ls wiki` with the lines of `index.md` |
| an orphan: no page links to it | grep the file name across `wiki/`; only the index counts as no link |
| two pages on one subject | read the titles and the first lines; look for the same nouns in two names |
| a claim older than its code | for each `Built from:` path, see "Stale code" below |
| a source that changed | the same command for a source file; for an address, fetch the head of it again and compare |
| a disputed page nobody settled | `grep -rn "Status: disputed" wiki/`; ask about each one older than a month |
| a claim with no source | pages without a `Built from` line |
| a secret | `grep -rniE "password|token|secret|api[_-]?key" wiki/` and read each hit |
| a page that is too big or too small | over about 150 lines: split by subject. A few lines and no links in: merge it |

**Stale code.** When the page names a commit (`at a41c9e2`), `git log --oneline a41c9e2..HEAD -- <path>` prints a line
for each later change to the path, and no output means the file is as the page saw it. Without a commit, compare
`git log -1 --format=%cd --date=short -- <path>` with `Checked`. `git status --short -- <path>` shows edits that no
commit holds yet.

## Safe fixes and fixes to ask about

Safe, and done without asking: a link to a renamed page, a missing index line, a missing log line, a `Status: stale`
mark on a page whose code changed, a typo in a title.

Ask first: merging two pages, deleting a page, changing a claim, setting a `disputed` page to `active`, moving the wiki,
and anything that removes text. Say what you would do and why, and wait.

## When a page was wrong

If an answer from the wiki turned out false, find the page and ask what the page said and what it was built from. Then:
correct the claim, change `Checked` to today with the new way you checked, and write one line in the log with the
reason. If the page was built from something that could not support the claim, add a line under "Trap" or lower its
confidence. A wiki that hides its past mistakes teaches nobody.

## The report

```
Wiki check, <date>: <number> pages read.
Fixed: <links, index lines, marks>
Needs your decision: <each item: what, where, and what you suggest>
Stale: <pages and the file that moved on>
Not checked: <what you left out, for example sources that need the network>
```

Run a check after taking in a batch of sources, before a release, or when the user asks. Not at every session; it costs
reading time, and an unchanged wiki has nothing to report.
