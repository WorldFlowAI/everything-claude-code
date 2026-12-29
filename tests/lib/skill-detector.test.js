/**
 * Tests for scripts/lib/skill-detector.js and skill frontmatter integrity
 *
 * Run with: node tests/lib/skill-detector.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  parseSkillFrontmatter,
  discoverSkills,
  detectProjectStack,
  detectPromptIntent,
  detectRequiredSkills,
  formatPromptContext
} = require('../../scripts/lib/skill-detector');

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

function createTempProject(files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecc-skill-detect-'));
  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = path.join(dir, relPath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, content, 'utf8');
  }
  return dir;
}

function cleanupTempProject(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

function runTests() {
  console.log('\n=== Testing skill-detector.js ===\n');

  let passed = 0;
  let failed = 0;

  const repoRoot = path.resolve(__dirname, '..', '..');

  console.log('parseSkillFrontmatter:');

  if (test('parses name, description, and array fields', () => {
    const sample = `---
name: sample-skill
description: "Helps with testing"
tags: [testing, automation]
stack: [python, rust]
triggers: [run tests, check]
---

# Sample Skill
`;
    const parsed = parseSkillFrontmatter(sample);
    assert.strictEqual(parsed.meta.name, 'sample-skill');
    assert.strictEqual(parsed.meta.description, 'Helps with testing');
    assert.deepStrictEqual(parsed.meta.tags, ['testing', 'automation']);
    assert.deepStrictEqual(parsed.meta.stack, ['python', 'rust']);
    assert.deepStrictEqual(parsed.meta.triggers, ['run tests', 'check']);
  })) passed++; else failed++;

  if (test('handles markdown without frontmatter', () => {
    const parsed = parseSkillFrontmatter('# Plain Markdown\nHello');
    assert.deepStrictEqual(parsed.meta, {});
    assert.ok(parsed.body.includes('# Plain Markdown'));
  })) passed++; else failed++;

  console.log('\nRepository Skills Frontmatter Validation:');

  if (test('all newly added skills in skills/ have valid name and description frontmatter', () => {
    const newSkills = [
      'skill-auto-detector',
      'prompt-auto-updater',
      'auto-sync-everything',
      'skill-scout',
      'continuous-learning-v2',
      'living-docs-sync',
      'python-patterns',
      'rust-patterns',
      'docker-patterns',
      'api-design',
      'database-migrations',
      'git-ops-workflow'
    ];

    for (const skillName of newSkills) {
      const skillFile = path.join(repoRoot, 'skills', skillName, 'SKILL.md');
      assert.ok(fs.existsSync(skillFile), `Missing SKILL.md in skills/${skillName}`);
      const content = fs.readFileSync(skillFile, 'utf8');
      const { meta } = parseSkillFrontmatter(content);
      assert.strictEqual(meta.name, skillName, `skills/${skillName}/SKILL.md frontmatter name mismatch`);
      assert.ok(meta.description && meta.description.length > 0, `skills/${skillName}/SKILL.md missing frontmatter description`);
    }

    const discovered = discoverSkills({
      projectDir: repoRoot,
      pluginRoot: repoRoot,
      claudeDir: path.join(repoRoot, '.nonexistent-claude'),
      learnedDir: path.join(repoRoot, '.nonexistent-learned')
    });
    assert.ok(discovered.length >= 23, `Expected at least 23 discovered skills, found ${discovered.length}`);
  })) passed++; else failed++;

  console.log('\ndetectProjectStack:');

  if (test('detects Rust + Docker project', () => {
    const tmp = createTempProject({
      'Cargo.toml': '[package]\nname = "synapse"\n',
      'Dockerfile': 'FROM rust:1.80\n'
    });
    try {
      const result = detectProjectStack(tmp);
      assert.ok(result.stacks.includes('rust'), 'Should detect rust');
      assert.ok(result.stacks.includes('docker'), 'Should detect docker');
    } finally {
      cleanupTempProject(tmp);
    }
  })) passed++; else failed++;

  if (test('detects Python + FastAPI + Database project', () => {
    const tmp = createTempProject({
      'pyproject.toml': '[project]\ndependencies = ["fastapi", "sqlalchemy", "pytest"]\n'
    });
    try {
      const result = detectProjectStack(tmp);
      assert.ok(result.stacks.includes('python'), 'Should detect python');
      assert.ok(result.stacks.includes('backend'), 'Should detect backend');
      assert.ok(result.stacks.includes('database'), 'Should detect database');
    } finally {
      cleanupTempProject(tmp);
    }
  })) passed++; else failed++;

  if (test('detects Next.js frontend + TypeScript from package.json', () => {
    const tmp = createTempProject({
      'tsconfig.json': '{}',
      'package.json': JSON.stringify({
        dependencies: { next: '15.0.0', react: '19.0.0' }
      })
    });
    try {
      const result = detectProjectStack(tmp);
      assert.ok(result.stacks.includes('typescript'));
      assert.ok(result.stacks.includes('javascript'));
      assert.ok(result.stacks.includes('frontend'));
    } finally {
      cleanupTempProject(tmp);
    }
  })) passed++; else failed++;

  console.log('\ndetectPromptIntent & detectRequiredSkills:');

  if (test('detects auto-sync and docs intents from prompt', () => {
    const intent = detectPromptIntent('Please auto update everything and sync docs and wiki for these skills');
    assert.ok(intent.intents.includes('auto-sync'));
    assert.ok(intent.intents.includes('docs-wiki'));
    assert.ok(intent.intents.includes('skill-management'));
    assert.ok(intent.syncActions.length > 0);
  })) passed++; else failed++;

  if (test('ranks python-patterns and api-design high for Python API prompt', () => {
    const tmp = createTempProject({
      'pyproject.toml': '[project]\ndependencies = ["fastapi", "pydantic"]\n'
    });
    try {
      const detection = detectRequiredSkills({
        prompt: 'Build a new REST API endpoint in Python with tests and security checks',
        projectDir: tmp,
        pluginRoot: repoRoot,
        claudeDir: path.join(tmp, '.empty-claude'),
        learnedDir: path.join(tmp, '.empty-learned'),
        limit: 6
      });

      const names = detection.requiredSkills.map(s => s.name);
      assert.ok(names.includes('python-patterns'), `Expected python-patterns in ${names.join(', ')}`);
      assert.ok(names.includes('api-design'), `Expected api-design in ${names.join(', ')}`);
      assert.strictEqual(detection.missingSkills.length, 0, `Unexpected missing skills: ${detection.missingSkills.join(', ')}`);
    } finally {
      cleanupTempProject(tmp);
    }
  })) passed++; else failed++;

  if (test('flags missing skills when catalog is empty', () => {
    const tmp = createTempProject({
      'Cargo.toml': '[package]\nname = "demo"\n'
    });
    try {
      const detection = detectRequiredSkills({
        prompt: 'Fix rust compiler error and add tests',
        projectDir: tmp,
        pluginRoot: path.join(tmp, '.empty-plugin'),
        claudeDir: path.join(tmp, '.empty-claude'),
        learnedDir: path.join(tmp, '.empty-learned')
      });
      assert.ok(detection.missingSkills.includes('rust-patterns'));
      assert.ok(detection.missingSkills.includes('tdd-workflow'));
    } finally {
      cleanupTempProject(tmp);
    }
  })) passed++; else failed++;

  if (test('discoverSkills respects project > plugin priority', () => {
    const tmp = createTempProject({
      '.claude/skills/python-patterns/SKILL.md': '---\nname: python-patterns\ndescription: Custom override\n---\n'
    });
    try {
      const skills = discoverSkills({
        projectDir: tmp,
        pluginRoot: repoRoot,
        claudeDir: path.join(tmp, '.empty-claude'),
        learnedDir: path.join(tmp, '.empty-learned')
      });
      const py = skills.find(s => s.name === 'python-patterns');
      assert.ok(py, 'Should find python-patterns');
      assert.strictEqual(py.source, 'project');
      assert.strictEqual(py.description, 'Custom override');
    } finally {
      cleanupTempProject(tmp);
    }
  })) passed++; else failed++;

  if (test('ignores filler English stopwords when ranking skills', () => {
    const tmp = createTempProject({});
    try {
      const detection = detectRequiredSkills({
        prompt: 'Please use this tool to write hello content and then stop',
        projectDir: tmp,
        pluginRoot: repoRoot,
        claudeDir: path.join(tmp, '.empty-claude'),
        learnedDir: path.join(tmp, '.empty-learned')
      });
      assert.strictEqual(detection.requiredSkills.length, 0, `Expected 0 matches for filler prompt, got ${detection.requiredSkills.map(s => s.name).join(', ')}`);
    } finally {
      cleanupTempProject(tmp);
    }
  })) passed++; else failed++;

  if (test('formatPromptContext formats clean AutoSkillContext block', () => {
    const detection = detectRequiredSkills({
      prompt: 'Auto update everything and review security',
      projectDir: repoRoot,
      pluginRoot: repoRoot,
      limit: 4
    });
    const text = formatPromptContext(detection);
    assert.ok(text.startsWith('[AutoSkillContext]'));
    assert.ok(text.includes('Required Skills (auto-load & follow):'));
    assert.ok(text.includes('Auto-Update Actions:'));
  })) passed++; else failed++;

  console.log('\n=== Test Results ===');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${passed + failed}\n`);

  process.exit(failed > 0 ? 1 : 0);
}

runTests();
