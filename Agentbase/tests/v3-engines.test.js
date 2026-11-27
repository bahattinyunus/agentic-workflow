'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync, spawnSync } = require('child_process');

const { scanCodebase, formatRadarReport, formatRadarMarkdown, gradeFromScore } = require('../bin/radar');
const {
  sanitizeSlug,
  parsePorcelainWorktrees,
  buildEnvSnippet,
  listWorktrees,
  createWorktree,
  removeWorktree,
} = require('../bin/worktree');
const { computeStats, analyzeBacklog } = require('../bin/stats');
const { dispatch, COMMANDS } = require('../bin/agentic');
const { scanSkeletonFiles } = require('../generate');
const { transformForTarget } = require('../transform');
const { createTempProject, materializeHook, runHook, makeCommandInput } = require('./helpers/hook-runner');

function makeTempDir(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

describe('radar.js — static risk, complexity & security surface scanner', () => {
  it('handles empty greenfield Codebase with 100/A+ score', t => {
    const dir = makeTempDir(t, 'radar-empty-');
    const report = scanCodebase(dir);
    assert.equal(report.empty, true);
    assert.equal(report.score, 100);
    assert.equal(report.grade, 'A+');
    assert.match(formatRadarReport(report), /Greenfield/);
  });

  it('detects god-files, complexity hotspots, security sinks, and tech debt accurately', t => {
    const dir = makeTempDir(t, 'radar-proj-');
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'tests'), { recursive: true });

    const riskySource = [
      '// TODO: refactor legacy handler',
      '// @ts-ignore',
      'const OPENAI_KEY = "sk-abcdefghijklmnopqrstuvwxyz123456";',
      'export function runUnsafe(input) {',
      '  if (input && input.a || input.b) {',
      '    return eval(input.code);',
      '  }',
      '  return null;',
      '}',
    ];
    // Pad past 500 non-empty lines to trigger god-file detection
    for (let i = 0; i < 505; i++) {
      riskySource.push(`const line_${i} = ${i};`);
    }

    fs.writeFileSync(path.join(dir, 'src', 'legacy.ts'), riskySource.join('\n'));
    fs.writeFileSync(path.join(dir, 'tests', 'legacy.test.ts'), 'it("works", () => {});\n');
    fs.writeFileSync(path.join(dir, '.env'), 'SECRET=1\n');

    const report = scanCodebase(dir, { top: 5 });
    assert.equal(report.empty, false);
    assert.equal(report.totals.sourceFiles, 1);
    assert.equal(report.totals.testFiles, 1);
    assert.equal(report.godFileCount, 1);
    assert.ok(report.hotspots[0].godFile);
    assert.ok(report.security.critical >= 1, 'should detect hardcoded sk-* key');
    assert.ok(report.security.high >= 1, 'should detect eval() sink');
    assert.ok(report.security.medium >= 1, 'should detect .env inside Codebase');
    assert.equal(report.debt.total, 2);
    assert.ok(report.score < 85);

    const md = formatRadarMarkdown(report);
    assert.match(md, /## Top Complexity Hotspots/);
    assert.match(md, /## Security Surface Findings/);
    assert.equal(gradeFromScore(95), 'A+');
    assert.equal(gradeFromScore(50), 'D');
  });

  it('enforces --fail-under threshold in CLI mode', t => {
    const dir = makeTempDir(t, 'radar-cli-');
    fs.writeFileSync(
      path.join(dir, 'leak.js'),
      'const key = "sk-abcdefghijklmnopqrstuvwxyz123456";\neval("1+1");\n'
    );
    const script = path.resolve(__dirname, '..', 'bin', 'radar.js');
    const failRes = spawnSync(process.execPath, [script, '--codebase', dir, '--fail-under', '90'], {
      encoding: 'utf8',
    });
    assert.equal(failRes.status, 1);
    assert.match(failRes.stderr, /below threshold/);
  });
});

describe('worktree.js — parallel git worktree orchestrator', () => {
  it('sanitizes slugs, parses porcelain output, and formats cross-shell env snippets', () => {
    assert.equal(sanitizeSlug('feat/Auth Flow!'), 'feat-auth-flow');
    assert.throws(() => sanitizeSlug('..'), /Invalid/);

    const samplePorcelain = [
      'worktree /repo/Codebase',
      'HEAD 1234567890abcdef',
      'branch refs/heads/main',
      '',
      'worktree /repo/Codebase-wt-feat-auth',
      'HEAD fedcba0987654321',
      'branch refs/heads/feat/auth',
      '',
    ].join('\n');

    const parsed = parsePorcelainWorktrees(samplePorcelain);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[1].branch, 'feat/auth');
    assert.equal(parsed[1].head, 'fedcba09');

    assert.match(buildEnvSnippet('/tmp/wt', 'bash'), /^export AGENTIC_CODEBASE_DIR=/);
    assert.match(buildEnvSnippet('C:\\wt', 'powershell'), /^\$env:AGENTIC_CODEBASE_DIR = /);
    assert.match(buildEnvSnippet('C:\\wt', 'cmd'), /^set "AGENTIC_CODEBASE_DIR=/);
  });

  it('creates, lists, wires git hooks, and removes worktrees while protecting primary Codebase', t => {
    const root = makeTempDir(t, 'wt-e2e-');
    const agentbaseDir = path.join(root, 'Agentbase');
    const codebaseDir = path.join(root, 'Codebase');
    fs.mkdirSync(path.join(agentbaseDir, 'git-hooks'), { recursive: true });
    fs.mkdirSync(codebaseDir, { recursive: true });

    execSync('git init -b main', { cwd: codebaseDir, stdio: 'pipe' });
    execSync('git config user.email "test@example.com"', { cwd: codebaseDir, stdio: 'pipe' });
    execSync('git config user.name "Test"', { cwd: codebaseDir, stdio: 'pipe' });
    fs.writeFileSync(path.join(codebaseDir, 'index.js'), 'console.log(1);\n');
    execSync('git add . && git commit -m "feat: init"', { cwd: codebaseDir, stdio: 'pipe' });

    const created = createWorktree({
      codebaseDir,
      agentbaseDir,
      branch: 'feat/payments',
    });
    assert.equal(created.name, 'Codebase-wt-feat-payments');
    assert.equal(created.hooksConfigured, true);
    assert.ok(fs.existsSync(created.path));

    const listed = listWorktrees({ codebaseDir });
    assert.equal(listed.worktrees.length, 2);
    assert.ok(listed.worktrees.some(w => w.isAgenticManaged && w.branch === 'feat/payments'));

    // Primary Codebase must NEVER be removable
    assert.throws(
      () => removeWorktree({ codebaseDir, target: codebaseDir, force: true }),
      /Refusing to remove primary Codebase/
    );

    const removed = removeWorktree({ codebaseDir, target: 'feat-payments', force: true });
    assert.ok(removed.removed.endsWith('Codebase-wt-feat-payments'));
  });
});

describe('stats.js & agentic.js — telemetry analytics and unified CLI dispatcher', () => {
  it('aggregates session JSON snapshots and backlog completion velocity', t => {
    const root = makeTempDir(t, 'stats-test-');
    const sessionsDir = path.join(root, 'sessions');
    const backlogDir = path.join(root, 'backlog');
    fs.mkdirSync(sessionsDir, { recursive: true });
    fs.mkdirSync(path.join(backlogDir, 'tasks'), { recursive: true });
    fs.mkdirSync(path.join(backlogDir, 'completed'), { recursive: true });

    fs.writeFileSync(
      path.join(sessionsDir, 'session-1001-2026-11-27.json'),
      JSON.stringify({
        tools: { total_calls: 20, by_type: { Read: 10, Edit: 6, Bash: 4 } },
        errors: { count: 1 },
        git_activity: { commits: 2, push_failures: { count: 0 } },
        teammates: [{ name: 'code-review' }],
        files: { written: ['src/app.ts', 'src/auth.ts'] },
      })
    );

    fs.writeFileSync(
      path.join(backlogDir, 'tasks', 'task-1.md'),
      '---\nstatus: In Progress\npriority: high\n---\n- [x] AC 1\n- [ ] AC 2\n'
    );
    fs.writeFileSync(
      path.join(backlogDir, 'completed', 'task-2.md'),
      '---\nstatus: Done\n---\n- [x] AC 1\n- [x] AC 2\n'
    );

    const report = computeStats({ sessionsDir, backlogDir });
    assert.equal(report.sessions.count, 1);
    assert.equal(report.sessions.totalToolCalls, 20);
    assert.equal(report.sessions.errorRatePercent, 5);
    assert.equal(report.sessions.totalCommits, 2);
    assert.equal(report.backlog.totalTasks, 2);
    assert.equal(report.backlog.done, 1);
    assert.equal(report.backlog.inProgress, 1);
    assert.equal(report.backlog.completionRate, 50);
    assert.equal(report.backlog.acceptanceCompleted, 3);
    assert.equal(report.backlog.acceptanceTotal, 4);
    assert.equal(analyzeBacklog(path.join(root, 'missing')).totalTasks, 0);
  });

  it('dispatches unified agentic CLI commands, banner, version, and 10-host matrix', () => {
    const helpRes = dispatch(['--help']);
    assert.equal(helpRes.status, 0);
    assert.match(helpRes.output, /AGENTIC WORKFLOW CLI/);
    for (const cmd of Object.keys(COMMANDS)) {
      assert.ok(helpRes.output.includes(cmd), `banner should list ${cmd}`);
    }

    const verRes = dispatch(['--version']);
    assert.equal(verRes.status, 0);
    assert.match(verRes.output, /^agentic-workflow v\d+\.\d+\.\d+/);

    const targetsRes = dispatch(['targets']);
    assert.equal(targetsRes.status, 0);
    for (const host of ['claude', 'gemini', 'antigravity', 'codex', 'kimi', 'opencode', 'cursor', 'copilot', 'windsurf', 'cline']) {
      assert.ok(targetsRes.output.includes(host), `targets matrix should include ${host}`);
    }

    const badRes = dispatch(['nonexistent-subcommand']);
    assert.equal(badRes.status, 2);
  });
});

describe('Drizzle, Vue, Svelte modules & Windsurf/Cline transform targets', () => {
  it('drizzle-push-guard blocks drizzle-kit push and drop while allowing generate/migrate', t => {
    const projectRoot = createTempProject(t);
    const hookPath = materializeHook(projectRoot, 'modules/orm/drizzle/hooks/drizzle-push-guard.js');

    const pushRes = runHook(hookPath, makeCommandInput('npx drizzle-kit push'));
    assert.equal(JSON.parse(pushRes.stdout).decision, 'block');

    const dropRes = runHook(hookPath, makeCommandInput('npx drizzle-kit drop'));
    assert.equal(JSON.parse(dropRes.stdout).decision, 'block');

    const safeRes = runHook(hookPath, makeCommandInput('npx drizzle-kit generate && npx drizzle-kit migrate'));
    assert.equal(safeRes.stdout.trim(), '');
  });

  it('includes Drizzle, Vue, and Svelte templates when activated in manifest', () => {
    const files = scanSkeletonFiles({
      modules: { active: { orm: 'drizzle', frontend: ['vue', 'svelte'] } },
    });
    const rels = files.map(f => f.replace(/\\/g, '/'));
    assert.ok(rels.some(f => f.endsWith('orm/drizzle/hooks/drizzle-push-guard.js')));
    assert.ok(rels.some(f => f.endsWith('orm/drizzle/rules/drizzle-rules.skeleton.md')));
    assert.ok(rels.some(f => f.endsWith('frontend/vue/rules/vue-rules.skeleton.md')));
    assert.ok(rels.some(f => f.endsWith('frontend/svelte/rules/svelte-rules.skeleton.md')));
  });

  it('transforms workflows, agents, rules, and context for windsurf and cline hosts', () => {
    const source = {
      commands: [{ name: 'task-hunter', content: '# Task Hunter — Builder\n\nFollow `.claude/rules/portable-disciplines.md`.' }],
      agents: [{ name: 'code-review', content: '# Code Review — Reviewer\n\nReads `CLAUDE.md`.' }],
      rules: [{ name: 'portable-disciplines', content: '# Portable Disciplines\n\n1. Commit clean work.' }],
      context: '# Demo — Agent workflow',
    };

    const ws = transformForTarget(source, 'windsurf');
    assert.ok(ws['.windsurf/workflows/task-hunter.md']);
    assert.ok(ws['.windsurf/agents/code-review.md']);
    assert.ok(ws['.windsurf/rules/portable-disciplines.md']);
    assert.ok(ws['AGENTS.md']);
    assert.match(ws['.windsurf/workflows/task-hunter.md'], /\.windsurf\/rules\/portable-disciplines\.md/);

    const cl = transformForTarget(source, 'cline');
    assert.ok(cl['.clinerules/workflows/task-hunter.md']);
    assert.ok(cl['.clinerules/agents/code-review.md']);
    assert.ok(cl['.clinerules/portable-disciplines.md']);
    assert.ok(cl['AGENTS.md']);
  });
});
