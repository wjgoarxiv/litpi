# Python

Read `pyproject.toml` (or `setup.cfg`, `tox.ini`), the type checker and linter settings and the test script first.
Use the project's runner (`uv run`, `poetry run`, `python3 -m`) so that the right interpreter and packages are used.

## The checker

- Run the checker the project has: `pyright`, `mypy` or `basedpyright`. Strict mode is `mypy --strict`, or
  `typeCheckingMode = "strict"` in the pyright settings. `# type: ignore` hides an error, so give each one a reason.
  For an old project, turn strict on one package at a time and ask first.
- Annotations are not enforced when the program runs. The checker is the only thing that reads them.

## Types that carry meaning

- Ids and units that are both `int` or `str`: `UserId = NewType("UserId", int)`.
- A value that holds data and does not change: `@dataclass(frozen=True, slots=True)` (`slots` needs Python 3.10).
- A union of cases, matched with `match` and a last `case _: assert_never(value)`. `assert_never` is in `typing` from
  3.11 and in `typing_extensions` before that. Adding a case then shows up in the checker.
- `Literal["a", "b"]` for a closed set of strings; a `StrEnum` or `Enum` when the code needs to loop over them.
- `TypedDict` for a dictionary that comes from JSON; check it once at the edge (with the validation library the
  project already uses, such as pydantic) and use the typed value inside.
- A `Protocol` where the caller supplies something with a few methods; it replaces a base class nobody needs.

## Traps

- A bare `except:` also catches `KeyboardInterrupt`, and `except Exception: pass` hides the bug. Catch the one
  exception you expect, and re-raise the rest with `raise`, or `raise NewError(...) from error` to keep the cause.
- `subprocess.run(...)` ignores a failing exit code unless `check=True`. Pass the command as a list and leave
  `shell=True` off; a string with a user value inside is a command injection.
- `datetime.now()` and `datetime.utcnow()` give a value with no time zone, and comparing it with an aware one raises.
  Use `datetime.now(timezone.utc)` and pass the clock in for tests.
- `open()` for text takes `encoding="utf-8"`; the default depends on the machine.
- `Path.resolve()` and `relative_to()` are the way to check that a path stays inside a folder.
- `asyncio.gather` raises on the first error, `return_exceptions=True` collects all, and a task made with
  `create_task` must be kept in a variable or it can end silently.
- Money: `decimal.Decimal` built from strings, or whole cents.
- `d["k"]` raises `KeyError`, and `d.get("k")` gives `None` that flows on. Choose on purpose.

## Tests

`pytest` if the project has it, else `python3 -m unittest`. Useful pytest forms: `tmp_path` (a fresh folder),
`monkeypatch` (set an environment variable or attribute that is put back after the test),
`pytest.raises(Error, match="text")`, `@pytest.mark.parametrize`. Run one test with `pytest path::name -x`. Exit code 5
means that nothing was collected, which is a failed run of an empty set and not a pass.
