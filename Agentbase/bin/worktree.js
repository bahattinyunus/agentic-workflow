#!/usr/bin/env node
'use strict';

/**
 * worktree.js — Parallel Multi-Worktree Orchestrator for Agentic Workflow
 *
 * Manages isolated Codebase-wt-<slug> git worktrees while sharing a single
 * Agentbase configuration and automatically wiring git hooks + AGENTIC_CODEBASE_DIR.
 *
 * Usage:
 *   node bin/worktree.js list [--codebase ../Codebase] [--json]
 *   node bin/worktree.js create <branch> [--name <slug>] [--base <ref>] [--codebase ../Codebase]
 *   node bin/worktree.js env <name-or-path> [--shell bash|powershell|cmd]
 *   node bin/worktree.js remove <name-or-path> [--force] [--codebase ../Codebase]
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

function sanitizeSlug(branchOrName) {
  const cleaned = String(branchOrName || '')
    .trim()
    .replace(/^refs\/heads\//, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  if (!cleaned || cleaned.includes('..')) {
    throw new Error(`Invalid branch or worktree slug: "${branchOrName}"`);
  }
  return cleaned;
}

function parsePorcelainWorktrees(porcelainText) {
  const blocks = String(porcelainText || '')
    .trim()
    .split(/\r?\n\r?\n/)
    .map(b => b.trim())
    .filter(Boolean);

  return blocks.map(block => {
    const entry = { path: null, head: null, branch: null, detached: false, locked: false, prunable: false };
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('worktree ')) entry.path = line.slice('worktree '.length).trim();
      else if (line.startsWith('HEAD ')) entry.head = line.slice('HEAD '.length).trim().slice(0, 8);
      else if (line.startsWith('branch ')) entry.branch = line.slice('branch '.length).trim().replace(/^refs\/heads\//, '');
      else if (line === 'detached') entry.detached = true;
      else if (line.startsWith('locked')) entry.locked = true;
      else if (line.startsWith('prunable')) entry.prunable = true;
    }
    return entry;
  }).filter(e => e.path);
}

function buildEnvSnippet(targetPath, shell = 'auto') {
  const resolved = path.resolve(targetPath);
  const resolvedShell = shell === 'auto' ? (process.platform === 'win32' ? 'powershell' : 'bash') : shell;

  if (resolvedShell === 'powershell' || resolvedShell === 'pwsh') {
    const escaped = resolved.replace(/'/g, "''");
    return `$env:AGENTIC_CODEBASE_DIR = '${escaped}'`;
  }
  if (resolvedShell === 'cmd') {
    return `set "AGENTIC_CODEBASE_DIR=${resolved}"`;
  }
  const escapedBash = resolved.replace(/'/g, "'\\''");
  return `export AGENTIC_CODEBASE_DIR='${escapedBash}'`;
}

function resolveWorktreeTarget(nameOrPath, projectRoot) {
  if (fs.existsSync(nameOrPath)) return path.resolve(nameOrPath);
  const prefixed = nameOrPath.startsWith('Codebase-wt-') ? nameOrPath : `Codebase-wt-${sanitizeSlug(nameOrPath)}`;
  return path.resolve(projectRoot, prefixed);
}

function listWorktrees({ codebaseDir, spawn = spawnSync }) {
  const root = path.resolve(codebaseDir);
  if (!fs.existsSync(path.join(root, '.git'))) {
    return { initialized: false, codebaseDir: root, worktrees: [] };
  }

  const res = spawn('git', ['-C', root, 'worktree', 'list', '--porcelain'], { encoding: 'utf8' });
  if (!res || res.status !== 0) {
    throw new Error(`git worktree list failed: ${res ? res.stderr : 'unknown error'}`);
  }

  const parsed = parsePorcelainWorktrees(res.stdout);
  const worktrees = parsed.map(wt => {
    const statusRes = spawn('git', ['-C', wt.path, 'status', '--porcelain'], { encoding: 'utf8' });
    const dirty = statusRes && statusRes.status === 0 ? Boolean(String(statusRes.stdout || '').trim()) : false;
    const baseName = path.basename(wt.path);
    return {
      ...wt,
      name: baseName,
      isAgenticManaged: baseName.startsWith('Codebase-wt-'),
      dirty,
    };
  });

  return { initialized: true, codebaseDir: root, worktrees };
}

function createWorktree({ codebaseDir, agentbaseDir, branch, slug, baseRef = 'HEAD', spawn = spawnSync }) {
  if (!branch || !String(branch).trim()) {
    throw new Error('Branch name is required for worktree create.');
  }
  const root = path.resolve(codebaseDir);
  if (!fs.existsSync(path.join(root, '.git'))) {
    throw new Error(`Codebase is not a git repository: ${root}`);
  }

  const effectiveSlug = sanitizeSlug(slug || branch);
  const projectRoot = path.dirname(root);
  const targetDir = path.join(projectRoot, `Codebase-wt-${effectiveSlug}`);

  if (fs.existsSync(targetDir)) {
    throw new Error(`Worktree directory already exists: ${targetDir}`);
  }

  // Check if branch already exists locally
  const branchCheck = spawn('git', ['-C', root, 'show-ref', '--verify', '--quiet', `refs/heads/${branch}`], { encoding: 'utf8' });
  const gitArgs = branchCheck && branchCheck.status === 0
    ? ['-C', root, 'worktree', 'add', targetDir, branch]
    : ['-C', root, 'worktree', 'add', '-b', branch, targetDir, baseRef];

  const addRes = spawn('git', gitArgs, { encoding: 'utf8' });
  if (!addRes || addRes.status !== 0) {
    throw new Error(`Failed to create worktree: ${addRes ? addRes.stderr : 'unknown error'}`);
  }

  // Wire Agentbase/git-hooks automatically if generated hooks exist
  const hooksDir = path.join(path.resolve(agentbaseDir), 'git-hooks');
  let hooksConfigured = false;
  if (fs.existsSync(hooksDir)) {
    const hookRes = spawn('git', ['-C', targetDir, 'config', 'core.hooksPath', hooksDir], { encoding: 'utf8' });
    hooksConfigured = Boolean(hookRes && hookRes.status === 0);
  }

  return {
    name: path.basename(targetDir),
    path: targetDir,
    branch,
    hooksConfigured,
    env: {
      bash: buildEnvSnippet(targetDir, 'bash'),
      powershell: buildEnvSnippet(targetDir, 'powershell'),
    },
  };
}

function removeWorktree({ codebaseDir, target, force = false, spawn = spawnSync }) {
  const root = path.resolve(codebaseDir);
  const projectRoot = path.dirname(root);
  const resolvedTarget = resolveWorktreeTarget(target, projectRoot);

  if (path.resolve(resolvedTarget) === root || path.basename(resolvedTarget) === 'Codebase') {
    throw new Error('Refusing to remove primary Codebase directory. Only Codebase-wt-* worktrees can be removed.');
  }
  if (!path.basename(resolvedTarget).startsWith('Codebase-wt-')) {
    throw new Error(`Safety guard: target "${path.basename(resolvedTarget)}" is not a Codebase-wt-* worktree.`);
  }

  const args = ['-C', root, 'worktree', 'remove'];
  if (force) args.push('--force');
  args.push(resolvedTarget);

  const res = spawn('git', args, { encoding: 'utf8' });
  if (!res || res.status !== 0) {
    throw new Error(`Failed to remove worktree: ${res ? res.stderr : 'unknown error'}`);
  }
  spawn('git', ['-C', root, 'worktree', 'prune'], { encoding: 'utf8' });
  return { removed: resolvedTarget };
}

function parseArgs(argv) {
  const subcommand = argv[2] || 'list';
  const rest = argv.slice(3);
  const opts = {
    subcommand,
    positional: null,
    codebase: null,
    agentbase: null,
    name: null,
    base: 'HEAD',
    shell: 'auto',
    force: false,
    json: false,
  };

  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--codebase') opts.codebase = rest[++i];
    else if (a === '--agentbase') opts.agentbase = rest[++i];
    else if (a === '--name') opts.name = rest[++i];
    else if (a === '--base') opts.base = rest[++i];
    else if (a === '--shell') opts.shell = rest[++i];
    else if (a === '--force' || a === '-f') opts.force = true;
    else if (a === '--json') opts.json = true;
    else if (a === '-h' || a === '--help') opts.subcommand = 'help';
    else if (!opts.positional) opts.positional = a;
  }
  return opts;
}

function usage() {
  return [
    'worktree.js — Parallel Multi-Worktree Orchestrator',
    '',
    'Usage:',
    '  node bin/worktree.js list [--json]',
    '  node bin/worktree.js create <branch> [--name <slug>] [--base <ref>]',
    '  node bin/worktree.js env <slug-or-path> [--shell bash|powershell|cmd]',
    '  node bin/worktree.js remove <slug-or-path> [--force]',
    '',
  ].join('\n');
}

function main() {
  const opts = parseArgs(process.argv);
  if (opts.subcommand === 'help' || opts.subcommand === '--help' || opts.subcommand === '-h') {
    process.stdout.write(usage());
    return;
  }

  const agentbaseDir = path.resolve(opts.agentbase || path.join(__dirname, '..'));
  const codebaseDir = path.resolve(opts.codebase || path.join(agentbaseDir, '..', 'Codebase'));
  const projectRoot = path.dirname(codebaseDir);

  try {
    if (opts.subcommand === 'list') {
      const result = listWorktrees({ codebaseDir });
      if (opts.json) {
        process.stdout.write(JSON.stringify(result, null, 2) + '\n');
        return;
      }
      if (!result.initialized) {
        process.stdout.write(`\nℹ️  Codebase (${result.codebaseDir}) is not an initialized git repository yet.\n\n`);
        return;
      }
      process.stdout.write('\n━━━ Active Codebase Worktrees ━━━\n');
      for (const wt of result.worktrees) {
        const state = wt.dirty ? 'dirty' : 'clean';
        const tag = wt.isAgenticManaged ? '[agentic-wt]' : '[primary]';
        process.stdout.write(`  • ${wt.name} ${tag} — branch: ${wt.branch || 'DETACHED'} (${wt.head}) [${state}]\n`);
        process.stdout.write(`    path: ${wt.path}\n`);
      }
      process.stdout.write('\n');
      return;
    }

    if (opts.subcommand === 'create') {
      const created = createWorktree({
        codebaseDir,
        agentbaseDir,
        branch: opts.positional,
        slug: opts.name,
        baseRef: opts.base,
      });
      if (opts.json) {
        process.stdout.write(JSON.stringify(created, null, 2) + '\n');
        return;
      }
      process.stdout.write(`\n✅ Created worktree: ${created.path} (branch: ${created.branch})\n`);
      process.stdout.write(`   Bash/Zsh:   ${created.env.bash}\n`);
      process.stdout.write(`   PowerShell: ${created.env.powershell}\n\n`);
      return;
    }

    if (opts.subcommand === 'env') {
      if (!opts.positional) throw new Error('Target worktree slug or path is required.');
      const targetDir = resolveWorktreeTarget(opts.positional, projectRoot);
      process.stdout.write(buildEnvSnippet(targetDir, opts.shell) + '\n');
      return;
    }

    if (opts.subcommand === 'remove') {
      if (!opts.positional) throw new Error('Target worktree slug or path is required.');
      const res = removeWorktree({ codebaseDir, target: opts.positional, force: opts.force });
      process.stdout.write(`✅ Removed worktree: ${res.removed}\n`);
      return;
    }

    throw new Error(`Unknown worktree subcommand: "${opts.subcommand}"`);
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\n`);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  sanitizeSlug,
  parsePorcelainWorktrees,
  buildEnvSnippet,
  resolveWorktreeTarget,
  listWorktrees,
  createWorktree,
  removeWorktree,
};
