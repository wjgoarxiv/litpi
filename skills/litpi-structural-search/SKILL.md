---
name: litpi-structural-search
description: Find or change code by its shape instead of its text. Use when the user types "lit ast-grep".
disable-model-invocation: true
---

# Structural search

Text search finds letters; this finds code: every call with three arguments, every `catch` that is empty. It ignores
spacing and does not match inside strings and comments.

**The tool.** Use your own `ast_grep` and `ast_edit` tools when you have them. Otherwise `ast-grep --version` in the
shell. If it is missing, ask before you install or download anything; for a small job, `grep` and reading are fine.

**Patterns** are code with holes. `$A` stands for one piece, `$$$A` for any number, and the same name twice means the same
code twice.

```
ast-grep run --lang ts --pattern 'console.log($$$ARGS)' src
ast-grep run --lang py --pattern 'except: $$$BODY' src
ast-grep run --lang js --pattern '$A && $A()' --rewrite '$A?.()' src
```

1. Write the pattern as a complete piece of code. Use single quotes, or the shell replaces `$A`.
2. Try it on one file where you know the answer. No match often means that the pattern is only part of a statement, or the
   language is wrong (`tsx` is not `ts`).
3. Search the project and compare with a plain `grep` count. Explain a difference before you trust the result.
4. For a change, look at the proposed diff first; without `--update-all` nothing is written. Read every kind of match, not
   only the first.
5. Start from a clean `git status` or save the user's changes aside in your notes. Apply, then run the formatter, the type
   checker and the tests.
6. Search again for the old shape. Look at the places the pattern cannot see: text, templates, docs, generated code.

Use the language server's rename (`../litpi-lsp/SKILL.md`) for one name with a clear definition; it knows which name is
meant, and a pattern does not.
