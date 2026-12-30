---
name: prompt-auto-updater
description: Automatically enrich and update user prompts on UserPromptSubmit with detected required skills, stack conventions, package manager context, and pending sync actions.
tags: [prompt, automation, hooks, context]
stack: [claude-plugin]
triggers: [prompt update, optimize prompt, improve prompt, auto prompt]
---

# Prompt Auto-Updater

Automatically updates the active prompt context before Claude begins reasoning so required skills, workspace rules, and pending synchronization tasks are always injected without manual repetition.

## How Automatic Prompt Updating Works

The `UserPromptSubmit` hook (`scripts/hooks/prompt-skill-updater.js`) executes on every user prompt and injects a concise `[AutoSkillContext]` block to stdout:

```text
[AutoSkillContext]
Detected Stack: python, docker
Detected Intent: api-backend, testing
Required Skills (auto-load & follow):
- python-patterns (plugin): .../skills/python-patterns/SKILL.md [matches prompt intent; matches project stack]
- api-design (plugin): .../skills/api-design/SKILL.md [matches prompt intent]
- tdd-workflow (plugin): .../skills/tdd-workflow/SKILL.md [matches prompt intent; matches project stack]
Auto-Update Actions:
- Dependencies changed: re-run skill detection and sync README/CLAUDE.md
```

## Prompt Enrichment Checklist (Manual `/prompt-update`)

When asked to rewrite or optimize a prompt explicitly:

1. **Detect Intent & Scope**: Identify target files, language/framework, and acceptance criteria.
2. **Attach Required Skills**: Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/detect-skills.js" --cwd . --prompt "<draft>"` and reference the top matched skills.
3. **Include Verification Gates**: Append the appropriate build, typecheck, lint, and test commands for the detected stack.
4. **Preserve Constraints**: Keep existing code style, security, and immutability rules explicit without bloating the context window.

## Design Principles

- **Token-Lean**: Inject at most the top 5 highest-scoring skills per prompt.
- **Non-Blocking**: Hook errors exit cleanly (`0`) so prompt submission is never blocked.
- **Session-Aware**: Reads pending sync items queued by `auto-sync-tracker.js`.
