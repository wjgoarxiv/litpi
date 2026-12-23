# Writing patterns and rules

Confirm an unfamiliar flag with `ast-grep run --help` or `ast-grep scan --help` on the installed build: options and
language names change between versions. The patterns below are starting points; try each on a known sample first.

## What a pattern is

- It is parsed as code in the language you name, then matched against the tree, so spacing, line breaks and
  parentheses that do not change the tree do not matter.
- `$NAME`: exactly one node. Upper case letters, digits and `_` only (`$a` is plain text). It must stand for a whole
  node: `on$EVENT` and a hole inside a string do not work.
- `$$$NAME`: zero or more nodes, where the grammar allows a list: arguments, parameters, a block's statements, array
  items.
- `$_`: one node you do not care about. The same `$NAME` twice requires the same source text both times: `$A === $A`
  finds a comparison of a thing with itself. This is a comparison of text, not of meaning.
- Give captures names that a reader can follow: `$CALLEE`, `$ARGS`, `$BODY`.

## When a pattern will not parse alone

A fragment must be valid code or it parses as something else.
- In JavaScript, `a: 1` is a label, not an object field. Write `{ a: $A }`.
- A Python `except:` line, a class field, a decorator or a bare `else` is not a statement. Write the whole `try`
  block, the whole class or the whole function around it, or select the part with a context and a selector in a rule
  file:

```yaml
id: field-initializer
language: TypeScript
rule:
  pattern:
    context: "class A { target = $VALUE }"
    selector: public_field_definition
```

The node names (`public_field_definition`, `call_expression`, `catch_clause`) come from the language's grammar. Do not
guess them from another language. Find the real name by running a minimal sample with the option that prints the tree
(`--debug-query=ast`, if your build has it), or by looking at the grammar's node list.

## A rule file

Use a rule when you need a relation, an alternative, an exclusion, a message, or to run the same search again.

```yaml
id: await-in-loop
language: TypeScript
rule:
  pattern: await $EXPR
  inside:
    any:
      - kind: for_statement
      - kind: for_in_statement
      - kind: while_statement
      - kind: do_statement
    stopBy: end
```

Run it with `ast-grep scan --rule <file> <path>`, and keep the file in a temporary folder, not in the project, unless
the user asked for a rule that stays.

- `pattern`, `kind` (a node type), `regex` (on the text of the node) match the node itself.
- `inside` (some ancestor matches), `has` (some descendant matches), `follows` and `precedes` (a sibling) are
  relations. They look at the nearest neighbour only unless you add `stopBy: end`. Test one near case and one far case.
- `all`, `any`, `not` combine. Inside `all`, every part describes the same node. "A function that has a `return` and a
  `console.log`" means the function is the node, with two separate `has` parts. One `has` that holds an `all` asks
  for a single descendant that is both.
- `constraints:` restricts a captured name afterwards (`NAME: { regex: "^handle" }`). It works on text, not on
  meaning.
- Start with `pattern` or `kind`. A rule that is only a `regex` over the whole file is `grep` with extra steps.
- `inside` reports the inner node. To report the outer one, make the outer one the node and use `has`.

## Starting points

TypeScript and JavaScript (`--lang ts`, `tsx`, `js`):
- `console.log($$$ARGS)`; `await $EXPR`; `$OBJ.$METHOD($$$ARGS)`; `new Promise($$$ARGS)`
- `import { $$$NAMES } from 'lodash'`; `$A && $A()` (becomes `$A?.()`)
- `try { $$$BODY } catch ($E) { }`: an empty catch. Try it on a catch with a body, which must not match.

Python (`--lang py`): `print($$$ARGS)` is one line. Indentation is syntax, and a multi-line pattern is hard to read
in a shell, so put a block pattern in a rule file:

```yaml
rule:
  pattern: |
    with $RESOURCE as $NAME:
        $$$BODY
```

Go (`--lang go`): `if $ERR != nil { $$$BODY }`; `defer $F($$$ARGS)`; `fmt.Printf($$$ARGS)`. This checks the shape; it
does not show that `$ERR` is an `error`.

Rust (`--lang rust`): `$VALUE.unwrap()`; `dbg!($$$ARGS)`; `$EXPR?`. Macros can have unusual shapes: check one known
hit.

Java (`--lang java`): `new $TYPE($$$ARGS)`.

C and C++: `malloc($SIZE)`; the language name for C++ is `cpp` in most builds. Macros and templates are beyond what a
syntax tree can say.

## What a pattern cannot tell

Types, which declaration a name points to, whether an import resolves, data flow, whether code is reachable, whether a
promise is awaited somewhere else, what a macro expands to, whether a rewrite keeps the behaviour. Use a compiler, the
language server, a type-aware linter or the tests. A structural search is a good list of candidates for those.
