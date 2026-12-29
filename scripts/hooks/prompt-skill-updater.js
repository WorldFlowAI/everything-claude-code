#!/usr/bin/env node
/**
 * UserPromptSubmit Hook - Automatic Skill Detection & Prompt Context Updater
 *
 * Cross-platform (Windows, macOS, Linux)
 *
 * Runs whenever the user submits a prompt:
 * 1. Detects the project stack and prompt intent
 * 2. Matches required skills from plugin, global, learned, and project catalogs
 * 3. Checks for pending auto-sync updates triggered during the session
 * 4. Prints concise [AutoSkillContext] to stdout so Claude's prompt automatically
 *    includes the required skills and update actions
 */

const fs = require('fs');
const path = require('path');
const {
  getTempDir,
  readStdinJson,
  readFile,
  writeFile,
  log
} = require('../lib/utils');
const {
  detectRequiredSkills,
  formatPromptContext
} = require('../lib/skill-detector');

function getPendingSyncPath(sessionId) {
  return path.join(getTempDir(), `claude-sync-pending-${sessionId}.json`);
}

function getDetectedCachePath(sessionId) {
  return path.join(getTempDir(), `claude-detected-skills-${sessionId}.json`);
}

function readPendingSync(sessionId) {
  const raw = readFile(getPendingSyncPath(sessionId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.actions) ? parsed.actions : [];
  } catch {
    return [];
  }
}

async function main() {
  let input = {};
  try {
    input = await readStdinJson();
  } catch {
    input = {};
  }

  const prompt = input.prompt || input.user_prompt || input.message || process.env.CLAUDE_USER_PROMPT || '';
  const projectDir = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const sessionId = input.session_id || process.env.CLAUDE_SESSION_ID || String(process.ppid || 'default');
  const pluginRoot = process.env.CLAUDE_PLUGIN_ROOT || path.resolve(__dirname, '..', '..');

  const pendingSync = readPendingSync(sessionId);

  if (!String(prompt).trim() && pendingSync.length === 0) {
    process.exit(0);
  }

  const detection = detectRequiredSkills({
    prompt,
    projectDir,
    pluginRoot,
    pendingSync,
    limit: 5
  });

  // Save detected skills cache for session tracking
  try {
    writeFile(
      getDetectedCachePath(sessionId),
      JSON.stringify({
        updatedAt: new Date().toISOString(),
        projectDir,
        stacks: detection.project.stacks,
        intents: detection.intent.intents,
        requiredSkills: detection.requiredSkills.map(s => s.name),
        missingSkills: detection.missingSkills
      }, null, 2)
    );
  } catch {
    // Non-fatal if cache cannot be written
  }

  if (
    detection.requiredSkills.length > 0 ||
    detection.missingSkills.length > 0 ||
    detection.syncActions.length > 0
  ) {
    const contextBlock = formatPromptContext(detection);
    process.stdout.write(contextBlock + '\n');

    const skillNames = detection.requiredSkills.map(s => s.name).join(', ') || 'none';
    log(`[PromptSkillUpdater] Auto-detected skills: ${skillNames}`);
  }

  process.exit(0);
}

main().catch(err => {
  console.error('[PromptSkillUpdater] Error:', err.message);
  process.exit(0); // Never block prompt submission
});
