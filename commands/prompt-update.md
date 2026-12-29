---
description: Automatically enrich and update a prompt with detected required skills, stack rules, and verification steps
---

# Prompt Update Command

Analyze a user prompt against the current repository and return (or apply) an updated prompt enriched with detected skills, project context, and verification gates.

## Instructions

1. Run the detector from the plugin installation against the current project (using `CLAUDE_CODE_SESSION_ID` / `CLAUDE_SESSION_ID` so pending edits from the session sync queue are included in `syncActions`):
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/detect-skills.js" --cwd . --session-id "${CLAUDE_CODE_SESSION_ID:-${CLAUDE_SESSION_ID:-}}" --prompt "<user prompt>" --json
   ```
2. Detect the active package manager for the project (since `detect-skills.js` reports `project.stacks` rather than a package manager field):
   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/setup-package-manager.js" --detect
   ```
3. Inspect the detected `stacks`, `requiredSkills`, `missingSkills`, `syncActions`, and package manager output.
4. Update the prompt context to reference:
   - The exact required `SKILL.md` paths
   - The detected package manager and language conventions
   - Required test/verification commands and any pending auto-sync updates
5. Keep the enriched prompt concise and focused on the requested task.
