# When the result is wrong, empty or too big

Find out why on a ten-line sample before you debug a search over the whole project.

## No match, though you know the code is there

Go in this order. Each step removes one cause.
1. **The tool is the right one**: `ast-grep --version` says ast-grep. A different program called `sg` answers
   differently.
2. **The path exists** and holds a known example. Run the search on that one file.
3. **The language is right.** `.h` can be C or C++, Vue and Svelte files hold script inside a template, `.tsx` needs
   `--lang tsx`, a file with another extension needs a language it is mapped to. Pass `--lang` yourself.
4. **The shell kept the `$`.** In double quotes `$A` becomes empty. Use single quotes, and pass each pattern and path
   as its own argument; do not build a command from text.
5. **The pattern is a whole piece of code.** A fragment parses as another node, or fails. Put it in valid context (see
   `references/patterns.md`). If your build can print how the pattern parsed (`--debug-query=pattern`, check
   `run --help`), compare with the target's tree.
6. **The pattern is too specific.** Cut it to a larger, stable node, then add parts back one at a time.
7. **A repeated name over-constrains.** `$V === $V` needs both sides equal. Use two names when they may differ.
8. **`$$$` sits where the grammar has no list.** Move it to an argument list or a body.
9. **A relation stops too early.** `inside` and `has` look at one level unless the rule says `stopBy: end`.
10. **The file is skipped.** `.gitignore` and ignore files are honoured, so check them. Target one known file
    explicitly before you turn ignores off anywhere.
11. **The file did not parse.** A newer syntax than the installed grammar knows, or a template. Name the failing
    files and do not claim full coverage.

## Too many matches

Narrow in this order: more fixed syntax in the pattern; a `kind`; a constraint on a captured name; a required parent
or child; a `not`; fewer paths and one language; a regex last, on candidates the tree has already narrowed.

## A rule file will not load

Tabs instead of spaces; a pattern with `:` or `{` or `#` that needs quotes; the parts not nested under `rule:`; a
missing `id` or `language`; a field the installed version does not know. Use a block scalar (`pattern: |`) for
multi-line code.

## Slow

Check that the question needs structure at all. Narrow the roots, leave out dependency, build and generated folders,
name one language, start with `pattern` or `kind`, and keep `stopBy: end` for the cases that need it.

## No ast-grep and none to be installed

A text search gives candidates. State the exact command and what it leaves out, and call the result textual.
- `grep -rn --exclude-dir=node_modules --exclude-dir=dist '<regex>' <paths>`, or the same with `rg`. Across line
  breaks: `rg -U '<regex>'`.
- A count of arguments, nesting or "inside a loop" is beyond text. For Python, the standard library can do it. This
  prints the lines of every bare `except:`:

```
python3 -c "import ast,sys
for path in sys.argv[1:]:
    for node in ast.walk(ast.parse(open(path).read())):
        if isinstance(node, ast.ExceptHandler) and node.type is None: print(path, node.lineno)" src/a.py src/b.py
```

For other languages, ask the user before you install a parser, and do the check by reading when the file set is
small.
