#!/usr/bin/env node
'use strict';

/**
 * radar.js — Codebase Architecture, Complexity & Security Risk Radar
 *
 * Read-only static analyzer for polyglot Codebase directories.
 * Computes a deterministic 0-100 engineering health scorecard, identifies
 * complexity hotspots and god-files, evaluates test topology ratios, audits
 * security/secret sinks, and maps technical debt markers.
 *
 * Usage:
 *   node bin/radar.js [--codebase ../Codebase] [--top 8] [--json] [--markdown report.md] [--fail-under 70]
 */

const fs = require('fs');
const path = require('path');

const SKIP_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit',
  'vendor', '__pycache__', '.venv', 'venv', 'target', 'coverage', '.turbo', '.cache',
]);

const CODE_EXTS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.py', '.php', '.go', '.rs', '.java', '.kt', '.dart', '.vue', '.svelte',
]);

const TEST_PATTERNS = [
  /\.test\.[a-z0-9]+$/i,
  /\.spec\.[a-z0-9]+$/i,
  /(?:^|\/)__tests__\//,
  /(?:^|\/)tests?\//,
  /(?:^|\/)test_[^/]+\.py$/i,
  /_test\.(?:go|rs|py|dart)$/i,
  /Test\.(?:php|java|kt)$/,
];

const SECURITY_SINKS = [
  { id: 'hardcoded-openai-key', severity: 'critical', label: 'Hardcoded sk-* API key', re: /\bsk-[a-zA-Z0-9]{20,}\b/ },
  { id: 'hardcoded-aws-key', severity: 'critical', label: 'Hardcoded AWS access key', re: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/ },
  { id: 'hardcoded-github-pat', severity: 'critical', label: 'Hardcoded GitHub token', re: /\bgh[pousr]_[A-Za-z0-9_]{36,}\b/ },
  { id: 'private-key-block', severity: 'critical', label: 'Embedded private key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { id: 'dynamic-eval', severity: 'high', label: 'Dynamic code execution (eval / new Function)', re: /\beval\s*\(|new\s+Function\s*\(/ },
  { id: 'unsafe-html', severity: 'medium', label: 'Unescaped HTML sink (dangerouslySetInnerHTML / v-html / @html)', re: /dangerouslySetInnerHTML|\bv-html\s*=|\{@html\b/ },
  { id: 'shell-true-exec', severity: 'high', label: 'Shell-interpolated subprocess execution', re: /shell\s*:\s*true|shell\s*=\s*True/ },
  { id: 'raw-sql-sink', severity: 'medium', label: 'Unparameterized raw SQL helper', re: /sql\.raw\s*\(|\$queryRawUnsafe\s*\(/ },
];

const DEBT_PATTERNS = [
  { kind: 'TODO/FIXME', re: /\b(?:TODO|FIXME|HACK|XXX)\b/ },
  { kind: 'Type suppression', re: /@ts-ignore|@ts-expect-error|#\s*type:\s*ignore/ },
  { kind: 'Lint suppression', re: /eslint-disable(?:-next-line)?|#\s*noqa\b|#\[allow\(/ },
];

function parseArgs(argv) {
  const args = {
    codebase: null,
    top: 8,
    json: false,
    markdown: null,
    failUnder: null,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--codebase') args.codebase = argv[++i];
    else if (a === '--top') args.top = Math.max(1, Number(argv[++i]) || 8);
    else if (a === '--json') args.json = true;
    else if (a === '--markdown') args.markdown = argv[++i];
    else if (a === '--fail-under') args.failUnder = Number(argv[++i]);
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
    'radar.js — Codebase Risk, Complexity & Security Surface Scanner',
    '',
    'Usage: node bin/radar.js [options]',
    '  --codebase <path>    Codebase root to analyze (default: AGENTIC_CODEBASE_DIR or ../Codebase)',
    '  --top <N>            Number of hotspot files to display (default: 8)',
    '  --json               Emit structured JSON report',
    '  --markdown <file>    Write Markdown report to file path',
    '  --fail-under <0-100> Exit with code 1 if overall health score is below threshold',
    '  -h, --help           Show this help message',
    '',
  ].join('\n');
}

function isTestPath(relPosix) {
  return TEST_PATTERNS.some(re => re.test(relPosix));
}

function estimateBranches(line) {
  const matches = line.match(/\b(?:if|else\s+if|for|while|case|catch)\b|&&|\|\||\?\s*[^:?]/g);
  return matches ? matches.length : 0;
}

function gradeFromScore(score) {
  if (score >= 92) return 'A+';
  if (score >= 85) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  return 'D';
}

function walkCodebase(rootDir) {
  const collected = [];
  const envFiles = [];

  function visit(currentDir) {
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (SKIP_DIRS.has(entry.name)) continue;
      if (entry.isSymbolicLink()) continue;

      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        visit(fullPath);
        continue;
      }

      if (/^\.env(?:\.(?:local|production|staging|development))?$/i.test(entry.name)) {
        envFiles.push(path.relative(rootDir, fullPath).replace(/\\/g, '/'));
        continue;
      }

      const ext = path.extname(entry.name).toLowerCase();
      if (CODE_EXTS.has(ext)) {
        collected.push(fullPath);
      }
    }
  }

  visit(rootDir);
  return { files: collected, envFiles };
}

function scanCodebase(codebaseDir, options = {}) {
  const rootDir = path.resolve(codebaseDir);
  const topLimit = options.top || 8;

  if (!fs.existsSync(rootDir)) {
    throw new Error(`Codebase directory not found: ${rootDir}`);
  }

  const { files, envFiles } = walkCodebase(rootDir);

  let sourceFiles = 0;
  let testFiles = 0;
  let sourceLoc = 0;
  let testLoc = 0;
  const byLanguage = {};
  const fileMetrics = [];
  const securityFindings = [];
  const debtSummary = { total: 0, byKind: {}, samples: [] };

  for (const envRel of envFiles) {
    securityFindings.push({
      id: 'dotenv-present',
      severity: 'medium',
      label: 'Environment file present inside Codebase (verify .gitignore coverage)',
      file: envRel,
      line: 1,
    });
  }

  for (const fullPath of files) {
    let raw;
    try {
      const stat = fs.statSync(fullPath);
      if (stat.size > 2 * 1024 * 1024) continue; // skip generated bundles > 2MB
      raw = fs.readFileSync(fullPath, 'utf8');
    } catch {
      continue;
    }

    const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
    const ext = path.extname(fullPath).toLowerCase();
    const isTest = isTestPath(relPath);
    const lines = raw.split(/\r?\n/);

    let loc = 0;
    let branches = 1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) continue;
      loc++;
      branches += estimateBranches(trimmed);

      if (!isTest) {
        for (const sink of SECURITY_SINKS) {
          if (sink.re.test(line)) {
            securityFindings.push({
              id: sink.id,
              severity: sink.severity,
              label: sink.label,
              file: relPath,
              line: i + 1,
            });
          }
        }
      }

      for (const debt of DEBT_PATTERNS) {
        if (debt.re.test(line)) {
          debtSummary.total++;
          debtSummary.byKind[debt.kind] = (debtSummary.byKind[debt.kind] || 0) + 1;
          if (debtSummary.samples.length < 15) {
            debtSummary.samples.push({ kind: debt.kind, file: relPath, line: i + 1 });
          }
        }
      }
    }

    byLanguage[ext] = (byLanguage[ext] || 0) + loc;

    if (isTest) {
      testFiles++;
      testLoc += loc;
    } else {
      sourceFiles++;
      sourceLoc += loc;
      const riskScore = Math.round(loc * 0.12 + branches * 1.4);
      fileMetrics.push({
        file: relPath,
        loc,
        complexity: branches,
        riskScore,
        godFile: loc > 500,
      });
    }
  }

  fileMetrics.sort((a, b) => b.riskScore - a.riskScore);
  const hotspots = fileMetrics.slice(0, topLimit);
  const godFiles = fileMetrics.filter(f => f.godFile);

  // Compute deterministic 0-100 health score
  let score = 100;
  if (sourceFiles === 0 && testFiles === 0) {
    return {
      empty: true,
      codebaseDir: rootDir,
      score: 100,
      grade: 'A+',
      totals: { files: 0, sourceFiles: 0, testFiles: 0, sourceLoc: 0, testLoc: 0, testRatio: 0 },
      byLanguage: {},
      hotspots: [],
      godFileCount: 0,
      security: { total: securityFindings.length, critical: 0, high: 0, medium: securityFindings.length, findings: securityFindings },
      debt: debtSummary,
    };
  }

  const testRatio = sourceFiles > 0 ? Number((testFiles / sourceFiles).toFixed(2)) : 1;
  if (testRatio < 0.15) score -= 22;
  else if (testRatio < 0.35) score -= 12;
  else if (testRatio < 0.6) score -= 5;

  score -= Math.min(20, godFiles.length * 4);

  const criticalSec = securityFindings.filter(f => f.severity === 'critical').length;
  const highSec = securityFindings.filter(f => f.severity === 'high').length;
  const medSec = securityFindings.filter(f => f.severity === 'medium').length;
  score -= Math.min(40, criticalSec * 20 + highSec * 8 + medSec * 2);

  const debtDensity = sourceLoc > 0 ? (debtSummary.total / (sourceLoc / 1000)) : 0;
  if (debtDensity > 15) score -= 12;
  else if (debtDensity > 7) score -= 6;
  else if (debtDensity > 3) score -= 3;

  score = Math.max(0, Math.min(100, Math.round(score)));

  return {
    empty: false,
    codebaseDir: rootDir,
    score,
    grade: gradeFromScore(score),
    totals: {
      files: sourceFiles + testFiles,
      sourceFiles,
      testFiles,
      sourceLoc,
      testLoc,
      testRatio,
    },
    byLanguage,
    hotspots,
    godFileCount: godFiles.length,
    security: {
      total: securityFindings.length,
      critical: criticalSec,
      high: highSec,
      medium: medSec,
      findings: securityFindings.slice(0, 25),
    },
    debt: debtSummary,
  };
}

function formatRadarReport(report) {
  const lines = [
    '',
    '┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓',
    `┃  AGENTIC RADAR — Codebase Health & Risk Scorecard   [${report.score}/100 · ${report.grade}]  ┃`,
    '┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛',
    `  Target: ${report.codebaseDir}`,
  ];

  if (report.empty) {
    lines.push('  Status: Greenfield / Empty Codebase (0 source files scanned)');
    lines.push('');
    return lines.join('\n');
  }

  const t = report.totals;
  lines.push(
    `  Files:  ${t.files} total (${t.sourceFiles} source / ${t.testFiles} test · ratio ${t.testRatio}x)`
  );
  lines.push(`  LOC:    ${t.sourceLoc.toLocaleString('en-US')} source + ${t.testLoc.toLocaleString('en-US')} test`);
  lines.push(`  God files (>500 LOC): ${report.godFileCount}`);

  if (report.hotspots.length > 0) {
    lines.push('\n  [Top Complexity Hotspots]');
    for (const h of report.hotspots) {
      const flag = h.godFile ? ' [GOD-FILE]' : '';
      lines.push(`    • ${h.file} — ${h.loc} LOC, complexity ${h.complexity}, risk ${h.riskScore}${flag}`);
    }
  }

  lines.push(
    `\n  [Security Surface]  critical: ${report.security.critical}  |  high: ${report.security.high}  |  medium: ${report.security.medium}`
  );
  for (const f of report.security.findings.slice(0, 8)) {
    lines.push(`    ! [${f.severity.toUpperCase()}] ${f.file}:${f.line} — ${f.label}`);
  }

  lines.push(`\n  [Technical Debt]    total markers: ${report.debt.total}`);
  for (const [kind, count] of Object.entries(report.debt.byKind)) {
    lines.push(`    • ${kind}: ${count}`);
  }

  lines.push('');
  return lines.join('\n');
}

function formatRadarMarkdown(report) {
  const lines = [
    `# Agentic Radar Report — ${report.score}/100 (${report.grade})`,
    '',
    `- **Target:** \`${report.codebaseDir}\``,
    `- **Source Files:** ${report.totals.sourceFiles} (${report.totals.sourceLoc} LOC)`,
    `- **Test Files:** ${report.totals.testFiles} (${report.totals.testLoc} LOC, ratio \`${report.totals.testRatio}x\`)`,
    `- **God Files (>500 LOC):** ${report.godFileCount}`,
    `- **Security Findings:** ${report.security.total} (Critical: ${report.security.critical}, High: ${report.security.high}, Medium: ${report.security.medium})`,
    `- **Tech Debt Markers:** ${report.debt.total}`,
    '',
  ];

  if (report.hotspots.length > 0) {
    lines.push('## Top Complexity Hotspots', '', '| File | LOC | Complexity | Risk Score |', '| --- | ---: | ---: | ---: |');
    for (const h of report.hotspots) {
      lines.push(`| \`${h.file}\` | ${h.loc} | ${h.complexity} | ${h.riskScore} |`);
    }
    lines.push('');
  }

  if (report.security.findings.length > 0) {
    lines.push('## Security Surface Findings', '', '| Severity | Location | Finding |', '| --- | --- | --- |');
    for (const f of report.security.findings) {
      lines.push(`| **${f.severity.toUpperCase()}** | \`${f.file}:${f.line}\` | ${f.label} |`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

function main() {
  const args = parseArgs(process.argv);
  const agentbaseDir = path.resolve(__dirname, '..');
  const codebaseDir = path.resolve(
    args.codebase || process.env.AGENTIC_CODEBASE_DIR || path.join(agentbaseDir, '..', 'Codebase')
  );

  let report;
  try {
    report = scanCodebase(codebaseDir, { top: args.top });
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\n`);
    process.exit(1);
  }

  if (args.markdown) {
    const outPath = path.resolve(args.markdown);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, formatRadarMarkdown(report), 'utf8');
  }

  if (args.json) {
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  } else {
    process.stdout.write(formatRadarReport(report));
  }

  if (args.failUnder != null && !Number.isNaN(args.failUnder) && report.score < args.failUnder) {
    process.stderr.write(`Radar gate failed: score ${report.score} is below threshold ${args.failUnder}\n`);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  scanCodebase,
  formatRadarReport,
  formatRadarMarkdown,
  gradeFromScore,
  isTestPath,
  estimateBranches,
};
