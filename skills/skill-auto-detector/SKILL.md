---
name: skill-auto-detector
description: Automatically detect project technology stack, workspace files, and user prompt intent to load all required skills and flag missing capabilities.
tags: [automation, skills, detection, context]
stack: [claude-plugin, typescript, javascript, python, rust, docker]
triggers: [detect skills, required skills, auto detect, missing skill]
---

# Skill Auto-Detector

Automatically discovers available skills across project (`.claude/skills/`), plugin (`skills/`), global (`~/.claude/skills/`), and learned (`~/.claude/skills/learned/`) catalogs, inspects the repository stack and active prompt, and activates the required skills.

## When to Use

- Automatically invoked on `SessionStart` and `UserPromptSubmit` via hooks
- Manually via `/detect-skills` or `node scripts/detect-skills.js`
- Whenever switching into a new repository or adding new dependencies/frameworks

## How Detection Works

1. **Workspace Inspection**:
   - Scans top-level manifests and configs (`package.json`, `tsconfig.json`, `Cargo.toml`, `pyproject.toml`, `requirements.txt`, `Dockerfile`, `prisma/schema.prisma`, `.claude-plugin/plugin.json`).
   - Identifies active stacks (`rust`, `python`, `typescript`, `javascript`, `frontend`, `backend`, `docker`, `database`, `clickhouse`, `claude-plugin`).
2. **Prompt Intent Analysis**:
   - Matches prompt keywords and verbs to domain intents (`api-backend`, `security`, `testing`, `docs-wiki`, `auto-sync`, `git-pr`, `python`, `rust`, `docker`, `database`).
3. **Catalog Ranking & Gap Detection**:
   - Scores every discovered skill by explicit mentions, intent match, stack match, frontmatter triggers, and keyword overlap.
   - Surfaces the top required skills (with exact file paths) and flags any `missingSkills` that should be resolved via `skill-scout`.

## CLI Usage

```bash
# Detect stack and required skills for the current workspace
node scripts/detect-skills.js

# Evaluate a specific prompt against the workspace
node scripts/detect-skills.js --prompt "Add a FastAPI endpoint with Docker and tests"

# Sync detected plugin skills into ./.claude/skills/
node scripts/detect-skills.js --sync

# Emit machine-readable JSON
node scripts/detect-skills.js --json
```
