#!/usr/bin/env node
/**
 * PostToolUse Hook - Auto-Sync Change Tracker
 *
 * Cross-platform (Windows, macOS, Linux)
 *
 * Watches Edit/Write tool events and tracks when dependency manifests,
 * skills, hooks, commands, or configs change so Claude automatically
 * keeps skills, docs, codemaps, and CLAUDE.md synchronized.
 */

const path = require('path');
const {
  readStdinJson,
  log
} = require('../lib/utils');
const { queuePendingSync } = require('../lib/sync-queue');

const SYNC_RULES = [
  {
    pattern: /(^|[\\/])(package\.json|Cargo\.toml|pyproject\.toml|requirements\.txt|go\.mod)$/i,
    action: 'Dependencies changed: re-run skill detection and sync README/CLAUDE.md',
    label: 'dependency-manifest'
  },
  {
    pattern: /(^|[\\/])(Dockerfile|docker-compose\.ya?ml|compose\.ya?ml)$/i,
    action: 'Container config changed: verify docker-patterns & update deployment docs',
    label: 'container-config'
  },
  {
    pattern: /(^|[\\/])\.env\.example$/i,
    action: 'Environment template changed: update setup docs and CLAUDE.md',
    label: 'env-template'
  },
  {
    pattern: /(^|[\\/])(skills[\\/].*SKILL\.md|commands[\\/].*\.md|agents[\\/].*\.md|rules[\\/].*\.md|hooks[\\/]hooks\.json)$/i,
    action: 'Toolkit component changed: update skill catalog, README/WORLDFLOWAI.md, and run tests',
    label: 'ecc-component'
  }
];

async function main() {
  let input = {};

  try {
    input = await readStdinJson();
  } catch {
    input = {};
  }

  // Defensive guard so non-editing tools (e.g. Read) never queue change actions
  const toolName = input.tool_name || input.tool || '';
  if (toolName && !/^(Edit|Write)$/i.test(toolName)) {
    process.exit(0);
  }

  const filePath = input.tool_input?.file_path || input.file_path || '';
  const sessionId = input.session_id || process.env.CLAUDE_SESSION_ID || String(process.ppid || 'default');

  if (filePath) {
    const matchedActions = [];

    for (const rule of SYNC_RULES) {
      if (rule.pattern.test(filePath)) {
        matchedActions.push(rule.action);
      }
    }

    if (matchedActions.length > 0) {
      queuePendingSync(sessionId, matchedActions, [filePath]);

      log(`[AutoSyncTracker] Queued auto-update for ${path.basename(filePath)}`);

      process.stdout.write(JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PostToolUse',
          additionalContext: `[AutoSyncTracker] Queued updates after modifying ${path.basename(filePath)}: ${matchedActions.join('; ')}`
        }
      }) + '\n');
    }
  }

  process.exit(0);
}

main().catch(err => {
  console.error('[AutoSyncTracker] Error:', err.message);
  process.exit(0);
});
