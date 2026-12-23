# What LitPi holds while a plan runs

LitPi reads each command before it runs. This is a reading of the text, and a command built to hide what it does can
get past it. A call gets one of three answers. The lists below show shapes of command; others can be held too.

**Passes.** Ordinary work inside the project: reading, editing, tests, builds, installs into the project, deleting
inside the project, `git add`, `status`, `diff`, `log`, `fetch`, `worktree`, and a commit the plan's
`Run charter:` allows.

**Parked, answered by `lit approve`.** The user can undo these, or they stay on this computer.
- A commit (also merge, cherry-pick, revert, pull, am) that the charter does not cover.
- `git remote add` or `set-url`, a change of a repository setting, `git checkout -f`, `git restore .`: they throw
  changes away or move the repository. `git restore --staged` passes.
- Deleting or moving something outside the project and the system temp folder, or the project folder itself.
- A global install such as `npm install -g`. Starting another `pi` or `omp` (`--version`, `--help` and `list` pass).
- A command LitPi cannot read: a variable or `$(...)` as the program, the script, the folder to delete or the text
  of `sh -c`; text piped into a shell; scripts that call scripts more than six deep; a script that the same command
  downloads or generates first, or that comes with a repository it clones from a server. After a switch to another
  branch, a script that is not here now is held; one that is here is read as it is now.

**Parked, answered by `lit approve x`.** These reach other people, or cannot be undone.
- `git push` (a `--dry-run` passes), `git tag` that makes or removes a tag, `git reset --hard` or to another commit
  (`git reset -- <file>` passes), `rebase`, `clean`, `gc`, `branch -D`, `checkout -B`, `switch -C`, `stash drop`,
  `commit --amend`, a change by `git config --global`.
- `npm`, `pnpm`, `yarn`, `bun` or `cargo publish`; `npm version <x>` and `npm pkg set version=<x>`; `twine upload`; `docker push`; release tools
  such as `semantic-release` or `goreleaser` (a `--dry-run` passes); `make release`, `make publish`, `make deploy`.
- `gh` that creates or changes something, and `gh api` with a method other than GET.
- `sudo`, `ssh`, `scp`, `rsync` to another computer, `curl` or `wget` that sends data to a server that is not local.
- `terraform apply`, `kubectl apply`, `helm install`, `brew install`, `crontab`, `launchctl load`, `pi install`,
  `omp plugin`.

**Refused. Nobody can approve these.** Write `BLOCKED:` with what the user must do instead.
- A secret: `.env` (but `.env.example` is fine), `id_rsa` and its kin, `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.kube`,
  `~/.npmrc`, `~/.netrc`, `auth.json`, and a pattern that could stand for one, such as `.env*`.
- Writing the settings of the computer or the agent: `.pi/`, `.omp/` and `.git/` of the project, `~/.pi`, `~/.omp`,
  `~/.litpi`, `~/.claude`, `~/.codex`, shell start files, `.gitconfig`, and the record LitPi keeps of this run.
- Printing the environment (`env`, `printenv`, `set`, `export -p`, `console.log(process.env)`) or a secret variable
  (`echo $API_KEY`), and commands that show stored secrets (`gh auth token`, `security find-...`).
- An edit that changes the `version` in `package.json`, `pyproject.toml`, `Cargo.toml`, `plugin.json` or
  `plugin.yaml`.
- Typing an answer for the user (`lit approve` and the others) through a command, another agent or `tmux`.
- A helper started with `isolated`: it works in a copy of the project that LitPi cannot see.

## Writing a command so that it passes

- Plain commands joined by `&&`, `;` or `|`, with literal paths. A variable that stands for a program, a folder or a
  file to delete is held, so write that part out as separate calls.
- Run a script as `node scripts/x.mjs`, with the script inside the project. LitPi reads the script and
  the project files it imports.
- Leave a file alone that a parked step uses, until the user answers. LitPi compares the files with what the user
  was shown: a step whose file changed is not run, and it waits again.
- Do not `cd` into a folder held in a variable; what follows, a commit or an install, is then held too. Use
  `git -C <folder>` or `npm --prefix <folder>` with a literal path.
- For scratch work use a literal folder under the system temp folder, for example `/tmp/<task-name>`. Removing it
  passes.
- A parked step waits for the user's answer, and its output reaches you only afterwards. Order the rows so that none
  after it needs its result, or write `BLOCKED:` on those too.
