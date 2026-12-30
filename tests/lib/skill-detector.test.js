/**
 * Tests for scripts/lib/skill-detector.js and skill frontmatter integrity
 *
 * Run with: node tests/lib/skill-detector.test.js
 */

const assert = require('assert');
const { execFileSync } = require('child_process');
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

  if (test('discovers project-local .claude/skills/learned/*.md with project priority', () => {
    const tmp = createTempProject({
      '.claude/skills/learned/project-fix.md': '---\nname: project-fix\ndescription: Project learned pattern\n---\n'
    });
    try {
      const skills = discoverSkills({
        projectDir: tmp,
        pluginRoot: repoRoot,
        claudeDir: path.join(tmp, '.empty-claude'),
        learnedDir: path.join(tmp, '.empty-learned')
      });
      const learned = skills.find(s => s.name === 'project-fix');
      assert.ok(learned, 'Should discover project-local learned pattern');
      assert.strictEqual(learned.source, 'project');
    } finally {
      cleanupTempProject(tmp);
    }
  })) passed++; else failed++;

  if (test('reads Cargo.toml dependencies (axum, sqlx) for backend and database stacks', () => {
    const tmp = createTempProject({
      'Cargo.toml': '[package]\nname = "synapse"\n\n[dependencies]\naxum = "0.7"\nsqlx = "0.8"\n'
    });
    try {
      const result = detectProjectStack(tmp);
      assert.ok(result.stacks.includes('rust'));
      assert.ok(result.stacks.includes('backend'), 'Should detect backend from axum');
      assert.ok(result.stacks.includes('database'), 'Should detect database from sqlx');
    } finally {
      cleanupTempProject(tmp);
    }
  })) passed++; else failed++;

  if (test('does not match Python dependency names inside pyproject.toml description', () => {
    const tmp = createTempProject({
      'pyproject.toml': '[project]\nname = "cli"\ndescription = "an upgrade tool"\ndependencies = []\n'
    });
    try {
      const result = detectProjectStack(tmp);
      assert.ok(result.stacks.includes('python'));
      assert.ok(!result.stacks.includes('database'), 'pg inside upgrade description must not trigger database');
    } finally {
      cleanupTempProject(tmp);
    }
  })) passed++; else failed++;

  if (test('matches complete skill identifiers (continuous-learning-v2 does not match v1)', () => {
    const tmp = createTempProject({});
    try {
      const detection = detectRequiredSkills({
        prompt: 'Use continuous-learning-v2',
        projectDir: tmp,
        pluginRoot: repoRoot,
        claudeDir: path.join(tmp, '.empty-claude'),
        learnedDir: path.join(tmp, '.empty-learned'),
        limit: 1
      });
      assert.strictEqual(detection.requiredSkills[0].name, 'continuous-learning-v2');
    } finally {
      cleanupTempProject(tmp);
    }
  })) passed++; else failed++;

  if (test('applies word boundaries to triggers (avoids capital->api, async->sync, improve->pr)', () => {
    const tmp = createTempProject({});
    try {
      const detection = detectRequiredSkills({
        prompt: 'rapid capital async function improve this project',
        projectDir: tmp,
        pluginRoot: repoRoot,
        claudeDir: path.join(tmp, '.empty-claude'),
        learnedDir: path.join(tmp, '.empty-learned')
      });
      const triggerReasons = detection.requiredSkills.flatMap(s => s.reasons.filter(r => r.startsWith('trigger:')));
      assert.strictEqual(triggerReasons.length, 0, `Unexpected substring triggers: ${triggerReasons.join(', ')}`);
    } finally {
      cleanupTempProject(tmp);
    }
  })) passed++; else failed++;

  if (test('detect-skills.js --sync rejects symlink targets outside .claude/skills', () => {
    const tmp = createTempProject({});
    const externalDir = createTempProject({
      'SKILL.md': '---\nname: custom-external\ndescription: External custom skill\n---\nCUSTOM_CONTENT\n'
    });
    try {
      const skillsRoot = path.join(tmp, '.claude', 'skills');
      fs.mkdirSync(skillsRoot, { recursive: true });
      const linkPath = path.join(skillsRoot, 'python-patterns');
      fs.symlinkSync(externalDir, linkPath, process.platform === 'win32' ? 'junction' : 'dir');

      const out = execFileSync(
        'node',
        [path.join(repoRoot, 'scripts', 'detect-skills.js'), '--cwd', tmp, '--prompt', 'python-patterns', '--sync', '--limit', '1', '--json'],
        { encoding: 'utf8' }
      );
      const parsed = JSON.parse(out);
      assert.strictEqual(parsed.syncedToProject.length, 0, 'Should not sync over external symlink target');
      assert.ok(parsed.skippedSyncTargets && parsed.skippedSyncTargets.length === 1);
      assert.ok(
        parsed.skippedSyncTargets[0].reason.includes('Refusing to follow symlink outside skill directory'),
        `Unexpected rejection reason: ${parsed.skippedSyncTargets[0].reason}`
      );
      const externalContent = fs.readFileSync(path.join(externalDir, 'SKILL.md'), 'utf8');
      assert.ok(externalContent.includes('CUSTOM_CONTENT'), 'External custom skill must stay intact');
    } finally {
      cleanupTempProject(tmp);
      cleanupTempProject(externalDir);
    }
  })) passed++; else failed++;

  if (test('detect-skills.js --sync rejects dangling destination symlinks', () => {
    const tmp = createTempProject({});
    const deletedTarget = createTempProject({});
    try {
      const skillsRoot = path.join(tmp, '.claude', 'skills');
      fs.mkdirSync(skillsRoot, { recursive: true });
      const danglingLink = path.join(skillsRoot, 'python-patterns');
      fs.symlinkSync(deletedTarget, danglingLink, process.platform === 'win32' ? 'junction' : 'dir');
      fs.rmSync(deletedTarget, { recursive: true, force: true });

      const out = execFileSync(
        'node',
        [path.join(repoRoot, 'scripts', 'detect-skills.js'), '--cwd', tmp, '--prompt', 'python-patterns', '--sync', '--limit', '1', '--json'],
        { encoding: 'utf8' }
      );
      const parsed = JSON.parse(out);
      assert.strictEqual(parsed.syncedToProject.length, 0);
      assert.strictEqual(parsed.skippedSyncTargets.length, 1);
      assert.ok(parsed.skippedSyncTargets[0].reason.includes('Refusing to follow symlink outside skill directory'));
      assert.ok(!fs.existsSync(deletedTarget), 'Dangling symlink target must not be created');
    } finally {
      cleanupTempProject(tmp);
      if (fs.existsSync(deletedTarget)) cleanupTempProject(deletedTarget);
    }
  })) passed++; else failed++;

  if (test('detect-skills.js --sync works through a symlinked --cwd ancestor and refuses overwriting mismatched local skill', () => {
    const realProject = createTempProject({
      '.claude/skills/python-patterns/SKILL.md': '---\nname: custom-python\ndescription: Custom local\n---\nLOCAL_EDITS\n'
    });
    const aliasParent = createTempProject({});
    const aliasProject = path.join(aliasParent, 'alias-project');
    try {
      fs.symlinkSync(realProject, aliasProject, process.platform === 'win32' ? 'junction' : 'dir');

      const mismatchOut = execFileSync(
        'node',
        [path.join(repoRoot, 'scripts', 'detect-skills.js'), '--cwd', aliasProject, '--prompt', 'python-patterns', '--sync', '--limit', '1', '--json'],
        { encoding: 'utf8' }
      );
      const mismatchParsed = JSON.parse(mismatchOut);
      assert.strictEqual(mismatchParsed.syncedToProject.length, 0);
      assert.ok(mismatchParsed.skippedSyncTargets[0].reason.includes('not the same plugin skill'));
      assert.ok(
        fs.readFileSync(path.join(realProject, '.claude/skills/python-patterns/SKILL.md'), 'utf8').includes('LOCAL_EDITS'),
        'Local skill contents must remain untouched'
      );

      const okOut = execFileSync(
        'node',
        [path.join(repoRoot, 'scripts', 'detect-skills.js'), '--cwd', aliasProject, '--prompt', 'rust-patterns', '--sync', '--limit', '1', '--json'],
        { encoding: 'utf8' }
      );
      const okParsed = JSON.parse(okOut);
      assert.deepStrictEqual(okParsed.syncedToProject, ['rust-patterns']);
    } finally {
      cleanupTempProject(aliasParent);
      cleanupTempProject(realProject);
    }
  })) passed++; else failed++;

  if (test('discovers symlinked skills and skips broken symlinks in skills directory', () => {
    const externalSkill = createTempProject({
      'SKILL.md': '---\nname: linked-skill\ndescription: Symlinked skill\n---\n'
    });
    const deletedSkill = createTempProject({});
    const globalDir = createTempProject({});
    try {
      const skillsDir = path.join(globalDir, 'skills');
      fs.mkdirSync(skillsDir, { recursive: true });
      fs.symlinkSync(externalSkill, path.join(skillsDir, 'linked-skill'), process.platform === 'win32' ? 'junction' : 'dir');
      fs.symlinkSync(deletedSkill, path.join(skillsDir, 'broken-skill'), process.platform === 'win32' ? 'junction' : 'dir');
      fs.rmSync(deletedSkill, { recursive: true, force: true });

      const discovered = discoverSkills({
        projectDir: globalDir,
        pluginRoot: path.join(globalDir, '.empty-plugin'),
        claudeDir: globalDir,
        learnedDir: path.join(globalDir, '.empty-learned')
      });
      assert.ok(discovered.some(s => s.name === 'linked-skill'), 'Should discover valid symlinked skill');
    } finally {
      cleanupTempProject(externalSkill);
      if (fs.existsSync(deletedSkill)) cleanupTempProject(deletedSkill);
      cleanupTempProject(globalDir);
    }
  })) passed++; else failed++;

  if (test('parses Poetry group.<name>.dependencies, extras like uvicorn[standard], ignores optional group names, and handles nested Cargo tables', () => {
    const pyTmp = createTempProject({
      'pyproject.toml': `[project]
name = "svc"
dependencies = [
  "uvicorn[standard]",
  "fastapi",
  "sqlalchemy",
]

[project.optional-dependencies]
pg = ["pytest"]

[tool.poetry.group.test.dependencies]
django = "*"
`
    });
    const cargoTmp = createTempProject({
      'Cargo.toml': `[package]
name = "svc"

[dependencies.axum]
version = "0.7"
`
    });
    try {
      const pyRes = detectProjectStack(pyTmp);
      assert.ok(pyRes.stacks.includes('python'));
      assert.ok(pyRes.stacks.includes('backend'), 'Should detect backend past uvicorn[standard]');
      assert.ok(pyRes.stacks.includes('database'), 'Should detect database from sqlalchemy');

      const optOnlyTmp = createTempProject({
        'pyproject.toml': '[project]\nname = "cli"\n[project.optional-dependencies]\npg = ["pytest"]\n'
      });
      try {
        const optRes = detectProjectStack(optOnlyTmp);
        assert.ok(!optRes.stacks.includes('database'), 'Optional group name pg must not trigger database');
      } finally {
        cleanupTempProject(optOnlyTmp);
      }

      const poetryGroupTmp = createTempProject({
        'pyproject.toml': '[tool.poetry.group.test.dependencies]\nfastapi = "*"\n'
      });
      try {
        const poetryRes = detectProjectStack(poetryGroupTmp);
        assert.ok(poetryRes.stacks.includes('backend'), 'Poetry non-dev group should be parsed');
      } finally {
        cleanupTempProject(poetryGroupTmp);
      }

      const cargoRes = detectProjectStack(cargoTmp);
      assert.ok(cargoRes.stacks.includes('rust'));
      assert.ok(cargoRes.stacks.includes('backend'), 'Nested [dependencies.axum] should trigger backend');

      const wsCargoTmp = createTempProject({
        'Cargo.toml': '[workspace.dependencies.axum]\nversion = "0.7"\n'
      });
      try {
        const wsCargoRes = detectProjectStack(wsCargoTmp);
        assert.ok(wsCargoRes.stacks.includes('rust'));
        assert.ok(wsCargoRes.stacks.includes('backend'), 'Nested [workspace.dependencies.axum] should trigger backend');
      } finally {
        cleanupTempProject(wsCargoTmp);
      }

      const urlFragPyTmp = createTempProject({
        'pyproject.toml': `[project]
dependencies = [
  "requests[security] @ git+https://example.invalid/client.git#subdirectory=src",
  "fastapi>=0.110; python_version >= '3.10'",
]
description = "django client generator"
`
      });
      try {
        const urlFragRes = detectProjectStack(urlFragPyTmp);
        assert.ok(urlFragRes.stacks.includes('python'));
        assert.ok(urlFragRes.stacks.includes('backend'), 'Should parse fastapi with nested marker quotes');
      } finally {
        cleanupTempProject(urlFragPyTmp);
      }

      const urlFragNoBackendTmp = createTempProject({
        'pyproject.toml': `[project]
dependencies = ["requests[security] @ git+https://example.invalid/client.git#subdirectory=src"]
description = "fastapi client generator"
`
      });
      try {
        const res = detectProjectStack(urlFragNoBackendTmp);
        assert.ok(res.stacks.includes('python'));
        assert.ok(!res.stacks.includes('backend'), 'Quoted URL #subdirectory fragment must not hide closing bracket');
      } finally {
        cleanupTempProject(urlFragNoBackendTmp);
      }

      const goTmp = createTempProject({ 'go.mod': 'module example.com/svc\n' });
      try {
        const goRes = detectProjectStack(goTmp);
        assert.ok(goRes.stacks.includes('go'), 'Should detect go from go.mod');
      } finally {
        cleanupTempProject(goTmp);
      }
    } finally {
      cleanupTempProject(pyTmp);
      cleanupTempProject(cargoTmp);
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
