---
name: ecc-session-workflow
description: Run a full feature session with this toolkit's commands and agents — /plan, /tdd, /verify, /code-review, /checkpoint, and /learn — in the order documented in README and WORLDFLOWAI.md.
---

# ECC Session Workflow

Use this skill when starting or driving a non-trivial change with the everything-claude-code toolkit.

## Default loop

1. **Plan** — `/plan` (planner agent). Restate requirements, risks, and phases. Wait for explicit user confirmation before writing code.
2. **TDD** — `/tdd` or the `tdd-workflow` skill / `tdd-guide` agent. Tests first; target 80%+ coverage (unit, integration, E2E as appropriate).
3. **Implement** — Stay inside the approved plan. Prefer immutability and small diffs (see `rules/coding-style.md`).
4. **Verify** — `/verify` or the `verification-loop` skill: build → types → lint → tests → console.log audit → git status.
5. **Review** — `/code-review` (and `/refactor-clean` if cleanup is needed). Use `security-review` when touching auth, input, secrets, payments, or new API surfaces.
6. **Checkpoint** — `/checkpoint` to save verification state before context shifts or session end.
7. **Learn** — `/learn` when you resolved a non-obvious error, workaround, or project pattern worth keeping.

## Agents to delegate

| Need | Agent |
|------|--------|
| Design / multi-module structure | `architect` |
| Implementation plan | `planner` |
| Tests-first execution | `tdd-guide` |
| Build failures | `build-error-resolver` |
| Security pass | `security-reviewer` |
| Quality pass | `code-reviewer` |
| Dead code | `refactor-cleaner` |
| Docs sync | `doc-updater` |
| Playwright E2E | `e2e-runner` |

## Project-specific notes

- Synapse/Rust: after compile errors, prefer `/build-fix`, then `cargo +nightly fmt --check`, clippy, and tests before PR.
- Arbiter/ML: lean on `/tdd`, `/verify`, and the `eval-harness` skill for experiment loops.
- Do not enable every MCP at once; see `mcp-server-setup`.

## Anti-patterns

- Skipping `/plan` confirmation and coding immediately on ambiguous work
- Treating `/verify` as optional before PR
- Creating extra `.md` docs instead of updating `README.md` / `CLAUDE.md` / `AGENTS.md`
