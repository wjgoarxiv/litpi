<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily cover in a sunset look: a terminal frame with a plan at 2/3, a git push that waits, a striped sun, and PI lit in the row of product names." /></picture></p>

<h1 align="center">LitPi</h1>
<p align="center"><strong>Keep the work lit.</strong></p>

<p align="center">LitPi is an add-on for <a href="https://www.npmjs.com/package/@earendil-works/pi-coding-agent">pi</a> and <a href="https://www.npmjs.com/package/@oh-my-pi/pi-coding-agent">oh-my-pi</a>. It lets the agent work through a written plan to the end, and holds a push or a release until you say yes.</p>

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litpi"><img src="https://img.shields.io/npm/v/@litfamily/litpi?color=FF6337&amp;label=npm" alt="npm version" /></a>
<a href="https://www.npmjs.com/package/@litfamily/litpi"><img src="https://img.shields.io/npm/dm/@litfamily/litpi?color=D7F75B" alt="npm downloads per month" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
<a href="https://github.com/wjgoarxiv/litpi/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litpi?style=flat" alt="GitHub stars" /></a>
</p>

You ask an agent for something that takes ten steps. It stops after the third and asks whether to go on. You say yes,
look away, and find that it also pushed a half-finished branch.

With LitPi you type `lit plan` and your request. The agent writes the steps into a file, each with a check that passes or
fails. You read it and answer `yes`. From there it does one step after another and ticks each one when its check passed.
When it reaches a push, that command waits in a list and the other steps go on.

<p align="center"><a href="#pi-alone-and-pi-with-litpi">pi and LitPi</a> &nbsp; <a href="#install">Install</a> &nbsp; <a href="#quick-start">Quick start</a> &nbsp; <a href="#what-you-can-see">What you can see</a> &nbsp; <a href="#what-litpi-does-not-do">Limits</a> &nbsp; <a href="#check-update-remove">Update &amp; remove</a> &nbsp; <a href="./docs/reference.md">Reference</a> &nbsp; <a href="./README_ko-KR.md">한국어</a></p>

## pi alone, and pi with LitPi

pi is small on purpose. Its README says that it "skips features like sub-agents and plan mode", and its safety page that it
"does not ask for approval before every tool call". It invites you to add a package for what you miss. LitPi is such a
package, for long jobs.

Here the agent makes the same calls in the same project. The last row of the plan is a push:

<table>
<tr><td valign="top"><img src="./docs/assets/pi-alone.webp" width="860" alt="pi alone: git push runs at once, the new branch is on the server, and row 3 is ticked." /><br /><b>pi alone</b> · the push runs as soon as the agent calls it</td></tr>
<tr><td valign="top"><img src="./docs/assets/pi-with-litpi.webp" width="860" alt="pi with LitPi: git push did not run and waits as step 1. The card says YOUR TURN, task 2/3, and names lit approve x and lit deny." /><br /><b>pi with LitPi</b> · the push waits for <code>lit approve x</code></td></tr>
</table>

<p align="center"><sub>Both are real screens of pi 1.11.0. A stand-in model sends the calls, so that they are the same.</sub></p>

| When… | pi alone | With LitPi |
| --- | --- | --- |
| the agent stops with steps left | It waits for your next message | LitPi sends it on to the next open row |
| it calls a push, a release or a delete outside the project | The command runs | While a plan runs, it waits for your word |
| it opens a file such as `.env` or a private key | The file is read | While a plan runs, it is refused |
| it says "done" | You check | Each row names its check, and is ticked after it passed |
| you do not like the result | You put the files back with git or by hand | `lit undo` shows the list, `lit undo yes` puts them back |
| the conversation was shortened | You explain where you were | The current row comes back, and `lit handoff` leaves a note |
| you come back and lost track | You scroll up | `lit now` says where it stands and what you do |
| you want a second look | You ask in your own words | `lit review` looks from five sides |

oh-my-pi has helpers of its own. There LitPi adds the plan, the waiting list, the undo and the card.

## Install

You need Node.js 22.19 or newer, git, bash, and pi or oh-my-pi with a model signed in. LitPi was checked with pi 1.12.0
and oh-my-pi 19.8.16 on macOS. On Windows it needs the bash of Git for Windows, and it has not been checked there as a whole.

```bash
npx @litfamily/litpi@latest install
```

It looks for pi and oh-my-pi and asks which of the two you want, when the agent should write a handoff note by itself, how it should
word its answers, which of your connected providers and models the helpers of a review use, and whether to add the skills for decks, documents and films. Press Enter
for the usual answer. The model you talk to stays the one you chose in pi or oh-my-pi. Then it shows the commands it is going
to run, which are the programs' own (`pi install`, `omp plugin install`). `npx @litfamily/litpi@latest install --dry-run`
only shows the commands. If pi runs LitPi from a folder now, the published package takes its place.

Are the labels of the card square in your terminal? `npx @litfamily/litpi@latest install --yes --round-ends round` makes them round. If you
then see boxes, use `square` instead of `round`; [Round ends](./docs/reference.md#round-ends) says what your terminal needs.

Start the program again and type `lit doctor`. It lists what LitPi needs and names what is missing.

**Let your agent do it.** Paste this into a coding agent:

```text
Run "npx @litfamily/litpi@latest install --agent" and follow the guide it prints. Show me the plan and ask before you install.
```

It looks first with `--dry-run`, asks you, and after your yes runs `npx @litfamily/litpi@latest install --yes`. That yes does not cover
the extra skills; they need their own.

## Quick start

Open pi or oh-my-pi in a project and type:

```text
lit plan add a --json flag to the export command, with a test
```

The plan appears in `plans/`. Read it, change it as you like, and answer `yes`, or type `lit start work`. For a small job
skip the plan: `lit fix the date bug in src/dates.js` writes a failing test, fixes the bug and shows that the test passes.

When you are done for the day, type `lit handoff`, and the agent leaves a note for the next session. When you lost track,
type `lit now`. A prompt without `lit` runs as usual. A message that only asks where things stand, such as "what should I
do now?", gets the `lit now` answer too.

## What you can type

| When you want to… | Type | What you get |
| --- | --- | --- |
| Get one thing done and checked | `lit <task>` | A failing test, the change, and the proof |
| Think before building | `lit plan <task>` | A plan in `plans/`, then a question whether to start |
| Let the plan run | `yes`, or `lit start work` | One row after another, then one list of what waits |
| Find out how a plan could fail | `lit crucible plans/<name>.md` | The likely ways it fails, before it starts |
| Clear up a vague idea | `lit interview <idea>` | Questions until the goal is clear |
| Have a change reviewed | `lit review` | A review from five sides |
| Find the cause of a failure | `lit debug <what happens>` | The cause, then the fix |
| Get an answer with its sources | `lit research <question>` | The answer, with links |
| Stop for today | `lit handoff` | A note with decisions and the next step |
| See where things stand | `lit now` | What is done, what runs, and what you do now |
| Read simpler answers | `lit style eli5` | Small words, short, until `lit style off` |

`lit help` lists all of them. [More on each word](./docs/reference.md#the-words)

## What you can see

A card stands above the input and moves while the agent works. It names the step, the running tool, the next row, the
context you have used and the branch. Its frame turns amber when something waits for you.

In the Tern terminal, oh-my-pi draws the card and the line below the input with Tern's own parts, in the font you chose for
Tern. They look as they do in other terminals, also on phones connected to that computer, with nothing more to install.
pi shows the same card there as in any terminal.

Tern can also list your chats in its sidebar: each pi and oh-my-pi chat of the window, its step or the question it asks, and
how long it has waited for you. `install` asks whether you want it, and `npx @litfamily/litpi@latest tern install` adds it
later. [More on the list](./docs/reference.md#the-list-in-terns-sidebar)

<p align="center"><img src="./docs/assets/card-states.webp" width="860" alt="Three cards of the same plan. WORK: row 2 is next and the agent is thinking. YOUR TURN: one step waits, with lit approve x and lit deny. DONE: all 3 rows are done." /></p>

A status line under the input shows the model, the context, git, and the five-hour and weekly limits of a Claude plan.
[Reading the card and the line](./docs/reference.md#the-card-and-the-status-line)

## Let it run while you are away

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/lit-route.en.dark.webp" /><img src="./docs/assets/lit-route.en.light.webp" width="900" alt="You type lit plan and lit start work. The agent does the rows one by one while the guard reads each command. A git push goes to the waiting list, and lit approve x runs it." /></picture></p>

When a plan starts, LitPi first copies the project's files to a place of its own. Then it reads each command before it
runs. Editing files, running tests and reading the git history pass. Pushes, releases, tags, commits the plan did not
announce and deletions outside the project wait for you. Files that LitPi knows by
their name to hold secrets, such as `.env`, are refused.

| You type | What happens |
| --- | --- |
| `lit approve` | runs the waiting steps, except those marked `[x]` |
| `lit approve x` | runs all of them, also the ones marked `[x]`, such as a push |
| `lit deny` | drops them; the agent goes on without them |
| `lit pause`, `lit resume` | stops the run, and goes on with it |
| `lit undo` | shows which files would go back; `lit undo yes` does it and deletes none |

A step that cannot be done gets its reason written under it, and the work goes on with the next one. If a whole turn
changes nothing in the plan, LitPi pauses, so it cannot go round in circles.
[Everything about a run](./docs/reference.md#a-running-plan)

## What LitPi does not do

- **It does not change the model.** The answers are as good as the model you chose. LitPi changes how the work is run and
  what may happen without you.
- **The guard is a safety net.** It is made for an agent that means well. A program built to hide what it does can get
  past it, and without a running plan it does nothing. [What it reads](./docs/reference.md#what-the-guard-reads)
  · [Report a way past it](./SECURITY.md)
- **Undo ends at your computer.** Files go back; a commit stays, and so does a push.
- **It uses tokens.** The agent reads a plan and its instructions, and each helper of a large review is a session of its own.

## Extensions

Decks, Word and Excel files, figures, web pages, films and 3D scenes come from a separate collection,
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills). When you ask for one, the agent says what it would add
and where, and adds it only after your yes. You can also add them yourself:

```bash
npx @litfamily/litpi@latest extensions list                   # the 17 skills, and which are there
npx @litfamily/litpi@latest extensions install lit-docx       # one of them
npx @litfamily/litpi@latest extensions install --all --yes    # all, about 40 MB
```

They go to `~/.agents/skills`, which other agent programs read too. `extensions update` and `extensions remove` touch only
what LitPi put there. A copy you changed is moved to `~/.litpi/put-aside`, and a folder of your own stays as it is.

## Check, update, remove

```bash
npx @litfamily/litpi@latest doctor      # is everything in place?
npx @litfamily/litpi@latest update      # bring the newest version
npx @litfamily/litpi@latest uninstall   # take it out of pi and oh-my-pi
```

After an update, quit the program and start it again. `uninstall` takes the list out of Tern too. It leaves your plans,
`~/.litpi` and the added skills, and says so. LitPi has no dependencies, runs no install script and sends nothing anywhere by itself. `install` and `update`
fetch the package from npm and, on Linux without an icon font, [one from GitHub](./docs/reference.md#round-ends).
[What it writes, and where](./docs/reference.md#what-it-writes)

## Learn more

| Page | What it covers |
| --- | --- |
| [The words](./docs/reference.md#the-words) | What each `lit` word does, and how the two programs differ |
| [A running plan](./docs/reference.md#a-running-plan) | What waits, what the guard reads, and `lit undo` |
| [The card and the status line](./docs/reference.md#the-card-and-the-status-line) | Every field, and the settings |
| [Release history](./CHANGELOG.md) | What changed per version |

## LitFamily

LitPi belongs to LitFamily, a set of add-ons for coding agents that each work on their own. The
[LitFamily page](https://github.com/wjgoarxiv/litfamily) shows the others side by side.

LitPi is released under the [MIT license](./LICENSE). The names and logos are covered by the [trademark policy](./TRADEMARK.md).
