# Security

## How to report

Please do not open a public issue for a security problem. On the
[Security page](https://github.com/wjgoarxiv/litpi/security) of the repository choose **Report a vulnerability**. Only you
and the maintainers can read what you write there.

If the button is missing, open an [issue](https://github.com/wjgoarxiv/litpi/issues) that only asks for a private way to
report, without any detail of the problem.

Say what you did, what happened and what should have happened, with

- the version of LitPi (`lit doctor` shows it), and of pi or oh-my-pi,
- the operating system, and the version of Node.js or Bun,
- the smallest plan, command or script that shows it. Use made-up data, and take keys, names and private paths out.

There is no promised time for an answer. A fix comes with the next version; older versions get none of their own.

## What counts

- **A way past the guard.** While a plan runs, a push, a release, a deletion outside the project or the reading of a secret
  goes through without your word. Report it also when a well-meaning agent would hardly write such a command.
- An approved step that runs something else than what was shown, runs twice, or was approved by anything but your typing.
- `lit undo` that loses a file, or writes outside the project and `~/.litpi`.
- LitPi writing a secret into a file, a note or the conversation, or sending anything anywhere by itself.
- A package on npm that does not match this repository.

## What the guard is

The guard is a safety net for an agent that means well. It reads commands before they run; it does not lock the agent in.
A program built to hide what it does can get past it, and without a running plan it does nothing. For work you do not trust,
use a container or another account.
[What it reads](https://github.com/wjgoarxiv/litpi/blob/main/docs/reference.md#what-the-guard-reads) and
[what gets past it](https://github.com/wjgoarxiv/litpi/blob/main/skills/litpi-start-work/references/guard.md#what-gets-past-it) name
the limits we know. A limit that is named there is no secret: suggest a better way in a normal issue. A hole that is not named there is worth a
private report.

Problems of pi, oh-my-pi or a model belong to their own projects.
