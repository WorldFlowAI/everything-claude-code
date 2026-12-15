---
name: package-manager-setup
description: Detect or set the preferred package manager for this toolkit using scripts/setup-package-manager.js, CLAUDE_PACKAGE_MANAGER, or the /setup-pm command (npm, pnpm, yarn, bun).
---

# Package Manager Setup

Cross-platform helper shipped in this repo for Claude Code / agent sessions that need a consistent JS package manager.

## Detection order

1. `CLAUDE_PACKAGE_MANAGER` environment variable
2. Project config: `.claude/package-manager.json`
3. `package.json` `packageManager` field
4. Lockfile: `package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, `bun.lockb`
5. Global config: `~/.claude/package-manager.json`
6. Fallback: first available of pnpm / bun / yarn / npm

## Commands

`--detect` and `--project` use `process.cwd()`, so run them from the **target project** directory and point Node at this toolkit's script (not from inside the toolkit repo unless that repo is the project you mean).

```bash
# From the project you are configuring (Node.js; Windows/macOS/Linux):
# Show what would be used
node /path/to/everything-claude-code/scripts/setup-package-manager.js --detect

# List available managers on this machine
node /path/to/everything-claude-code/scripts/setup-package-manager.js --list

# Set global preference
node /path/to/everything-claude-code/scripts/setup-package-manager.js --global pnpm

# Set project preference (writes .claude/package-manager.json under cwd)
node /path/to/everything-claude-code/scripts/setup-package-manager.js --project bun

# Or via env for the current shell
export CLAUDE_PACKAGE_MANAGER=pnpm
```

In Claude Code, `/setup-pm` runs the same flow.

## When agents should use this

- Before `npm/pnpm/yarn/bun` install or test commands in a repo that already standardized on one manager
- When hooks or scripts need a deterministic client
- When onboarding WorldFlowAI / synapse / arbiter JS tooling beside the Claude configs

## Rules of thumb

- Prefer the lockfile already in the project over personal global defaults
- Do not rewrite lockfiles to switch managers unless the user asked
- After changing preference, re-run `--detect` and use that client for the rest of the session
