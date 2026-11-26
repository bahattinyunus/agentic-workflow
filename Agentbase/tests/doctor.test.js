'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const yaml = require('js-yaml');

const {
  runDoctor,
  checkPrerequisites,
  checkWorkspaceBoundaries,
  checkManifestAndDrift,
  checkGitHooks,
  checkTargetSync,
  formatDoctorReport,
  parseSemver,
  versionAtLeast,
} = require('../bin/doctor');

function createTempWorkspace(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'doctor-test-'));
  const agentbaseDir = path.join(root, 'Agentbase');
  const codebaseDir = path.join(root, 'Codebase');
  const docbaseDir = path.join(root, 'Docbase');

  fs.mkdirSync(agentbaseDir, { recursive: true });
  fs.mkdirSync(codebaseDir, { recursive: true });
  fs.mkdirSync(docbaseDir, { recursive: true });

  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return { root, agentbaseDir, codebaseDir, docbaseDir };
}

describe('doctor.js — semver helpers', () => {
  it('parses semver strings embedded in CLI output', () => {
    assert.deepEqual(parseSemver('git version 2.45.1.windows.1'), { major: 2, minor: 45, patch: 1 });
    assert.deepEqual(parseSemver('20.11.0'), { major: 20, minor: 11, patch: 0 });
    assert.equal(parseSemver('no-version'), null);
  });

  it('compares major and minor thresholds accurately', () => {
    assert.equal(versionAtLeast({ major: 2, minor: 38, patch: 0 }, 2, 38), true);
    assert.equal(versionAtLeast({ major: 2, minor: 37, patch: 9 }, 2, 38), false);
    assert.equal(versionAtLeast({ major: 3, minor: 0, patch: 0 }, 2, 38), true);
  });
});

describe('doctor.js — checkPrerequisites', () => {
  it('passes when all required binaries and versions meet thresholds', () => {
    const fakeSpawn = (cmd) => {
      const map = {
        git: 'git version 2.43.0',
        backlog: '1.2.0',
        uv: 'uv 0.5.0',
        'basic-memory': '0.12.0',
        jq: 'jq-1.7',
        gh: 'gh version 2.60.0',
        graphify: '0.3.0',
      };
      return map[cmd] ? { status: 0, stdout: map[cmd] } : { status: 1, stdout: '' };
    };

    const checks = checkPrerequisites({ spawn: fakeSpawn, nodeVersion: '20.12.0' });
    assert.ok(checks.every(c => c.status === 'pass'));
  });

  it('fails when node or git is missing/outdated and marks optional tools as info', () => {
    const fakeSpawn = () => ({ status: 1, stdout: '' });
    const checks = checkPrerequisites({ spawn: fakeSpawn, nodeVersion: '16.20.0' });

    assert.equal(checks.find(c => c.id === 'node-version').status, 'fail');
    assert.equal(checks.find(c => c.id === 'git-version').status, 'fail');
    assert.equal(checks.find(c => c.id === 'graphify-cli').status, 'info');
  });
});

describe('doctor.js — checkWorkspaceBoundaries', () => {
  it('passes on clean workspace and fails when .claude or CLAUDE.md leaks into Codebase', t => {
    const ws = createTempWorkspace(t);
    const clean = checkWorkspaceBoundaries(ws);
    assert.equal(clean.find(c => c.id === 'codebase-config-leak').status, 'pass');

    fs.writeFileSync(path.join(ws.codebaseDir, 'CLAUDE.md'), '# leaked');
    fs.mkdirSync(path.join(ws.codebaseDir, '.claude'));
    const leaked = checkWorkspaceBoundaries(ws);
    const leakCheck = leaked.find(c => c.id === 'codebase-config-leak');
    assert.equal(leakCheck.status, 'fail');
    assert.match(leakCheck.detail, /CLAUDE\.md/);
    assert.match(leakCheck.detail, /\.claude/);
  });
});

describe('doctor.js — checkManifestAndDrift & checkTargetSync', () => {
  it('validates manifest, detects CLAUDE_FILL markers, live drift, and cursor/copilot target sync', t => {
    const ws = createTempWorkspace(t);
    const manifestPath = path.join(ws.docbaseDir, 'agentic', 'project-manifest.yaml');
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });

    const manifestObj = {
      version: '1.0.0',
      project: { name: 'demo', type: 'single', language: 'TypeScript', team_size: 'solo' },
      stack: { runtime: 'node', file_extensions: ['.ts', '.js'] },
      modules: { active: {}, standalone: [], skipped: {} },
      targets: ['claude', 'cursor', 'copilot'],
    };
    fs.writeFileSync(manifestPath, yaml.dump(manifestObj), 'utf8');

    // Codebase has express + prisma not yet in manifest → should report drift warning
    fs.writeFileSync(
      path.join(ws.codebaseDir, 'package.json'),
      JSON.stringify({ dependencies: { express: '^4.19.0', '@prisma/client': '^5.0.0' } })
    );
    fs.writeFileSync(path.join(ws.agentbaseDir, 'PROJECT.md'), '<!-- CLAUDE_FILL: SUMMARY -->');

    const { checks, manifest } = checkManifestAndDrift({
      manifestPath,
      agentbaseDir: ws.agentbaseDir,
      codebaseDir: ws.codebaseDir,
    });
    assert.equal(checks.find(c => c.id === 'manifest-schema').status, 'pass');
    assert.equal(checks.find(c => c.id === 'narrative-blocks').status, 'warn');
    assert.equal(checks.find(c => c.id === 'codebase-drift').status, 'warn');

    // Target sync before and after creating cursor & copilot outputs
    const missingSync = checkTargetSync({ manifest, agentbaseDir: ws.agentbaseDir });
    assert.equal(missingSync.find(c => c.id === 'target-cursor').status, 'warn');
    assert.equal(missingSync.find(c => c.id === 'target-copilot').status, 'warn');

    fs.mkdirSync(path.join(ws.agentbaseDir, '.cursor', 'commands'), { recursive: true });
    fs.writeFileSync(path.join(ws.agentbaseDir, 'AGENTS.md'), '# Agents');
    fs.mkdirSync(path.join(ws.agentbaseDir, '.github', 'prompts'), { recursive: true });
    fs.writeFileSync(path.join(ws.agentbaseDir, '.github', 'copilot-instructions.md'), '# Copilot');

    const synced = checkTargetSync({ manifest, agentbaseDir: ws.agentbaseDir });
    assert.equal(synced.find(c => c.id === 'target-cursor').status, 'pass');
    assert.equal(synced.find(c => c.id === 'target-copilot').status, 'pass');
  });
});

describe('doctor.js — checkGitHooks & CLI execution', () => {
  it('warns when CRLF line endings exist in generated shell hooks', t => {
    const ws = createTempWorkspace(t);
    const hooksDir = path.join(ws.agentbaseDir, 'git-hooks');
    fs.mkdirSync(hooksDir, { recursive: true });
    fs.writeFileSync(path.join(hooksDir, 'pre-commit'), '#!/bin/bash\r\necho test\r\n');

    const checks = checkGitHooks({
      agentbaseDir: ws.agentbaseDir,
      codebaseDir: ws.codebaseDir,
      spawn: () => ({ status: 1, stdout: '' }),
    });
    assert.equal(checks.find(c => c.id === 'git-hooks-lf').status, 'warn');
  });

  it('runs CLI --json and --help cleanly', t => {
    const ws = createTempWorkspace(t);
    const script = path.resolve(__dirname, '..', 'bin', 'doctor.js');

    const helpRes = spawnSync(process.execPath, [script, '--help'], { encoding: 'utf8' });
    assert.equal(helpRes.status, 0);
    assert.match(helpRes.stdout, /doctor\.js/);

    const jsonRes = spawnSync(process.execPath, [
      script, '--agentbase', ws.agentbaseDir, '--codebase', ws.codebaseDir, '--json',
    ], { encoding: 'utf8' });
    assert.equal(jsonRes.status, 0);
    const parsed = JSON.parse(jsonRes.stdout);
    assert.equal(parsed.healthy, true);
    assert.ok(Array.isArray(parsed.checks));

    const formatted = formatDoctorReport(runDoctor({
      agentbaseDir: ws.agentbaseDir,
      codebaseDir: ws.codebaseDir,
      docbaseDir: ws.docbaseDir,
      spawn: () => ({ status: 0, stdout: 'git version 2.44.0' }),
      nodeVersion: '20.11.0',
    }));
    assert.match(formatted, /HEALTHY/);
  });
});
