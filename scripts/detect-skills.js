#!/usr/bin/env node
/**
 * Skill Detection & Auto-Sync CLI
 *
 * Usage:
 *   node scripts/detect-skills.js
 *   node scripts/detect-skills.js --prompt "build a rust api with docker"
 *   node scripts/detect-skills.js --json
 *   node scripts/detect-skills.js --sync
 *   node scripts/detect-skills.js --ack-sync
 */

const fs = require('fs');
const path = require('path');
const {
  detectRequiredSkills,
  formatPromptContext
} = require('./lib/skill-detector');
const {
  readPendingSync,
  acknowledgePendingSync
} = require('./lib/sync-queue');
const { ensureDir } = require('./lib/utils');

function parseArgs(argv) {
  const args = {
    prompt: '',
    projectDir: process.cwd(),
    sessionId: process.env.CLAUDE_SESSION_ID || String(process.ppid || 'default'),
    json: false,
    sync: false,
    ackSync: false,
    ackActions: [],
    limit: 8
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--prompt' && argv[i + 1]) {
      args.prompt = argv[++i];
    } else if (arg === '--cwd' && argv[i + 1]) {
      args.projectDir = path.resolve(argv[++i]);
    } else if (arg === '--session-id' && argv[i + 1]) {
      args.sessionId = argv[++i];
    } else if (arg === '--limit' && argv[i + 1]) {
      args.limit = parseInt(argv[++i], 10) || 8;
    } else if (arg === '--json') {
      args.json = true;
    } else if (arg === '--sync') {
      args.sync = true;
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
  // Walk up to nearest existing ancestor and verify it stays within targetRootReal
  const resolved = path.resolve(targetPath);
  if (!isPathInside(targetRootReal, resolved)) {
    throw new Error(`Unsafe sync target outside skill directory: ${resolved}`);
  }

  if (fs.existsSync(resolved)) {
    const stat = fs.lstatSync(resolved);
    if (stat.isSymbolicLink()) {
      const linkTarget = fs.realpathSync(resolved);
      if (!isPathInside(targetRootReal, linkTarget)) {
        throw new Error(`Refusing to follow symlink outside skill directory: ${resolved} -> ${linkTarget}`);
      }
    }
    const realResolved = fs.realpathSync(resolved);
    if (!isPathInside(targetRootReal, realResolved)) {
      throw new Error(`Resolved sync target escapes skill directory: ${realResolved}`);
    }
  }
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
    const destPath = path.join(dest, entry.name);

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
    const destSkillDir = path.join(targetRoot, skill.name);

    if (!fs.existsSync(srcSkillDir)) continue;

    try {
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
  --help, -h              Show this help
`);
    process.exit(0);
  }

  if (args.ackSync) {
    const result = acknowledgePendingSync(
      args.sessionId,
      args.ackActions.length > 0 ? args.ackActions : null
    );
    if (args.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(`Acknowledged ${result.cleared} pending sync action(s); remaining: ${result.remaining.length}`);
    }
    process.exit(0);
  }

  const pluginRoot = path.resolve(__dirname, '..');
  const pendingSync = readPendingSync(args.sessionId);

  const detection = detectRequiredSkills({
    prompt: args.prompt,
    projectDir: args.projectDir,
    pluginRoot,
    pendingSync,
    limit: args.limit
  });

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
