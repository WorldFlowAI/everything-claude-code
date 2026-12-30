#!/usr/bin/env node
/**
 * Skill Detection & Auto-Sync CLI
 *
 * Usage:
 *   node scripts/detect-skills.js
 *   node scripts/detect-skills.js --prompt "build a rust api with docker"
 *   node scripts/detect-skills.js --json
 *   node scripts/detect-skills.js --sync
 *   node scripts/detect-skills.js --ack-sync --ack-seq 2
 */

const fs = require('fs');
const path = require('path');
const {
  detectRequiredSkills,
  formatPromptContext,
  parseSkillFrontmatter
} = require('./lib/skill-detector');
const {
  resolveSessionId,
  readPendingSyncState,
  acknowledgePendingSync
} = require('./lib/sync-queue');
const { ensureDir, readFile } = require('./lib/utils');

function parseArgs(argv) {
  const args = {
    prompt: '',
    projectDir: process.cwd(),
    sessionId: resolveSessionId(),
    json: false,
    sync: false,
    ackSync: false,
    ackSeq: null,
    ackActions: [],
    limit: 8
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--prompt' && argv[i + 1] !== undefined) {
      args.prompt = argv[++i];
    } else if (arg === '--cwd' && argv[i + 1] !== undefined) {
      args.projectDir = path.resolve(argv[++i]);
    } else if (arg === '--session-id' && argv[i + 1] !== undefined) {
      const val = argv[++i];
      if (val && val.trim()) {
        args.sessionId = val.trim();
      }
    } else if (arg === '--limit' && argv[i + 1] !== undefined) {
      const parsedLimit = parseInt(argv[++i], 10);
      args.limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 8;
    } else if (arg === '--json') {
      args.json = true;
    } else if (arg === '--sync') {
      args.sync = true;
    } else if (arg === '--ack-seq') {
      if (argv[i + 1] === undefined) {
        console.error('Missing value for --ack-seq');
        process.exit(1);
      }
      const rawSeq = argv[++i];
      if (!/^\d+$/.test(rawSeq) || !Number.isSafeInteger(Number(rawSeq))) {
        console.error(`Invalid --ack-seq value: ${rawSeq}`);
        process.exit(1);
      }
      args.ackSeq = Number(rawSeq);
    } else if (arg === '--ack-sync') {
      args.ackSync = true;
      if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
        args.ackActions.push(argv[++i]);
      }
    } else if (arg === '--help' || arg === '-h') {
      args.help = true;
    }
  }

  return args;
}

function isPathInside(parentRealPath, candidatePath) {
  const relative = path.relative(parentRealPath, candidatePath);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function assertSafeDestination(targetPath, targetRootReal) {
  const resolved = path.resolve(targetPath);
  if (!isPathInside(targetRootReal, resolved)) {
    throw new Error(`Unsafe sync target outside skill directory: ${resolved}`);
  }

  let stat;
  try {
    stat = fs.lstatSync(resolved);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return; // Destination does not exist yet; safe inside canonical targetRootReal
    }
    throw err;
  }

  if (stat.isSymbolicLink()) {
    let linkTarget;
    try {
      linkTarget = fs.realpathSync(resolved);
    } catch {
      throw new Error(`Refusing to follow symlink outside skill directory (dangling link): ${resolved}`);
    }
    if (!isPathInside(targetRootReal, linkTarget)) {
      throw new Error(`Refusing to follow symlink outside skill directory: ${resolved} -> ${linkTarget}`);
    }
    return;
  }

  const realResolved = fs.realpathSync(resolved);
  if (!isPathInside(targetRootReal, realResolved)) {
    throw new Error(`Resolved sync target escapes skill directory: ${realResolved}`);
  }
}

function isSameOrFreshSkillDir(destSkillDir, skillName) {
  let stat;
  try {
    stat = fs.lstatSync(destSkillDir);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return true; // Fresh directory
    }
    throw err;
  }

  if (!stat.isDirectory()) {
    return false;
  }

  const destSkillMd = path.join(destSkillDir, 'SKILL.md');
  const content = readFile(destSkillMd);
  if (!content) {
    return false;
  }

  const { meta } = parseSkillFrontmatter(content);
  return meta.name === skillName;
}

function copyDirSync(src, dest, targetRootReal) {
  assertSafeDestination(dest, targetRootReal);
  ensureDir(dest);
  const destReal = fs.realpathSync(dest);
  if (!isPathInside(targetRootReal, destReal)) {
    throw new Error(`Resolved destination escapes skill directory: ${destReal}`);
  }

  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(destReal, entry.name);

    assertSafeDestination(destPath, targetRootReal);

    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath, targetRootReal);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function syncSkillsToProject(detection, projectDir, pluginRoot) {
  const targetRoot = path.join(projectDir, '.claude', 'skills');
  ensureDir(targetRoot);
  const targetRootReal = fs.realpathSync(targetRoot);
  const synced = [];
  const skipped = [];

  for (const skill of detection.requiredSkills) {
    if (skill.source !== 'plugin') continue;
    const srcSkillDir = path.join(pluginRoot, 'skills', skill.name);
    // Construct destination from canonical skill root so symlinked --cwd ancestors stay in the same coordinate system
    const destSkillDir = path.join(targetRootReal, skill.name);

    if (!fs.existsSync(srcSkillDir)) continue;

    try {
      assertSafeDestination(destSkillDir, targetRootReal);
      if (!isSameOrFreshSkillDir(destSkillDir, skill.name)) {
        skipped.push({
          name: skill.name,
          reason: `Existing project skill directory is not the same plugin skill (${skill.name})`
        });
        continue;
      }
      copyDirSync(srcSkillDir, destSkillDir, targetRootReal);
      synced.push(skill.name);
    } catch (err) {
      skipped.push({ name: skill.name, reason: err.message });
    }
  }

  return { synced, skipped };
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    console.log(`Skill Detection & Auto-Sync CLI

Usage:
  node scripts/detect-skills.js [options]

Options:
  --prompt "<text>"       Analyze prompt text alongside workspace files
  --cwd <path>            Target project directory (default: current directory)
  --session-id <id>       Session ID for reading/acknowledging pending sync queue
  --limit <n>             Max required skills to return (default: 8)
  --json                  Output structured JSON
  --sync                  Sync detected plugin skills into <cwd>/.claude/skills/
  --ack-sync [action]     Acknowledge all (or a specific) pending sync action
  --ack-seq <n>           Only acknowledge pending sync items with seq <= n
  --help, -h              Show this help
`);
    process.exit(0);
  }

  if (args.ackSync) {
    const result = acknowledgePendingSync(
      args.sessionId,
      args.ackActions.length > 0 ? args.ackActions : null,
      args.ackSeq
    );
    if (args.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(`Acknowledged ${result.cleared} pending sync action(s); remaining: ${result.remaining.length}`);
    }
    process.exit(0);
  }

  const pluginRoot = path.resolve(__dirname, '..');
  const pendingState = readPendingSyncState(args.sessionId);

  const detection = detectRequiredSkills({
    prompt: args.prompt,
    projectDir: args.projectDir,
    pluginRoot,
    pendingSync: pendingState.actions,
    limit: args.limit
  });
  detection.pendingSyncSnapshotSeq = pendingState.seq;

  if (args.sync) {
    const syncResult = syncSkillsToProject(detection, args.projectDir, pluginRoot);
    detection.syncedToProject = syncResult.synced;
    if (syncResult.skipped.length > 0) {
      detection.skippedSyncTargets = syncResult.skipped;
    }
  }

  if (args.json) {
    console.log(JSON.stringify(detection, null, 2));
  } else {
    console.log(formatPromptContext(detection));
    console.log(`\nCatalog size: ${detection.totalCatalogCount} skill(s) scanned`);
    if (pendingState.actions.length > 0) {
      console.log(`Pending sync snapshot seq: ${pendingState.seq}`);
    }
    if (detection.project.staleIndicators.length > 0) {
      console.log('Stale / Missing Workspace Docs:');
      for (const item of detection.project.staleIndicators) {
        console.log(`- ${item}`);
      }
    }
    if (detection.syncedToProject) {
      console.log(`Synced into .claude/skills/: ${detection.syncedToProject.join(', ') || 'none'}`);
    }
    if (detection.skippedSyncTargets) {
      for (const item of detection.skippedSyncTargets) {
        console.error(`[SkillSync] Skipped ${item.name}: ${item.reason}`);
      }
    }
  }
}

main();
