---
description: Detect project stack and prompt intent to automatically load required skills and report missing capabilities
---

# Detect Skills Command

Inspect the current workspace and prompt to automatically determine which skills are required, which are already loaded, and which are missing.

## Usage

Run the cross-platform skill detector from the installed plugin directory while keeping the consuming project as the working directory (`CLAUDE_PLUGIN_ROOT` is set automatically for plugin installs; if running manually outside a plugin context, replace `${CLAUDE_PLUGIN_ROOT}` with your local `everything-claude-code` checkout path):

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/detect-skills.js" --cwd .
```

Or evaluate a specific task prompt:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/detect-skills.js" --cwd . --prompt "Add a Python FastAPI endpoint with Docker and tests"
```

To sync detected plugin skills directly into `./.claude/skills/`:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/detect-skills.js" --cwd . --sync
```

## Process

1. Scan available skills in `.claude/skills/`, `.claude/skills/learned/`, plugin `skills/`, `~/.claude/skills/`, and `~/.claude/skills/learned/`.
2. Inspect project manifests (`package.json`, `Cargo.toml`, `pyproject.toml`, `requirements.txt`, `Dockerfile`, etc.) and prompt keywords.
3. Load and apply every matched required skill before implementing changes.
4. If any `missingSkills` are reported, invoke `skill-scout` to locate or scaffold them.
