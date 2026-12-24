# LitPi

LitPi is an add-on for [pi](https://www.npmjs.com/package/@earendil-works/pi-coding-agent) and
[oh-my-pi](https://www.npmjs.com/package/@oh-my-pi/pi-coding-agent). It lets the agent work through a written plan by
itself, and it holds back the steps that need your word.

[한국어](./README_ko-KR.md)

You ask an agent for something that takes ten steps. It stops after the third and asks whether to go on. You say yes,
look away, and find that it also pushed a half-finished branch.

With LitPi you type `lit plan` and your request. The agent writes the steps into a file, each with a check that passes or
fails. You read it and type `lit start work`. From there the agent does one step after another and ticks each one when
its check passed. When it reaches a push or a release, that command waits in a list, the other steps go on, and you get
the list at the end.

## Install

You need Node.js 22.19 or newer, git, bash, and pi or oh-my-pi with a model signed in. LitPi was checked with pi 1.11.0
and oh-my-pi 19.8.10 on macOS.

LitPi is not on npm yet, so it is added from a folder. With a copy of this repository in `/path/to/litpi`:

```bash
pi install /path/to/litpi
```

For oh-my-pi:

```bash
omp plugin install /path/to/litpi
```

Start the program again, and type `lit doctor`. It lists what LitPi needs and names what is missing. If the program does
not start at all, `node /path/to/litpi/bin/litpi.mjs doctor` gives the same answer in a terminal.

## The first plan

Open pi or oh-my-pi in a project and type:

```text
lit plan add a --json flag to the export command, with a test
```

The plan appears in `plans/`. Change it as you like, then start it:

```text
lit start work
```

The line at the bottom of the screen shows where the work stands:

```text
LitPi: json-flag 2/3 | now 3. Describe the flag in the README | lit start work | context 41%
```

A step that cannot be done gets its reason written under it, and the work goes on with the next one. If a whole turn
changes nothing in the plan, LitPi pauses the run, so it cannot go round in circles. `lit resume` goes on.

## When a step waits for you

While a plan runs, LitPi reads each command before it runs.

- Ordinary work passes: editing files, running tests, reading the git history.
- Pushes, releases, tags, commits the plan did not announce, deletions outside the project and the temp folder,
  and starting another pi or oh-my-pi wait for you.
- Files with secrets, and the settings of pi and oh-my-pi, are refused.

| You type | What happens |
| --- | --- |
| `lit approve` | runs the waiting steps, except those marked `[x]` |
| `lit approve x` | runs all of them, also the ones marked `[x]`, such as a push |
| `lit deny` | drops them; the agent goes on without them |
| `lit approve x 2`, `lit deny 2` | the same for step 2 only |
| `lit skip-row 4` | leaves out one row of the plan |
| `lit pause`, `lit resume` | stops the run, and goes on with it |
| `lit cancel` | ends the run and switches the guard off |

An approved step runs once, in the background, and the agent goes on when it is done. If a script it uses changed after
you saw it, it waits for you again. These answers count only when you type them in the program itself.

The guard reads commands. It is a safety net for an agent that means well, and a program built to hide what it does can
get past it. Of other agent programs it sees only the command that starts them, not what they do. Without a running plan
it does nothing, and it never holds a command you type yourself.

## Other words

`lit` and a task, such as `lit fix the date bug in src/dates.js`, builds or fixes one thing: a failing test first, then
the change, then the proof. These words do one particular job:

| You want to | Type |
| --- | --- |
| clear up a vague idea | `lit interview <idea>` |
| find out how a plan could fail | `lit crucible plans/<name>.md` |
| have a change reviewed from five sides | `lit review` |
| find the cause of a failure | `lit debug <what happens>` |
| get an answer with its sources | `lit research <question>` |
| stop for today and leave a note | `lit handoff` |
| see where the work stands | `lit recap` |

`lit help` lists all of them. A prompt without `lit` runs as usual. When one of these jobs fits it well, LitPi tells the
agent about the matching instructions, once per session.

The main difference between the two programs is helpers, which only oh-my-pi has. There, `lit review` gives a change of
about 200 lines or more to five helpers side by side. A smaller change, and every review in pi, gets the five looks one
after another.

Decks, Word and Excel files, figures and films come from a separate collection,
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills). When you ask for one, the agent says what it would add
and where, and adds it to `~/.agents/skills` only after your yes.

## What it writes

- `plans/` and `HANDOFF.md` in your project, when you ask for a plan or a note.
- `~/.litpi`, which holds the state of a running plan, outside your project.

LitPi has no dependencies, runs no install script and sends nothing anywhere by itself.

## Remove

```bash
pi remove /path/to/litpi
omp plugin uninstall @litfamily/litpi
```

Then delete `~/.litpi` if you do not want to keep the state of open plans.

## License

[MIT](./LICENSE)
