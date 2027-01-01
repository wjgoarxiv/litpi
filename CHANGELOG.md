# Changelog

## 0.1.12 - 2027-01-02

- In WSL the list of chats now also goes into Tern for Windows. That program draws the WSL tabs but loads only the plugins of Windows, so the
  list never showed there, and a chat in WSL did not learn which pane it is in. Now one yes puts it into both, and `update` brings it to those
  who already have the list. Open a new WSL tab to see it. `tern`, `tern uninstall` and `uninstall` cover both places.

## 0.1.11 - 2027-01-01

- `lit start work order-page` finds `plans/order-page.md` or `plans/2027-01-01-order-page.md` by its name alone.
- Tern's list also shows chats in its second and later windows.

## 0.1.10 - 2027-01-01

- When rows of the running plan wait with a `BLOCKED:` or `IMPOSSIBLE:` line, the card says how many beside its count: `3/22 · 18 blocked`.
  Tern's list says it too. A narrow card leaves it out first. In Tern a card with such rows shows the sunset only when it is very wide.
- A LitPi skill opened by its command, such as `/skill:litpi-plan`, now shows the LIT picture with its name for a few seconds, as a `lit`
  prompt does. In oh-my-pi that counts in the middle of a sentence too. Before, only the card changed. A session you resume does not show the
  picture again.
- New: a list of your chats in the sidebar of the Tern terminal. It shows every pi and oh-my-pi chat of the window with its step and the
  plan's count, or the question it asks and how long it has waited. The ones that wait for you stand at the top, a press goes to the chat, and
  "Next chat that needs me" in Tern's command palette goes from one to the next. Where Tern is found, `install` and `update` ask once, and
  the usual answer is no. `npx @litfamily/litpi@latest tern install` adds the list later, `tern uninstall` takes it out, and `uninstall` does
  so too. It is not on phones, and an install in WSL cannot add it to Tern for Windows.
- Each session in a pane of Tern keeps a small file under `~/.litpi/tern` for that list, readable only by you, and removes it when it ends.
  None is written after you said no to the list, or inside a program such as tmux. What a crash left goes after a day, when a chat starts, and
  `uninstall` removes the rest.
- While the agent works and no tool runs, a fire word such as `igniting` stands on the card, and in the working text of pi and oh-my-pi. Each
  run has another one, and what a tool says about itself stays. `lit spinner off` gives the program its own word back.

## 0.1.9 - 2026-12-31

- In the Tern terminal, oh-my-pi's line below the input takes one row whenever the chat has room for it. A row longer than the input grows to
  both sides, with the input in its middle. Before, it took two rows even in a wide window.
- In Tern's Console chat style the card and that line are now as wide as the input, not as the whole window, and the line no longer runs into
  the bar under the input.
- Other terminals show what they did.

## 0.1.8 - 2026-12-31

- In the Tern terminal, oh-my-pi's card and the line below the input now look as they do in other terminals: the same frame, pills, gauges,
  sunset and sea on the same grid of letters. Both are written in the font you chose for Tern.

## 0.1.7 - 2026-12-30

- The README says how the card shows in the Tern terminal.

## 0.1.6 - 2026-12-30

- In the Tern terminal, oh-my-pi cut the card and the line below the input at the right and laid a "fallback" badge over them. Now both fit
  their box at every width, down to a phone, dark or light. The card has the frame, the pills and the sunset it has in other terminals, and
  moves as they do while work runs: badges, comet, stars and sea. It says the stages, the plan's count and next task, the running tool with
  its time, helpers, skills, context, branch and model. The line below the input says version, model, context, `handoff@N%`, the 5-hour and
  weekly limits with the time until each starts again, the branch and your last request, with gauges, and goes on in a second row where one is too narrow. In a low window each
  keeps one row. Costs and the count of changed files show in other terminals only. The LIT picture
  is whole too. Other terminals, tmux and pi show what they did.

## 0.1.5 - 2026-12-29

- The card shows a badge for every skill that opens: your own skills and the extra ones too, those opened with `/skill:name`, and `lit now`.
  Before, only the skills behind the other `lit` words had one.

## 0.1.4 - 2026-12-29

- `install` and `update` failed for pi with `EALLOWSCRIPTS` where `allow-scripts` is set for npm and npx is one that hands it on, such as that
  of npm 11.16. Typed by hand `pi install` worked. Now both do. Your npm settings stay as they are.

## 0.1.3 - 2026-12-29

- Right after a release, `install` and `update` could leave the older version in and still call it done, because npm trusts its list of
  versions for some minutes. They now ask for a fresh list, and say so when an older version is still there.
- `install` asks about the round ends in every terminal, also when a program failed and in Windows Terminal, whose old versions do not draw
  them. If you answer no, the ends stay square there.
- `install --yes --round-ends round` turns the round ends on without a question, `--round-ends square` turns them off.
- When a program fails, its row names the reason and the version that is still in, and the card gives the program's own command to try. A
  program that ends with an error although the newest version is in counts as done, and the error is shown.
- On Windows the installer no longer picks a file named `pi` or `omp` that Windows cannot start when it stands before the real program on the
  PATH.

## 0.1.2 - 2026-12-29

- In a terminal, the commands of `npx @litfamily/litpi` have screens: cards for the questions, a dial for the handoff note, the plan
  and the work with a clock. Elsewhere the plain lines stay, and `ROUND_ENDS:` is a new one.
- `install` also asks how answers should be worded and which model the helpers use, or takes `--style` and `--helper-model`. The model you
  talk to stays your own choice in pi or oh-my-pi.
- `lit style eli5` and `lit style asd-ste100` make answers simpler or plainer, `lit style off` ends that.
- The LIT picture of the LitFamily stands above the card when a session opens, and for a few seconds when a `lit` prompt starts a skill.
- The round ends of the labels work in more terminals, also over SSH, in tmux and in WSL. `install` asks whether you see them, LitPi keeps
  the answer for each terminal, and `lit doctor` says what to set where they are missing. On Linux a small icon font is added if there is none.
- In Windows Terminal the card writes `git` before the branch. The sign it had there showed as a box.

## 0.1.1 - 2026-12-29

- LitPi works as in 0.1.0. This version was built and sent to npm by the repository's own workflow, so npm shows the commit it
  comes from (provenance). `npm audit signatures` checks that.
- The README shows the npm version, the downloads and the stars.

## 0.1.0 - 2026-12-29

First public version. It works in pi and in oh-my-pi:

- `lit <task>` and 30 more words that each open one skill. `lit help` lists them.
- `lit plan` and `lit start work`: a plan file with rows that the agent works through, with a check for each row.
  After the plan is written, `yes` starts it. A new version number waits for `lit approve x`, like a push.
- A plan says what happens when a new command could overwrite or delete your data, and a review keeps lost data a must
  fix even when it was already known.
- `lit undo` puts the project's files back as they were before the last plan. It shows a list first, `lit undo yes` does it, and
  every file it replaces or takes away is moved to `~/.litpi/put-aside`. Commits and pushes stay.
- While a plan runs, pushes, releases and similar steps wait for your answer, and secrets are refused. When the computer's
  clock is set back during a run, every script the run starts is read, also one that looks older than the run.
  A name that the command itself gave to another program, by an alias, `hash` or a new `PATH`, is judged by that program.
  A script that is named through `$PWD` is judged like the same script named by `./`. Where the command changes `PWD`, it waits.
  A script the run wrote is also read when its name is one that every JavaScript object has, such as `constructor`.
  A script is read in the folder where it really runs: after `env -C`, in a function, after `eval` and behind a link.
- In oh-my-pi the guard also reads what does not go through the shell: a commit of the `commit` helper follows the plan like
  `git commit`, and writing through `ssh://`, a debugger start, a rename out of the project, and clicks on web pages other than
  your own local ones are judged too.
- An approved step that reaches its time limit ends with everything it started, on Windows too.
- `npx @litfamily/litpi install` puts LitPi into pi, oh-my-pi or both by their own commands, after it showed them. `update`,
  `uninstall` and `doctor` go with it, and `install --agent` prints a guide for a coding agent.
- 17 more skills for decks, documents, figures, films, web pages and 3D scenes, added only after a yes: offered once at the end
  of the install, or one at a time in a session. `extensions update` and `remove` touch only what LitPi added.
- `lit handoff`; the plan's current row comes back after the conversation was shortened.
- A card above the input that moves while the agent works and shows the step, the running tool, the helpers, the skills, the next
  row and what waits for you; a review from five sides; and `lit doctor`.
- A status line under the input: the model, the context, the five-hour and weekly limits of a Claude plan, git and
  your last words.
- `lit handoff auto on 40`: the agent writes `HANDOFF.md` by itself at that much of the context, and reads it again after `/compact`.
- After a `lit` word the agent answers in the language you wrote in.
- `lit now` says in a few lines where this session stands and what you have to do. You can also just ask "what's next?" or
  "현재 상황은?" without `lit`. In a session that has done nothing yet, it shows the open plans and the note of the folder.
  `lit adhd` is the same, and `lit now detail` shows every open plan and each waiting step.
