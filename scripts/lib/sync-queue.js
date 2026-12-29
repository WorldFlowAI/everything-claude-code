/**
 * Session Pending Auto-Sync Queue
 *
 * Shared helpers for tracking, reading, and acknowledging pending
 * documentation/skill sync actions within a Claude Code session.
 * Uses PID-liveness-aware file locking and atomic snapshots to prevent
 * lost updates across concurrent hook and CLI processes.
 *
 * Cross-platform (Windows, macOS, Linux)
 */

const fs = require('fs');
const path = require('path');
const {
  ensureDir,
  getTempDir,
  readFile
} = require('./utils');

const LOCK_RETRY_MS = 15;
const LOCK_MAX_RETRIES = 300; // ~4.5s total budget to wait on live writers
const STALE_LOCK_MS = 1500; // Only applies to locks without an active owner PID
const SLEEP_BUF = new Int32Array(new SharedArrayBuffer(4));

function sleepSync(ms) {
  Atomics.wait(SLEEP_BUF, 0, 0, ms);
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    // EPERM means the process exists under another owner; ESRCH means it is gone
    return Boolean(err && err.code === 'EPERM');
  }
}

function resolveSessionId(explicitId) {
  const trimmed = explicitId !== undefined && explicitId !== null ? String(explicitId).trim() : '';
  if (trimmed) return trimmed;
  return (
    process.env.CLAUDE_CODE_SESSION_ID ||
    process.env.CLAUDE_SESSION_ID ||
    String(process.ppid || 'default')
  );
}

function getSafeSessionId(sessionId) {
  return resolveSessionId(sessionId).replace(/[^a-zA-Z0-9._-]/g, '_');
}

function getPendingSyncPath(sessionId) {
  return path.join(getTempDir(), `claude-sync-pending-${getSafeSessionId(sessionId)}.json`);
}

function getPendingSeqPath(sessionId) {
  return path.join(getTempDir(), `claude-sync-seq-${getSafeSessionId(sessionId)}.txt`);
}

function unlinkIfExists(filePath) {
  try {
    fs.unlinkSync(filePath);
  } catch (err) {
    if (!err || err.code !== 'ENOENT') {
      throw err;
    }
  }
}

function writeFileAtomic(filePath, content) {
  ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;
  try {
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      unlinkIfExists(tmpPath);
    } catch {
      // Ignore cleanup errors on failed write
    }
    throw err;
  }
}

function writeJsonAtomic(filePath, data) {
  writeFileAtomic(filePath, JSON.stringify(data, null, 2));
}

function isLockAbandoned(stat, observedToken) {
  const pidMatch = String(observedToken || '').match(/^(\d+):/);
  if (pidMatch) {
    const ownerPid = Number(pidMatch[1]);
    // Never reclaim a lock while its owner PID is still alive
    return !isPidAlive(ownerPid);
  }
  // Empty/malformed lock (e.g. crashed between openSync and writeFileSync): fall back to age
  return Date.now() - stat.mtimeMs > STALE_LOCK_MS;
}

function tryRecoverStaleLock(lockPath) {
  const recoverPath = `${lockPath}.recover`;
  let recoverFd = null;
  try {
    recoverFd = fs.openSync(recoverPath, 'wx');
  } catch (err) {
    if (err && err.code === 'EEXIST') {
      try {
        const recStat = fs.statSync(recoverPath);
        if (Date.now() - recStat.mtimeMs > STALE_LOCK_MS) {
          unlinkIfExists(recoverPath);
        }
      } catch {
        // Ignore stat races
      }
      return false;
    }
    throw err;
  }

  try {
    let stat;
    let observedToken;
    try {
      stat = fs.statSync(lockPath);
      observedToken = fs.readFileSync(lockPath, 'utf8');
    } catch (readErr) {
      if (readErr && readErr.code === 'ENOENT') {
        return true;
      }
      return false;
    }

    if (!isLockAbandoned(stat, observedToken)) {
      return false;
    }

    // Re-verify lock content is still the exact abandoned lock before removing
    const currentToken = fs.readFileSync(lockPath, 'utf8');
    if (currentToken === observedToken) {
      unlinkIfExists(lockPath);
      return true;
    }
    return false;
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return true;
    }
    return false;
  } finally {
    try {
      if (recoverFd !== null) fs.closeSync(recoverFd);
    } catch {
      // Ignore close errors
    }
    try {
      unlinkIfExists(recoverPath);
    } catch {
      // Ignore cleanup errors
    }
  }
}

function withQueueLock(syncPath, fn) {
  ensureDir(path.dirname(syncPath));
  const lockPath = `${syncPath}.lock`;
  const ownerToken = `${process.pid}:${Date.now()}:${Math.random().toString(36).slice(2)}`;
  let fd = null;
  let acquired = false;

  for (let attempt = 0; attempt <= LOCK_MAX_RETRIES; attempt++) {
    try {
      fd = fs.openSync(lockPath, 'wx');
      fs.writeFileSync(fd, ownerToken, 'utf8');
      fs.closeSync(fd);
      fd = null;
      acquired = true;
      break;
    } catch (err) {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {
          // Ignore close errors
        }
        fd = null;
      }
      if (!err || err.code !== 'EEXIST') {
        throw err;
      }
      try {
        const stat = fs.statSync(lockPath);
        const token = readFile(lockPath) || '';
        if (isLockAbandoned(stat, token) && tryRecoverStaleLock(lockPath)) {
          continue;
        }
      } catch (statErr) {
        if (statErr && statErr.code === 'ENOENT') {
          if (attempt < LOCK_MAX_RETRIES) {
            continue;
          }
          break;
        }
      }
      if (attempt < LOCK_MAX_RETRIES) {
        sleepSync(LOCK_RETRY_MS);
      }
    }
  }

  if (!acquired) {
    throw new Error(`Timed out acquiring sync queue lock: ${lockPath}`);
  }

  try {
    return fn();
  } finally {
    try {
      const currentToken = fs.readFileSync(lockPath, 'utf8');
      if (currentToken === ownerToken) {
        unlinkIfExists(lockPath);
      }
    } catch {
      // Lock already removed or unreadable during cleanup
    }
  }
}

function readPersistentSeq(sessionId, fallbackSeq = 0) {
  const raw = readFile(getPendingSeqPath(sessionId));
  const parsed = raw && /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : 0;
  return Math.max(parsed, Number.isInteger(fallbackSeq) ? fallbackSeq : 0);
}

function normalizeQueueState(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    return { updatedAt: null, seq: 0, items: [], actions: [], files: [] };
  }

  const topSeq = Number.isInteger(parsed.seq) ? parsed.seq : 0;
  let items = [];

  if (Array.isArray(parsed.items)) {
    items = parsed.items
      .filter(it => it && typeof it.action === 'string' && it.action.trim())
      .map(it => ({
        action: it.action,
        files: Array.isArray(it.files) ? it.files : [],
        seq: Number.isInteger(it.seq) ? it.seq : (topSeq || 1)
      }));
  } else if (Array.isArray(parsed.actions)) {
    const fallbackSeq = topSeq || 1;
    const files = Array.isArray(parsed.files) ? parsed.files : [];
    items = parsed.actions
      .filter(a => typeof a === 'string' && a.trim())
      .map(action => ({ action, files, seq: fallbackSeq }));
  }

  const maxItemSeq = items.reduce((max, it) => Math.max(max, it.seq), 0);
  const seq = Math.max(topSeq, maxItemSeq);
  const actions = items.map(it => it.action);
  const files = Array.from(new Set([
    ...(Array.isArray(parsed.files) ? parsed.files : []),
    ...items.flatMap(it => it.files)
  ]));

  return {
    updatedAt: parsed.updatedAt || null,
    seq,
    items,
    actions,
    files
  };
}

/**
 * Read queue contents and sequence from the same atomic queue file snapshot.
 * Only falls back to the persistent seq counter when the queue file is absent,
 * preventing an unlocked reader from pairing older queue items with a newer seq.
 */
function readPendingSyncState(sessionId) {
  const raw = readFile(getPendingSyncPath(sessionId));
  if (raw) {
    try {
      return normalizeQueueState(JSON.parse(raw));
    } catch {
      return { updatedAt: null, seq: readPersistentSeq(sessionId, 0), items: [], actions: [], files: [] };
    }
  }

  return {
    updatedAt: null,
    seq: readPersistentSeq(sessionId, 0),
    items: [],
    actions: [],
    files: []
  };
}

function readPendingSync(sessionId) {
  return readPendingSyncState(sessionId).actions;
}

function queuePendingSync(sessionId, newActions = [], newFiles = []) {
  const syncPath = getPendingSyncPath(sessionId);
  const seqPath = getPendingSeqPath(sessionId);

  return withQueueLock(syncPath, () => {
    const existing = readPendingSyncState(sessionId);
    const nextSeq = readPersistentSeq(sessionId, existing.seq) + 1;
    const byAction = new Map(existing.items.map(it => [it.action, it]));

    for (const action of newActions) {
      const prev = byAction.get(action);
      const mergedFiles = Array.from(new Set([
        ...(prev ? prev.files : []),
        ...newFiles
      ]));
      byAction.set(action, {
        action,
        files: mergedFiles,
        seq: nextSeq
      });
    }

    const items = Array.from(byAction.values());
    const actions = items.map(it => it.action);
    const files = Array.from(new Set([...existing.files, ...newFiles]));

    writeFileAtomic(seqPath, String(nextSeq));
    writeJsonAtomic(syncPath, {
      updatedAt: new Date().toISOString(),
      seq: nextSeq,
      items,
      actions,
      files
    });

    return { syncPath, seq: nextSeq, items, actions, files };
  });
}

/**
 * Acknowledge completed sync actions for a session.
 * - Serialized with queuePendingSync via PID-liveness-aware lock file.
 * - When snapshotSeq is provided, only items with seq <= snapshotSeq are eligible
 *   for acknowledgement, preserving any work queued (or re-queued) after that snapshot.
 * - Syncs the persistent seq counter before emptying/rewriting the queue file so
 *   a missing seq file cannot reset sequence numbering.
 * - Propagates filesystem errors on unlink/write (only ignores ENOENT).
 */
function acknowledgePendingSync(sessionId, completedActions = null, snapshotSeq = null) {
  const syncPath = getPendingSyncPath(sessionId);
  const seqPath = getPendingSeqPath(sessionId);

  return withQueueLock(syncPath, () => {
    const currentSeq = readPersistentSeq(sessionId, 0);
    if (!fs.existsSync(syncPath)) {
      return { remaining: [], cleared: 0, seq: currentSeq };
    }

    const existing = readPendingSyncState(sessionId);
    const persistedSeq = readPersistentSeq(sessionId, existing.seq);
    if (persistedSeq > 0) {
      writeFileAtomic(seqPath, String(persistedSeq));
    }

    const hasFilter = Array.isArray(completedActions) && completedActions.length > 0;
    const toClear = hasFilter
      ? new Set(completedActions.map(a => String(a).trim()).filter(Boolean))
      : null;
    const hasSnapshot = snapshotSeq !== null && snapshotSeq !== undefined && Number.isFinite(Number(snapshotSeq));
    const maxSeq = hasSnapshot ? Number(snapshotSeq) : null;

    const remainingItems = existing.items.filter(item => {
      if (maxSeq !== null && item.seq > maxSeq) {
        return true; // Added or re-triggered after the snapshot
      }
      if (toClear !== null) {
        return !toClear.has(item.action);
      }
      return false;
    });

    const cleared = existing.items.length - remainingItems.length;
    const remaining = remainingItems.map(it => it.action);

    if (remainingItems.length === 0) {
      unlinkIfExists(syncPath);
    } else {
      const remainingFiles = Array.from(new Set(remainingItems.flatMap(it => it.files)));
      writeJsonAtomic(syncPath, {
        updatedAt: new Date().toISOString(),
        seq: persistedSeq,
        items: remainingItems,
        actions: remaining,
        files: remainingFiles
      });
    }

    return { remaining, cleared, seq: persistedSeq };
  });
}

module.exports = {
  resolveSessionId,
  getPendingSyncPath,
  getPendingSeqPath,
  readPendingSyncState,
  readPendingSync,
  queuePendingSync,
  acknowledgePendingSync
};
