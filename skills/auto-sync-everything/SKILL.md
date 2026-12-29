---
name: auto-sync-everything
description: Automatically synchronize skills, CLAUDE.md, README.md, codemaps, hooks, and session memory whenever dependencies, code architecture, or toolkit components change.
tags: [sync, automation, maintenance, docs, skills]
stack: [claude-plugin, typescript, javascript, python, rust, docker]
triggers: [auto update, update everything, sync, keep updated, stale]
---

# Auto-Sync Everything

Ensures Claude never leaves documentation, skills, architecture maps, or rules out of date after code, dependency, or configuration changes.

## When to Activate

- Automatically surfaced when `auto-sync-tracker.js` detects edits to `package.json`, `Cargo.toml`, `pyproject.toml`, `go.mod`, `Dockerfile`, `.env.example`, or ECC toolkit files
- Manually via `/sync-all`
- Before creating a PR or finishing a milestone

## Synchronization Workflow

### 1. Re-Detect Project Stack & Skills
```bash
node scripts/detect-skills.js --json
```
- Verify all detected stacks have matching skills loaded.
- If `missingSkills` is non-empty, use `skill-scout` to locate or scaffold the needed skill.

### 2. Update Project Memory (`CLAUDE.md` & `WORLDFLOWAI.md`)
- Reflect newly added dependencies, scripts, ports, environment variables, and directory structure changes.
- Remove references to deleted files or deprecated commands.

### 3. Update Documentation & Codemaps
- Run `/update-docs` logic when `package.json` scripts or `.env.example` change.
- Run `/update-codemaps` logic when module boundaries, routes, or schemas change.
- Update `README.md` component tables if agents, commands, skills, rules, or hooks were added or removed.

### 4. Validate Toolkit Integrity
```bash
node tests/run-all.js
```
- Confirm `hooks/hooks.json` is valid JSON and all hook scripts exist.
- Verify every `SKILL.md` has valid `name` and `description` frontmatter.

### 5. Persist Session Learnings
- Record new non-obvious patterns with `continuous-learning-v2` / `/learn`.
- Update today's session checkpoint before ending.
