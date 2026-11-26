#!/usr/bin/env node
'use strict';

/**
 * doctor.js — Agentic Workflow health & readiness diagnostic CLI
 *
 * Audits environment prerequisites, Agentbase/Codebase/Docbase workspace
 * boundaries, Codebase config leak protection, manifest schema & live codebase
 * drift, git hook LF line-ending safety, and multi-host transform sync.
 *
 * Usage:
 *   node bin/doctor.js
 *   node bin/doctor.js --json
 *   node bin/doctor.js --strict
 *   node bin/doctor.js --codebase ../Codebase --agentbase .
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const yaml = require('js-yaml');

const { detect } = require('./lib/detect');
const { deriveModules } = require('./lib/assemble');
const { computeDrift } = require('./diff-engine');
const { validateManifest } = require('../templates/manifest.schema');
const { CLI_CAPABILITIES } = require('../transform');

const FORBIDDEN_CODEBASE_ENTRIES = ['.claude', 'CLAUDE.md', '.mcp.json', '.claude-ignore'];
const ROOT_DOCS = ['PROJECT.md', 'STACK.md', 'DEVELOPER.md', 'ARCHITECTURE.md', 'WORKFLOWS.md', 'CLAUDE.md'];

function parseArgs(argv) {
  const args = {
    agentbase: null,
    codebase: null,
    manifest: null,
    json: false,
    strict: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--agentbase') args.agentbase = argv[++i];
    else if (a === '--codebase') args.codebase = argv[++i];
    else if (a === '--manifest') args.manifest = argv[++i];
    else if (a === '--json') args.json = true;
    else if (a === '--strict') args.strict = true;
    else if (a === '-h' || a === '--help') {
      process.stdout.write(usage());
      process.exit(0);
    } else {
      process.stderr.write(`Unknown argument: ${a}\n`);
      process.exit(2);
    }
  }
  return args;
}

function usage() {
  return [
    'doctor.js — Agentic Workflow diagnostic tool',
    '',
    'Usage: node bin/doctor.js [options]',
    '  --agentbase <path>   Agentbase directory (default: script parent)',
    '  --codebase <path>    Codebase directory (default: AGENTIC_CODEBASE_DIR or ../Codebase)',
    '  --manifest <file>    Manifest YAML path (default: ../Docbase/agentic/project-manifest.yaml)',
    '  --json               Emit structured JSON report',
    '  --strict             Exit with code 1 when warnings are present',
    '  -h, --help           Show this help message',
    '',
  ].join('\n');
}

function parseSemver(text) {
  if (!text) return null;
  const m = String(text).match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3] || 0) };
}

function versionAtLeast(ver, minMajor, minMinor = 0) {
  if (!ver) return false;
  if (ver.major !== minMajor) return ver.major > minMajor;
  return ver.minor >= minMinor;
}

function probeBinary(cmd, args = ['--version'], spawn = spawnSync) {
  const candidates = spawn === spawnSync && process.platform === 'win32' && !/\.(exe|cmd|bat)$/i.test(cmd)
    ? [`${cmd}.exe`, cmd]
    : [cmd];

  for (const bin of candidates) {
    try {
      const res = spawn(bin, args, { encoding: 'utf8', timeout: 5000 });
      if (res && res.status === 0) {
        const out = String(res.stdout || res.stderr || '').trim().split(/\r?\n/)[0];
        return { found: true, versionText: out };
      }
    } catch {
      // Try next candidate
    }
  }

  // On Windows, .cmd/.bat shims cannot run via spawnSync without cmd.exe /c in Node 24+
  if (spawn === spawnSync && process.platform === 'win32' && /^[a-zA-Z0-9_-]+$/.test(cmd)) {
    try {
      const loc = spawn('where.exe', [cmd], { encoding: 'utf8', timeout: 3000 });
      if (loc && loc.status === 0 && String(loc.stdout || '').trim()) {
        const firstPath = String(loc.stdout).trim().split(/\r?\n/)[0];
        return { found: true, versionText: firstPath };
      }
    } catch {
      // Binary not found
    }
  }
  return { found: false, versionText: null };
}

function checkPrerequisites({ spawn = spawnSync, nodeVersion = process.versions.node } = {}) {
  const checks = [];

  const nodeVer = parseSemver(nodeVersion);
  checks.push({
    id: 'node-version',
    category: 'prerequisites',
    status: versionAtLeast(nodeVer, 18, 0) ? 'pass' : 'fail',
    detail: `Node.js v${nodeVersion} (required: >= 18.0.0)`,
  });

  const gitProbe = probeBinary('git', ['--version'], spawn);
  if (!gitProbe.found) {
    checks.push({
      id: 'git-version',
      category: 'prerequisites',
      status: 'fail',
      detail: 'git CLI not found in PATH (required: >= 2.38)',
    });
  } else {
    const gitVer = parseSemver(gitProbe.versionText);
    checks.push({
      id: 'git-version',
      category: 'prerequisites',
      status: versionAtLeast(gitVer, 2, 38) ? 'pass' : 'warn',
      detail: `${gitProbe.versionText} (recommended: >= 2.38 for merge-tree)`,
    });
  }

  const requiredTools = [
    { id: 'backlog-cli', bin: 'backlog', label: 'Backlog.md CLI (npm i -g backlog.md)' },
    { id: 'uv-cli', bin: 'uv', label: 'uv Python manager (required for basic-memory MCP)' },
    { id: 'basic-memory-cli', bin: 'basic-memory', label: 'basic-memory MCP CLI' },
  ];

  for (const tool of requiredTools) {
    const res = probeBinary(tool.bin, ['--version'], spawn);
    checks.push({
      id: tool.id,
      category: 'prerequisites',
      status: res.found ? 'pass' : 'warn',
      detail: res.found ? `${tool.bin}: ${res.versionText}` : `${tool.label} is not installed`,
    });
  }

  const optionalTools = [
    { id: 'jq-cli', bin: 'jq', label: 'jq (used by Claude runtime hook rules)' },
    { id: 'gh-cli', bin: 'gh', label: 'GitHub CLI (optional for release.js)' },
    { id: 'graphify-cli', bin: 'graphify', label: 'graphify (optional knowledge-graph module)' },
  ];

  for (const tool of optionalTools) {
    const res = probeBinary(tool.bin, ['--version'], spawn);
    checks.push({
      id: tool.id,
      category: 'prerequisites',
      status: res.found ? 'pass' : 'info',
      detail: res.found ? `${tool.bin}: ${res.versionText}` : `${tool.label} not present (optional)`,
    });
  }

  return checks;
}

function checkWorkspaceBoundaries({ agentbaseDir, codebaseDir, docbaseDir }) {
  const checks = [];

  checks.push({
    id: 'agentbase-dir',
    category: 'boundaries',
    status: fs.existsSync(agentbaseDir) ? 'pass' : 'fail',
    detail: fs.existsSync(agentbaseDir) ? `Agentbase present: ${agentbaseDir}` : `Agentbase missing: ${agentbaseDir}`,
  });

  const codebaseExists = fs.existsSync(codebaseDir);
  checks.push({
    id: 'codebase-dir',
    category: 'boundaries',
    status: codebaseExists ? 'pass' : 'fail',
    detail: codebaseExists ? `Codebase present: ${codebaseDir}` : `Codebase missing: ${codebaseDir}`,
  });

  checks.push({
    id: 'docbase-dir',
    category: 'boundaries',
    status: fs.existsSync(docbaseDir) ? 'pass' : 'warn',
    detail: fs.existsSync(docbaseDir) ? `Docbase present: ${docbaseDir}` : `Docbase missing: ${docbaseDir}`,
  });

  if (codebaseExists) {
    const leaked = FORBIDDEN_CODEBASE_ENTRIES.filter(entry => fs.existsSync(path.join(codebaseDir, entry)));
    checks.push({
      id: 'codebase-config-leak',
      category: 'boundaries',
      status: leaked.length === 0 ? 'pass' : 'fail',
      detail: leaked.length === 0
        ? 'Zero agent config files leaked inside Codebase'
        : `Forbidden agent config found inside Codebase: ${leaked.join(', ')}`,
    });
  }

  const memoryDir = path.join(docbaseDir, 'memory');
  checks.push({
    id: 'memory-vault',
    category: 'boundaries',
    status: fs.existsSync(memoryDir) ? 'pass' : 'info',
    detail: fs.existsSync(memoryDir)
      ? 'Shared memory vault initialized (Docbase/memory/)'
      : 'Docbase/memory/ vault not yet created (initialized during bootstrap)',
  });

  return checks;
}

function checkManifestAndDrift({ manifestPath, agentbaseDir, codebaseDir }) {
  const checks = [];

  if (!fs.existsSync(manifestPath)) {
    checks.push({
      id: 'manifest-status',
      category: 'manifest',
      status: 'info',
      detail: `Manifest not created yet (${path.basename(manifestPath)}) — run "npm run init" or "/bootstrap"`,
    });
    return { checks, manifest: null };
  }

  let manifest;
  try {
    manifest = yaml.load(fs.readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    checks.push({
      id: 'manifest-parse',
      category: 'manifest',
      status: 'fail',
      detail: `Manifest YAML parse error: ${err.message}`,
    });
    return { checks, manifest: null };
  }

  const validation = validateManifest(manifest);
  checks.push({
    id: 'manifest-schema',
    category: 'manifest',
    status: !validation.valid ? 'fail' : (validation.warnings.length > 0 ? 'warn' : 'pass'),
    detail: !validation.valid
      ? `Invalid manifest: ${validation.errors.join('; ')}`
      : (validation.warnings.length > 0
        ? `Manifest valid with ${validation.warnings.length} warning(s): ${validation.warnings.join('; ')}`
        : `Manifest schema valid (${manifest.project.name})`),
  });

  // Check unfilled CLAUDE_FILL narrative blocks in Agentbase root docs
  const pendingDocs = [];
  for (const docName of ROOT_DOCS) {
    const docPath = path.join(agentbaseDir, docName);
    if (!fs.existsSync(docPath)) continue;
    const text = fs.readFileSync(docPath, 'utf8');
    if (text.includes('CLAUDE_FILL:')) pendingDocs.push(docName);
  }
  checks.push({
    id: 'narrative-blocks',
    category: 'manifest',
    status: pendingDocs.length === 0 ? 'pass' : 'warn',
    detail: pendingDocs.length === 0
      ? 'No pending CLAUDE_FILL narrative markers in root documents'
      : `Pending CLAUDE_FILL markers in: ${pendingDocs.join(', ')}`,
  });

  // Live codebase drift check
  if (fs.existsSync(codebaseDir)) {
    const liveDetection = detect(codebaseDir);
    const liveModules = deriveModules(liveDetection);
    const drift = computeDrift(
      { modules: manifest.modules, subprojects: manifest.project?.subprojects },
      { modules: liveModules, subprojects: liveDetection.subprojects }
    );
    checks.push({
      id: 'codebase-drift',
      category: 'manifest',
      status: drift.has_changes ? 'warn' : 'pass',
      detail: drift.has_changes
        ? `Drift detected (+${drift.modules.added.length}/-${drift.modules.removed.length} modules, +${drift.subprojects.added.length}/-${drift.subprojects.removed.length} subprojects) — run /workflow-update`
        : 'Manifest is in sync with live Codebase structure',
    });
  }

  return { checks, manifest };
}

function checkGitHooks({ agentbaseDir, codebaseDir, spawn = spawnSync }) {
  const checks = [];
  const generatedHooksDir = path.join(agentbaseDir, 'git-hooks');
  const repoHooksDir = path.join(agentbaseDir, '..', '.githooks');

  const hookFiles = [];
  for (const dir of [generatedHooksDir, repoHooksDir]) {
    if (!fs.existsSync(dir)) continue;
    for (const name of ['pre-commit', 'pre-push']) {
      const fp = path.join(dir, name);
      if (fs.existsSync(fp)) hookFiles.push(fp);
    }
  }

  if (hookFiles.length > 0) {
    const crlfHooks = hookFiles.filter(fp => fs.readFileSync(fp, 'utf8').includes('\r\n'));
    checks.push({
      id: 'git-hooks-lf',
      category: 'git_hooks',
      status: crlfHooks.length === 0 ? 'pass' : 'warn',
      detail: crlfHooks.length === 0
        ? `All ${hookFiles.length} shell hook script(s) use clean LF line endings`
        : `CRLF line endings found in shell hook(s): ${crlfHooks.map(f => path.basename(f)).join(', ')}`,
    });
  }

  if (fs.existsSync(path.join(codebaseDir, '.git'))) {
    const res = spawn('git', ['-C', codebaseDir, 'config', '--get', 'core.hooksPath'], { encoding: 'utf8' });
    const configured = res && res.status === 0 ? String(res.stdout || '').trim() : '';
    checks.push({
      id: 'codebase-hooks-path',
      category: 'git_hooks',
      status: configured ? 'pass' : 'warn',
      detail: configured
        ? `Codebase core.hooksPath active: ${configured}`
        : 'Codebase git core.hooksPath is not set',
    });
  } else {
    checks.push({
      id: 'codebase-hooks-path',
      category: 'git_hooks',
      status: 'info',
      detail: 'Codebase is not an independent git repository yet (hook activation pending)',
    });
  }

  return checks;
}

function checkTargetSync({ manifest, agentbaseDir }) {
  const checks = [];
  if (!manifest || !Array.isArray(manifest.targets)) return checks;

  const nonClaude = manifest.targets.filter(t => t !== 'claude');
  if (nonClaude.length === 0) return checks;

  for (const target of nonClaude) {
    const cap = CLI_CAPABILITIES[target];
    if (!cap) {
      checks.push({
        id: `target-${target}`,
        category: 'targets',
        status: 'warn',
        detail: `Target "${target}" is not a built-in CLI capability`,
      });
      continue;
    }

    const expectedDir = cap.commands?.dir || cap.skills?.dir || cap.agents?.dir;
    const contextFile = cap.context?.file
      ? (cap.context.location === 'root' ? cap.context.file : `${cap.context.location}/${cap.context.file}`)
      : `${cap.agents.dir}/default.yaml`;

    const hasSurface = expectedDir ? fs.existsSync(path.join(agentbaseDir, expectedDir)) : true;
    const hasContext = fs.existsSync(path.join(agentbaseDir, contextFile));

    checks.push({
      id: `target-${target}`,
      category: 'targets',
      status: hasSurface && hasContext ? 'pass' : 'warn',
      detail: hasSurface && hasContext
        ? `Target "${target}" transformed surface present (${expectedDir}, ${contextFile})`
        : `Target "${target}" missing transformed files — run transform.js`,
    });
  }

  return checks;
}

function runDoctor(options = {}) {
  const agentbaseDir = path.resolve(options.agentbaseDir || path.join(__dirname, '..'));
  const codebaseDir = path.resolve(
    options.codebaseDir || process.env.AGENTIC_CODEBASE_DIR || path.join(agentbaseDir, '..', 'Codebase')
  );
  const docbaseDir = path.resolve(options.docbaseDir || path.join(agentbaseDir, '..', 'Docbase'));
  const manifestPath = path.resolve(
    options.manifestPath || path.join(docbaseDir, 'agentic', 'project-manifest.yaml')
  );
  const spawn = options.spawn || spawnSync;

  const checks = [];
  checks.push(...checkPrerequisites({ spawn, nodeVersion: options.nodeVersion }));
  checks.push(...checkWorkspaceBoundaries({ agentbaseDir, codebaseDir, docbaseDir }));
  const { checks: manifestChecks, manifest } = checkManifestAndDrift({ manifestPath, agentbaseDir, codebaseDir });
  checks.push(...manifestChecks);
  checks.push(...checkGitHooks({ agentbaseDir, codebaseDir, spawn }));
  checks.push(...checkTargetSync({ manifest, agentbaseDir }));

  const counts = { pass: 0, warn: 0, fail: 0, info: 0 };
  for (const c of checks) {
    counts[c.status] = (counts[c.status] || 0) + 1;
  }

  const healthy = counts.fail === 0;
  return {
    healthy,
    counts,
    paths: { agentbaseDir, codebaseDir, docbaseDir, manifestPath },
    checks,
  };
}

function formatDoctorReport(report) {
  const icons = { pass: '✅', warn: '⚠️ ', fail: '❌', info: 'ℹ️ ' };
  const lines = [
    '',
    '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
    '  Agentic Workflow Doctor — Health & Readiness Report',
    '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
  ];

  const categories = [
    ['prerequisites', 'Prerequisites'],
    ['boundaries', 'Workspace Boundaries'],
    ['manifest', 'Manifest & Drift'],
    ['git_hooks', 'Git Hooks'],
    ['targets', 'Multi-Host Targets'],
  ];

  for (const [catKey, label] of categories) {
    const items = report.checks.filter(c => c.category === catKey);
    if (items.length === 0) continue;
    lines.push(`\n  [${label}]`);
    for (const item of items) {
      lines.push(`    ${icons[item.status] || '•'} ${item.detail}`);
    }
  }

  lines.push('');
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  lines.push(
    `  Summary: ${report.counts.pass} passed, ${report.counts.warn} warnings, ${report.counts.fail} failed, ${report.counts.info} info`
  );
  lines.push(`  Status:  ${report.healthy ? 'HEALTHY' : 'ACTION REQUIRED'}`);
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  lines.push('');

  return lines.join('\n');
}

function main() {
  const args = parseArgs(process.argv);
  const report = runDoctor({
    agentbaseDir: args.agentbase,
    codebaseDir: args.codebase,
    manifestPath: args.manifest,
  });

  if (args.json) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  } else {
    process.stdout.write(formatDoctorReport(report));
  }

  if (!report.healthy || (args.strict && report.counts.warn > 0)) {
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  runDoctor,
  checkPrerequisites,
  checkWorkspaceBoundaries,
  checkManifestAndDrift,
  checkGitHooks,
  checkTargetSync,
  formatDoctorReport,
  parseSemver,
  versionAtLeast,
};
