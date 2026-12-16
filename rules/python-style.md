# Python Style & Safety Rules

Always-follow guidelines for Python code in this project. Target: **Python 3.10+**,
type-checked with **mypy --strict**, linted with **ruff**.

## Correctness

- **Never use mutable default arguments.** Use `None` and assign inside the function.
  ```python
  def add(item, bucket=None):          # ✓
      bucket = [] if bucket is None else bucket
  ```
- **Compare values with `==`; use `is` only for `None` / `True` / `False` / sentinels.**
- **Use `isinstance(x, T)`, not `type(x) is T`,** to respect subclasses and generics.
- **Preserve exception causes** when re-raising: `raise NewErr(...) from err`.
- **Never write a bare `except:`.** Catch `Exception` (or a specific error) at minimum.

## Typing

- **Fully type every public function/method** — parameters and return type.
- **Avoid `Any` in public signatures.** Prefer `object`, a `TypeVar`, or a `Protocol`.
- **Don't reach for `cast()`** without a runtime `isinstance` guard first.
- **Use Pydantic v2 API** (`model_validate`, `model_dump`, `field_validator`) — no v1 calls.
- **Prefer `dataclass(frozen=True, slots=True)`** for immutable value objects.

## Async

- **Never block the event loop.** Offload sync work with `asyncio.to_thread(...)`.
- **Always `await` coroutines.** A missing `await` is a silent no-op.
- **Use `asyncio.TaskGroup` (3.11+) / structured concurrency** over naked `create_task`.
- **Bound concurrency** with a `Semaphore` when fanning out to external services.

## Security

- **No `pickle`/`marshal` on untrusted data.** Use JSON + a validated model.
- **Use `yaml.safe_load`**, never `yaml.load` with the default loader.
- **No `eval()` / `exec()`** on any external or interpolated input.
- **`subprocess` with an argument list and `shell=False`;** never f-string a command.
- **Use `secrets`, not `random`,** for tokens, passwords, salts, and reset URLs.
- **Parameterize all SQL** — no f-string/string-built queries.
- **No hardcoded secrets.** Read from environment/secret manager; never commit `.env`.

## Resources

- **Open files/connections/locks with `with`.** Never rely on GC to close them.
- **Prefer `tempfile.NamedTemporaryFile` / `mkstemp`** over predictable `/tmp` paths.

## Performance

- **Membership tests on `set`/`dict`, not `list`.**
- **Use generators** (`(x for x in ...)`) instead of building large intermediate lists.
- **Eager-load ORM relationships** to avoid N+1 queries.
- **Vectorize pandas** — no `iterrows()` / `apply(axis=1)`; use `.loc` and built-ins.

## Logging & CLI

- **Use `logging` with lazy `%s` formatting** (`log.info("n=%s", n)`), not f-strings.
- **No `print()` in library/production code** (CLIs may use `rich`/`typer`).

## Testing (pytest)

- **New logic ships with tests** — happy path + at least one edge + one error case.
- **Use pytest fixtures, `tmp_path`, `monkeypatch`, and `parametrize`.**
- **No order-dependent tests** — no shared mutable module state between tests.
- **No `time.sleep` to synchronize.** Use events/polling with a timeout.
- **Respect the coverage floor** (project default: 80%).

## Style & Tooling

- **One import per line;** keep imports at the top, grouped stdlib / third-party / local.
- **`snake_case`** functions & variables, **`PascalCase`** classes, **`UPPER_SNAKE`** constants.
- **Named constants over magic numbers/strings** (`MAX_RETRIES = 3`).
- **Keep `__init__.py` logic-free;** export explicitly via `__all__`.
- **Run `ruff` and `mypy` before finishing** — don't leave lint/type errors behind.
- **Pin dependencies** in `requirements.txt`/lockfile; no unpinned or VCS-only deps.
