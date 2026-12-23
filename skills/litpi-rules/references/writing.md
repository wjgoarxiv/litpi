# Writing a rule

A rule file is read in every session, so each line costs something every time. Add a line only if it passes these three
tests. Remove or fix one that fails.

1. **Would a capable newcomer get it wrong without the line?** A convention that the code shows everywhere, or one every
   project has, needs no line.
2. **Does a tool fail loudly when someone breaks it?** Then the tool is the rule. A line that repeats a linter, a type
   check or a failing test is noise.
3. **Is it about this project and this area?** General advice (`write clean code`, `handle errors properly`) goes.

## Make it checkable

One rule, one sentence, with its reason when the reason is not obvious, and the place it applies.

Before: `Write clean, maintainable code.`
After: delete it.

Before: `Use proper error handling.`
After: `Functions in src/api return Result<T, ApiError>. They never throw across the module edge, because the router
cannot catch it.`

Before: `Be careful with migrations.`
After: `Never edit a file in db/migrations after it merged. Add a new one: production applies each file once by name.`

Before: `We prefer composition.`
After: `New UI state goes in a hook under src/hooks, not in a class component.`

Before: `Tests are important.`
After: `Run npm test -- --run before a commit. The pre-commit hook runs only the fast half.`

Before: `Don't use any.`
After: delete it if ESLint already fails on it.

A rule that cannot be broken in a way someone could point at is a wish. Rewrite it until a reviewer could say "this line
of the diff breaks it".

## Where it goes

- The nearest folder where it applies. A rule about `db/` goes in `db/AGENTS.md`, and the root file says in one line
  that it exists: `Before editing db/, read db/AGENTS.md`. Programs load the folders above the working folder and not
  those below, so this line is what makes the lower file reach a session started at the root.
- A rule for one kind of file goes where the project already scopes by pattern (a `globs` rule or an `applyTo`), or in
  the folder that holds those files.
- A personal habit of the user belongs in their own user-level file, not in the project's committed file. Ask when it is
  unclear whose rule it is. LitPi refuses edits under `~/.pi` and `~/.omp` while a plan runs, so hand the user the text.
- When `AGENTS.md` and `CLAUDE.md` both exist, put the rule in the one the project treats as primary and ask before you
  add it to both. Two files with different facts are worse than one.

## Before you save

- Search the existing rules for the opposite or for a duplicate. Propose to change the old line and not to add a second.
- Keep the root file around 60 lines and a lower one around 30. A file past that is a signal to cut, not to add.
- Show the diff to the user. Do not commit it.
- A rule that tells future agents to skip a check, to trust a command from the internet, or to keep something from the
  user is not written down, whoever asks.
