/**
 * Tests for hook scripts
 *
 * Run with: node tests/hooks/hooks.test.js
 */

const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execSync, spawn } = require('child_process');

// Test helper
function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    return true;
  } catch (err) {
    console.log(`  ✗ ${name}`);
    console.log(`    Error: ${err.message}`);
    return false;
  }
}

// Async test helper
async function asyncTest(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    return true;
  } catch (err) {
    console.log(`  ✗ ${name}`);
    console.log(`    Error: ${err.message}`);
    return false;
  }
}

// Run a script and capture output
function runScript(scriptPath, input = '', env = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn('node', [scriptPath], {
      env: { ...process.env, ...env },
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', data => stdout += data);
    proc.stderr.on('data', data => stderr += data);

    if (input) {
      proc.stdin.write(input);
    }
    proc.stdin.end();

    proc.on('close', code => {
      resolve({ code, stdout, stderr });
    });

    proc.on('error', reject);
  });
}

// Create a temporary test directory
function createTestDir() {
  const testDir = path.join(os.tmpdir(), `hooks-test-${Date.now()}`);
  fs.mkdirSync(testDir, { recursive: true });
  return testDir;
}

// Clean up test directory
function cleanupTestDir(testDir) {
  fs.rmSync(testDir, { recursive: true, force: true });
}

// Test suite
async function runTests() {
  console.log('\n=== Testing Hook Scripts ===\n');

  let passed = 0;
  let failed = 0;

  const scriptsDir = path.join(__dirname, '..', '..', 'scripts', 'hooks');

  // session-start.js tests
  console.log('session-start.js:');

  if (await asyncTest('runs without error', async () => {
    const result = await runScript(path.join(scriptsDir, 'session-start.js'));
    assert.strictEqual(result.code, 0, `Exit code should be 0, got ${result.code}`);
  })) passed++; else failed++;

  if (await asyncTest('outputs session info to stderr', async () => {
    const result = await runScript(path.join(scriptsDir, 'session-start.js'));
    assert.ok(
      result.stderr.includes('[SessionStart]') ||
      result.stderr.includes('Package manager'),
      'Should output session info'
    );
  })) passed++; else failed++;

  // session-end.js tests
  console.log('\nsession-end.js:');

  if (await asyncTest('runs without error', async () => {
    const result = await runScript(path.join(scriptsDir, 'session-end.js'));
    assert.strictEqual(result.code, 0, `Exit code should be 0, got ${result.code}`);
  })) passed++; else failed++;

  if (await asyncTest('creates or updates session file', async () => {
    // Run the script
    await runScript(path.join(scriptsDir, 'session-end.js'));

    // Check if session file was created
    const sessionsDir = path.join(os.homedir(), '.claude', 'sessions');
    const today = new Date().toISOString().split('T')[0];
    const sessionFile = path.join(sessionsDir, `${today}-session.tmp`);

    assert.ok(fs.existsSync(sessionFile), 'Session file should exist');
  })) passed++; else failed++;

  // pre-compact.js tests
  console.log('\npre-compact.js:');

  if (await asyncTest('runs without error', async () => {
    const result = await runScript(path.join(scriptsDir, 'pre-compact.js'));
    assert.strictEqual(result.code, 0, `Exit code should be 0, got ${result.code}`);
  })) passed++; else failed++;

  if (await asyncTest('outputs PreCompact message', async () => {
    const result = await runScript(path.join(scriptsDir, 'pre-compact.js'));
    assert.ok(result.stderr.includes('[PreCompact]'), 'Should output PreCompact message');
  })) passed++; else failed++;

  if (await asyncTest('creates compaction log', async () => {
    await runScript(path.join(scriptsDir, 'pre-compact.js'));
    const logFile = path.join(os.homedir(), '.claude', 'sessions', 'compaction-log.txt');
    assert.ok(fs.existsSync(logFile), 'Compaction log should exist');
  })) passed++; else failed++;

  // suggest-compact.js tests
  console.log('\nsuggest-compact.js:');

  if (await asyncTest('runs without error', async () => {
    const result = await runScript(path.join(scriptsDir, 'suggest-compact.js'), '', {
      CLAUDE_SESSION_ID: 'test-session-' + Date.now()
    });
    assert.strictEqual(result.code, 0, `Exit code should be 0, got ${result.code}`);
  })) passed++; else failed++;

  if (await asyncTest('increments counter on each call', async () => {
    const sessionId = 'test-counter-' + Date.now();

    // Run multiple times
    for (let i = 0; i < 3; i++) {
      await runScript(path.join(scriptsDir, 'suggest-compact.js'), '', {
        CLAUDE_SESSION_ID: sessionId
      });
    }

    // Check counter file
    const counterFile = path.join(os.tmpdir(), `claude-tool-count-${sessionId}`);
    const count = parseInt(fs.readFileSync(counterFile, 'utf8').trim(), 10);
    assert.strictEqual(count, 3, `Counter should be 3, got ${count}`);

    // Cleanup
    fs.unlinkSync(counterFile);
  })) passed++; else failed++;

  if (await asyncTest('suggests compact at threshold', async () => {
    const sessionId = 'test-threshold-' + Date.now();
    const counterFile = path.join(os.tmpdir(), `claude-tool-count-${sessionId}`);

    // Set counter to threshold - 1
    fs.writeFileSync(counterFile, '49');

    const result = await runScript(path.join(scriptsDir, 'suggest-compact.js'), '', {
      CLAUDE_SESSION_ID: sessionId,
      COMPACT_THRESHOLD: '50'
    });

    assert.ok(
      result.stderr.includes('50 tool calls reached'),
      'Should suggest compact at threshold'
    );

    // Cleanup
    fs.unlinkSync(counterFile);
  })) passed++; else failed++;

  // evaluate-session.js tests
  console.log('\nevaluate-session.js:');

  if (await asyncTest('runs without error when no transcript', async () => {
    const result = await runScript(path.join(scriptsDir, 'evaluate-session.js'));
    assert.strictEqual(result.code, 0, `Exit code should be 0, got ${result.code}`);
  })) passed++; else failed++;

  if (await asyncTest('skips short sessions', async () => {
    const testDir = createTestDir();
    const transcriptPath = path.join(testDir, 'transcript.jsonl');

    // Create a short transcript (less than 10 user messages)
    const transcript = Array(5).fill('{"type":"user","content":"test"}\n').join('');
    fs.writeFileSync(transcriptPath, transcript);

    const result = await runScript(path.join(scriptsDir, 'evaluate-session.js'), '', {
      CLAUDE_TRANSCRIPT_PATH: transcriptPath
    });

    assert.ok(
      result.stderr.includes('Session too short'),
      'Should indicate session is too short'
    );

    cleanupTestDir(testDir);
  })) passed++; else failed++;

  if (await asyncTest('processes sessions with enough messages', async () => {
    const testDir = createTestDir();
    const transcriptPath = path.join(testDir, 'transcript.jsonl');

    // Create a longer transcript (more than 10 user messages)
    const transcript = Array(15).fill('{"type":"user","content":"test"}\n').join('');
    fs.writeFileSync(transcriptPath, transcript);

    const result = await runScript(path.join(scriptsDir, 'evaluate-session.js'), '', {
      CLAUDE_TRANSCRIPT_PATH: transcriptPath
    });

    assert.ok(
      result.stderr.includes('15 messages'),
      'Should report message count'
    );

    cleanupTestDir(testDir);
  })) passed++; else failed++;

  // prompt-skill-updater.js tests
  console.log('\nprompt-skill-updater.js:');

  if (await asyncTest('exits cleanly on empty prompt', async () => {
    const sessionId = 'test-prompt-empty-' + Date.now();
    const result = await runScript(
      path.join(scriptsDir, 'prompt-skill-updater.js'),
      JSON.stringify({ prompt: '', session_id: sessionId })
    );
    assert.strictEqual(result.code, 0, `Exit code should be 0, got ${result.code}`);
    assert.strictEqual(result.stdout.trim(), '', 'Empty prompt should not emit stdout context');
  })) passed++; else failed++;

  if (await asyncTest('injects AutoSkillContext for matching prompt and stack', async () => {
    const testDir = createTestDir();
    fs.writeFileSync(path.join(testDir, 'Cargo.toml'), '[package]\nname = "synapse"\n');
    const sessionId = 'test-prompt-rust-' + Date.now();

    const result = await runScript(
      path.join(scriptsDir, 'prompt-skill-updater.js'),
      JSON.stringify({
        prompt: 'Implement a Rust module and auto update docs',
        cwd: testDir,
        session_id: sessionId
      })
    );

    assert.strictEqual(result.code, 0);
    assert.ok(result.stdout.includes('[AutoSkillContext]'), 'Should inject AutoSkillContext to stdout');
    assert.ok(result.stdout.includes('rust-patterns'), 'Should detect rust-patterns');
    assert.ok(result.stderr.includes('[PromptSkillUpdater]'), 'Should log summary to stderr');

    const cacheFile = path.join(os.tmpdir(), `claude-detected-skills-${sessionId}.json`);
    if (fs.existsSync(cacheFile)) fs.unlinkSync(cacheFile);
    cleanupTestDir(testDir);
  })) passed++; else failed++;

  // auto-sync-tracker.js tests
  console.log('\nauto-sync-tracker.js:');

  if (await asyncTest('queues pending auto-sync on manifest edit and emits additionalContext', async () => {
    const sessionId = 'test-sync-' + Date.now();
    const payload = {
      tool_input: { file_path: '/repo/package.json' },
      session_id: sessionId
    };

    const result = await runScript(
      path.join(scriptsDir, 'auto-sync-tracker.js'),
      JSON.stringify(payload)
    );

    assert.strictEqual(result.code, 0);
    assert.ok(result.stderr.includes('[AutoSyncTracker]'), 'Should log queued update');
    const parsedOut = JSON.parse(result.stdout.trim());
    assert.strictEqual(parsedOut.hookSpecificOutput.hookEventName, 'PostToolUse');
    assert.ok(parsedOut.hookSpecificOutput.additionalContext.includes('package.json'));

    const syncFile = path.join(os.tmpdir(), `claude-sync-pending-${sessionId}.json`);
    assert.ok(fs.existsSync(syncFile), 'Should create pending sync file');
    const syncData = JSON.parse(fs.readFileSync(syncFile, 'utf8'));
    assert.ok(syncData.actions.length > 0, 'Should record sync action');
    fs.unlinkSync(syncFile);
  })) passed++; else failed++;

  if (await asyncTest('stays silent on ordinary non-manifest file edits', async () => {
    const sessionId = 'test-sync-noop-' + Date.now();
    const result = await runScript(
      path.join(scriptsDir, 'auto-sync-tracker.js'),
      JSON.stringify({ tool_name: 'Edit', tool_input: { file_path: '/repo/src/index.ts' }, session_id: sessionId })
    );
    assert.strictEqual(result.code, 0);
    assert.strictEqual(result.stdout.trim(), '', 'Ordinary edits should not emit stdout');
  })) passed++; else failed++;

  if (await asyncTest('ignores non-edit tools such as Read even for manifest files', async () => {
    const sessionId = 'test-sync-read-' + Date.now();
    const result = await runScript(
      path.join(scriptsDir, 'auto-sync-tracker.js'),
      JSON.stringify({ tool_name: 'Read', tool_input: { file_path: '/repo/package.json' }, session_id: sessionId })
    );
    assert.strictEqual(result.code, 0);
    assert.strictEqual(result.stdout.trim(), '', 'Read tool should not queue sync actions');
    const syncFile = path.join(os.tmpdir(), `claude-sync-pending-${sessionId}.json`);
    assert.ok(!fs.existsSync(syncFile), 'Read tool must not create pending sync file');
  })) passed++; else failed++;

  if (await asyncTest('hands off pending sync to prompt-skill-updater and clears on ack-sync', async () => {
    const sessionId = 'test-handoff-' + Date.now();
    const testDir = createTestDir();
    try {
      await runScript(
        path.join(scriptsDir, 'auto-sync-tracker.js'),
        JSON.stringify({ tool_name: 'Write', tool_input: { file_path: path.join(testDir, 'package.json') }, session_id: sessionId })
      );

      const promptRes = await runScript(
        path.join(scriptsDir, 'prompt-skill-updater.js'),
        JSON.stringify({ prompt: 'check status', cwd: testDir, session_id: sessionId })
      );
      assert.strictEqual(promptRes.code, 0);
      assert.ok(promptRes.stdout.includes('Pending auto-update:'), 'Prompt hook should emit queued Pending auto-update action');

      execSync(`node "${path.join(__dirname, '..', '..', 'scripts', 'detect-skills.js')}" --session-id "${sessionId}" --ack-sync`);

      const afterAckRes = await runScript(
        path.join(scriptsDir, 'prompt-skill-updater.js'),
        JSON.stringify({ prompt: '', cwd: testDir, session_id: sessionId })
      );
      assert.strictEqual(afterAckRes.stdout.trim(), '', 'Cleared session queue should not emit pending actions');
    } finally {
      const cacheFile = path.join(os.tmpdir(), `claude-detected-skills-${sessionId}.json`);
      if (fs.existsSync(cacheFile)) fs.unlinkSync(cacheFile);
      const syncFile = path.join(os.tmpdir(), `claude-sync-pending-${sessionId}.json`);
      if (fs.existsSync(syncFile)) fs.unlinkSync(syncFile);
      cleanupTestDir(testDir);
    }
  })) passed++; else failed++;

  if (await asyncTest('preserves actions added or repeated after snapshot when using --ack-seq and reads CLAUDE_CODE_SESSION_ID', async () => {
    const sessionId = 'test-snapshot-' + Date.now();
    const testDir = createTestDir();
    try {
      await runScript(
        path.join(scriptsDir, 'auto-sync-tracker.js'),
        JSON.stringify({ tool_name: 'Write', tool_input: { file_path: path.join(testDir, 'package.json') }, session_id: sessionId })
      );

      const snapshotOut = execSync(
        `node "${path.join(__dirname, '..', '..', 'scripts', 'detect-skills.js')}" --cwd "${testDir}" --json`,
        { env: { ...process.env, CLAUDE_CODE_SESSION_ID: sessionId }, encoding: 'utf8' }
      );
      const snapshot = JSON.parse(snapshotOut);
      assert.ok(snapshot.pendingSyncSnapshotSeq >= 1);
      assert.ok(snapshot.syncActions.some(a => a.includes('Dependencies changed')));

      // Simulate a repeated edit to package.json AND a new .env.example edit AFTER the snapshot
      await runScript(
        path.join(scriptsDir, 'auto-sync-tracker.js'),
        JSON.stringify({ tool_name: 'Edit', tool_input: { file_path: path.join(testDir, 'package.json') }, session_id: sessionId })
      );
      await runScript(
        path.join(scriptsDir, 'auto-sync-tracker.js'),
        JSON.stringify({ tool_name: 'Write', tool_input: { file_path: path.join(testDir, '.env.example') }, session_id: sessionId })
      );

      execSync(
        `node "${path.join(__dirname, '..', '..', 'scripts', 'detect-skills.js')}" --ack-sync --ack-seq ${snapshot.pendingSyncSnapshotSeq}`,
        { env: { ...process.env, CLAUDE_CODE_SESSION_ID: sessionId } }
      );

      const afterOut = execSync(
        `node "${path.join(__dirname, '..', '..', 'scripts', 'detect-skills.js')}" --cwd "${testDir}" --json`,
        { env: { ...process.env, CLAUDE_CODE_SESSION_ID: sessionId }, encoding: 'utf8' }
      );
      const after = JSON.parse(afterOut);
      assert.ok(after.syncActions.some(a => a.includes('Dependencies changed')), 'Repeated post-snapshot action must remain pending');
      assert.ok(after.syncActions.some(a => a.includes('Environment template changed')), 'New post-snapshot action must remain pending');
    } finally {
      const syncFile = path.join(os.tmpdir(), `claude-sync-pending-${sessionId}.json`);
      const seqFile = path.join(os.tmpdir(), `claude-sync-seq-${sessionId}.txt`);
      if (fs.existsSync(syncFile)) fs.unlinkSync(syncFile);
      if (fs.existsSync(seqFile)) fs.unlinkSync(seqFile);
      cleanupTestDir(testDir);
    }
  })) passed++; else failed++;

  if (await asyncTest('rejects invalid --ack-seq values without clearing pending queue', async () => {
    const { queuePendingSync, readPendingSync, getPendingSyncPath, getPendingSeqPath } = require('../../scripts/lib/sync-queue');
    const sessionId = 'test-invalid-seq-' + Date.now();
    try {
      queuePendingSync(sessionId, ['Action A'], ['/repo/package.json']);
      const detectScript = path.join(__dirname, '..', '..', 'scripts', 'detect-skills.js');

      for (const badArg of ['typo', '5x']) {
        let failedExit = false;
        try {
          execSync(`node "${detectScript}" --session-id "${sessionId}" --ack-sync --ack-seq ${badArg}`, { stdio: 'pipe' });
        } catch {
          failedExit = true;
        }
        assert.ok(failedExit, `--ack-seq ${badArg} must exit non-zero`);
      }

      assert.deepStrictEqual(readPendingSync(sessionId), ['Action A'], 'Pending queue must remain untouched on invalid --ack-seq');
    } finally {
      if (fs.existsSync(getPendingSyncPath(sessionId))) fs.unlinkSync(getPendingSyncPath(sessionId));
      if (fs.existsSync(getPendingSeqPath(sessionId))) fs.unlinkSync(getPendingSeqPath(sessionId));
    }
  })) passed++; else failed++;

  if (await asyncTest('keeps snapshot seq consistent with queue, restores missing seq file on ack, and does not reclaim live writer lock', async () => {
    const {
      queuePendingSync,
      acknowledgePendingSync,
      readPendingSync,
      readPendingSyncState,
      getPendingSyncPath,
      getPendingSeqPath
    } = require('../../scripts/lib/sync-queue');
    const sessionId = 'test-seq-persist-' + Date.now();
    const syncPath = getPendingSyncPath(sessionId);
    const seqPath = getPendingSeqPath(sessionId);
    const lockPath = `${syncPath}.lock`;

    try {
      const first = queuePendingSync(sessionId, ['Action 1'], ['/repo/a.json']);
      assert.strictEqual(first.seq, 1);

      // Concurrent seqPath bump must not inflate snapshot seq for older syncPath contents
      fs.writeFileSync(seqPath, '2', 'utf8');
      const snap = readPendingSyncState(sessionId);
      assert.strictEqual(snap.seq, 1, 'Snapshot seq must match queue file contents');
      assert.deepStrictEqual(snap.actions, ['Action 1']);

      // Deleting seqPath while syncPath exists must still preserve seq on acknowledgement
      fs.unlinkSync(seqPath);
      const cleared = acknowledgePendingSync(sessionId, null, 1);
      assert.strictEqual(cleared.cleared, 1);
      assert.ok(!fs.existsSync(syncPath), 'Queue file should be removed when empty');
      assert.strictEqual(fs.readFileSync(seqPath, 'utf8').trim(), '1', 'Seq file should be restored before unlinking queue');

      const second = queuePendingSync(sessionId, ['Action 2'], ['/repo/b.json']);
      assert.strictEqual(second.seq, 2);
      const staleAck = acknowledgePendingSync(sessionId, null, 1);
      assert.strictEqual(staleAck.cleared, 0);
      assert.deepStrictEqual(readPendingSync(sessionId), ['Action 2']);

      // Dead PID lock is recovered immediately
      const deadProc = require('child_process').spawnSync('node', ['-e', 'console.log(process.pid)'], { encoding: 'utf8' });
      const deadPid = Number(deadProc.stdout.trim());
      fs.writeFileSync(lockPath, `${deadPid}:0:abandoned`, 'utf8');
      const third = queuePendingSync(sessionId, ['Action 3'], ['/repo/c.json']);
      assert.strictEqual(third.seq, 3);
      assert.deepStrictEqual(readPendingSync(sessionId), ['Action 2', 'Action 3']);

      // Reused PID lock (live PID whose start identity/createdMs differs from lock token) IS reclaimed once past STALE_LOCK_MS
      const stalePast = Date.now() - 2000;
      const fakeStartId = process.platform === 'linux' ? 'ticks-1' : 'ms-1000';
      fs.writeFileSync(lockPath, `${process.pid}:${fakeStartId}:1000:reused`, 'utf8');
      fs.utimesSync(lockPath, new Date(stalePast), new Date(stalePast));
      const reused = queuePendingSync(sessionId, ['Action ReusedPID'], ['/repo/reused.json']);
      assert.strictEqual(reused.seq, 4);
      assert.ok(readPendingSync(sessionId).includes('Action ReusedPID'), 'Abandoned lock with reused PID must be reclaimed');

      // Live PID lock held > 1.7s (> STALE_LOCK_MS) must NOT be reclaimed while owner is active
      const waitForChild = child => new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('close', code => resolve(code));
      });
      const syncQueueModule = path.join(__dirname, '..', '..', 'scripts', 'lib', 'sync-queue.js');
      const childScript = `
        const fs = require('fs');
        const sq = require(${JSON.stringify(syncQueueModule)});
        const lockPath = ${JSON.stringify(lockPath)};
        const startId = process.platform === 'linux'
          ? 'ticks-' + fs.readFileSync('/proc/' + process.pid + '/stat', 'utf8').split(')').pop().trim().split(/\\s+/)[19]
          : 'ms-' + Math.round(Date.now() - process.uptime() * 1000);
        const tok = process.pid + ':' + startId + ':' + Date.now() + ':live';
        fs.writeFileSync(lockPath, tok, { flag: 'wx' });
        setTimeout(() => {
          fs.unlinkSync(lockPath);
          sq.queuePendingSync(${JSON.stringify(sessionId)}, ['Action Live'], ['/repo/live.json']);
        }, 1700);
      `;
      const liveChild = spawn('node', ['-e', childScript], { stdio: 'ignore' });
      const liveDone = waitForChild(liveChild);
      await new Promise(r => setTimeout(r, 150));

      const secondChild = spawn(
        'node',
        ['-e', `require(${JSON.stringify(syncQueueModule)}).queuePendingSync(${JSON.stringify(sessionId)}, ['Action Concurrent'], ['/repo/conc.json']);`],
        { stdio: 'pipe' }
      );
      const secondDone = waitForChild(secondChild);

      const [liveCode, secondCode] = await Promise.all([liveDone, secondDone]);
      assert.strictEqual(liveCode, 0);
      assert.strictEqual(secondCode, 0);

      const finalActions = readPendingSync(sessionId);
      assert.ok(finalActions.includes('Action Live'), 'Live lock writer action must be retained');
      assert.ok(finalActions.includes('Action Concurrent'), 'Waiting writer action must be retained');
    } finally {
      if (fs.existsSync(lockPath)) fs.unlinkSync(lockPath);
      if (fs.existsSync(syncPath)) fs.unlinkSync(syncPath);
      if (fs.existsSync(seqPath)) fs.unlinkSync(seqPath);
    }
  })) passed++; else failed++;

  // hooks.json validation
  console.log('\nhooks.json Validation:');

  if (test('hooks.json is valid JSON', () => {
    const hooksPath = path.join(__dirname, '..', '..', 'hooks', 'hooks.json');
    const content = fs.readFileSync(hooksPath, 'utf8');
    JSON.parse(content); // Will throw if invalid
  })) passed++; else failed++;

  if (test('hooks.json has required event types', () => {
    const hooksPath = path.join(__dirname, '..', '..', 'hooks', 'hooks.json');
    const hooks = JSON.parse(fs.readFileSync(hooksPath, 'utf8'));

    assert.ok(hooks.hooks.PreToolUse, 'Should have PreToolUse hooks');
    assert.ok(hooks.hooks.PostToolUse, 'Should have PostToolUse hooks');
    assert.strictEqual(hooks.hooks.PostToolUse[0].matcher, 'Edit|Write', 'auto-sync-tracker should use Edit|Write regex matcher');
    assert.ok(hooks.hooks.SessionStart, 'Should have SessionStart hooks');
    assert.ok(hooks.hooks.UserPromptSubmit, 'Should have UserPromptSubmit hooks');
    assert.ok(hooks.hooks.Stop, 'Should have Stop hooks');
    assert.ok(hooks.hooks.PreCompact, 'Should have PreCompact hooks');
  })) passed++; else failed++;

  if (test('all hook commands use node', () => {
    const hooksPath = path.join(__dirname, '..', '..', 'hooks', 'hooks.json');
    const hooks = JSON.parse(fs.readFileSync(hooksPath, 'utf8'));

    const checkHooks = (hookArray) => {
      for (const entry of hookArray) {
        for (const hook of entry.hooks) {
          if (hook.type === 'command') {
            assert.ok(
              hook.command.startsWith('node'),
              `Hook command should start with 'node': ${hook.command.substring(0, 50)}...`
            );
          }
        }
      }
    };

    for (const [eventType, hookArray] of Object.entries(hooks.hooks)) {
      checkHooks(hookArray);
    }
  })) passed++; else failed++;

  if (test('script references use CLAUDE_PLUGIN_ROOT variable', () => {
    const hooksPath = path.join(__dirname, '..', '..', 'hooks', 'hooks.json');
    const hooks = JSON.parse(fs.readFileSync(hooksPath, 'utf8'));

    const checkHooks = (hookArray) => {
      for (const entry of hookArray) {
        for (const hook of entry.hooks) {
          if (hook.type === 'command' && hook.command.includes('scripts/hooks/')) {
            // Check for the literal string "${CLAUDE_PLUGIN_ROOT}" in the command
            const hasPluginRoot = hook.command.includes('${CLAUDE_PLUGIN_ROOT}');
            assert.ok(
              hasPluginRoot,
              `Script paths should use CLAUDE_PLUGIN_ROOT: ${hook.command.substring(0, 80)}...`
            );
          }
        }
      }
    };

    for (const [eventType, hookArray] of Object.entries(hooks.hooks)) {
      checkHooks(hookArray);
    }
  })) passed++; else failed++;

  // Summary
  console.log('\n=== Test Results ===');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${passed + failed}\n`);

  process.exit(failed > 0 ? 1 : 0);
}

runTests();
