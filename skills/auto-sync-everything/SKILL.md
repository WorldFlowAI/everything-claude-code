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

- Automatically surfaced when `auto-sync-tracker.js` detects edits to `package.json`, `Cargo.toml`, `pyproject.toml`, `requirements.txt`, `go.mod`, `Dockerfile`, `docker-compose.yml`/`compose.yml`, `.env.example`, or ECC toolkit files
- Manually via `/sync-all`
- Before creating a PR or finishing a milestone

## Synchronization Workflow

### 1. Re-Detect Project Stack & Pending Sync Queue Snapshot
```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/detect-skills.js" --cwd . --session-id "${CLAUDE_CODE_SESSION_ID:-${CLAUDE_SESSION_ID:-}}" --json
```
- Record `pendingSyncSnapshotSeq` from the JSON output.
- Verify all detected stacks have matching skills loaded.
- If `missingSkills` is non-empty, use `skill-scout` to locate or scaffold the needed skill.

### 2. Update Project Memory (`CLAUDE.md` & `WORLDFLOWAI.md`)
- Reflect newly added dependencies, scripts, ports, environment variables, and directory structure changes.
- Remove references to deleted files or deprecated commands.

### 3. Update Documentation & Codemaps
- Run `/update-docs` logic when `package.json` scripts or `.env.example` change.
- Run `/update-codemaps` logic when module boundaries, routes, or schemas change.
- Update `README.md` component tables if agents, commands, skills, rules, or hooks were added or removed.

### 4. Verify Changes
- Run the consuming project's own build, typecheck, lint, and test commands.
- If working inside (or explicitly validating) the `everything-claude-code` plugin checkout itself, run:
  ```bash
  node "${CLAUDE_PLUGIN_ROOT}/tests/run-all.js"
  ```
- Confirm `hooks/hooks.json` is valid JSON and every new `SKILL.md` has valid `name` and `description` frontmatter.
- If verification fixes modified tracked files, re-run step 1 and handle those new updates before acknowledging.

### 5. Acknowledge Completed Snapshot & Persist Learnings
- Only after synchronization and verification succeed, clear items up to the completed `pendingSyncSnapshotSeq` (preserving anything queued afterward):
  ```bash
  node "${CLAUDE_PLUGIN_ROOT}/scripts/detect-skills.js" --session-id "${CLAUDE_CODE_SESSION_ID:-${CLAUDE_SESSION_ID:-}}" --ack-sync --ack-seq <pendingSyncSnapshotSeq>
  ```
- Record new non-obvious patterns with `continuous-learning-v2` / `/learn` and update today's session checkpoint before ending.
