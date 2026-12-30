/**
 * Skill Auto-Detection and Prompt Context Enrichment
 *
 * Scans available skills (plugin, global, learned, project-local), detects the
 * current workspace technology stack and prompt intent, and builds concise
 * prompt updates with required skills and auto-sync recommendations.
 *
 * Cross-platform (Windows, macOS, Linux) - zero external dependencies.
 */

const fs = require('fs');
const path = require('path');
const {
  getClaudeDir,
  getLearnedSkillsDir,
  readFile
} = require('./utils');

// Stack signal definitions: checks project files and manifest keywords
const STACK_DETECTORS = [
  {
    stack: 'rust',
    files: ['Cargo.toml', 'Cargo.lock', 'rust-toolchain.toml'],
    extensions: ['.rs'],
    skills: ['rust-patterns', 'tdd-workflow', 'security-review', 'verification-loop']
  },
  {
    stack: 'go',
    files: ['go.mod', 'go.sum'],
    extensions: ['.go'],
    skills: ['api-design', 'tdd-workflow', 'security-review', 'verification-loop']
  },
  {
    stack: 'python',
    files: ['pyproject.toml', 'requirements.txt', 'setup.py', 'Pipfile', 'pytest.ini'],
    extensions: ['.py'],
    skills: ['python-patterns', 'tdd-workflow', 'security-review', 'verification-loop']
  },
  {
    stack: 'typescript',
    files: ['tsconfig.json'],
    extensions: ['.ts', '.tsx'],
    skills: ['coding-standards', 'tdd-workflow', 'verification-loop']
  },
  {
    stack: 'javascript',
    files: ['package.json'],
    extensions: ['.js', '.jsx', '.mjs', '.cjs'],
    skills: ['coding-standards', 'verification-loop']
  },
  {
    stack: 'frontend',
    files: ['next.config.js', 'next.config.mjs', 'next.config.ts', 'vite.config.ts', 'vite.config.js', 'tailwind.config.js', 'tailwind.config.ts'],
    packageDeps: ['react', 'next', 'vue', 'svelte', 'tailwindcss', '@playwright/test'],
    skills: ['frontend-patterns', 'coding-standards', 'tdd-workflow']
  },
  {
    stack: 'backend',
    packageDeps: ['express', 'fastify', 'hono', '@nestjs/core', 'prisma', '@supabase/supabase-js', 'fastapi', 'django', 'flask', 'axum', 'actix-web'],
    skills: ['backend-patterns', 'api-design', 'security-review', 'database-migrations']
  },
  {
    stack: 'docker',
    files: ['Dockerfile', 'docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml', '.dockerignore'],
    skills: ['docker-patterns', 'security-review']
  },
  {
    stack: 'database',
    files: ['prisma/schema.prisma', 'alembic.ini', 'drizzle.config.ts', 'drizzle.config.js'],
    packageDeps: ['pg', 'prisma', 'drizzle-orm', 'typeorm', 'sqlalchemy', 'alembic', 'sqlx'],
    skills: ['database-migrations', 'backend-patterns', 'security-review']
  },
  {
    stack: 'clickhouse',
    packageDeps: ['@clickhouse/client', 'clickhouse-connect', 'clickhouse'],
    skills: ['clickhouse-io', 'backend-patterns']
  },
  {
    stack: 'claude-plugin',
    files: ['.claude-plugin/plugin.json', '.claude-plugin/marketplace.json', 'hooks/hooks.json'],
    skills: ['skill-auto-detector', 'prompt-auto-updater', 'auto-sync-everything', 'skill-scout', 'living-docs-sync']
  }
];

// Prompt intent patterns mapped to skills and sync actions
const INTENT_RULES = [
  {
    id: 'auto-sync',
    pattern: /\b(auto[- ]?update|sync|keep updated|update everything|refresh docs|update skills|out of sync|stale)\b/i,
    skills: ['auto-sync-everything', 'living-docs-sync', 'skill-auto-detector', 'prompt-auto-updater'],
    syncAction: 'Run full workspace sync: update skills, CLAUDE.md, README/docs, and codemaps'
  },
  {
    id: 'skill-management',
    pattern: /\b(skill|skills|detect skills|missing skill|new skill|learn|extract pattern|instinct)\b/i,
    skills: ['skill-auto-detector', 'skill-scout', 'continuous-learning-v2', 'continuous-learning'],
    syncAction: 'Audit and update skill catalog and learned instincts'
  },
  {
    id: 'prompt-optimization',
    pattern: /\b(prompt|optimize prompt|improve prompt|prompt update|auto[- ]?prompt|system prompt)\b/i,
    skills: ['prompt-auto-updater', 'skill-auto-detector']
  },
  {
    id: 'docs-wiki',
    pattern: /\b(wiki|wikipedia|docs|documentation|readme|claude\.md|codemaps?|architecture doc)\b/i,
    skills: ['living-docs-sync', 'auto-sync-everything'],
    syncAction: 'Synchronize documentation, CLAUDE.md, and architecture codemaps'
  },
  {
    id: 'api-backend',
    pattern: /\b(api|endpoint|rest|graphql|route|middleware|server|webhook|auth|rate limit)\b/i,
    skills: ['api-design', 'backend-patterns', 'security-review']
  },
  {
    id: 'database',
    pattern: /\b(db|database|sql|postgres|supabase|prisma|migration|schema|alembic|query|clickhouse)\b/i,
    skills: ['database-migrations', 'backend-patterns', 'clickhouse-io']
  },
  {
    id: 'frontend',
    pattern: /\b(ui|ux|component|react|next\.?js|tailwind|css|page|form|frontend|accessibility)\b/i,
    skills: ['frontend-patterns', 'coding-standards']
  },
  {
    id: 'python',
    pattern: /\b(python|py|fastapi|django|flask|pydantic|pytest|uv|pip|ruff|pyright)\b/i,
    skills: ['python-patterns', 'tdd-workflow']
  },
  {
    id: 'rust',
    pattern: /\b(rust|cargo|crate|clippy|tokio|axum|parking_lot|rustc)\b/i,
    skills: ['rust-patterns', 'tdd-workflow']
  },
  {
    id: 'docker',
    pattern: /\b(docker|container|dockerfile|compose|k8s|kubernetes|deploy|image)\b/i,
    skills: ['docker-patterns', 'security-review']
  },
  {
    id: 'security',
    pattern: /\b(security|auth|jwt|oauth|secret|token|xss|sqli|csrf|owasp|vuln|audit|sanitize)\b/i,
    skills: ['security-review', 'verification-loop']
  },
  {
    id: 'testing',
    pattern: /\b(test|tests|tdd|coverage|e2e|playwright|jest|vitest|unit test|regression|eval)\b/i,
    skills: ['tdd-workflow', 'eval-harness', 'verification-loop']
  },
  {
    id: 'git-pr',
    pattern: /\b(pr|pull request|commit|branch|merge|fork|push|diff|release|review)\b/i,
    skills: ['git-ops-workflow', 'verification-loop', 'security-review']
  },
  {
    id: 'context-compact',
    pattern: /\b(compact|context|token|memory|session)\b/i,
    skills: ['strategic-compact', 'continuous-learning-v2']
  }
];

/**
 * Parse YAML-style frontmatter from SKILL.md content
 */
function parseSkillFrontmatter(content) {
  if (!content) return { meta: {}, body: '' };

  const normalized = content.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: normalized };
  }

  const rawFrontmatter = match[1];
  const body = match[2] || '';
  const meta = {};

  for (const line of rawFrontmatter.split('\n')) {
    const kv = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1].trim();
    let value = kv[2].trim();

    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    } else if (value.startsWith('[') && value.endsWith(']')) {
      value = value
        .slice(1, -1)
        .split(',')
        .map(v => v.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean);
    }
    meta[key] = value;
  }

  return { meta, body };
}

const SHORT_TECH_TOKENS = new Set(['go', 'py', 'ts', 'js', 'db', 'ci', 'cd', 'ui', 'ux', 'pr', 'ai', 'ml']);

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'you',
  'are', 'was', 'were', 'will', 'can', 'should', 'must', 'have', 'has', 'had',
  'not', 'but', 'all', 'any', 'use', 'used', 'using', 'when', 'where', 'what',
  'which', 'how', 'why', 'new', 'add', 'set', 'get', 'run', 'make', 'made',
  'create', 'created', 'write', 'edit', 'read', 'file', 'files', 'code', 'line',
  'lines', 'then', 'stop', 'hello', 'content', 'tool', 'list', 'see', 'check',
  'need', 'wants', 'work', 'works', 'based', 'keep', 'only', 'also', 'each',
  'both', 'more', 'most', 'some', 'such', 'like', 'help', 'please', 'about',
  'after', 'before', 'between', 'during', 'over', 'under', 'without', 'within',
  'ensure', 'avoid', 'never', 'always', 'follow', 'following', 'include'
]);

function tokenizeKeywords(text) {
  const tokens = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9_+-]+/g, ' ')
    .split(/\s+/)
    .filter(t => (t.length >= 3 || SHORT_TECH_TOKENS.has(t)) && !STOPWORDS.has(t));

  return Array.from(new Set(tokens));
}

/**
 * Extract searchable keywords from skill metadata and body
 */
function extractSkillKeywords(name, meta, body) {
  const parts = [
    name || '',
    meta.description || '',
    Array.isArray(meta.tags) ? meta.tags.join(' ') : (meta.tags || ''),
    Array.isArray(meta.stack) ? meta.stack.join(' ') : (meta.stack || ''),
    Array.isArray(meta.triggers) ? meta.triggers.join(' ') : (meta.triggers || '')
  ];

  // Include first heading & "When to" section lines for richer matching without scanning huge files
  const headLines = (body || '').split('\n').slice(0, 45).join(' ');
  parts.push(headLines);

  return tokenizeKeywords(parts.join(' '));
}

/**
 * Read skills from a directory containing <skill>/SKILL.md or flat *.md files
 */
function readSkillsFromDir(dirPath, source, allowFlatMd = false) {
  const results = [];
  if (!dirPath || !fs.existsSync(dirPath)) return results;

  let entries = [];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const fullPath = path.join(dirPath, entry.name);

    let skillFile = null;
    let fallbackName = entry.name;
    let isDir = entry.isDirectory();
    let isFile = entry.isFile();

    if (entry.isSymbolicLink()) {
      try {
        const stat = fs.statSync(fullPath);
        isDir = stat.isDirectory();
        isFile = stat.isFile();
      } catch {
        continue; // Skip broken symlinks safely
      }
    }

    if (isDir) {
      const candidate = path.join(fullPath, 'SKILL.md');
      if (fs.existsSync(candidate)) {
        skillFile = candidate;
      }
    } else if (allowFlatMd && isFile && entry.name.endsWith('.md')) {
      skillFile = fullPath;
      fallbackName = entry.name.replace(/\.md$/i, '');
    }

    if (!skillFile) continue;

    const content = readFile(skillFile);
    if (!content) continue;

    const { meta, body } = parseSkillFrontmatter(content);
    const name = meta.name || fallbackName;
    const description = meta.description || '';
    const keywords = extractSkillKeywords(name, meta, body);

    results.push({
      name,
      description,
      path: skillFile,
      source,
      tags: Array.isArray(meta.tags) ? meta.tags : [],
      stack: Array.isArray(meta.stack) ? meta.stack : [],
      triggers: Array.isArray(meta.triggers) ? meta.triggers : [],
      keywords
    });
  }

  return results;
}

/**
 * Discover all available skills from project, plugin, global, and learned locations
 * Priority: project > plugin > global > learned
 */
function discoverSkills(options = {}) {
  const projectDir = options.projectDir || process.cwd();
  const pluginRoot = options.pluginRoot || path.resolve(__dirname, '..', '..');
  const claudeDir = options.claudeDir || getClaudeDir();
  const learnedDir = options.learnedDir || getLearnedSkillsDir();

  const locations = [
    { dir: path.join(projectDir, '.claude', 'skills'), source: 'project', allowFlatMd: true },
    { dir: path.join(projectDir, '.claude', 'skills', 'learned'), source: 'project', allowFlatMd: true },
    { dir: path.join(pluginRoot, 'skills'), source: 'plugin', allowFlatMd: false },
    { dir: path.join(claudeDir, 'skills'), source: 'global', allowFlatMd: false },
    { dir: learnedDir, source: 'learned', allowFlatMd: true }
  ];

  const byName = new Map();

  for (const loc of locations) {
    const found = readSkillsFromDir(loc.dir, loc.source, loc.allowFlatMd);
    for (const skill of found) {
      if (!byName.has(skill.name)) {
        byName.set(skill.name, skill);
      }
    }
  }

  return Array.from(byName.values());
}

/**
 * Safely read top-level filenames/extensions in projectDir (fast, non-recursive)
 */
function getTopLevelInfo(projectDir) {
  const entries = new Set();
  const extensions = new Set();

  if (!projectDir || !fs.existsSync(projectDir)) {
    return { entries, extensions };
  }

  try {
    for (const entry of fs.readdirSync(projectDir, { withFileTypes: true })) {
      entries.add(entry.name);
      if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (ext) extensions.add(ext);
      }
    }
  } catch {
    // Ignore permission errors
  }

  return { entries, extensions };
}

/**
 * Escape special regex characters
 */
function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Match a complete identifier or phrase (treating hyphens/underscores as part of identifiers)
 */
function matchesBoundedTerm(text, term, allowLeadingSlash = false) {
  if (!text || !term) return false;
  const escaped = escapeRegex(String(term).toLowerCase().trim());
  if (!escaped) return false;
  const prefix = allowLeadingSlash ? '(?:^|[^a-z0-9_-])\\/?' : '(?:^|[^a-z0-9_-])';
  const regex = new RegExp(`${prefix}${escaped}(?=$|[^a-z0-9_-])`, 'i');
  return regex.test(text);
}

/**
 * Strip TOML `#` comments only when outside single- or double-quoted strings,
 * preserving quoted URL fragments such as `git+https://...#subdirectory=src`.
 */
function stripTomlComment(rawLine) {
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < rawLine.length; i++) {
    const ch = rawLine[i];
    if (ch === '\\' && inDouble) {
      i++;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
    } else if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '#' && !inSingle && !inDouble) {
      return rawLine.slice(0, i);
    }
  }

  return rawLine;
}

/**
 * Count unquoted '[' minus ']' in a TOML line so extras like "uvicorn[standard]"
 * do not prematurely close a multi-line dependency array.
 */
function countUnquotedBrackets(line) {
  const unquoted = stripTomlComment(line).replace(/"(?:\\.|[^"\\])*"|'(?:[^']*)'/g, '');
  let delta = 0;
  for (const ch of unquoted) {
    if (ch === '[') delta++;
    else if (ch === ']') delta--;
  }
  return delta;
}

/**
 * Extract PEP 508 package names from quoted entries inside a TOML dependency array line.
 * Handles nested quotes inside environment markers (e.g. `"fastapi>=0.110; python_version >= '3.10'"`).
 */
function extractDepsFromTomlArrayLine(line, deps) {
  const quotedStrings = line.matchAll(/"((?:\\.|[^"\\])*)"|'([^']*)'/g);
  for (const match of quotedStrings) {
    const spec = (match[1] !== undefined ? match[1] : match[2] || '').trim();
    const pkgMatch = spec.match(/^([a-zA-Z0-9._-]+)/);
    if (pkgMatch) {
      deps.add(pkgMatch[1].toLowerCase());
    }
  }
}

/**
 * Extract Python package names from requirements.txt and pyproject.toml dependency sections
 */
function extractPythonDeps(projectDir) {
  const deps = new Set();

  const reqContent = readFile(path.join(projectDir, 'requirements.txt'));
  if (reqContent) {
    for (const rawLine of reqContent.split(/\r?\n/)) {
      const line = rawLine.replace(/#.*$/, '').trim();
      if (!line || line.startsWith('-')) continue;
      const m = line.match(/^([a-zA-Z0-9._-]+)/);
      if (m) deps.add(m[1].toLowerCase());
    }
  }

  const pyProject = readFile(path.join(projectDir, 'pyproject.toml'));
  if (pyProject) {
    let section = '';
    let depArrayDepth = 0;

    for (const rawLine of pyProject.split(/\r?\n/)) {
      const line = stripTomlComment(rawLine).trim();
      if (!line) continue;

      const secMatch = line.match(/^\[([^\]]+)\]$/);
      if (secMatch) {
        section = secMatch[1].trim().toLowerCase();
        depArrayDepth = 0;
        continue;
      }

      // Poetry key-value dependencies ([tool.poetry.dependencies], [tool.poetry.group.<name>.dependencies])
      const isPoetryDepsSection =
        section === 'tool.poetry.dependencies' ||
        /^tool\.poetry\.group\.[^.]+\.dependencies$/.test(section);
      if (isPoetryDepsSection && depArrayDepth === 0) {
        const kv = line.match(/^([a-zA-Z0-9._-]+)\s*=/);
        if (kv && kv[1].toLowerCase() !== 'python') {
          deps.add(kv[1].toLowerCase());
        }
      }

      // PEP 621 / PEP 735 array-style dependencies ([project], [project.optional-dependencies], [dependency-groups])
      if (section === 'project' || section === 'project.optional-dependencies' || section === 'dependency-groups') {
        if (depArrayDepth === 0 && /^(dependencies|[a-zA-Z0-9_-]+)\s*=\s*\[/.test(line) && (section !== 'project' || /^dependencies\s*=/.test(line))) {
          depArrayDepth += countUnquotedBrackets(line);
          extractDepsFromTomlArrayLine(line, deps);
          continue;
        }
        if (depArrayDepth > 0) {
          extractDepsFromTomlArrayLine(line, deps);
          depArrayDepth = Math.max(0, depArrayDepth + countUnquotedBrackets(line));
        }
      }
    }
  }

  return deps;
}

/**
 * Extract Rust crate names from Cargo.toml dependency sections
 */
function extractCargoDeps(projectDir) {
  const deps = new Set();
  const cargoContent = readFile(path.join(projectDir, 'Cargo.toml'));
  if (!cargoContent) return deps;

  let inDepsSection = false;
  for (const rawLine of cargoContent.split(/\r?\n/)) {
    const line = stripTomlComment(rawLine).trim();
    if (!line) continue;

    const secMatch = line.match(/^\[([^\]]+)\]$/);
    if (secMatch) {
      const sec = secMatch[1].trim().toLowerCase();
      const nested = sec.match(/^(?:dependencies|dev-dependencies|build-dependencies|workspace\.dependencies|target\.[^.]+\.(?:dependencies|dev-dependencies|build-dependencies))\.([a-z0-9_-]+)$/);
      if (nested) {
        deps.add(nested[1]);
        inDepsSection = false;
        continue;
      }

      inDepsSection =
        sec === 'dependencies' ||
        sec === 'dev-dependencies' ||
        sec === 'build-dependencies' ||
        sec === 'workspace.dependencies' ||
        sec.endsWith('.dependencies');
      continue;
    }

    if (inDepsSection) {
      const kv = line.match(/^([a-zA-Z0-9_-]+)(?:\.[a-zA-Z0-9_-]+)?\s*=/);
      if (kv) {
        deps.add(kv[1].toLowerCase());
      }
    }
  }

  return deps;
}

/**
 * Detect technology stack, docs, and staleness signals in projectDir
 */
function detectProjectStack(projectDir = process.cwd()) {
  const stacks = new Set();
  const matchedFiles = [];
  const detectedDeps = new Set();
  const { entries, extensions } = getTopLevelInfo(projectDir);

  // Read package.json dependencies if present
  const pkgPath = path.join(projectDir, 'package.json');
  const pkgContent = readFile(pkgPath);
  if (pkgContent) {
    try {
      const pkg = JSON.parse(pkgContent);
      for (const section of ['dependencies', 'devDependencies', 'peerDependencies']) {
        if (pkg[section] && typeof pkg[section] === 'object') {
          Object.keys(pkg[section]).forEach(dep => detectedDeps.add(dep.toLowerCase()));
        }
      }
    } catch {
      // Ignore invalid package.json
    }
  }

  // Read Python and Cargo dependencies cleanly (only dependency entries, never descriptions)
  for (const dep of extractPythonDeps(projectDir)) {
    detectedDeps.add(dep);
  }
  for (const dep of extractCargoDeps(projectDir)) {
    detectedDeps.add(dep);
  }

  for (const detector of STACK_DETECTORS) {
    let matched = false;

    if (detector.files) {
      for (const relFile of detector.files) {
        if (fs.existsSync(path.join(projectDir, relFile))) {
          matched = true;
          matchedFiles.push(relFile);
        }
      }
    }

    if (!matched && detector.extensions) {
      for (const ext of detector.extensions) {
        if (extensions.has(ext)) {
          matched = true;
        }
      }
    }

    if (!matched && detector.packageDeps) {
      for (const dep of detector.packageDeps) {
        if (detectedDeps.has(dep.toLowerCase())) {
          matched = true;
        }
      }
    }

    if (matched) {
      stacks.add(detector.stack);
    }
  }

  // Check documentation & sync indicators
  const docsPresent = ['README.md', 'CLAUDE.md', 'WORLDFLOWAI.md', 'CONTRIBUTING.md']
    .filter(f => entries.has(f) || fs.existsSync(path.join(projectDir, f)));

  const staleIndicators = [];
  if (entries.has('package.json') && !docsPresent.includes('CLAUDE.md')) {
    staleIndicators.push('No project CLAUDE.md found for detected codebase');
  }
  if ((stacks.has('rust') || stacks.has('python') || stacks.has('typescript')) && !fs.existsSync(path.join(projectDir, 'codemaps'))) {
    staleIndicators.push('No codemaps/ directory found (consider /update-codemaps or living-docs-sync)');
  }

  return {
    stacks: Array.from(stacks),
    matchedFiles: Array.from(new Set(matchedFiles)),
    docsPresent,
    staleIndicators
  };
}

/**
 * Detect intent categories and skill hints from user prompt text
 */
function detectPromptIntent(promptText = '') {
  const text = String(promptText || '').trim();
  const matchedIntents = [];
  const suggestedSkillNames = new Set();
  const syncActions = new Set();

  if (!text) {
    return {
      intents: [],
      suggestedSkillNames: [],
      syncActions: []
    };
  }

  for (const rule of INTENT_RULES) {
    if (rule.pattern.test(text)) {
      matchedIntents.push(rule.id);
      for (const skillName of rule.skills) {
        suggestedSkillNames.add(skillName);
      }
      if (rule.syncAction) {
        syncActions.add(rule.syncAction);
      }
    }
  }

  return {
    intents: matchedIntents,
    suggestedSkillNames: Array.from(suggestedSkillNames),
    syncActions: Array.from(syncActions)
  };
}

/**
 * Score and rank required skills for a given prompt and project directory
 */
function detectRequiredSkills(options = {}) {
  const {
    prompt = '',
    projectDir = process.cwd(),
    pluginRoot = path.resolve(__dirname, '..', '..'),
    claudeDir = getClaudeDir(),
    learnedDir = getLearnedSkillsDir(),
    limit = 6,
    pendingSync = []
  } = options;

  const catalog = discoverSkills({ projectDir, pluginRoot, claudeDir, learnedDir });
  const project = detectProjectStack(projectDir);
  const intent = detectPromptIntent(prompt);

  const normalizedPrompt = String(prompt || '').toLowerCase();
  const promptTokens = new Set(tokenizeKeywords(normalizedPrompt));

  // Build expected skill names from project stack
  const stackExpectedSkills = new Set();
  for (const detector of STACK_DETECTORS) {
    if (project.stacks.includes(detector.stack)) {
      for (const s of detector.skills) {
        stackExpectedSkills.add(s);
      }
    }
  }

  const catalogByName = new Map(catalog.map(s => [s.name, s]));
  const scored = [];

  for (const skill of catalog) {
    let score = 0;
    const reasons = [];

    // 1. Explicit mention in prompt (match complete skill identifier including hyphens)
    if (normalizedPrompt && matchesBoundedTerm(normalizedPrompt, skill.name, true)) {
      score += 100;
      reasons.push('explicitly mentioned in prompt');
    }

    // 2. Prompt intent rule match
    if (intent.suggestedSkillNames.includes(skill.name)) {
      score += 45;
      reasons.push('matches prompt intent');
    }

    // 3. Project stack match
    if (stackExpectedSkills.has(skill.name)) {
      score += 25;
      reasons.push(`matches project stack (${project.stacks.join(', ')})`);
    }

    // 4. Frontmatter stack/trigger/tag match against prompt & project stacks
    for (const s of skill.stack) {
      if (project.stacks.includes(s.toLowerCase()) || promptTokens.has(s.toLowerCase())) {
        score += 20;
        reasons.push(`stack tag: ${s}`);
      }
    }
    for (const t of skill.triggers) {
      if (matchesBoundedTerm(normalizedPrompt, t, false)) {
        score += 30;
        reasons.push(`trigger: ${t}`);
      }
    }

    // 5. Keyword overlap with prompt tokens
    if (promptTokens.size > 0) {
      let overlap = 0;
      for (const tok of promptTokens) {
        if (skill.keywords.includes(tok)) {
          overlap++;
        }
      }
      if (overlap > 0) {
        score += Math.min(overlap * 6, 24);
        reasons.push(`keyword overlap (${overlap})`);
      }
    }

    // 6. Pending auto-sync boost
    if (pendingSync.length > 0 && ['auto-sync-everything', 'living-docs-sync', 'verification-loop'].includes(skill.name)) {
      score += 35;
      reasons.push('pending workspace auto-sync items');
    }

    if (score > 0) {
      scored.push({
        name: skill.name,
        description: skill.description,
        path: skill.path,
        source: skill.source,
        score,
        reasons: Array.from(new Set(reasons))
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

  // Identify any expected skills that are missing from the catalog
  const allExpected = new Set([...stackExpectedSkills, ...intent.suggestedSkillNames]);
  const missingSkills = Array.from(allExpected).filter(name => !catalogByName.has(name));

  const syncActions = Array.from(new Set([
    ...intent.syncActions,
    ...pendingSync.map(item => `Pending auto-update: ${item}`)
  ]));

  return {
    project,
    intent,
    requiredSkills: scored.slice(0, limit),
    missingSkills,
    syncActions,
    totalCatalogCount: catalog.length
  };
}

/**
 * Format concise prompt-injection context block for UserPromptSubmit hook
 */
function formatPromptContext(detection) {
  const lines = ['[AutoSkillContext]'];

  if (detection.project.stacks.length > 0) {
    lines.push(`Detected Stack: ${detection.project.stacks.join(', ')}`);
  }

  if (detection.intent.intents.length > 0) {
    lines.push(`Detected Intent: ${detection.intent.intents.join(', ')}`);
  }

  if (detection.requiredSkills.length > 0) {
    lines.push('Required Skills (auto-load & follow):');
    for (const s of detection.requiredSkills) {
      lines.push(`- ${s.name} (${s.source}): ${s.path} [${s.reasons.join('; ')}]`);
    }
  }

  if (detection.missingSkills.length > 0) {
    lines.push(`Missing/Uninstalled Skills Detected: ${detection.missingSkills.join(', ')} (use skill-scout to resolve or scaffold)`);
  }

  if (detection.syncActions.length > 0) {
    lines.push('Auto-Update Actions:');
    for (const action of detection.syncActions) {
      lines.push(`- ${action}`);
    }
  }

  return lines.join('\n');
}

module.exports = {
  STACK_DETECTORS,
  INTENT_RULES,
  parseSkillFrontmatter,
  discoverSkills,
  detectProjectStack,
  detectPromptIntent,
  detectRequiredSkills,
  formatPromptContext
};
