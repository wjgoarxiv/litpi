# LitPi

LitPi is an add-on for [pi](https://www.npmjs.com/package/@earendil-works/pi-coding-agent) and
[oh-my-pi](https://www.npmjs.com/package/@oh-my-pi/pi-coding-agent). It lets the agent work through a written plan by
itself, and it holds back the steps that need your word.

[한국어](./README_ko-KR.md)

You ask an agent for something that takes ten steps. It stops after the third and asks whether to go on. You say yes,
look away, and find that it also pushed a half-finished branch.

With LitPi you type `lit plan` and your request. The agent writes the steps into a file, each with a check that passes or
fails. You read it and answer `yes` (or type `lit start work`). From there the agent does one step after another and ticks each one when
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

The card above the input shows where the work stands:

```text
╭─ [🔥 LIT] · json-flag ──────────────────────────────────────── WORK ● ─╮
│ plan ✓ ━━ [work 2/3] ━━ done ·                                         │
│ └ task 2/3 #####--- · next ▸ 3. Describe the flag        - bash · 0:12 │
│ skills [start-work] [plan]                                             │
╰─ ctx 41% ##--- 1m · $0.18 · git main · claude-opus-5-5 · v0.1.0 ───────╯
```

The card is in colour and moves while the agent works; a wide window adds a small sunset. It shows the step, the running tool
and how long it takes, each helper of a review, the skills this session used, the context, the cost and the branch. Its frame turns
amber with `YOUR TURN` when something waits for you, and green when a plan is done. A window under 40 columns or 20 rows gets one line.

A status line stands under the input, with your last words below it:

```text
[🔥LIT v0.1.0] | O5.5 [high] │ ctx ▉░░ 32%/1m │ handoff@40% │ 5h ▎░ 12% ↻ 3h6m │ 1w ▎░ 10% ↻ 2d12h │ git main +3 ✓
└─ lit start work
```

`5h` and `1w` are the two limits of a Claude plan and when they start again. Claude tells them with each answer, so before the first
answer, and always with an API key, they read `--%`. `! out` says when a limit runs out if you go on at this pace. `git` shows the
branch, the number of changed files and how many commits you are ahead (`↑`) or behind (`↓`). A narrow window gets two lines.

`lit handoff auto on 40` lets the agent write `HANDOFF.md` by itself once 40% of the context is used, so nothing is lost when you type
`/compact`. The line then shows `handoff@40%`. It is off until you ask for it, counts for every project, and `lit handoff auto off` stops it.

`LITPI_HUD_MOTION=off` keeps the card still, `NO_COLOR=1` takes the colour away, and `LITPI_HUD_GLYPHS=square` or `round` picks the ends of
the labels. After an update of LitPi, quit the program and start it again; `/reload` keeps the old card.

A step that cannot be done gets its reason written under it, and the work goes on with the next one. If a whole turn
changes nothing in the plan, LitPi pauses the run, so it cannot go round in circles. `lit resume` goes on.

## Where are we?

Type `lit now` at any time. In a few lines it says how far this session is, what is happening, and what you have to do,
even when that is "nothing, you can wait":

```text
lit now
```

`lit adhd` is the same. A plain question does it too, without `lit`: "what's next?", "current status?", "what should I
do now?". It counts only when the question is your whole message. In a session that has done nothing yet, you get the
open plans of the folder and its `HANDOFF.md`. `lit now detail` shows every open plan, each waiting step and the note,
from any session. Asking changes nothing: a running plan goes on after the answer, and steps that wait for you still wait.

## When a step waits for you

While a plan runs, LitPi reads each command before it runs.

- Ordinary work passes: editing files, running tests, reading the git history.
- Pushes, releases, tags, commits the plan did not announce, deletions outside the project and the temp folder,
  commands that can throw away uncommitted work, such as `git checkout <file>`, and starting another agent wait for you.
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
| `lit undo` | shows how to put the files back as they were before the run; `lit undo yes` does it |

An approved step runs once, in the background, and the agent goes on when it is done. If a script it uses changed after
you saw it, it waits for you again. These answers count only when you type them in the program itself.

The guard reads commands, and it follows the JavaScript and Python scripts that were written or changed since the plan
was started to see what they would run, delete or open. In older scripts and other languages it only looks for known
words. It does not open the test files that a test runner finds by itself. It is a safety net for an agent that means
well, and a program built to hide what it does can get past it. Of other agent programs it sees only the command that
starts them, not what they do. Without a running plan it does nothing, and it never holds a command you type yourself.

## When a run goes wrong

When a plan starts, LitPi first copies the project's files to a place of its own. If you do not like the result, type:

```text
lit undo
```

It lists which files would go back, come back or be moved away, and changes nothing. `lit undo yes` does it. While the plan
still runs, type `lit pause` first and wait until the agent stops.

- **No file is deleted.** Whatever stands in the way is moved to a new folder under `~/.litpi/put-aside`, and LitPi tells you its name.
  That includes your own edits from the time of the run, because LitPi cannot tell them from the agent's.
- **Only files go back.** Commits, branches and what is staged stay as they are, and so does everything that left the computer, such as
  a push. The list names the commits and the approved steps.
- **Some files are not covered.** These are files with secrets, `node_modules` that git ignores, files over 50 MB, ignored folders over 5,000
  files or 200 MB, and other git repositories inside the project, unless the plan names them in a `Run charter:` line. The start says
  which. LitPi leaves them alone.
- **It works for the last plan only.** The next `lit start work` replaces the copy. When no copy can be made, for example because the disk is
  full or it would take over 20 seconds, the plan starts anyway and LitPi says that undo will not work.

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
| come back after days and see every open plan | `lit now detail` |

`lit help` lists all of them. Apart from the questions above, a prompt without `lit` runs as usual. When one of these
jobs fits it well, LitPi tells the agent about the matching instructions, once per session.

LitPi works the same way in both programs. `lit review` gives a change of about 200 lines or more to five helpers side by
side, and a smaller one gets the five looks one after another. oh-my-pi has helpers of its own; in pi LitPi brings a
`task` tool for them, unless you already have one. Each helper is another pi with an empty conversation and the model of
your session, so it costs tokens like any session, and the guard of a running plan checks it too. oh-my-pi also has its
own language server and browser tools; in pi the agent uses the project's own commands for that.

Decks, Word and Excel files, figures and films come from a separate collection,
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills). When you ask for one, the agent says what it would add
and where, and adds it to `~/.agents/skills` only after your yes.

## What it writes

- `plans/` and `HANDOFF.md` in your project, when you ask for a plan or a note.
- `~/.litpi`, which holds the state of a running plan, outside your project. In it, `pictures` has the copies for `lit undo`, and
  `put-aside` the files an undo moved away. LitPi never empties `put-aside`; delete what you no longer need.

LitPi has no dependencies, runs no install script and sends nothing anywhere by itself.

## Remove

```bash
pi remove /path/to/litpi
omp plugin uninstall @litfamily/litpi
```

Then delete `~/.litpi` if you do not want to keep the state of open plans. Look into `~/.litpi/put-aside` first: it may hold
files of yours that an undo moved away.

## License

[MIT](./LICENSE)
