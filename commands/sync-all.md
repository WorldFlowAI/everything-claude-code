---
description: Automatically synchronize skills, CLAUDE.md, README.md, codemaps, and tests after codebase changes
---

# Sync All Command

Synchronize all project knowledge, skills, documentation, and verification checks after code or dependency changes.

## Instructions

1. **Detect Stack, Skill Drift & Pending Queue Snapshot**
   - Run the detector from the plugin installation against the current workspace and record `pendingSyncSnapshotSeq` from the JSON output:
     ```bash
     node "${CLAUDE_PLUGIN_ROOT}/scripts/detect-skills.js" --cwd . --session-id "${CLAUDE_CODE_SESSION_ID:-${CLAUDE_SESSION_ID:-}}" --json
     ```
   - Ensure required skills for the detected stack are active and up to date.

2. **Update Project Context & Docs**
   - Update `CLAUDE.md` / `WORLDFLOWAI.md` if commands, workflows, or stack conventions changed.
   - Update `README.md` if skills, commands, agents, rules, or hooks were added or modified.
   - Refresh `docs/` and `codemaps/` if architecture or environment variables changed.

3. **Run Verification Suite**
   - Run the consuming project's own build, typecheck, lint, and test commands in the current workspace.
   - When working inside (or explicitly validating) the `everything-claude-code` plugin repository itself, run its test suite from the plugin checkout:
     ```bash
     node "${CLAUDE_PLUGIN_ROOT}/tests/run-all.js"
     ```
   - If verification fixes modified manifests, `.env.example`, or toolkit files, re-run step 1 and complete any newly queued updates before acknowledging.

4. **Acknowledge Completed Sync Snapshot**
   - Only after all updates and verification checks succeed, acknowledge the completed `pendingSyncSnapshotSeq` (preserving any actions queued after that snapshot, including repeated edits):
     ```bash
     node "${CLAUDE_PLUGIN_ROOT}/scripts/detect-skills.js" --session-id "${CLAUDE_CODE_SESSION_ID:-${CLAUDE_SESSION_ID:-}}" --ack-sync --ack-seq <pendingSyncSnapshotSeq>
     ```
