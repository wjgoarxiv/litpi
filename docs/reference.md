# LitPi reference

[README](../README.md) · [한국어](./reference_ko-KR.md)

## pi alone, and pi with LitPi

pi is small on purpose. Its README says that it "skips features like sub-agents and plan mode", and its safety page that it
"does not ask for approval before every tool call". It invites you to add a package for what you miss. LitPi is such a
package, for long jobs.

| When… | pi alone | With LitPi |
| --- | --- | --- |
| the agent stops with steps left | It waits for your next message | While a plan runs, LitPi sends it on to the next open row |
| it calls a push, a release or a delete outside the project | The command runs | While a plan runs, it waits for your word |
| it opens a file such as `.env` or a private key | The file is read | While a plan runs, it is refused |
| it says "done" | You check | Each row names its check, and is ticked after it passed |
| you do not like the result | You put the files back with git or by hand | `lit undo` shows the list, `lit undo yes` puts them back |
| the conversation was shortened | You explain where you were | The current row comes back, and `lit handoff` leaves a note |
| you come back and lost track | You scroll up | `lit now` says where it stands and what you do |
| you want a second look | You ask in your own words | `lit review` looks from five sides |

oh-my-pi has helpers of its own. There LitPi adds the plan, the waiting list, the undo and the card.

## Installing

`npx @litfamily/litpi@latest install` looks for pi and oh-my-pi and asks these questions. Enter takes the marked answer. Each of
them comes only when there is something to choose.

| Question | What Enter does | Without the question |
| --- | --- | --- |
| Which program? | both | `--pi` or `--omp` |
| When should the agent write a [handoff note](#the-card-and-the-status-line) by itself? | off, or what you chose before | `--auto-handoff 40`, or `off` |
| List your chats in [Tern's sidebar](#the-list-in-terns-sidebar)? Asked only where Tern is found | **No**, and LitPi keeps that answer | `npx @litfamily/litpi@latest tern install` |
| [How should the answers be worded?](#how-answers-are-worded) | as your model words them, or what you chose before | `--style eli5`, `--style asd-ste100` or `--style off` |
| [Whose model should the helpers use?](#the-model-of-the-helpers) | the one of the conversation, or what you chose before | `--helper-model <provider/model>`, or `same` |
| Add the [extra skills](#extra-skills)? | **No**, and LitPi keeps that answer | `npx @litfamily/litpi@latest extensions install --all --yes` |
| Are both ends of this pill [round](#round-ends)? Look before you answer | what LitPi thinks of your terminal | `--round-ends round` or `square` |

The model you talk to stays the one you chose in pi or oh-my-pi. After the questions you see the commands the installer is going
to run. They are the programs' own (`pi install`, `omp plugin install`), and Enter runs them. Only the question about the round
ends comes after that. `--dry-run` only shows the commands, and `--yes` runs them without a question and without the two extras.

If pi runs LitPi from a folder now, the published package takes its place. The files in that folder stay.

`install --agent` prints a guide for a coding agent. The agent looks first with `--dry-run`, asks you, and after your yes runs
`install --yes`. That yes does not cover the extra skills or the list in Tern; they need their own.

## The words

`lit` and a task, such as `lit fix the date bug in src/dates.js`, builds or fixes one thing: a failing test first, then
the change, then the proof. `lit` stands at the start of the line. These words do one particular job:

| You want to | Type |
| --- | --- |
| think before building | `lit plan <task>`; the plan goes to `plans/`, then LitPi asks whether to start |
| let the plan run | `yes` to that question, or `lit start work` |
| clear up a vague idea | `lit interview <idea>` |
| find out how a plan could fail | `lit crucible plans/<name>.md` |
| have a change reviewed from five sides | `lit review` |
| find the cause of a failure | `lit debug <what happens>` |
| get an answer with its sources | `lit research <question>` |
| stop for today and leave a note | `lit handoff` |
| see where this session stands | `lit now` |
| come back after days and see every open plan | `lit now detail` |
| read simpler answers | `lit style eli5`, until `lit style off` |

`lit help` lists all of them. Apart from the questions above, a prompt without `lit` runs as usual. When one of these
jobs fits it well, LitPi tells the agent about the matching instructions, once per session.

LitPi works the same way in both programs. `lit review` gives a change of about 200 lines or more to five helpers side by
side, and a smaller one gets the five looks one after another. oh-my-pi has helpers of its own; in pi LitPi brings a
`task` tool for them, unless you already have one. Each helper is another pi with an empty conversation, so it
costs tokens like any session, and the guard of a running plan checks it too. oh-my-pi also has its
own language server and browser tools; in pi the agent uses the project's own commands for that.

### `lit now`

Type `lit now` at any time. In a few lines it says how far this session is, what is happening, and what you have to do,
even when that is "nothing, you can wait":

```text
lit now
```

`lit adhd` is the same. A plain question does it too, without `lit`: "what's next?", "current status?", "what should I
do now?". It counts only when the question is your whole message. In a session that has done nothing yet, you get the
open plans of the folder and its `HANDOFF.md`. `lit now detail` shows every open plan, each waiting step and the note,
from any session. Asking changes nothing: a running plan goes on after the answer, and steps that wait for you still wait.

## A running plan

A step that cannot be done gets its reason written under it, and the work goes on with the next one. If a whole turn
changes nothing in the plan, LitPi pauses the run, so it cannot go round in circles. `lit resume` goes on.

### When a step waits for you

While a plan runs, LitPi reads each command before it runs.

- Ordinary work passes: editing files, running tests, reading the git history.
- Pushes, releases, tags, commits the plan did not announce, deletions outside the project and the temp folder,
  commands that can throw away uncommitted work, such as `git checkout <file>`, and starting another agent wait for you.
- Files with secrets, and the settings of pi and oh-my-pi, are refused. LitPi knows them by their names: `.env`,
  `credentials.json`, `secrets.yml`, `id_rsa` and the like, and the key folders in your home. A secret in a file with another
  name, such as `config.json` or `.npmrc` in the project, is read like any file.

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

### What the guard reads

The guard reads commands, and it follows the JavaScript and Python scripts that were written or changed since the plan
was started to see what they would run, delete or open. In older scripts and other languages it only looks for known
words. It does not open the test files that a test runner finds by itself. It is a safety net for an agent that means
well, and a program built to hide what it does can get past it. Of other agent programs it sees only the command that
starts them, not what they do. Without a running plan it does nothing, and it never holds a command you type yourself.

Some programs do more than their command says: `docker compose down -v`, `prisma migrate reset`, `aws s3 sync --delete`, `rake`.
[What gets past it](../skills/litpi-start-work/references/guard.md#what-gets-past-it) lists the ways we know. Keep a backup of data
you cannot lose.

In oh-my-pi it also reads the cells, the `commit` helper, the debugger, renames and clicks on web pages. Tools of an MCP server
that you added pass in both programs, whatever they do.

### When a run goes wrong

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
- **It works for the last plan only.** The next `lit start work` replaces the copy. When no copy can be made, for example because it
  needs too much room or over 20 seconds, the plan starts anyway and LitPi says that undo will not work.

### The model of the helpers

Helpers use the model of your session until you choose another one. `install` shows the providers you are signed in to in pi and oh-my-pi,
then the models of the one you pick. With nobody signed in it does not ask. `--helper-model <provider/model>` sets it without the cards; `--helper-model same` goes back. In pi the choice counts for every helper, in oh-my-pi for the
review helper of LitPi and for no other agent. When the chosen model cannot be used, the helpers take the one of the session.

### How answers are worded

`lit style eli5` makes the agent use small words and say only what matters. `lit style asd-ste100` asks for plain technical language: short
sentences, one word for one thing, one step at a time. `lit style off` ends it, and `lit style` says what is set. `install` asks for it too, or
takes `--style`. It counts for every project, from your next prompt on, in the language you write in. It is about what the agent says to
you; code, files and commit messages stay as they are. Helpers and runs without a screen do not get it.

## The card and the status line

When a session opens, the LIT picture stands above the card until your first prompt. It comes back for a few seconds when a `lit` prompt
or a command such as `/skill:litpi-plan` starts a skill, with the name of that skill. `lit now` and its command leave it out. It is only drawn:
the model never reads it. A window under 24 columns or 28 rows has none.

The card above the input shows where the work stands:

```text
╭─ [🔥 LIT] · json-flag ──────────────────────────────────────── WORK ● ─╮
│ plan ✓ ━━ [work 2/3] ━━ done ·                                         │
│ └ task 2/3 #####--- · next ▸ 3. Describe the flag        - bash · 0:12 │
│ skills [start-work] [plan]                                             │
╰─ ctx 41% ##--- 1m · $0.18 · git main · claude-opus-5-5 · v0.1.0 ───────╯
```

The card is in colour and moves while the agent works; a wide window adds a small sunset. It shows the step, the running tool
and how long it takes, each helper of a review, a badge for each skill this session used (LitPi's, your own and the extra ones), the context, the cost and the branch. Its frame turns
amber with `YOUR TURN` when something waits for you, and green when a plan is done. A window under 24 columns or 20 rows gets one line.
When rows of the plan wait with a `BLOCKED:` or `IMPOSSIBLE:` line, the card says how many beside the count, such as `3/22 · 18 blocked`. A
narrow card leaves that out first.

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

While the agent works and no tool runs, the card says a fire word such as `igniting`, another one for each run. pi and oh-my-pi show the same
word in their own working text, until a tool says there what it does. `lit spinner off` turns this off in every project from the next turn on:
the program says its own word again, and the card says `thinking`. `lit spinner on` brings the words back, and `lit spinner` says what is set.
If another extension sets the working text too, the last one wins.

`LITPI_HUD_MOTION=off` keeps the card still, and `NO_COLOR=1` takes the colour away. After an update of LitPi, quit the
program and start it again; `/reload` keeps the old card.

### The card in the Tern terminal

In the Tern terminal, oh-my-pi draws the card and the line below the input with Tern's own parts, in the font you chose for
Tern. They look as they do in other terminals, also on phones connected to that computer, with nothing more to install.
pi shows the same card there as in any terminal.

### The list in Tern's sidebar

In the Tern terminal the sidebar can list every pi and oh-my-pi chat of the window. Each chat has a mark, its name and a second line.

- **The order.** Chats that wait for you stand at the top, the longest wait first. Below them come those that stopped with an error, those that
  finished, those that work, and those that rest. A chat counts as finished until you have looked at it.
- **The second line** is the question a chat asks. While it works, it is the step it is in and the plan's count, such as `work, 2/5 done`, with
  `, 1 blocked` behind it when a row is blocked. Running helpers get a line of their own. A time says how long a chat waits or since when it is finished, and `ctx 85%` that its context is nearly full.
- **A press** on a chat goes to it. "Next chat that needs me" in Tern's command palette goes from one waiting, stopped or finished chat to the
  next. A press on the heading folds the list, and it stays folded.

The list shows only while the window has such a chat. A chat without LitPi in it shows only if Tern itself knows it as an agent.

Where Tern is found, `install` and `update` ask once whether to add the list. The usual answer is no, and LitPi keeps it. `--yes` and runs without
a terminal add nothing. Tern copies the plugin with its own command, and LitPi changes no setting of Tern.

```bash
npx @litfamily/litpi@latest tern             # is it there?
npx @litfamily/litpi@latest tern install     # add it
npx @litfamily/litpi@latest tern uninstall   # take it out
```

`update` brings the list up to date with LitPi, and `uninstall` takes it out with the last program that had LitPi. A plugin `litpi` in Tern that
you linked, changed or got from elsewhere stays as it is, and LitPi says so. The list is not on phones that are connected to Tern.

In WSL the list also goes into Tern for Windows, because that program draws the WSL tabs and loads only the plugins of Windows. One yes counts
for both, `update` brings it to those who already have the list, and WSL tabs you open from then on are in it. `tern`, `tern uninstall` and
`uninstall` cover both places. If you take the list out in Tern for Windows, `update` leaves it out until you run `tern install` again.

### Round ends

The labels and gauges of the card can have round ends. They are two characters that most fonts lack, and a terminal that has them
nowhere shows boxes.

- **Ghostty, kitty, WezTerm, the terminal of VS Code and Windows Terminal** (1.21 or newer) draw them by themselves. An older one may not,
  so `install` asks there too.
- **In other terminals only you can see it.** `install` shows a sample and asks whether its ends are round. LitPi keeps the answer for this
  terminal. If you see boxes, change the terminal as below, run `install` again and answer once more. Without the questions,
  `install --yes --round-ends round` turns them on and `--round-ends square` turns them off.
- **On macOS** a terminal uses only the font that is set in it, so LitPi adds none, and the ends stay square until you answer. In iTerm2 turn
  on "Use built-in Powerline glyphs" under Settings > Profiles > Text; no font is needed. For Terminal run
  `brew install --cask font-meslo-lg-nerd-font`, then pick "MesloLGS Nerd Font" under Settings > Profiles > Text. Any complete
  [Nerd Font](https://www.nerdfonts.com) does.
- **On Linux** a terminal can take the characters from any installed font. When there is no icon font, `install` and `update` add
  `SymbolsNerdFontMono-Regular.ttf` and its licence to `~/.local/share/fonts`. They come from the
  [Nerd Fonts](https://github.com/ryanoasis/nerd-fonts) release on GitHub and are checked before they are used. LitPi replaces no font, and
  `uninstall` takes out only what it added.
- **On Windows** Windows Terminal does not always give its name, for example in a window that Windows opened for another program, or in WSL.
  Then the ends stay square until you ran `install` and answered. In WSL LitPi adds no font, because the terminal uses those of Windows.
- **Over SSH** LitPi cannot know the terminal in front of you, unless it is one like kitty or Ghostty that gives its name. The ends stay square
  until you ran `install` on that machine and answered.

`LITPI_HUD_GLYPHS=square` or `round` decides it without a question; `square` also keeps the font from being added. `lit doctor` says which
ends you get, why, and what would change it.

## Extra skills

Decks, Word and Excel files, figures, web pages, films and 3D scenes come from a separate collection,
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills). When you ask for one, the agent says what it would add
and where, and adds it only after your yes. After a no it does not ask again in that session.

```bash
npx @litfamily/litpi@latest extensions list                   # the 17 skills, and which are there
npx @litfamily/litpi@latest extensions install lit-docx       # one of them
npx @litfamily/litpi@latest extensions install --all --yes    # all, about 40 MB
npx @litfamily/litpi@latest extensions update                 # the newest of those LitPi added
npx @litfamily/litpi@latest extensions remove lit-docx        # take one out
```

They go to `~/.agents/skills`, which other agent programs read too. `extensions update` and `extensions remove` touch only
what LitPi put there. A copy you changed is moved to `~/.litpi/put-aside`, and a folder of your own stays as it is. Adding a skill
needs git and a network. Rendering 3D scenes needs Blender, which is not included.

## What it writes

- `plans/` and `HANDOFF.md` in your project, when you ask for a plan or a note.
- `~/.litpi`, which holds the state of a running plan, outside your project. In it, `pictures` has the copies for `lit undo`, and
  `put-aside` the files an undo moved away and the added skills you had changed. LitPi never empties `put-aside`; delete what
  you no longer need. `extensions.json` lists the skills LitPi added, or that you did not want them, and `fonts.json` the font files.
- `~/.litpi/tern`, one small file for each session in a pane of the Tern terminal: the pane, the folder's name, the state, the question asked, the
  plan's count, the helpers and how full the context is. Only you can read it. It is also written while you have not answered whether you want
  the list, but not after a no, and not inside a program such as tmux. It goes when the session ends. After a crash it stays until a chat with
  LitPi starts and the file is a day old. `uninstall` takes out all of these files with the last program that had LitPi.
- The plugin `litpi` in Tern's own folder for plugins, if you said yes to [the list](#the-list-in-terns-sidebar).
- On Linux the icon font and its licence in your font folder, if there was none. See [Round ends](#round-ends).
- `~/.agents/skills`, one folder for each skill you said yes to.
- pi and oh-my-pi keep the package itself where they keep every package. The installer calls their own commands for that.

LitPi has no dependencies, runs no install script and sends nothing anywhere by itself.
