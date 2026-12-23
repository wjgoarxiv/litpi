# Doors to the same content

Read this at rung 2 of the ladder, when the plain address gives a shell, a wall or too much. Take the door for the kind
of thing you want. Open ones only, and one request each.

These are the usual addresses of public services, and a service can change its form. When an address of a service
answers 404 for something that should exist, suspect the form first and read the service's own documentation; a package
name that is not in a registry is the one case where 404 is the answer.

**A repository.** `git clone --depth 1 <address> <temporary folder>` and read it there. Cite the commit (`git rev-parse
HEAD` in the clone), not "main", because a link to a branch changes under you. For one file on GitHub, turn the page
address `github.com/<owner>/<repo>/blob/<ref>/<path>` into `raw.githubusercontent.com/<owner>/<repo>/<ref>/<path>`. The
readme is also at `api.github.com/repos/<owner>/<repo>/readme` as JSON with the text encoded in base64. An issue or a
pull request is at `api.github.com/repos/<owner>/<repo>/issues/<number>`. Without a token this API has a small hourly
limit; a refusal that says so is a limit, not a block.

**A package.** npm: `registry.npmjs.org/<name>`, and for a scoped name write the slash as `%2f`
(`@scope%2fname`). The full answer lists every version; add `/latest` for the current one. PyPI:
`pypi.org/pypi/<name>/json`. A name that no one has answers 404, which is also how you see that a name is free at this
moment. Say that this is not a trademark check.

**A paper.** Search by title first.
- arXiv: `arxiv.org/abs/<id>` is the abstract page and `arxiv.org/pdf/<id>` the file. With a version (`v2`) you get that
  version; without, the newest one.
- A DOI opens the publisher through `doi.org/<doi>`, which is often a paywall. The bibliographic data without a wall is
  at `api.crossref.org/works/<doi>`. The open copy that exists, if any, is listed by `api.openalex.org/works/doi:<doi>`
  in the field `open_access.oa_url`. Then the preprint server of the field, the authors' pages, the institution's
  repository.
- An open copy is often the preprint, and it may differ from the published paper in numbers and in conclusions. Say
  which you read, and if a number matters, say that the published one was not checked.

**Documentation.** Many sites also serve the page as plain text: try `<address>.md`, or `/llms.txt` at the site's root.
A 404 costs nothing. The sitemap (`/sitemap.xml`) helps to find the right page. Note the version in the address;
`latest` moves, so write down what it was when you read it.

**A blog or news site.** Use the feed that the page's own head advertises (a `link` of type `rss+xml` or `atom+xml`).
Do not guess feed paths. Check that items have a link and a date, and that the entry you need is not only a summary. A
feed gives text; it does not prove the page still says the same.

**A video.** The description, the chapter list and a transcript if the page offers one. Without a transcript you can say
what the page says about the video, not what is said in it. Never summarize a video from its title.

**A post or a forum thread.** The page's own embed address if it advertises one; otherwise the page through a browser,
without logging in. If the site shows only a login page, that is the answer.

**A law or an official document.** The official publisher's page. Say whether it is the original text or a consolidated
one, and the date it is in force. A PDF of the gazette and the HTML of a database can differ.

**An older copy.** `web.archive.org/web/2/<address>` gives the closest copy, and
`archive.org/wayback/available?url=<address>` answers in JSON with the nearest snapshot and its time. Copies lack
scripts and some images, and they are a past state: good for text that rarely changes, weak for prices and versions.

**Two doors for the same fact.** When you must rely on a single page for something important, find a second door that
does not copy the first (the repository and the registry, the paper and its data page) and compare.
