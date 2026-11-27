#!/usr/bin/env node
'use strict';

/**
 * agentic.js — Unified Master CLI Dispatcher for Agentic Workflow v3.0
 *
 * Single entry point for setup, deterministic skeleton generation, 10-host
 * transformation, workspace diagnostics, static risk radar, parallel worktree
 * orchestration, session telemetry, and release automation.
 *
 * Usage:
 *   node bin/agentic.js <command> [args...]
 */

const path = require('path');
const { spawnSync } = require('child_process');
const pkg = require('../package.json');
const { CLI_CAPABILITIES } = require('../transform');

const AGENTBASE_DIR = path.resolve(__dirname, '..');

const COMMANDS = {
  init: {
    script: path.join(__dirname, 'init.js'),
    summary: 'Polyglot codebase detection, interview & manifest assembly',
  },
  generate: {
    script: path.join(AGENTBASE_DIR, 'generate.js'),
    summary: 'Deterministic workflow skeleton compiler',
  },
  transform: {
    script: path.join(AGENTBASE_DIR, 'transform.js'),
    summary: 'Universal multi-host adapter pipeline (10 AI hosts)',
  },
  doctor: {
    script: path.join(__dirname, 'doctor.js'),
    summary: '5-layer workspace boundary, drift & prerequisite audit',
  },
  radar: {
    script: path.join(__dirname, 'radar.js'),
    summary: 'Static architecture complexity, test & security risk scanner',
  },
  worktree: {
    script: path.join(__dirname, 'worktree.js'),
    summary: 'Parallel git worktree orchestrator (list/create/env/remove)',
  },
  stats: {
    script: path.join(__dirname, 'stats.js'),
    summary: 'Multi-session agent telemetry & backlog velocity analytics',
  },
  monitor: {
    script: path.join(__dirname, 'session-monitor.js'),
    summary: 'Live ANSI terminal dashboard for parallel agent sessions',
  },
  'import-ai': {
    script: path.join(__dirname, 'import-codebase-ai.js'),
    summary: 'Migrate legacy AI configs out of Codebase into Agentbase',
  },
  changelog: {
    script: path.join(__dirname, 'changelog.js'),
    summary: 'Tag-aware Conventional Commit CHANGELOG generator',
  },
  release: {
    script: path.join(__dirname, 'release.js'),
    summary: 'Automated semver bump, tag, changelog & release pipeline',
  },
};

function formatBanner() {
  return [
    '',
    '┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓',
    `┃  ⚡ AGENTIC WORKFLOW CLI v${pkg.version.padEnd(43)}┃`,
    '┃  Multi-Host Autonomous Software Engineering Control Plane            ┃',
    '┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛',
    '',
    '  Usage: agentic <command> [options]',
    '',
    '  Core Commands:',
    ...Object.entries(COMMANDS).map(
      ([name, meta]) => `    ${name.padEnd(12)} ${meta.summary}`
    ),
    '    targets      List all 10 supported AI coding hosts & output surfaces',
    '',
    '  Global Flags:',
    '    -v, --version   Show CLI version',
    '    -h, --help      Show help (or pass --help after any subcommand)',
    '',
  ].join('\n');
}

function formatTargetsMatrix() {
  const lines = [
    '',
    '┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓',
    '┃  Supported AI Coding Hosts (1 Canonical Source → 9 Adapted Targets)  ┃',
    '┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛',
    `  • ${'claude'.padEnd(13)} .claude/commands/*.md  |  .claude/agents/*.md  |  CLAUDE.md (canonical)`,
  ];

  for (const [host, cap] of Object.entries(CLI_CAPABILITIES)) {
    const cmdSurface = cap.commands
      ? `${cap.commands.dir}/*`
      : `${cap.skills.dir}/*/SKILL.md`;
    const ctxSurface = cap.context?.file
      ? (cap.context.location === 'root' ? cap.context.file : `${cap.context.location}/${cap.context.file}`)
      : `${cap.agents.dir}/default-prompt.md`;
    lines.push(`  • ${host.padEnd(13)} ${cmdSurface.padEnd(28)} |  ${ctxSurface}`);
  }
  lines.push('');
  return lines.join('\n');
}

function dispatch(argv = process.argv.slice(2), spawn = spawnSync) {
  const sub = argv[0];

  if (!sub || sub === 'help' || sub === '--help' || sub === '-h') {
    return { status: 0, output: formatBanner() };
  }

  if (sub === '--version' || sub === '-v' || sub === 'version') {
    return { status: 0, output: `agentic-workflow v${pkg.version}\n` };
  }

  if (sub === 'targets') {
    return { status: 0, output: formatTargetsMatrix() };
  }

  const target = COMMANDS[sub];
  if (!target) {
    return {
      status: 2,
      error: `Unknown command: "${sub}". Run "agentic --help" for available commands.\n`,
    };
  }

  const res = spawn(process.execPath, [target.script, ...argv.slice(1)], {
    cwd: AGENTBASE_DIR,
    stdio: 'inherit',
  });

  return { status: res.status ?? 1, delegated: true };
}

function main() {
  const result = dispatch();
  if (result.output) process.stdout.write(result.output);
  if (result.error) process.stderr.write(result.error);
  if (result.status !== 0) process.exit(result.status);
}

if (require.main === module) {
  main();
}

module.exports = {
  COMMANDS,
  formatBanner,
  formatTargetsMatrix,
  dispatch,
};
