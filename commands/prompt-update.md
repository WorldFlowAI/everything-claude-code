---
description: Automatically enrich and update a prompt with detected required skills, stack rules, and verification steps
---

# Prompt Update Command

Analyze a user prompt against the current repository and return (or apply) an updated prompt enriched with detected skills, project context, and verification gates.

## Instructions

1. Run `node scripts/detect-skills.js --prompt "<user prompt>" --json`
2. Inspect the detected `stacks`, `requiredSkills`, `missingSkills`, and `syncActions`.
3. Update the prompt context to reference:
   - The exact required `SKILL.md` paths
   - The detected package manager and language conventions
   - Required test/verification commands and any pending auto-sync updates
4. Keep the enriched prompt concise and focused on the requested task.
