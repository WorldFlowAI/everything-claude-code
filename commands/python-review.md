---
description: Comprehensive Python code review of uncommitted changes — correctness, typing, security, async, performance, and pytest coverage.
---

# Python Review

Specialized review of uncommitted **Python** changes. Delegates to the
`python-reviewer` agent when available, otherwise run the checklist inline.

1. Collect Python changes:

   ```bash
   git diff --name-only HEAD | grep -E '\.py$|\.pyi$|pyproject\.toml|requirements.*\.txt'
   ```

2. Detect the **Python version** from `pyproject.toml` / `.python-version` and the
   **toolchain** (ruff / mypy / pytest config). Only suggest syntax valid for that
   version (e.g. no `match` on 3.9, no `X | Y` at runtime on 3.9).

3. For each changed file, check:

**Correctness (CRITICAL):**
- Mutable default arguments (`def f(x, acc=[])`)
- Late-binding closures / loop-variable capture in lambdas & comprehensions
- `is` used for value comparison (`==`), `type()` instead of `isinstance()`
- `for...else` / `while...else` misuse
- Swallowed exceptions (`except:` / `except Exception: pass`)

**Async (HIGH):**
- Blocking call in `async def` (`requests`, `time.sleep`, sync DB driver) — offload via `asyncio.to_thread`
- Missing `await` on a coroutine (silently a no-op)
- Fire-and-forget `create_task` with no reference held
- `asyncio.Lock`/`Queue` created outside the running loop

**Typing (HIGH):**
- Untyped public functions/methods (missing arg + return annotations)
- `Any` leaking through public APIs; gratuitous `cast()`
- Pydantic **v1** API on a v2 codebase (`.dict()`, `.parse_obj()`, `__fields__`)
- `Optional[X]` vs `X | None` inconsistency

**Security (CRITICAL):**
- `pickle` / `marshal` / `shelve` on untrusted data
- `yaml.load` without `SafeLoader` (use `yaml.safe_load`)
- `eval()` / `exec()` on user input
- `subprocess(..., shell=True)` with string interpolation; `os.system`
- `random.*` used for tokens/passwords (use `secrets`)
- SQL built via f-strings (require parameterized queries)
- Hardcoded secrets / committed `.env` / unpinned dependencies

**Performance (MEDIUM):**
- `x in list` repeated lookups (use `set`/`dict`)
- List comprehension feeding `sum`/`any`/`all` (use a generator)
- Missing `__slots__` on hot-path classes
- ORM N+1 (missing `selectinload`/`select_related`/`prefetch_related`)
- pandas `iterrows()`/`apply(axis=1)` instead of vectorized ops

**Testing (MEDIUM):**
- New code paths with no test; missing negative/edge/error tests
- Order-dependent tests sharing mutable state
- `time.sleep` for synchronization; reimplementing `tmp_path`/`monkeypatch`

4. Where the project has them, run and honor the configured tools:

   ```bash
   ruff check .            # lint (respect pyproject rules)
   mypy .                  # type-check (respect strictness)
   pytest --cov=app -q     # tests + coverage floor
   ```

5. Emit a report grouped by severity with file:line, the issue, and a concrete
   fix (show the ❌/✓ code pair). Then apply the approval criteria:

   - ✅ **Approve**: no CRITICAL or HIGH
   - ⚠️ **Warn**: MEDIUM only (merge with caution)
   - ❌ **Block**: any CRITICAL or HIGH

**Never approve Python code with a security vulnerability, an unawaited async
call, or a mutable-default-argument bug.**
