/**
 * Session Pending Auto-Sync Queue
 *
 * Shared helpers for tracking, reading, and acknowledging pending
 * documentation/skill sync actions within a Claude Code session.
 *
 * Cross-platform (Windows, macOS, Linux)
 */

const fs = require('fs');
const path = require('path');
const {
  getTempDir,
  readFile,
  writeFile
} = require('./utils');

function getPendingSyncPath(sessionId) {
  const safeId = String(sessionId || 'default').replace(/[^a-zA-Z0-9._-]/g, '_');
  return path.join(getTempDir(), `claude-sync-pending-${safeId}.json`);
}

function readPendingSyncState(sessionId) {
  const raw = readFile(getPendingSyncPath(sessionId));
  if (!raw) return { actions: [], files: [] };

  try {
    const parsed = JSON.parse(raw);
    return {
      updatedAt: parsed.updatedAt || null,
      actions: Array.isArray(parsed.actions) ? parsed.actions : [],
      files: Array.isArray(parsed.files) ? parsed.files : []
    };
  } catch {
    return { actions: [], files: [] };
  }
}

function readPendingSync(sessionId) {
  return readPendingSyncState(sessionId).actions;
}

function queuePendingSync(sessionId, newActions = [], newFiles = []) {
  const syncPath = getPendingSyncPath(sessionId);
  const existing = readPendingSyncState(sessionId);

  const actions = Array.from(new Set([...existing.actions, ...newActions]));
  const files = Array.from(new Set([...existing.files, ...newFiles]));

  writeFile(syncPath, JSON.stringify({
    updatedAt: new Date().toISOString(),
    actions,
    files
  }, null, 2));

  return { syncPath, actions, files };
}

/**
 * Acknowledge completed sync actions for a session.
 * - If completedActions is empty/omitted, clears all pending actions.
 * - If completedActions is provided, removes only matching actions and keeps remaining ones.
 */
function acknowledgePendingSync(sessionId, completedActions = null) {
  const syncPath = getPendingSyncPath(sessionId);
  if (!fs.existsSync(syncPath)) {
    return { remaining: [], cleared: 0 };
  }

  const existing = readPendingSyncState(sessionId);

  if (!completedActions || completedActions.length === 0) {
    try {
      fs.unlinkSync(syncPath);
    } catch {
      // Ignore missing file races
    }
    return { remaining: [], cleared: existing.actions.length };
  }

  const toClear = new Set(completedActions.map(a => String(a).trim()).filter(Boolean));
  const remaining = existing.actions.filter(a => !toClear.has(a));
  const cleared = existing.actions.length - remaining.length;

  if (remaining.length === 0) {
    try {
      fs.unlinkSync(syncPath);
    } catch {
      // Ignore missing file races
    }
  } else {
    writeFile(syncPath, JSON.stringify({
      updatedAt: new Date().toISOString(),
      actions: remaining,
      files: existing.files
    }, null, 2));
  }

  return { remaining, cleared };
}

module.exports = {
  getPendingSyncPath,
  readPendingSyncState,
  readPendingSync,
  queuePendingSync,
  acknowledgePendingSync
};
