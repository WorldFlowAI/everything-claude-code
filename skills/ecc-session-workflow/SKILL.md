---
name: ecc-session-workflow
description: Run a full feature session with this toolkit's commands and agents — /plan, /tdd, /verify, /code-review, /checkpoint, and /learn — in the order documented in README and WORLDFLOWAI.md.
---

# ECC Session Workflow

Use this skill when starting or driving a non-trivial change with the everything-claude-code toolkit.

## Agent coverage

Slash commands (`/plan`, `/tdd`, `/verify`, `/code-review`, `/refactor-clean`, `/checkpoint`, `/learn`) and agents (`planner`, `tdd-guide`, …) are **Claude Code** features. The Codex install loads only `skills/` (see `.codex-plugin/plugin.json`); it does not register `commands/*.md` or `agents/*.md`.

On Codex and other skill-only agents, run the same loop by following each step's skill (below) or by reading `commands/<name>.md` and asking the agent to execute those instructions.

## Default loop

1. **Plan** — Claude Code: `/plan` (planner agent). Codex / others: follow `commands/plan.md` (or ask the agent to plan). Restate requirements, risks, and phases. Wait for explicit user confirmation before writing code.
2. **TDD** — Claude Code: `/tdd` or the `tdd-workflow` skill / `tdd-guide` agent. Codex / others: use the `tdd-workflow` skill (or `commands/tdd.md`). Tests first; target 80%+ coverage (unit, integration, E2E as appropriate).
3. **Implement** — Stay inside the approved plan. Prefer immutability and small diffs (see `rules/coding-style.md`).
4. **Verify** — Claude Code: `/verify` or the `verification-loop` skill. Codex / others: use the `verification-loop` skill (or `commands/verify.md`): build → types → lint → tests → console.log audit → git status.
5. **Review** — Claude Code: `/code-review` (and `/refactor-clean` if cleanup is needed). Codex / others: follow `commands/code-review.md` / `commands/refactor-clean.md`. Use the `security-review` skill when touching auth, input, secrets, payments, or new API surfaces.
6. **Checkpoint** — Claude Code: `/checkpoint`. Codex / others: follow `commands/checkpoint.md` before context shifts or session end (`mkdir -p .claude` first; log the stash SHA when the checkpoint is a stash). The log stores only timestamp, name, and SHA — also record the latest verify results (test pass/fail counts, coverage) in the checkpoint name or a short note alongside the log entry so later comparison can recover them.
7. **Learn** — Claude Code: `/learn` (or the `continuous-learning` Stop hook). Codex / others: do not rely on the Stop hook. When you resolved a non-obvious error, workaround, or project pattern, manually extract it into a skill directory `<name>/SKILL.md` with YAML frontmatter (`name`, `description`) under `~/.agents/skills/<name>/` (user-level) or the repo's `.agents/skills/<name>/` (project-level). Use `commands/learn.md` for what to extract; ignore its `~/.claude/skills/learned/` flat-file path.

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
