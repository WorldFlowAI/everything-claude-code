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
  getTempDir,
  readStdinJson,
  readFile,
  writeFile,
  log
} = require('../lib/utils');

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

function getPendingSyncPath(sessionId) {
  return path.join(getTempDir(), `claude-sync-pending-${sessionId}.json`);
}

async function main() {
  let input = {};

  try {
    input = await readStdinJson();
  } catch {
    input = {};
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
      const syncPath = getPendingSyncPath(sessionId);
      let existing = { actions: [], files: [] };

      const rawExisting = readFile(syncPath);
      if (rawExisting) {
        try {
          existing = JSON.parse(rawExisting);
        } catch {
          existing = { actions: [], files: [] };
        }
      }

      const actions = Array.from(new Set([...(existing.actions || []), ...matchedActions]));
      const files = Array.from(new Set([...(existing.files || []), filePath]));

      writeFile(syncPath, JSON.stringify({
        updatedAt: new Date().toISOString(),
        actions,
        files
      }, null, 2));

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
