# Checkpoint Command

Create or verify a checkpoint in your workflow.

## Usage

`/checkpoint [create|verify|list] [name]`

## Create Checkpoint

When creating a checkpoint:

1. Create a named Git commit or stash for the checkpoint. For a commit, resolve the full SHA with `git rev-parse --verify 'HEAD^{commit}'` immediately after the commit succeeds. For a stash, record the full `stash@{0}` SHA before and after stashing. If the command fails or no new stash appears, stop rather than recording an older stash.
2. Verify the selected snapshot with `/verify` (or `/verify quick` for build and type checks only). Run verification against that snapshot, not a working tree with extra changes. For a stash or a commit with unrelated local changes, use an isolated checkout of the selected SHA. If you can't verify the snapshot, mark its results `n/a` rather than borrowing results from another state.
3. Record the resolved SHA and the results together. Use `n/a` for unavailable test counts, coverage, build, types, or lint; write known coverage with its percent sign.

```bash
mkdir -p .claude &&
  printf '%s | %s | %s | tests=%s fail=%s coverage=%s build=%s types=%s lint=%s\n' \
    "$(date +%Y-%m-%d-%H:%M)" "$CHECKPOINT_NAME" "$CHECKPOINT_SHA" \
    "$TESTS" "$TESTS_FAILED" "$COVERAGE" "$BUILD_STATUS" "$TYPES_STATUS" "$LINT_STATUS" \
    >> .claude/checkpoints.log
```

Set `TESTS` to `<passed>/<total>` or `n/a`. Set `TYPES_STATUS` from the verifier's Types result, or to `n/a` when type checking did not run. Report the checkpoint name and recorded results.

## Verify Checkpoint

1. Read the recorded SHA and results from the log. If the snapshot is no longer available, report that it cannot be compared.
2. Verify the current state. Reuse prior verification only if it is known to describe exactly the current state.
3. Compare files and available metrics against the recorded snapshot. If either side lacks a metric, show `n/a` for that side and omit the delta. Compare build, types, and lint separately. Treat older entries without `types` as `n/a`.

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
