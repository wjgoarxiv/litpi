# Looking inside a running program

Use the project's own way to run things first (its test script, its start script). The flags below add information; they
do not replace the project's setup. A program that waits for a person does not return in your shell: close its input
(`< /dev/null`) and give the call a time limit. If your shell tool takes a timeout argument, set it. Otherwise put
`timeout 60` in front of the command where the program exists (on macOS it is `gtimeout`, and only after installing
coreutils, so ask first).

## Node

- Bun is another runtime and does not know most of the flags below. Under Bun use prints, `console.trace()` and
  `bun --help` for what it offers.
- `node --enable-source-maps file.js` puts the TypeScript line numbers in traces. `--trace-warnings` shows where a
  warning came from. `--stack-trace-limit=100` lengthens a cut trace.
- `node --unhandled-rejections=strict file.js` turns a forgotten rejection into a crash with a trace, which finds the
  missing `await`.
- `NODE_DEBUG=http,net node file.js` prints what Node's own modules do (`http`, `net`, `fs`, `child_process`...).
- A program that will not exit: add
  `setTimeout(() => console.log(process.getActiveResourcesInfo()), 5000).unref()`. It lists the timers, sockets and
  handles that keep it alive.
- Slow: `node --cpu-prof --cpu-prof-dir <temporary folder> file.js` writes a profile that a browser's dev tools can
  open. Without a viewer, time the parts with `console.time` and `console.timeEnd`.
- `--inspect-brk` needs a client to attach. Without one it just waits, so use prints and traces.
- With a TypeScript runner (`tsx`, `ts-node`), a breakpoint by line number may never fire because of source maps.
  Prefer prints or a `debugger;` statement, and remove it after.
- Watch mode and test runners that use workers run your code in another process than the one you attach to.

## Python

- `python3 -X dev script.py` turns on extra checks: warnings, the asyncio debug mode, and the fault handler.
  `PYTHONASYNCIODEBUG=1` alone gives the asyncio part (coroutines never awaited, slow callbacks). `-W error` turns
  every warning into an error.
- A hang or a crash without a trace: `python3 -X faulthandler script.py`. In code,
  `import faulthandler; faulthandler.dump_traceback_later(30, exit=True)` prints where every thread is after 30
  seconds and stops it.
- pytest: `pytest -x -vv path::test_name` runs one test and stops at the first failure; `--lf` repeats the last
  failures; `-s` shows prints. `--pdb` and `breakpoint()` open a prompt that your shell cannot answer, so leave them
  out. A `breakpoint()` left in the code hangs the run; `PYTHONBREAKPOINT=0` makes it a no-op.
- `traceback.print_stack()` inside a function shows who called it, which a plain print cannot.
- Slow: `python3 -m cProfile -s cumtime script.py` for the code, `python3 -X importtime -c "import pkg"` for a slow
  start.
- `asyncio.gather` raises the first error and leaves the rest running; `return_exceptions=True` collects all. A task
  made by `create_task` and not kept in a variable can be collected before it ends, and its error is lost.
- `py-spy dump --pid <pid>` shows the stack of a running process when the tool is installed. On macOS it needs more
  rights than a normal user has; ask before using `sudo`.

## Go

- `go test -run '^TestName$' -count=1 -v ./pkg` runs one test with no cache. `-race` finds data races.
  `-shuffle=on` finds tests that depend on order. `-count=200` repeats a test that fails rarely.
- A test that hangs: `-timeout 30s`. When it fires, Go prints the stack of every goroutine.
- A running program: `kill -QUIT <pid>` makes it print all goroutine stacks and exit. `GOTRACEBACK=all` shows them in
  a crash.
- A loop variable is shared between iterations before Go 1.22 (the `go` line in `go.mod` decides), and a `defer` in a
  loop runs at the end of the function. Both give a failure that looks random.
- Slow: `go test -run X -cpuprofile <temporary folder>/cpu.out`, then
  `go tool pprof -top <temporary folder>/cpu.out`.

## Rust

- `RUST_BACKTRACE=1` (or `full`) shows a trace with a panic. `cargo test -- --nocapture` shows prints of passing
  tests. `cargo test name -- --exact --test-threads=1` runs one test, alone.
- `dbg!(value)` prints the file, line and value to stderr and returns the value, so it fits inside an expression.
- Debug builds panic on integer overflow; release builds wrap. A bug that only shows in release:
  `cargo test --release`.
- A panic in a spawned thread does not stop the program unless something joins the thread and checks the result.
- `RUST_LOG=debug` prints only when the program sets up `env_logger` or `tracing` with an environment filter.

## A shell script

- `bash -x script.sh` prints each command after expansion. `PS4='+ ${BASH_SOURCE}:${LINENO}: '` adds file and line.
- `set -e` does not stop the script inside an `if` condition, in a `&&` or `||` list, or in a command whose status is
  tested. A failing `cd` in the middle then runs the rest in the wrong folder: write `cd dir || exit 1`.
- `set -o pipefail` makes a pipe fail when any part fails, and `set -u` stops on an unset variable.
- `[[ ... ]]` and arrays exist in bash and not in `dash`, which `/bin/sh` is on Debian and Ubuntu. A script run as
  `sh script.sh` can break there and pass on a Mac.
- `shellcheck script.sh` finds quoting and word-splitting mistakes when it is installed (`command -v shellcheck`).

## A native program (C, C++, or a crash in compiled Rust or Go)

- A crash with no message: macOS `lldb -b -o run -o bt -- ./prog args`; Linux
  `gdb -batch -ex run -ex bt --args ./prog args`. Both run without a keyboard and print the stack at the crash.
- Memory errors: build once with `-g -fsanitize=address,undefined` (clang and gcc) and run again. The report names
  the line. macOS `leaks --atExit -- ./prog` lists leaks. Linux `valgrind ./prog` is slower but needs no rebuild.

## A program that hangs or is slow

- Find it: `ps -o pid,stat,etime,command -p <pid>`. `lsof -p <pid>` lists what it has open (files, sockets).
- Where it waits: macOS `sample <pid> 3` prints the call stacks for three seconds; Linux
  `gdb -p <pid> -batch -ex "thread apply all bt"` or `strace -f -p <pid>` shows the last system call. Both may need
  more rights; ask first.
- Slow: measure first (run it three times, ignore the first), then profile, then change one thing and measure again.
  A difference smaller than the spread of your runs is noise.
