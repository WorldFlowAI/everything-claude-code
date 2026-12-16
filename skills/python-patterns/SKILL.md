---
name: python-patterns
description: Modern Python best practices — typing, dataclasses/pydantic, async, error handling, testing with pytest, performance, and packaging. Use when writing, reviewing, or refactoring Python code.
---

# Python Development Patterns

Expert-level Python patterns and best practices for modern, type-safe, performant Python (3.10+ unless noted).

## Typing & Data Modeling

### Dataclasses for Value Objects

```python
from dataclasses import dataclass, field

# ✅ GOOD: frozen + slots — immutable, hashable, memory-efficient
@dataclass(frozen=True, slots=True)
class Money:
    amount: int          # minor units (cents) to avoid float error
    currency: str = "USD"

    def __post_init__(self) -> None:
        if self.amount < 0:
            raise ValueError("amount must be non-negative")

# ❌ BAD: mutable dict passed around, no type guarantees
def total(price: dict, qty: int) -> dict: ...
```

### Pydantic v2 for External/Untrusted Data

```python
from pydantic import BaseModel, ConfigDict, Field, field_validator

# ✅ GOOD: validate at the boundary, trust internally
class CreateUser(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    email: str = Field(pattern=r"^[\w.+-]+@[\w-]+\.[\w.-]+$")
    age: int = Field(ge=0, le=150)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.lower()

# ❌ BAD: v1 API on a v2 codebase (removed/deprecated)
User.parse_obj(payload); user.dict(); User.__fields__
# ✅ GOOD: v2 API
user = User.model_validate(payload); user.model_dump(); User.model_fields
```

### Protocols for Structural Typing

```python
from typing import Protocol, runtime_checkable

# ✅ GOOD: duck-typing without forcing a shared base class
@runtime_checkable
class Repository(Protocol):
    def get(self, id: str) -> dict | None: ...

class InMemoryRepo:
    def get(self, id: str) -> dict | None: ...

def find(repo: Repository, id: str) -> dict:
    return repo.get(id) or {}
```

### Overloads for Multi-Shape Returns

```python
from typing import overload, Literal

@overload
def parse(data: str, *, raw: Literal[True]) -> bytes: ...
@overload
def parse(data: str, *, raw: Literal[False] = False) -> dict: ...
def parse(data: str, *, raw: bool = False) -> bytes | dict:
    return data if raw else {"value": data}
```

## Error Handling

### Exception Hierarchy

```python
class AppError(Exception):
    """Base for all application errors."""

class NotFoundError(AppError):
    pass

class ValidationError(AppError):
    pass

# ✅ GOOD: raise with cause preserved
def get_user(id: str) -> User:
    try:
        row = db.fetch(id)
    except DbError as err:
        raise NotFoundError(f"user {id} not found") from err
    if row is None:
        raise NotFoundError(f"user {id} not found")
    return User.model_validate(row)

# ❌ BAD: loses the cause, hides the real failure
    except DbError:
        return None
```

### Context Managers for Resources

```python
from contextlib import contextmanager, ExitStack

# ✅ GOOD: deterministic cleanup even on exception
with open("data.json") as f, lock:
    payload = json.load(f)

# ✅ GOOD: custom resource as a context manager
@contextmanager
def timer(label: str):
    t0 = time.perf_counter()
    try:
        yield
    finally:
        print(f"{label}: {time.perf_counter() - t0:.3f}s")

# ✅ GOOD: dynamic number of resources
with ExitStack() as stack:
    files = [stack.enter_context(open(p)) for p in paths]
```

## Async & Concurrency

### Never Block the Loop

```python
import asyncio

# ❌ BAD: blocks the whole event loop
async def fetch(url: str) -> str:
    return requests.get(url).text

# ✅ GOOD: async client, or offload the sync call
import httpx
async def fetch(url: str) -> str:
    async with httpx.AsyncClient() as client:
        return (await client.get(url)).text

# ✅ GOOD: offload unavoidable sync work
async def parse_huge(path: str):
    return await asyncio.to_thread(_cpu_bound_parse, path)
```

### Structured Concurrency

```python
import asyncio

async def process_all(ids: list[str]) -> list[dict]:
    # ✅ GOOD: TaskGroup cancels siblings on first failure (3.11+)
    results: list[dict] = []
    async with asyncio.TaskGroup() as tg:
        tasks = [tg.create_task(fetch_one(i)) for i in ids]
    return [t.result() for t in tasks]

# ✅ GOOD: bounded parallelism to avoid stampedes
sem = asyncio.Semaphore(10)
async def fetch_one(id: str) -> dict:
    async with sem:
        return await fetch(id)
```

### Thread Safety

```python
import threading

# ✅ GOOD: guard shared mutable state
_lock = threading.Lock()
_cache: dict[str, str] = {}

def get(key: str) -> str:
    with _lock:                      # `+=` / dict writes are NOT atomic
        return _cache[key]
```

## Performance

```python
# ✅ GOOD: membership on a set is O(1); on a list it is O(n)
allowed = {"admin", "editor"}
if role in allowed: ...

# ✅ GOOD: generators avoid materializing the whole sequence
total = sum(x * x for x in range(1_000_000))

# ✅ GOOD: __slots__ on hot-path classes (3.10+ can use slots=True)
class Point:
    __slots__ = ("x", "y")
    def __init__(self, x: float, y: float) -> None:
        self.x, self.y = x, y

# ✅ GOOD: hoist invariant lookups out of the loop
local_get = self.expensive.get
for k in keys:
    local_get(k)

# ✅ GOOD (pandas): vectorized / .loc, not iterrows()
df.loc[df["age"] > 30, "name"]                 # instead of df[df["age"] > 30]["name"]
df["bucket"] = pd.cut(df["age"], bins=5)       # instead of apply(axis=1)
```

## Logging (Lazy Formatting)

```python
import logging
log = logging.getLogger(__name__)

# ✅ GOOD: formatting deferred, skipped when level disabled
log.info("loaded %s rows in %.2fs", n, elapsed)

# ❌ BAD: formats the f-string even when the level is off
log.info(f"loaded {n} rows in {elapsed:.2f}s")

# ❌ BAD: print in library code
print("done")
```

## Testing with pytest

```python
import pytest
from app.service import charge

# ✅ GOOD: fixtures for setup/teardown, tmp_path for files, monkeypatch for env
@pytest.fixture
def user(make_user):
    return make_user(balance=100)

def test_charge_decrements_balance(user, monkeypatch):
    monkeypatch.setenv("GATEWAY", "fake")
    charge(user, 30)
    assert user.balance == 70

# ✅ GOOD: parametrize edge + error cases, not just the happy path
@pytest.mark.parametrize("amount,expected", [(30, 70), (100, 0)])
def test_charge(user, amount, expected):
    charge(user, amount)
    assert user.balance == expected

def test_charge_rejects_negative(user):
    with pytest.raises(ValidationError, match="non-negative"):
        charge(user, -1)

# ✅ GOOD: async tests
@pytest.mark.anyio
async def test_fetch_user(fake_api):
    assert await fake_api.user("u1")["id"] == "u1"

# ❌ BAD: order-dependent shared state, time.sleep("sync"), mocking the SUT
```

## Packaging & Tooling

```toml
# pyproject.toml — single source of truth
[project]
name = "myapp"
requires-python = ">=3.10"
dependencies = ["pydantic>=2.7", "httpx>=0.27"]

[tool.ruff]
line-length = 88
select = ["E", "F", "I", "UP", "B", "S", "ASYNC", "PTH", "PERF"]

[tool.ruff.lint.per-file-ignores]
"tests/*" = ["S101"]   # allow assert in tests

[tool.mypy]
strict = true
python_version = "3.10"

[tool.pytest.ini_options]
addopts = "-q --cov=app --cov-fail-under=80"
```

**Remember**: prefer immutable data, validate at the boundary, type your public
APIs, never block the event loop, and let pytest fixtures + parametrize do the
heavy lifting. Choose the pattern that fits your complexity level — not the most
clever one.
