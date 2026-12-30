---
name: continuous-learning-v2
description: Project-scoped instinct and pattern learning system that observes sessions, tracks confidence, and evolves validated patterns into skills, commands, or rules without cross-project contamination.
tags: [learning, memory, instincts, skills]
stack: [claude-plugin]
triggers: [continuous learning, instinct, learned skill, extract pattern, remember]
---

# Continuous Learning v2 (Project-Scoped Instincts)

Extends `continuous-learning` with project-scoped pattern isolation so framework-specific conventions stay scoped to their repository while universal engineering habits promote globally.

## Improvements Over v1

| Capability | v1 (`continuous-learning`) | v2 (`continuous-learning-v2`) |
|---|---|---|
| Scope | Global `~/.claude/skills/learned/` | Project-scoped + Global promotion |
| Contamination Risk | High (Rust rules leaking to JS) | Isolated per git remote / project path |
| Confidence Tracking | Binary save/ignore | Confidence score (`0.3` tentative → `0.8+` auto-apply) |
| Evolution | Single `.md` snippet | Evolves related instincts into `SKILL.md` or `rules/*.md` |

## Instinct Lifecycle

1. **Observe**: `SessionEnd` (`evaluate-session.js`) and `/learn` inspect non-trivial fixes, user corrections, and verified workarounds.
2. **Scope**:
   - Project-specific conventions -> `<project>/.claude/skills/learned/<pattern>.md`
   - Universal patterns seen across 2+ projects -> `~/.claude/skills/learned/<pattern>.md`
3. **Score & Verify**:
   - Start new instincts at confidence `0.5`.
   - Increase confidence (`+0.15`) when reused successfully; decrease (`-0.2`) if overridden by the user.
4. **Evolve**:
   - When 3+ instincts cluster around a domain (e.g., error handling or testing), consolidate them into a dedicated skill via `skill-scout` and register its `triggers`/`stack` frontmatter for `skill-auto-detector`.

## Guardrails

- Never store secrets, tokens, absolute local credentials, or one-off API outages.
- Keep each instinct atomic (1 problem, 1 verified solution, clear trigger).
