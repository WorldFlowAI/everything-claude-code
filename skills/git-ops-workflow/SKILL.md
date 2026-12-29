---
name: git-ops-workflow
description: Clean Git branching, conventional commits, diff auditing, pre-push verification, and structured Pull Request creation workflow.
tags: [git, pr, workflow, commits]
stack: [claude-plugin, typescript, javascript, python, rust]
triggers: [pr, pull request, commit, branch, merge, push, fork]
---

# Git Ops & PR Workflow

Structured workflow for clean commits, safe branching, pre-push checks, and informative Pull Requests.

## When to Use

- Preparing commits, feature branches, or forks
- Auditing diffs before pushing (`git diff`, `git status`)
- Opening or reviewing Pull Requests

## Workflow Steps

1. **Branch Hygiene**:
   - Create descriptive branches (`feat/...`, `fix/...`, `docs/...`, `chore/...`).
   - Keep commits atomic and scoped to one logical change.
2. **Conventional Commit Format**:
   - `<type>(<scope>): <imperative summary>` (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`).
3. **Pre-Push Verification Gate**:
   - Inspect `git status` and `git diff --stat` to ensure no secrets, debug logs, or unrelated files are staged.
   - Run the project's test suite and linters after the final edit.
4. **PR Checklist**:
   - Summarize **what** changed, **why** it matters, and **how** it was verified (exact commands run and observed results).
   - Link related issues when applicable.
