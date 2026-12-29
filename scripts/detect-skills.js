#!/usr/bin/env node
/**
 * Skill Detection & Auto-Sync CLI
 *
 * Usage:
 *   node scripts/detect-skills.js
 *   node scripts/detect-skills.js --prompt "build a rust api with docker"
 *   node scripts/detect-skills.js --json
 *   node scripts/detect-skills.js --sync
 */

const fs = require('fs');
const path = require('path');
const {
  detectRequiredSkills,
  formatPromptContext
} = require('./lib/skill-detector');
const { ensureDir } = require('./lib/utils');

function parseArgs(argv) {
  const args = {
    prompt: '',
    projectDir: process.cwd(),
    json: false,
    sync: false,
    limit: 8
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--prompt' && argv[i + 1]) {
      args.prompt = argv[++i];
    } else if (arg === '--cwd' && argv[i + 1]) {
      args.projectDir = path.resolve(argv[++i]);
    } else if (arg === '--limit' && argv[i + 1]) {
      args.limit = parseInt(argv[++i], 10) || 8;
    } else if (arg === '--json') {
      args.json = true;
    } else if (arg === '--sync') {
      args.sync = true;
    } else if (arg === '--help' || arg === '-h') {
      args.help = true;
    }
  }

  return args;
}

function copyDirSync(src, dest) {
  ensureDir(dest);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function syncSkillsToProject(detection, projectDir, pluginRoot) {
  const targetRoot = path.join(projectDir, '.claude', 'skills');
  const synced = [];

  for (const skill of detection.requiredSkills) {
    if (skill.source !== 'plugin') continue;
    const srcSkillDir = path.join(pluginRoot, 'skills', skill.name);
    const destSkillDir = path.join(targetRoot, skill.name);
    if (fs.existsSync(srcSkillDir)) {
      copyDirSync(srcSkillDir, destSkillDir);
      synced.push(skill.name);
    }
  }

  return synced;
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    console.log(`Skill Detection & Auto-Sync CLI

Usage:
  node scripts/detect-skills.js [options]

Options:
  --prompt "<text>"   Analyze prompt text alongside workspace files
  --cwd <path>        Target project directory (default: current directory)
  --limit <n>         Max required skills to return (default: 8)
  --json              Output structured JSON
  --sync              Sync detected plugin skills into <cwd>/.claude/skills/
  --help, -h          Show this help
`);
    process.exit(0);
  }

  const pluginRoot = path.resolve(__dirname, '..');
  const detection = detectRequiredSkills({
    prompt: args.prompt,
    projectDir: args.projectDir,
    pluginRoot,
    limit: args.limit
  });

  if (args.sync) {
    detection.syncedToProject = syncSkillsToProject(detection, args.projectDir, pluginRoot);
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
  }
}

main();
