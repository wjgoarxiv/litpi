---
name: litpi-structural-search
description: Find or change code by its shape. Use when the user types "lit structural search" or "lit ast-grep".
disable-model-invocation: true
---

# Structural search

Text search finds letters; this finds code: every call with three arguments, every `catch` that is empty. It ignores
spacing and line breaks and does not match inside strings and comments.

**Is the question about shape?** A spelling, a `TODO`, a file name, a config key: use `grep`, it is cheaper. Who calls
this function, which type is this, where is this name defined: use the language server if you have an `lsp` tool
(`../litpi-lsp/SKILL.md`). A syntax tree cannot tell which `x` is this `x`, so it over-matches on a shared name.
"Every call to `fetch` with two arguments" is a question about shape.

**The tool.** If you have `ast_grep` and `ast_edit` tools, use them; the tool lists its own arguments, and the rules
for patterns below hold for them too. Otherwise run `ast-grep --version` in the shell. The output must say ast-grep.
The short name `sg` is another program on many Linux systems (it runs a command under a different group), so check
`sg --version` before you use it, and prefer `ast-grep`. If it is missing, ask before you install or download
anything. For a small job, `grep` and reading are fine, but say that the result is textual: a text search cannot show
that a hit is code, or that every match was found. A change that needs syntax and has no tool is a stop: say what is
missing.

**Patterns** are code with holes. `$A` stands for one piece of syntax, `$$$A` for any number of them (an argument
list, a body), `$_` for one piece you do not need, and the same name twice means the same code twice. Names are upper
case.

```
ast-grep run --lang ts --pattern 'console.log($$$ARGS)' src
ast-grep run --lang js --pattern '$A && $A()' --rewrite '$A?.()' src
ast-grep run --lang go --pattern 'if $ERR != nil { $$$BODY }' .
```

1. **Write the pattern as a complete piece of code** in the language of the target. Use single quotes, or the shell
   replaces `$A`. Name the language with `--lang`; `tsx` is not `ts` (JSX needs `tsx`).
2. **Try it on one small file where you know the answer**, one hit and one near miss. Fix the pattern here, not on
   the whole project. Zero matches is often a pattern that is only part of a statement, a wrong language, or a name
   the shell ate. `references/diagnose.md` has the order in which to find out.
3. **Search the project** and compare with a plain `grep` count. Explain the difference before you trust the result:
   grep finds more in comments and strings and less across line breaks. Files that git ignores are skipped.
4. **Read the matches**, every kind, not the first three. A count that surprises you is information.
5. **For a change**, preview first: without `--update-all` nothing is written. Read `references/rewrite.md` before you
   apply. It covers what an unbound name does, what syntax-valid but wrong looks like, and how to undo.
6. **Search again for the old shape** after the change, and look in the places the pattern cannot see: text,
   templates, docs, generated code, other languages.

For relations (a call inside a loop, a function that has a `return` and a `console.log`), alternatives and
exclusions, use a rule file instead of one pattern. Read `references/patterns.md` for the rule form, for patterns that
will not parse by themselves, and for starting points in TypeScript, Python, Go, Rust and Java.

Use the language server's rename for one name with a clear definition; it knows which name is meant, and a pattern
does not.

Report: what you looked for, the tool and its version, the language, where you searched and what you left out, the
count, and for a change the files that changed. Label a text search as text.
