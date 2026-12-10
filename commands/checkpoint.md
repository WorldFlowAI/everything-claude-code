# Checkpoint Command

Create or verify a checkpoint in your workflow.

## Usage

`/checkpoint [create|verify|list] [name]`

## Create Checkpoint

When creating a checkpoint:

1. Run `/verify` (or `/verify quick` if only a fast check is needed) to ensure current state is clean.
   Capture the latest verification results from that run: test pass/fail counts, coverage %, and build/lint status when available. Set:
   - `TESTS_PASSED` / `TESTS_FAILED` / `TESTS_TOTAL`
   - `COVERAGE` (percent, or `n/a` if unknown)
   - `BUILD_STATUS` / `LINT_STATUS` (`pass`, `fail`, or `n/a`)
2. Create a git stash or commit with checkpoint name
3. Ensure the log directory exists, then log checkpoint to `.claude/checkpoints.log`.
   If step 2 used a stash, set `CHECKPOINT_SHA` to that stash's commit (`git rev-parse --short stash@{0}`); if it used a commit, use that commit's SHA (or `HEAD`).
   Record the verification results from step 1 in the same log line so later `/checkpoint verify` can compare against them.

```bash
mkdir -p .claude
echo "$(date +%Y-%m-%d-%H:%M) | $CHECKPOINT_NAME | $CHECKPOINT_SHA | tests=$TESTS_PASSED/$TESTS_TOTAL fail=$TESTS_FAILED coverage=$COVERAGE% build=$BUILD_STATUS lint=$LINT_STATUS" >> .claude/checkpoints.log
```

4. Report checkpoint created (include the recorded verify summary)

## Verify Checkpoint

When verifying against a checkpoint:

1. Read checkpoint from log (use the logged SHA — stash or commit — as the baseline).
   Parse the recorded verification fields from that log line (`tests=…`, `fail=…`, `coverage=…`, `build=…`, `lint=…`).
2. Run `/verify` (or reuse the latest verify output) and capture current test pass/fail counts, coverage %, and build/lint status.
3. Compare current state to the checkpoint:
   - Files added since checkpoint
   - Files modified since checkpoint
   - Test pass/fail counts now vs recorded
   - Coverage now vs recorded
   - Build/lint status now vs recorded (when available)

4. Report:
```
CHECKPOINT COMPARISON: $NAME
============================
Files changed: X
Tests: then $TESTS_PASSED/$TESTS_TOTAL (fail $TESTS_FAILED) → now A/B (fail C)  [+/-N passed]
Coverage: then $COVERAGE% → now Z%  [+/-Y%]
Build: then $BUILD_STATUS → now [pass/fail/n/a]
Lint: then $LINT_STATUS → now [pass/fail/n/a]
```

## List Checkpoints

Show all checkpoints with:
- Name
- Timestamp
- Git SHA
- Status (current, behind, ahead)

## Workflow

Typical checkpoint flow:

```
[Start] --> /checkpoint create "feature-start"
   |
[Implement] --> /checkpoint create "core-done"
   |
[Test] --> /checkpoint verify "core-done"
   |
[Refactor] --> /checkpoint create "refactor-done"
   |
[PR] --> /checkpoint verify "feature-start"
```

## Arguments

$ARGUMENTS:
- `create <name>` - Create named checkpoint
- `verify <name>` - Verify against named checkpoint
- `list` - Show all checkpoints
- `clear` - Remove old checkpoints (keeps last 5)
