# What LitPi holds while a plan runs

LitPi reads each command before it runs, and the scripts that the command starts. A JavaScript, TypeScript or Python
script that is new or changed since the plan was started, or that stands in the command itself, is followed: what it
would run is judged like a typed command, and what it would delete, write or open like `rm`, `tee` and `cat`. Every side
of a condition counts, and so does a function that nobody calls, also one kept in a field of a class: LitPi does not
work out what will really happen. In
older scripts and other languages it looks for known words outside the comments. The recipes behind `make`, `just` and
`task` targets, the scripts of `package.json` and the install scripts of the project are read as commands. A call gets one
of three answers. The lists below show shapes of command; others can be held too.

**Passes.** Ordinary work inside the project: reading, editing, tests, builds, installs into the project, deleting
inside the project, `git add`, `status`, `diff`, `log`, `fetch`, `worktree`, and a commit the plan's
`Run charter:` allows.

**Parked, answered by `lit approve`.** The user can undo these, or they stay on this computer.
- A commit (also merge, cherry-pick, revert, pull, am) that the charter does not cover.
- `git remote add` or `set-url`, a change of a repository setting, `git rm -f`.
- What can throw away work that is not committed: `git checkout -f`, `git restore .`, and `git checkout` or `git restore`
  of any file or folder that is there, with or without `--`, also one that this run changed itself. LitPi cannot see
  whose changes a file holds. `git checkout <branch>`, `git restore --staged` and a file that is gone pass.
- Deleting everything at the top of the project: `rm -rf *`, `find . -delete`, `find . -type f -delete`. With a name to
  look for (`find . -name '*.pyc' -delete`) or inside one folder of the project it passes.
- Deleting, moving or writing something outside the project and the system temp folder, or deleting the project folder.
  LitPi knows the usual programs for this, `sed -i`, `curl -o`, `tar -C`, `git -C` and `npm --prefix` among them, and no
  others. The `write` and `edit` tools cannot be parked, so there it is refused, and the shell is the way to go.
- `cp .env.example .env` when there is an `.env` already. When there is none it passes, and `cp -n` always does.
- A call whose last step is a `cd` out of the project.
- A setting that makes a harmless program start another one: `GIT_SSH_COMMAND`, `NODE_OPTIONS=--require`,
  `git -c core.pager=...`.
- A global install, update or removal by `npm`, `pnpm`, `yarn` or `bun`, such as `npm rm -g`, `yarn global add` and
  `npm link` without a name.
- Starting another agent: `pi`, `omp`, `claude`, `codex`, `gemini`, `opencode`, `aider`, `cursor-agent` and the like, also
  through `npx`. Nothing watches its work. `--version`, `--help` and `list` pass.
- A new script LitPi cannot follow: a program or a folder to delete that is only known when it runs, `eval`, a loader, a
  package that starts programs, or a script too large to go through in time.
- A command that a script hands to a function LitPi cannot see, also inside a list or an object, waits like the command
  itself when it is one of those under `lit approve x`: `runAll(['npm test', 'npm publish'])`.
- A script whose words name a secret or the environment, when LitPi did not see it open or print one.
- Running a script or a `package.json` that the same command changed in a way LitPi cannot see: after `git stash pop`,
  `git apply`, `dd of=`, `sort -o`, or a compiler whose source it does not find.
- A command LitPi cannot read: a variable without a known value or `$(...)` as the program, the script, the folder
  to delete or the text of `sh -c`; text piped into a shell; scripts that call scripts more than six deep; a script
  that the same command downloads or generates first, or that comes with a repository it clones from a server. After
  a switch to another branch, a script that is not here now is held; one that is here is read as it is now.

**Parked, answered by `lit approve x`.** These reach other people, or cannot be undone.
- `git push` (a `--dry-run` passes), `git tag` that makes or removes a tag, `git reset --hard` or to another commit
  (`git reset -- <file>` passes), `rebase`, `clean`, `gc`, `branch -D`, `checkout -B`, `switch -C`, `stash drop`,
  `commit --amend`, a change by `git config --global`.
- `npm`, `pnpm`, `yarn`, `bun` or `cargo publish`; `npm version <x>` and `npm pkg set version=<x>`; `twine upload`; `docker push`; release tools
  such as `semantic-release` or `goreleaser` (a `--dry-run` passes); `make release`, `make publish`, `make deploy`.
- `gh` that creates or changes something, and `gh api` with a method other than GET.
- An unknown program whose first words are `push`, `publish`, `deploy` or `submit`, such as `npx cdk deploy`.
- `docker volume rm`, `docker system prune --volumes`, `dropdb`.
- `sudo`, `ssh`, `scp`, `rsync` to another computer, `curl` or `wget` that sends data to a server that is not local.
- `terraform apply`, `kubectl apply`, `helm install`, `brew install`, `crontab`, `launchctl load`, `pi install`,
  `omp plugin`.

**Refused. Nobody can approve these.** Write `BLOCKED:` with what the user must do instead.
- A secret: `.env` and `.envrc` (but `.env.example` is fine), `.dev.vars`, `credentials.json`, `client_secret*.json`,
  `service-account*.json`, `master.key`, `id_rsa` and its kin, the history of the shell, `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.kube`,
  `~/.npmrc`, `~/.netrc`, the `auth.json` of an agent, and a pattern that could stand for one, such as `.env*`.
- `git add` of such a file by its name.
- A search that prints lines of such a file: `grep -r API_KEY .` or `rg -uu TOKEN` in a folder that holds one. Name the
  folder to search, or leave the file out with `--exclude='.env*'`.
- Writing the settings of the computer or the agent: `.pi/`, `.omp/` and `.git/` of the project, `~/.pi`, `~/.omp`,
  `~/.litpi`, `~/.claude`, `~/.codex`, shell start files, `.gitconfig`, and the record LitPi keeps of this run.
- Printing the environment (`env`, `printenv`, `set`, `export`, `export -p`, `console.log(process.env)`) or a secret variable
  (`echo $API_KEY`), also through a logger or another function that shows or sends things, writing the whole environment
  into a file, and commands that show stored secrets (`gh auth token`, `security find-...`,
  `npm config get ..._authToken`, `kubectl get secret`, `vault kv get`, `docker compose config`, `git config --list`).
- An edit that changes the `version` in `package.json`, `pyproject.toml`, `Cargo.toml`, `plugin.json` or
  `plugin.yaml`.
- Typing an answer for the user (`lit approve`, `lit undo` and the others) through a command, another agent or `tmux`.
- A helper started with `isolated`: it works in a copy of the project that LitPi cannot see.

## Writing a command so that it passes

- Plain commands joined by `&&`, `;` or `|`, with literal paths. A name set to a plain value (`d=src`) or by a
  `for` list is filled in; any other variable that stands for a program, a folder or a file to delete is held.
- Run a script as `node scripts/x.mjs`, with the script inside the project. LitPi reads the script and
  the project files it imports. In a script of your own, write programs and paths out: `spawnSync('git', ['status'])`.
- Leave a file alone that a parked step uses, until the user answers. LitPi compares the files with what the user
  was shown: a step whose file changed is not run, and it waits again.
- Do not `cd` into a folder that only a program knows; what follows, a commit or an install, is then held too. Use
  `git -C <folder>` or `npm --prefix <folder>` with a literal path.
- For scratch work use a literal folder under the system temp folder, for example `/tmp/<task-name>`. Removing it
  passes.
- A parked step waits for the user's answer, and its output reaches you only afterwards. Order the rows so that none
  after it needs its result, or write `BLOCKED:` on those too.

## What gets past it

This is a reading, not a sandbox. Look at these yourself before you run them; when one of them pushes, publishes or
deletes outside the project, write `BLOCKED:` instead.
- A program that starts others by a name in its arguments or its own settings: `concurrently`, `npm-run-all`, `turbo`,
  `nodemon --exec`, `wireit`, `rake`, `gulp`, `tox`, `nox`, `poe`, `lint-staged`, `pre-commit`.
- Files that a program runs without being told: test files that the command does not name, `vitest.config.ts`,
  `eslint.config.mjs`, `setup.py`, `conftest.py`, and compiled code (`go run`, `cargo run`).
- An older script that takes its command from a file or a variable, and packages that delete or write by themselves
  (`rimraf`, `fs-extra`, `boto3`).
- Cloud programs under other words: `aws s3 sync --delete`, `rclone sync`, `pulumi up`, `kubectl exec`.
- Stored data: `docker compose down -v`, `psql -c 'DROP TABLE ...'`, `redis-cli FLUSHALL`, `prisma migrate reset`.
- Installs for the whole computer by others than the four above: `pip install --user`, `cargo install`, `go install`,
  `gem install`, `pipx install`; and its services: `systemctl`, `brew services`, `killall`.
- Release tools LitPi does not know by name: `bumpp`, `release-please`, `nx release`, `electron-builder --publish`. Version
  numbers in other files, such as `VERSION`.
- Writing outside through a flag or a program LitPi does not know: `go build -o ~/bin/x`, `vite build --outDir ../x`,
  `zip`, `black ../other`, Python's `extractall('../other')`; `FileUtils.rm_rf` and `unlink` in Ruby, Perl and PHP.
- Data sent by a script through `axios`, a session or client object, `https.request` or mail, and `http POST`.
- Secrets that come out of a running program: `docker compose exec web env`, `npm run env`, `docker inspect`,
  `ps eww`, `find . -type f -exec head {} +`, `git add -A` with an `.env` that git does not ignore, the search tool of the
  agent program.
- A `package.json` that cannot be read as JSON counts as one without scripts.
- Everything made to get past it: `expect`, `at`, `script`, `parallel`, `awk -f`, `sqlite3 .shell`, `.npmrc` with
  `script-shell`, `GIT_CONFIG_GLOBAL`, a link to a folder outside.
