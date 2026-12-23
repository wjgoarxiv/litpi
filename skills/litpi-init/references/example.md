# A finished file

For an imaginary project: a pnpm monorepo with a web app, an API and a shared library. Every line passed the three tests
(a newcomer would miss it, no tool catches it, it is about this project).

```markdown
# Tidepool

Tide-data dashboard: web app (`apps/web`), Fastify API (`services/api`), shared library (`packages/core`).
pnpm workspaces, Node 22 (`.nvmrc`).

## Commands
- install: `pnpm install --frozen-lockfile` (npm and yarn fail on the `workspace:` links)
- everything CI runs: `pnpm check` (typecheck, lint, tests)
- one test: `pnpm --filter @tidepool/core exec vitest run src/tide.test.ts -t "rounds to the minute"`
- api tests need Postgres: `docker compose up -d db` first
- web dev server: `pnpm --filter web dev` (port 5173)

## Where things are
- Tide maths is in `packages/core/src/tide`. `services/api/src/routes` only calls it.
- `packages/core/src/gen/` is generated from `schema/*.json` by `pnpm gen`. Change the schema, not the output.

## Rules no tool checks
- Times are UTC `Date` objects in code and ISO strings at the edge. Never store local time.
- Route handlers return `Result<T, ApiError>`. They do not throw: the router cannot catch it.

## Traps
- A missing `DATABASE_URL` makes the api tests skip, and `pnpm test` still prints green. Read the skipped count.
- `apps/web` imports `@tidepool/core` from `dist/`. After a change in core run `pnpm --filter @tidepool/core build`,
  or the web app shows old code.
- Vite moves to port 5174 when 5173 is busy, and the e2e tests expect 5173.

## Ask the user first
- anything in `services/api/migrations/` (production applies each file once, by name), a release, a push to `main`.
```

About 30 lines. Each trap names its symptom and the way out.

## What was left out, and why

| Candidate line | Why it is not there |
| --- | --- |
| a tree of all folders | `ls` shows it |
| `Use TypeScript strict mode` | `tsc` fails when it is off |
| `Format with Prettier` | the pre-commit hook does it |
| `We value clean code and tests` | a wish |
| a summary of the README's features list | linked, not copied |
| `Last updated 2026-12-20 by ...` | rots; git has it |
| `Run pnpm lint before commit` | CI and the hook run it |
| the value of `DATABASE_URL` | secret-shaped; the name is enough, and it is in `.env.example` |

## Questions to ask of each line before you keep it

1. What goes wrong for a newcomer without it, and how soon?
2. Did I run it, or copy it?
3. Would a tool tell them anyway?
4. Is it still true if someone renames a folder next month? If not, point at the thing (`see .nvmrc`) and skip the copy.
5. Can I say it with fewer words, as a command or as a symptom and its cure?

If a section has no line that passes, drop the section. A 20-line file that is all true is better than 60 lines of
which a third is not.
