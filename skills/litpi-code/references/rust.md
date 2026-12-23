# Rust

Read `Cargo.toml` (edition, features, dependencies, any `[lints]` table), `rust-toolchain.toml` and the tests beside
the code first.

## The checks

- `cargo check` is the fast loop. `cargo clippy --all-targets -- -D warnings` is the lint gate. `cargo fmt --check`
  shows formatting. `cargo test` runs the tests, including those in doc comments.
- A new project can set `[lints.clippy]` and `[lints.rust]` in `Cargo.toml` (for example `unsafe_code = "forbid"` when
  there is no `unsafe`). In an old one, turn lints on a few at a time, and ask first.

## Errors and types

- A function that can fail returns `Result<T, E>`. Use `?` to pass the error up. Add context at the edge where you
  know what was being done.
- A library gives its callers an error type they can match on (an enum; `thiserror` if the project depends on it). An
  application's `main` may use `anyhow` if it is already a dependency. Do not add a crate for this on your own.
- `unwrap()` and `expect()` are for tests and for a state that you can prove is impossible, and the `expect` message
  says why. Elsewhere they are a panic waiting for the right input. Indexing with `v[i]` panics too; `v.get(i)`
  returns an `Option`.
- A newtype (`struct UserId(u64);`) stops two numbers from being swapped. A private field plus a `new` that checks the
  value makes a wrong value impossible to build.
- Match your own enums without a `_ =>` arm, so that a new variant breaks the build where it is not handled.

## Traps

- Debug builds panic on integer overflow; release builds wrap. Use `checked_add`, `saturating_add` or `wrapping_add`
  where the result matters, whichever the build.
- `as` between number types truncates without a warning. `u32::try_from(x)?` returns an error instead.
- A std `Mutex` guard held across an `.await` can deadlock, and a blocking call in async code stalls the executor.
- A panic in a spawned thread ends only that thread. The result of `join()` has to be checked.
- Slicing a `String` by byte index panics inside a multi-byte letter. Use `chars()` or `char_indices()`.
- `unsafe` needs a comment on the block that names the rule it relies on (`// SAFETY: ...`) and a safe wrapper around
  it. `cargo +nightly miri test` runs tests under a checker for undefined behaviour, when nightly and miri are
  installed.

## Tests

Unit tests sit in `#[cfg(test)] mod tests` in the same file; tests of the public surface sit in `tests/`. A test may
return `Result<(), Box<dyn std::error::Error>>` so that it can use `?`. `#[should_panic(expected = "text")]` is for a
panic you chose to have. Temporary files: the standard library has no temporary folder helper, so use a crate the
project already depends on (`tempfile`), or a folder under `std::env::temp_dir()` with a unique name that the test
removes.
