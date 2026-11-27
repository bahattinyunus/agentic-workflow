#!/usr/bin/env node
'use strict';

/**
 * stats.js — Agent Telemetry & Backlog Velocity Analytics Engine
 *
 * Aggregates multi-session runtime telemetry (.claude/tracking/sessions/*.json)
 * and Backlog.md task markdown files into an executive engineering velocity report.
 *
 * Usage:
 *   node bin/stats.js [--sessions-dir <dir>] [--backlog-dir <dir>] [--json]
 */

const fs = require('fs');
const path = require('path');

function parseArgs(argv) {
  const args = { sessionsDir: null, backlogDir: null, json: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--sessions-dir') args.sessionsDir = argv[++i];
    else if (a === '--backlog-dir') args.backlogDir = argv[++i];
    else if (a === '--json') args.json = true;
    else if (a === '-h' || a === '--help') {
      process.stdout.write(
        'Usage: node bin/stats.js [--sessions-dir <dir>] [--backlog-dir <dir>] [--json]\n'
      );
      process.exit(0);
    }
  }
  return args;
}

function readSessions(sessionsDir) {
  if (!sessionsDir || !fs.existsSync(sessionsDir)) return [];
  const files = fs.readdirSync(sessionsDir).filter(f => f.startsWith('session-') && f.endsWith('.json'));
  const sessions = [];
  for (const f of files) {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(sessionsDir, f), 'utf8'));
      if (parsed && typeof parsed === 'object') sessions.push(parsed);
    } catch {
      // Skip malformed session snapshot
    }
  }
  return sessions;
}

function parseBacklogTaskFile(filePath, fallbackStatus = 'Unknown') {
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }

  let status = fallbackStatus;
  let priority = 'medium';
  const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (fmMatch) {
    const st = fmMatch[1].match(/^status:\s*["']?([^"'\r\n]+)["']?/mi);
    const pr = fmMatch[1].match(/^priority:\s*["']?([^"'\r\n]+)["']?/mi);
    if (st) status = st[1].trim();
    if (pr) priority = pr[1].trim().toLowerCase();
  }

  const checked = (raw.match(/^\s*-\s*\[x\]/gmi) || []).length;
  const unchecked = (raw.match(/^\s*-\s*\[\s\]/gm) || []).length;
  return { status, priority, checked, totalChecks: checked + unchecked };
}

function analyzeBacklog(backlogDir) {
  const result = {
    totalTasks: 0,
    done: 0,
    inProgress: 0,
    todo: 0,
    completionRate: 0,
    acceptanceCompleted: 0,
    acceptanceTotal: 0,
  };

  if (!backlogDir || !fs.existsSync(backlogDir)) return result;

  const subdirs = [
    { dir: path.join(backlogDir, 'tasks'), fallback: 'To Do' },
    { dir: path.join(backlogDir, 'completed'), fallback: 'Done' },
    { dir: path.join(backlogDir, 'archive'), fallback: 'Done' },
  ];

  for (const { dir, fallback } of subdirs) {
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.md'));
    for (const f of files) {
      const parsed = parseBacklogTaskFile(path.join(dir, f), fallback);
      if (!parsed) continue;
      result.totalTasks++;
      result.acceptanceCompleted += parsed.checked;
      result.acceptanceTotal += parsed.totalChecks;

      const norm = parsed.status.toLowerCase();
      if (norm.includes('done') || norm.includes('complete') || norm.includes('closed')) result.done++;
      else if (norm.includes('progress') || norm.includes('doing') || norm.includes('review')) result.inProgress++;
      else result.todo++;
    }
  }

  result.completionRate = result.totalTasks > 0
    ? Math.round((result.done / result.totalTasks) * 100)
    : 0;

  return result;
}

function computeStats({ sessionsDir, backlogDir }) {
  const sessions = readSessions(sessionsDir);
  const toolsByType = {};
  const fileTouchCounts = {};

  let totalToolCalls = 0;
  let totalErrors = 0;
  let totalCommits = 0;
  let totalPushFailures = 0;
  let totalTeammates = 0;

  for (const s of sessions) {
    const tc = Number(s?.tools?.total_calls || 0);
    totalToolCalls += tc;

    const byType = s?.tools?.by_type || {};
    for (const [tool, count] of Object.entries(byType)) {
      toolsByType[tool] = (toolsByType[tool] || 0) + Number(count || 0);
    }

    totalErrors += Number(s?.errors?.count || 0);
    totalCommits += Number(s?.git_activity?.commits || 0);
    totalPushFailures += Number(s?.git_activity?.push_failures?.count || 0);
    totalTeammates += Array.isArray(s?.teammates) ? s.teammates.length : 0;

    const written = Array.isArray(s?.files?.written) ? s.files.written : [];
    for (const f of written) {
      if (f) fileTouchCounts[f] = (fileTouchCounts[f] || 0) + 1;
    }
  }

  const hotFiles = Object.entries(fileTouchCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([file, sessionsTouched]) => ({ file, sessionsTouched }));

  const errorRate = totalToolCalls > 0
    ? Number(((totalErrors / totalToolCalls) * 100).toFixed(2))
    : 0;

  const backlog = analyzeBacklog(backlogDir);

  return {
    sessions: {
      count: sessions.length,
      totalToolCalls,
      toolsByType,
      totalCommits,
      totalErrors,
      errorRatePercent: errorRate,
      totalPushFailures,
      totalTeammates,
      hotFiles,
    },
    backlog,
  };
}

function formatStatsReport(report) {
  const s = report.sessions;
  const b = report.backlog;
  const lines = [
    '',
    '┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓',
    '┃  AGENTIC STATS — Session Telemetry & Engineering Velocity        ┃',
    '┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛',
    `  Sessions Recorded:  ${s.count}`,
    `  Total Tool Calls:   ${s.totalToolCalls} (error rate: ${s.errorRatePercent}%)`,
    `  Git Commits:        ${s.totalCommits} (push failures: ${s.totalPushFailures})`,
    `  Spawned Subagents:  ${s.totalTeammates}`,
  ];

  const toolEntries = Object.entries(s.toolsByType).sort((a, b) => b[1] - a[1]);
  if (toolEntries.length > 0) {
    lines.push('\n  [Tool Distribution]');
    for (const [tool, count] of toolEntries) {
      lines.push(`    • ${tool.padEnd(10)} ${count}`);
    }
  }

  if (s.hotFiles.length > 0) {
    lines.push('\n  [Most Frequently Modified Files]');
    for (const hf of s.hotFiles) {
      lines.push(`    • ${hf.file} (${hf.sessionsTouched} session(s))`);
    }
  }

  lines.push('\n  [Backlog Velocity]');
  lines.push(`    • Total Tasks: ${b.totalTasks} (Done: ${b.done} · In Progress: ${b.inProgress} · To Do: ${b.todo})`);
  lines.push(`    • Completion:  ${b.completionRate}%  |  Acceptance Checks: ${b.acceptanceCompleted}/${b.acceptanceTotal}`);
  lines.push('');
  return lines.join('\n');
}

function main() {
  const args = parseArgs(process.argv);
  const agentbaseDir = path.resolve(__dirname, '..');
  const sessionsDir = path.resolve(
    args.sessionsDir || path.join(agentbaseDir, '.claude', 'tracking', 'sessions')
  );
  const backlogDir = path.resolve(
    args.backlogDir || path.join(agentbaseDir, 'backlog')
  );

  const report = computeStats({ sessionsDir, backlogDir });
  if (args.json) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  } else {
    process.stdout.write(formatStatsReport(report));
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  computeStats,
  analyzeBacklog,
  parseBacklogTaskFile,
  formatStatsReport,
};
