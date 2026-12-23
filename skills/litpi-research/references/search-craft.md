# Search craft

Read this when you start to search, and again when the results are poor.

**Write the query like the page's author would.** Use the exact name of the thing plus the word that marks the kind of
page you want: docs, changelog, release notes, RFC, benchmark, issue. For a failure, put the exact error message in
quotes. Ask yourself what the author of the best page would call this; the user's words are often not the field's words.

**Operators.** Many engines accept `"exact phrase"`, `-word`, `site:<domain>`, `filetype:pdf`, `intitle:<word>`, `OR`,
and a date word such as `after:2025-06-01`. Try each once. If the results ignore it, the tool does not read keywords:
write a full sentence instead and stop using operators.

**By kind of question**

| You need | First try | Then |
| --- | --- | --- |
| what a tool is meant to do | `site:<docs domain> <term>` | the changelog between two versions; its `--help` |
| when something changed or broke | release notes around the version | issue tracker, exact error text; `git log -S` |
| the best option for a job | `<job> alternative OR comparison <year>` | the pages of the top three, read yourself |
| a paper's claim | title plus DOI or arXiv number | the newest papers that cite it; a recent survey |
| a law or a standard | the official publisher's page | the version in force and its effective date |
| a price, a limit, a version | the vendor's page, with its date | the API or `--help`; price pages go stale |
| how people experience it | issues and forums, newest first | count the cases; one report is not a pattern |
| facts about a company or person | the official page, the registry, filings | news only for what happened when |

For Korean laws and official statistics, the official legal information site and the national statistics site are the
roots; blogs that quote them are copies. For most technical topics the largest and best sources are in English, so
search there first and add the user's language second. For local law, news and markets, do the reverse.

**Widen** when nothing fits: synonyms, the older or the newer name of a renamed project, an abbreviation spelled out,
the singular and the plural, the field's jargon. **Narrow** when too much fits: add the version, the year, the platform
or the error text.

**Look for the opposite on purpose.** For every claim that matters run one query that would find a refutation, and write
down the words you used. "X problems", "X not working", "why we left X", "X deprecated", "X vs Y" are the usual ones.
A search that was never run is not a pass.

**Walk the chain.** A summary points to its source, and that source may point to a third. Stop at the first-hand one:
the dataset, the standard, the maintainer's own statement, the paper's own table.

**Find the root of a repeated fact.** When two pages share a number or a sentence, the older one, or the one that names
its source, is the root; the other is a copy (`sources.md`).

**Do not search forever.** Three different queries per small question before you write "not found". After that, a fourth
query only helps if it uses a new idea: a new name, a new language, a new kind of page.
