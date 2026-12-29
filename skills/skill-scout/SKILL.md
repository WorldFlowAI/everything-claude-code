---
name: skill-scout
description: Search local, plugin, learned, and community skill catalogs before creating a new skill, and scaffold missing skills cleanly when gaps are detected.
tags: [skills, discovery, scaffolding]
stack: [claude-plugin]
triggers: [missing skill, find skill, create skill, new skill, skill scout]
---

# Skill Scout

Searches existing local, plugin, and project skill catalogs before creating a new skill, avoiding duplicates and scaffolding well-structured `SKILL.md` files when a genuine capability gap is detected.

## When to Use

- `skill-auto-detector` reports `missingSkills` for the current project stack or prompt
- The user asks to add a new skill or check if a skill exists for a workflow
- Porting or adapting an existing skill to project-specific conventions

## Discovery Workflow

### Step 1: Search Existing Catalogs First
```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/detect-skills.js" --cwd . --prompt "<workflow or stack keywords>" --json
```
Check in priority order:
1. Project skills: `.claude/skills/*/SKILL.md`
2. Plugin skills: `skills/*/SKILL.md`
3. Global skills: `~/.claude/skills/*/SKILL.md`
4. Learned skills: `~/.claude/skills/learned/*.md`

### Step 2: Vet Existing vs. New
- If an existing skill covers 80%+ of the workflow, extend or reference it instead of duplicating.
- If a stack or workflow has no coverage, scaffold a new modular skill directory: `skills/<skill-name>/SKILL.md`.

### Step 3: Scaffold Standard Skill Format
Every new skill MUST include:
```yaml
---
name: <lowercase-hyphen-name>
description: Clear, concise activation triggers and purpose.
tags: [domain, topic]
stack: [relevant-stacks]
triggers: [keyword1, keyword2]
---
```
Followed by:
- **When to Use** (clear trigger conditions)
- **Core Patterns / Workflow** (concrete, copy-ready guidance)
- **Anti-Patterns** (what to avoid)
- **Verification** (how to check correctness)
