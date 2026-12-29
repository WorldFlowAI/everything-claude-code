---
description: Automatically synchronize skills, CLAUDE.md, README.md, codemaps, and tests after codebase changes
---

# Sync All Command

Synchronize all project knowledge, skills, documentation, and verification checks after code or dependency changes.

## Instructions

1. **Detect Stack & Skill Drift**
   - Run `node scripts/detect-skills.js --json`
   - Ensure required skills for the detected stack are active and up to date.

2. **Update Project Context & Docs**
   - Update `CLAUDE.md` / `WORLDFLOWAI.md` if commands, workflows, or stack conventions changed.
   - Update `README.md` if skills, commands, agents, rules, or hooks were added or modified.
   - Refresh `docs/` and `codemaps/` if architecture or environment variables changed.

3. **Run Verification Suite**
   - Run `node tests/run-all.js` (and project build/lint/test commands).
   - Report updated files and verification results cleanly.
