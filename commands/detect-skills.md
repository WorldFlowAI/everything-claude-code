---
description: Detect project stack and prompt intent to automatically load required skills and report missing capabilities
---

# Detect Skills Command

Inspect the current workspace and prompt to automatically determine which skills are required, which are already loaded, and which are missing.

## Usage

Run the cross-platform skill detector:

```bash
node scripts/detect-skills.js
```

Or evaluate a specific task prompt:

```bash
node scripts/detect-skills.js --prompt "Add a Python FastAPI endpoint with Docker and tests"
```

To sync detected plugin skills directly into `./.claude/skills/`:

```bash
node scripts/detect-skills.js --sync
```

## Process

1. Scan available skills in `.claude/skills/`, plugin `skills/`, `~/.claude/skills/`, and `~/.claude/skills/learned/`.
2. Inspect project manifests (`package.json`, `Cargo.toml`, `pyproject.toml`, `Dockerfile`, etc.) and prompt keywords.
3. Load and apply every matched required skill before implementing changes.
4. If any `missingSkills` are reported, invoke `skill-scout` to locate or scaffold them.
