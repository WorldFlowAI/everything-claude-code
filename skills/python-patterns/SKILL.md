---
name: python-patterns
description: Idiomatic Python 3.11+ patterns, type annotations, FastAPI/Pydantic design, async concurrency, pytest testing, and ruff/pyright verification.
tags: [python, fastapi, pydantic, pytest, typing]
stack: [python, backend]
triggers: [python, fastapi, pydantic, pytest, ruff, pyright, django, flask]
---

# Python Patterns

Production Python patterns covering type safety, FastAPI/Pydantic services, async workflows, and automated quality gates.

## When to Use

- Working in Python repositories (`pyproject.toml`, `requirements.txt`, `*.py`)
- Building FastAPI/Django/Flask APIs or ML/data pipelines
- Writing `pytest` test suites or resolving `pyright`/`ruff` issues

## Core Patterns

### 1. Explicit Typing & Immutable Data Models
```python
from dataclasses import dataclass
from pydantic import BaseModel, ConfigDict, Field

class CreateJobRequest(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    name: str = Field(min_length=1, max_length=120)
    max_retries: int = Field(default=3, ge=0, le=10)

@dataclass(frozen=True)
class EvaluationSummary:
    total: int
    passed: int
    recall: float
```

### 2. Explicit Error Handling & Context Managers
```python
import logging
from contextlib import asynccontextmanager

logger = logging.getLogger(__name__)

class ExternalServiceError(RuntimeError):
    """Raised when an upstream dependency fails."""

async def fetch_record(client, record_id: str) -> dict:
    try:
        response = await client.get(f"/records/{record_id}", timeout=10.0)
        response.raise_for_status()
        return response.json()
    except Exception as exc:
        logger.exception("Failed fetching record_id=%s", record_id)
        raise ExternalServiceError(f"Record {record_id} unavailable") from exc
```

### 3. Dependency Injection & Testability
- Pass clients, repositories, and clocks as explicit dependencies rather than importing globals.
- Keep I/O boundaries thin and pure business logic in standalone functions.
- Prefer `pathlib.Path` over raw `os.path` string concatenation.

## Verification Gates

```bash
ruff check .
pyright .
pytest --cov=src --cov-report=term-missing
```
