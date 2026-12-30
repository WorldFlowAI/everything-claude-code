---
name: skill-auto-detector
description: Automatically detect project technology stack, workspace files, and user prompt intent to log recommendations on SessionStart and inject required skills via UserPromptSubmit.
tags: [automation, skills, detection, context]
stack: [claude-plugin, typescript, javascript, python, rust, docker]
triggers: [detect skills, required skills, auto detect, missing skill]
---

# Skill Auto-Detector

Automatically discovers available skills across project (`.claude/skills/`, `.claude/skills/learned/`), plugin (`skills/`), global (`~/.claude/skills/`), and learned (`~/.claude/skills/learned/`) catalogs, inspects the repository stack and active prompt, and surfaces the required skills.

## Hook Behavior

- **`SessionStart` (`session-start.js`)**: Detects the repository stack at startup and logs recommended and missing skill names for visibility (it does not load skills or inject `SKILL.md` paths into prompts).
- **`UserPromptSubmit` (`prompt-skill-updater.js`)**: Evaluates each prompt against the workspace and injects `[AutoSkillContext]` with matched skill file paths and pending auto-sync actions into Claude's prompt context.
- **Manual Invocation**: Run `/detect-skills` or invoke `detect-skills.js` from `${CLAUDE_PLUGIN_ROOT}`.

## How Detection Works

1. **Workspace Inspection**:
   - Scans top-level manifests and configs (`package.json`, `tsconfig.json`, `Cargo.toml`, `pyproject.toml`, `requirements.txt`, `Dockerfile`, `prisma/schema.prisma`, `.claude-plugin/plugin.json`).
   - Parses dependency names cleanly from `package.json`, `Cargo.toml`, `pyproject.toml`, and `requirements.txt`.
   - Identifies active stacks (`rust`, `python`, `typescript`, `javascript`, `frontend`, `backend`, `docker`, `database`, `clickhouse`, `claude-plugin`).
2. **Prompt Intent Analysis**:
   - Matches prompt keywords and verbs to domain intents (`api-backend`, `security`, `testing`, `docs-wiki`, `auto-sync`, `git-pr`, `python`, `rust`, `docker`, `database`).
3. **Catalog Ranking & Gap Detection**:
   - Scores every discovered skill by explicit identifier mentions, intent match, stack match, bounded frontmatter triggers, and stopword-filtered keyword overlap.
   - Surfaces the top required skills (with exact file paths) and flags any `missingSkills` that should be resolved via `skill-scout`.

## CLI Usage

```bash
# Detect stack and required skills for the current workspace
node "${CLAUDE_PLUGIN_ROOT}/scripts/detect-skills.js" --cwd .

# Evaluate a specific prompt against the workspace
node "${CLAUDE_PLUGIN_ROOT}/scripts/detect-skills.js" --cwd . --prompt "Add a FastAPI endpoint with Docker and tests"

# Sync detected plugin skills into ./.claude/skills/
node "${CLAUDE_PLUGIN_ROOT}/scripts/detect-skills.js" --cwd . --sync

# Emit machine-readable JSON
node "${CLAUDE_PLUGIN_ROOT}/scripts/detect-skills.js" --cwd . --json
```
