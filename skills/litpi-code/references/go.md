# Go

Read `go.mod` (its `go` line decides the language rules), the linter configuration (`.golangci.yml`) and the test files
beside the code first.

## The checks

- `go vet ./...` and `go test ./...` are always there. With the project's `golangci-lint` configuration, run that too.
- `go test -race ./...` finds data races that nothing else does. Run it for any code that starts a goroutine or shares
  a value between them.
- `go test` caches passing results. `-count=1` forces a real run, for a test that depends on something the cache
  cannot see (the network, the clock, a file outside the module).
- `-run '^TestName$'` picks one test. An unanchored `-run Name` also runs `TestNameOther`.

## Errors

- `if err != nil { return fmt.Errorf("read config %s: %w", path, err) }`. Say what was being done, with the input,
  and wrap with `%w` so the caller can check with `errors.Is` or `errors.As`. A message with `%v` loses the cause.
- A package-level `var ErrNotFound = errors.New("not found")` for an error the caller must tell apart; a struct that
  implements `Error()` when it carries data.
- Put `defer file.Close()` after the `err` check, not before it. `panic` is for a bug that cannot be handled, not for
  an error that can happen.

## Types and values

- `type UserID string` and `type Cents int64` are different types, so the compiler stops the mix-up. A function that
  builds one from outside data checks it and returns an error.
- Make the zero value useful, or make the type impossible to build wrongly: fields that are not exported plus a
  `NewThing(...)` function that checks them.
- An interface belongs to the code that uses it, with the few methods it needs, not to the type that implements it.
- A `switch` over your own set of constants has no compiler check for a missing case, so keep a `default` that
  returns an error, or let the linter `exhaustive` do the check.

## Traps

- Before Go 1.22 (the `go` line in `go.mod`), the loop variable is one variable shared by all iterations, so a
  goroutine or closure started in the loop sees the last value. From 1.22 each iteration has its own.
- `defer` runs at the end of the function, not of the loop block. A `defer` in a loop that opens files keeps them open.
- A copied `sync.Mutex` or `sync.WaitGroup` is a different lock. Pass a pointer. `go vet` finds this.
- A goroutine needs a way to end: a `context.Context` as the first argument, checked at each blocking point.
- Before Go 1.23, `time.After` in a loop keeps each timer until it fires; use a `time.Timer` that you stop.
- A `http.Client` with no `Timeout` waits forever. The default client is that client.
- A function that returns a typed nil pointer as `error` gives a value that is not `== nil`. Return a plain `nil`.

## Tests

Table tests with `t.Run(tc.name, ...)`, fresh folders with `t.TempDir()`, cleanup with `t.Cleanup(...)`. Test helpers
call `t.Helper()` so a failure points at the caller's line. A test for a goroutine finishes only when it has seen the
end (a channel closed, a `WaitGroup` done), and not after `time.Sleep`.
