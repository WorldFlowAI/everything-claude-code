---
name: living-docs-sync
description: Keep repository README, GitHub Wiki pages, CLAUDE.md, architecture codemaps, and setup guides automatically synchronized with source-of-truth code and configs.
tags: [documentation, wiki, codemaps, readme, sync]
stack: [claude-plugin, typescript, javascript, python, rust]
triggers: [wiki, wikipedia, documentation, sync docs, update readme, codemap]
---

# Living Docs & Wiki Sync

Keeps human-facing documentation, `CLAUDE.md`, architecture codemaps, and GitHub Wiki pages synchronized with the codebase as a single source of truth.

## When to Use

- Dependencies, CLI commands, scripts, skills, or environment variables change
- Architecture or module boundaries shift
- Setting up or refreshing a repository's GitHub Wiki or `docs/` directory
- Triggered by `auto-sync-everything` or `/update-docs`

## Source-of-Truth Mapping

| Source of Truth | Documentation Target |
|---|---|
| `package.json`, `Cargo.toml`, `pyproject.toml` | `README.md` commands, prerequisites, tech stack |
| `.env.example`, config schemas | Setup & environment variable tables |
| `skills/`, `commands/`, `agents/`, `hooks/` | Component inventory tables in `README.md` / `WORLDFLOWAI.md` |
| Source modules & routes | `codemaps/architecture.md`, `docs/architecture.md` |
| Git history & conventions | `CLAUDE.md` & GitHub Wiki (`Home.md`, `_Sidebar.md`) |

## Sync Procedure

1. **Inspect Diff**: Identify modified manifests, modules, and new components (`git diff --stat`).
2. **Generate / Update Targets**:
   - Update only the affected sections; preserve existing editorial notes and examples.
   - Include a concise Mermaid architecture or flow diagram when documenting multi-component systems.
3. **Check for Staleness**:
   - Flag broken internal relative links or commands referencing removed scripts.
   - Ensure code snippets match actual file paths and flags.
4. **Verify**: Run project tests/linters after doc updates to confirm no manifest or config files were broken.
