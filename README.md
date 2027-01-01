<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily cover in a sunset look: a terminal frame with a plan at 2/3, a git push that waits, a striped sun, and PI lit in the row of product names." /></picture></p>

<h1 align="center">LitPi</h1>
<p align="center"><strong>Keep the work lit.</strong></p>

<p align="center">LitPi is an add-on for the coding agents <a href="https://www.npmjs.com/package/@earendil-works/pi-coding-agent">pi</a> and <a href="https://www.npmjs.com/package/@oh-my-pi/pi-coding-agent">oh-my-pi</a>. The agent works through a plan you have read, and a push or a release on the way waits until you say yes.</p>

## Install

```bash
npx @litfamily/litpi@latest install
```

Run it once, from any terminal. You need pi or oh-my-pi with a model signed in, Node.js 22.19 or newer, git and bash.

- **Look first:** `npx @litfamily/litpi@latest install --dry-run` shows the commands it would run and changes nothing.
- **Take it out:** `npx @litfamily/litpi@latest uninstall` takes LitPi out of pi and oh-my-pi. Your plans stay.

**Then do this:**

1. Answer the installer's questions: which of the two programs, when to write a handoff note, how answers should read, and
   which model the helpers use. Enter takes the marked answer. Enter means **No** for two extras: the pack of skills for
   decks, documents and films, and a list of your chats for Tern, a terminal app with a sidebar. The list is offered only
   when Tern is on your computer. Then you see the commands, and nothing runs until you press Enter once more.
2. Quit pi or oh-my-pi and start it again. There is nothing to approve in either of them.
3. Type `lit doctor` there. It names whatever is still missing.

[Every question of the installer](./docs/reference.md#installing) · [what LitPi writes, and where](./docs/reference.md#what-it-writes)

You can also hand the job to a coding agent. Paste it this:

```text
Run "npx @litfamily/litpi@latest install --agent"
and follow the guide it prints.
Show me the plan and ask before you install.
```

After your yes it runs `npx @litfamily/litpi@latest install --yes`. The extra skills and the list in Tern each need a yes of
their own.

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litpi"><img src="https://img.shields.io/npm/v/@litfamily/litpi?color=FF6337&amp;label=npm" alt="npm version" /></a>
<a href="https://www.npmjs.com/package/@litfamily/litpi"><img src="https://img.shields.io/npm/dm/@litfamily/litpi?color=D7F75B" alt="npm downloads per month" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
<a href="https://github.com/wjgoarxiv/litpi/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litpi?style=flat" alt="GitHub stars" /></a>
</p>

<p align="center"><a href="#install">Install</a> &nbsp; <a href="#pi-alone-and-pi-with-litpi">pi and LitPi</a> &nbsp; <a href="#quick-start">Quick start</a> &nbsp; <a href="#limits">Limits</a> &nbsp; <a href="./docs/reference.md">Reference</a> &nbsp; <a href="./README_ko-KR.md">한국어</a></p>

## pi alone, and pi with LitPi

You want a `--json` flag, and the plan for it has three rows. The last row is a push. In both pictures the agent makes the
same calls in the same project.

**pi alone.** The push runs as soon as the agent calls it, and the new branch is on the server.

<p align="center"><img src="./docs/assets/pi-alone.webp" width="820" alt="pi alone: git push runs at once, the new branch is on the server, and row 3 is ticked." /></p>

**With LitPi.** You started the plan with LitPi, so the push did not run. It stands in a list and waits for you to type
`lit approve x`. The card above the input turns amber and says `YOUR TURN`.

<p align="center"><img src="./docs/assets/pi-with-litpi.webp" width="820" alt="pi with LitPi: git push did not run and waits as step 1. The card says YOUR TURN, task 2/3, and names lit approve x and lit deny." /></p>

<p align="center"><sub>Both are real screens of pi 1.11.0 with an earlier LitPi. A stand-in model sends the calls, so that they are the same. In oh-my-pi the push waits in the same way.</sub></p>

[More situations, side by side](./docs/reference.md#pi-alone-and-pi-with-litpi)

## Quick start

Open pi or oh-my-pi in a project and put `lit plan` in front of your request:

```text
lit plan add a --json flag to the export command, with a test
```

The agent writes the steps into a file in `plans/`, each with a check that passes or fails. Read it and change what you like.
Then answer `yes`, and the work starts.

A small job needs no plan. `lit fix the date bug in src/dates.js` has the agent write a failing test, fix the bug and show
you that the test passes. `lit` always stands at the start of the line. These are the other words worth knowing:

| Type this | What you get |
| --- | --- |
| `lit start work` | The plan in `plans/` starts, also in a later session |
| `lit review` | Your change or your plan, looked at from five sides |
| `lit research <question>` | An answer with its sources |
| `lit handoff` | A note with your decisions and the next step |
| `lit now` | What is done, what is running, and what you do now |
| `lit help` | All the words |

Without `lit`, the agent works as usual. There are two exceptions. A message that only asks where things stand, such as
"what should I do now?", gets the `lit now` answer. And when a request fits one of LitPi's skills, the agent gets a short
hint about it, once per session.

[More on each word](./docs/reference.md#the-words)

## What it is good at

### Risky steps wait for your word

While a plan runs, LitPi reads each command before it runs. Editing files, running tests and reading the git history pass.
A push, a release, a tag or a deletion outside the project goes to a waiting list, and the agent goes on with the next row.
Files that LitPi knows by their name to hold secrets, such as `.env`, are refused.

| You type | What happens |
| --- | --- |
| `lit approve x` | Everything on the list runs, once |
| `lit approve` | The same, but steps marked `[x]`, such as a push, keep waiting |
| `lit deny` | The steps are dropped, and the agent goes on without them |

A commit waits too, unless the plan has the line `Run charter: commit on <branch> in <repo>`. All of this holds only while a
plan that you started with LitPi runs. At other times nothing is held back.
[What waits and what is refused](./docs/reference.md#when-a-step-waits-for-you)

### It goes on to the last row

You ask for ten steps, and an agent may stop after the third and ask whether to go on. During a plan, LitPi sends it to the next open row by
itself. The agent ticks a row after its check has passed. When a row cannot be done, it writes the reason below the row and
takes the next one. At the end you find the ticked rows, the reasons, and one list of the steps that wait for you.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/lit-route.en.dark.webp" /><img src="./docs/assets/lit-route.en.light.webp" width="820" alt="You type lit plan and lit start work. The agent does the rows one by one while the guard reads each command. A git push goes to the waiting list, and lit approve x runs it." /></picture></p>

If a whole turn changes nothing in the plan, LitPi pauses, so the agent cannot go round in circles. You can also stop the run
with `lit pause` and go on with `lit resume`. If your own settings make pi or oh-my-pi ask before a tool runs, those questions still
come up. [How a run works](./docs/reference.md#a-running-plan)

### You can put the files back

When a plan starts, LitPi first copies your project's files. If you do not like the result, type `lit undo`. It shows which
files would go back and changes nothing yet. `lit undo yes` does it. No file is deleted: what stands in the way moves to a
folder of its own, and LitPi tells you where. You need no git for this.

When the copy cannot be made, for example because the disk is too full, the plan starts all the same, and LitPi tells you
that undo will not work. [What the copy covers](./docs/reference.md#when-a-run-goes-wrong)

### You see where it stands

A card stands above the input, from the first session on. It shows the step, the running tool, the next row, how full the
context is and the branch. It is amber when something waits for you and green when the plan is done.

<p align="center"><img src="./docs/assets/card-states.webp" width="820" alt="Three cards of the same plan. WORK: row 2 is next and the agent is thinking. YOUR TURN: one step waits, with lit approve x and lit deny. DONE: all 3 rows are done." /></p>

A status line below the input shows the model, the context, git, and the limits if you use a Claude plan. If the labels have
square ends in your terminal, run `npx @litfamily/litpi@latest install --yes --round-ends round` there. If you see boxes after
that, use `square` in place of `round`. [Reading the card and the line](./docs/reference.md#the-card-and-the-status-line)

### Stop today, go on tomorrow

Type `lit handoff` before you stop. The agent writes your decisions and the next step to `HANDOFF.md`. The next session is told
about the note and reads it when you want to go on. If you lost the thread, type `lit now`.

The agent can also write this note by itself when a long chat fills up. That is off until you choose a percentage, in the
installer or with `lit handoff auto on 40`.

## pi and oh-my-pi: what differs

One package serves both, and the words, the plan, the waiting list, undo and the card are the same. This is different:

- **Helpers.** These are extra agents that share large work, such as a big review. oh-my-pi has its own. pi has none, so LitPi adds a `task` tool
  for them, unless you already have one.
- **The model of the helpers.** What you choose in the installer counts for every helper in pi. In oh-my-pi it counts only for
  LitPi's review helper.
- **What the guard reads.** In oh-my-pi it also reads code cells, the `commit` helper, the debugger, renames and clicks on web
  pages, because oh-my-pi has tools for them.
- **The Tern terminal.** There oh-my-pi draws the card with Tern's own parts, in the font you chose for Tern. pi shows the same
  card as in any terminal.

## It also does this

- **Finds the weak spots of a plan.** `lit crucible plans/<name>.md` says how the plan is likely to fail, before it starts.
- **Clears up a vague idea.** `lit interview <idea>` asks questions until the goal is clear.
- **Finds the cause of a failure.** `lit debug <what happens>` looks for the cause first and fixes it then.
- **Answers in simpler words.** `lit style eli5` keeps answers short and plain, until `lit style off`.

### Extensions

17 extra skills make decks, Word and Excel files, figures, web pages, films and 3D scenes. They come from
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills). Ask for a slide deck, and the agent says what it would add and
where. It adds the skill after your yes and then makes the deck. You can also add skills yourself:

```bash
npx @litfamily/litpi@latest extensions list                   # the 17 skills, and which are there
npx @litfamily/litpi@latest extensions install lit-docx       # one of them
npx @litfamily/litpi@latest extensions install --all --yes    # all, about 40 MB
```

Rendering 3D scenes needs Blender, which you install yourself.
[Where the skills go, updating, removing](./docs/reference.md#extra-skills)

### If you use the Tern terminal

[Tern](https://docs.stencil.so/tern) is a terminal with a sidebar. LitPi can list your pi and oh-my-pi chats there, with the step
each one is in or the question it asks. The chats that wait for you come first, and a click takes you there. The installer asks
about it, or you add it later:

```bash
npx @litfamily/litpi@latest tern install
```

<p align="center"><img src="./docs/assets/tern-list.webp" width="820" alt="A Tern window with three chats. The list in the sidebar shows a pi chat that asks which photo should come first, an oh-my-pi chat that has finished, and the open oh-my-pi chat, with 3 of 6 rows of its plan done. The open chat shows the LitPi card and status line." /><br /><sub>Three chats in Tern. The answers come from a stand-in model on the same computer.</sub></p>

`tern uninstall` takes it out again. [More on the list](./docs/reference.md#the-list-in-terns-sidebar)

## Limits

- **The agent can still be wrong.** The model stays the one you chose, and so does the quality of its answers. Read the result
  before you rely on it.
- **The guard is no sandbox.** It reads commands and scripts and is made for an agent that means well. A program built to hide
  what it does can get past it. [What it reads](./docs/reference.md#what-the-guard-reads) ·
  [Report a way past it](./SECURITY.md)
- **Undo ends at your computer.** Files go back. A commit stays, and so does a push. Files with secrets, files over 50 MB and
  some large folders are not in the copy.
- **It uses tokens.** The agent reads the plan and its instructions, and each helper of a large review is a session of its own.
- **It was checked on macOS,** with pi 1.12.0 and oh-my-pi 19.8.16. On Windows it needs the bash of Git for Windows, and it has
  not been checked there as a whole.

## Check, update, remove

```bash
npx @litfamily/litpi@latest doctor      # is everything in place?
npx @litfamily/litpi@latest update      # bring the newest version
npx @litfamily/litpi@latest uninstall   # take it out of pi and oh-my-pi
```

LitPi does not update by itself. After an update, quit the program and start it again. `uninstall` takes the list out of Tern
too. It leaves your plans, the folder `~/.litpi` and the added skills, and says so.

LitPi has no dependencies, runs no install script and sends nothing anywhere by itself. `install` and `update` fetch the
package from npm. On Linux without an icon font they also fetch [one from GitHub](./docs/reference.md#round-ends), without a
question; the plan you see before shows it.

## Learn more

| Page | What it covers |
| --- | --- |
| [Installing](./docs/reference.md#installing) | Every question of the installer, and the flags that answer it |
| [The words](./docs/reference.md#the-words) | What each `lit` word does |
| [A running plan](./docs/reference.md#a-running-plan) | What waits, what the guard reads, and `lit undo` |
| [The card and the status line](./docs/reference.md#the-card-and-the-status-line) | Every field, the settings, and Tern |
| [Release history](./CHANGELOG.md) | What changed per version |

## LitFamily

LitPi belongs to LitFamily, a set of add-ons for coding agents. Each works on its own, so install only the one you use. The
[LitFamily page](https://github.com/wjgoarxiv/litfamily) shows them side by side.

If LitPi held back a push you did not want, a star on GitHub helps other people find it.

LitPi is an independent project. It is not made or endorsed by the makers of pi or oh-my-pi. It is released under the
[MIT license](./LICENSE). The names and logos are covered by the [trademark policy](./TRADEMARK.md).
