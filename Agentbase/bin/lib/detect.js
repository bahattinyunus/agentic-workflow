'use strict';

/**
 * detect.js — automatic polyglot Codebase detection (deterministic)
 *
 * Scans a codebase path and produces manifest.detected.*, stack fields,
 * and first-class module candidates across Node.js, Python, PHP, Go, Rust,
 * Java/Kotlin, and Dart/Flutter.
 * Pure read-only analysis: reads files safely with zero side effects.
 *
 * Returns (DetectionResult):
 *   {
 *     runtime, runtimeSource, runtimeVersion, packageManager, typescript,
 *     fileExtensions: string[],
 *     projectType: 'single'|'monorepo',
 *     subprojects: [{ name, path }],
 *     database: string|null,
 *     modules: { backend, frontend, mobile, deploy, ciCd, monitoring, apiDocs, security },
 *     detected: { <field>: { value, confidence, source } }
 *   }
 */

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const EXT_BY_RUNTIME = {
  node: ['.js', '.jsx', '.json', '.css', '.md'],
  python: ['.py', '.toml', '.cfg', '.md'],
  php: ['.php', '.json', '.md'],
  go: ['.go', '.mod', '.md'],
  rust: ['.rs', '.toml', '.md'],
  java: ['.java', '.kt', '.kts', '.xml', '.gradle', '.md'],
  dart: ['.dart', '.yaml', '.md'],
};

function readTextSafe(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

function readJSONSafe(file) {
  const raw = readTextSafe(file);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function readYAMLSafe(file) {
  const raw = readTextSafe(file);
  if (!raw) return null;
  try {
    const parsed = yaml.load(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function exists(p) {
  try { return fs.existsSync(p); } catch { return false; }
}

function isDirectory(p) {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}

function det(value, confidence, source) {
  return { value, confidence, source };
}

function allDeps(pkg) {
  if (!pkg) return {};
  return { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
}

function firstMatch(deps, candidates) {
  for (const c of candidates) {
    if (deps[c] != null) return c;
  }
  return null;
}

function createEmptyModules() {
  return {
    backend: [],
    frontend: [],
    mobile: [],
    deploy: [],
    ciCd: [],
    monitoring: [],
    apiDocs: [],
    security: false,
  };
}

function addUnique(arr, item) {
  if (item && !arr.includes(item)) arr.push(item);
}

function workspacePatterns(pkg, root) {
  const patterns = [];
  if (pkg) {
    if (Array.isArray(pkg.workspaces)) patterns.push(...pkg.workspaces);
    else if (pkg.workspaces && Array.isArray(pkg.workspaces.packages)) patterns.push(...pkg.workspaces.packages);
  }
  const pnpmWs = readYAMLSafe(path.join(root, 'pnpm-workspace.yaml'));
  if (pnpmWs && Array.isArray(pnpmWs.packages)) {
    patterns.push(...pnpmWs.packages);
  }
  const cargoToml = readTextSafe(path.join(root, 'Cargo.toml'));
  if (cargoToml && /\[workspace\]/.test(cargoToml)) {
    const membersMatch = cargoToml.match(/members\s*=\s*\[([\s\S]*?)\]/);
    if (membersMatch) {
      const items = [...membersMatch[1].matchAll(/["']([^"']+)["']/g)].map(m => m[1]);
      patterns.push(...items);
    }
  }
  return patterns;
}

function normalizeRelPath(relPath) {
  if (typeof relPath !== 'string') return null;
  const rel = relPath.trim().replace(/\\/g, '/').replace(/\/+$/, '');
  if (!rel || rel.startsWith('!') || path.isAbsolute(rel)) return null;
  const normalized = path.posix.normalize(rel);
  if (normalized === '.' || normalized.startsWith('..')) return null;
  return normalized;
}

function listChildDirectories(root, relDir) {
  const dirPath = path.join(root, relDir);
  if (!exists(dirPath)) return [];
  try {
    return fs.readdirSync(dirPath, { withFileTypes: true })
      .filter((e) => e.isDirectory() && e.name !== 'node_modules' && !e.name.startsWith('.'))
      .map((e) => ({ name: e.name, path: `${relDir}/${e.name}` }));
  } catch {
    return [];
  }
}

function detectRuntime(root) {
  if (exists(path.join(root, 'package.json'))) return { runtime: 'node', source: 'package.json' };
  if (exists(path.join(root, 'pyproject.toml')) || exists(path.join(root, 'requirements.txt'))) {
    return { runtime: 'python', source: exists(path.join(root, 'pyproject.toml')) ? 'pyproject.toml' : 'requirements.txt' };
  }
  if (exists(path.join(root, 'composer.json'))) return { runtime: 'php', source: 'composer.json' };
  if (exists(path.join(root, 'go.mod'))) return { runtime: 'go', source: 'go.mod' };
  if (exists(path.join(root, 'Cargo.toml'))) return { runtime: 'rust', source: 'Cargo.toml' };
  if (exists(path.join(root, 'pom.xml')) || exists(path.join(root, 'build.gradle')) || exists(path.join(root, 'build.gradle.kts'))) {
    const src = exists(path.join(root, 'pom.xml'))
      ? 'pom.xml'
      : (exists(path.join(root, 'build.gradle.kts')) ? 'build.gradle.kts' : 'build.gradle');
    return { runtime: 'java', source: src };
  }
  if (exists(path.join(root, 'pubspec.yaml'))) return { runtime: 'dart', source: 'pubspec.yaml' };
  return { runtime: null, source: null };
}

function detectPackageManager(root) {
  if (exists(path.join(root, 'pnpm-lock.yaml'))) return 'pnpm';
  if (exists(path.join(root, 'yarn.lock'))) return 'yarn';
  if (exists(path.join(root, 'bun.lockb')) || exists(path.join(root, 'bun.lock'))) return 'bun';
  if (exists(path.join(root, 'package-lock.json'))) return 'npm';
  if (exists(path.join(root, 'composer.lock'))) return 'composer';
  if (exists(path.join(root, 'uv.lock'))) return 'uv';
  if (exists(path.join(root, 'poetry.lock'))) return 'poetry';
  if (exists(path.join(root, 'Pipfile.lock'))) return 'pipenv';
  if (exists(path.join(root, 'Cargo.lock'))) return 'cargo';
  if (exists(path.join(root, 'pubspec.lock'))) return 'pub';
  if (exists(path.join(root, 'gradle.lockfile')) || exists(path.join(root, 'gradlew'))) return 'gradle';
  if (exists(path.join(root, 'mvnw'))) return 'maven';
  return null;
}

function detectMonorepo(root, pkg) {
  const subprojects = [];
  const seen = new Set();
  const addSubproject = (relPath) => {
    const normalized = normalizeRelPath(relPath);
    if (!normalized || seen.has(normalized) || !isDirectory(path.join(root, normalized))) return;
    seen.add(normalized);
    subprojects.push({ name: path.posix.basename(normalized), path: normalized });
  };

  const wsPatterns = workspacePatterns(pkg, root);
  const hasWorkspaces = wsPatterns.length > 0;
  const hasPnpmWs = exists(path.join(root, 'pnpm-workspace.yaml'));

  for (const pattern of wsPatterns) {
    const normalized = normalizeRelPath(pattern);
    if (!normalized) continue;
    const starIndex = normalized.indexOf('*');
    if (starIndex === -1) {
      addSubproject(normalized);
      continue;
    }

    const base = normalized.slice(0, starIndex).replace(/\/+$/, '');
    if (!base || normalized.slice(starIndex).replace(/\*/g, '').replace(/\//g, '') !== '') continue;
    for (const entry of listChildDirectories(root, base)) addSubproject(entry.path);
  }

  const workspaceDirs = ['apps', 'packages', 'services'];
  for (const dir of workspaceDirs) {
    for (const entry of listChildDirectories(root, dir)) addSubproject(entry.path);
  }

  const isMonorepo = (hasWorkspaces || hasPnpmWs || subprojects.length > 1);
  return { isMonorepo, subprojects };
}

function detectDeployAndInfra(root, modules) {
  if (exists(path.join(root, '.github', 'workflows'))) addUnique(modules.ciCd, 'github-actions');
  if (exists(path.join(root, '.gitlab-ci.yml'))) addUnique(modules.ciCd, 'gitlab-ci');

  if (exists(path.join(root, 'coolify.json')) || exists(path.join(root, '.coolify'))) {
    addUnique(modules.deploy, 'coolify');
  }
  if (exists(path.join(root, 'vercel.json'))) {
    addUnique(modules.deploy, 'vercel');
  }
  if (
    exists(path.join(root, 'Dockerfile'))
    || exists(path.join(root, 'docker-compose.yml'))
    || exists(path.join(root, 'docker-compose.yaml'))
    || exists(path.join(root, 'compose.yml'))
    || exists(path.join(root, 'compose.yaml'))
  ) {
    addUnique(modules.deploy, 'docker');
  }

  const openApiFiles = ['openapi.yaml', 'openapi.yml', 'openapi.json', 'swagger.yaml', 'swagger.yml', 'swagger.json'];
  if (openApiFiles.some(f => exists(path.join(root, f)) || exists(path.join(root, 'docs', f)))) {
    addUnique(modules.apiDocs, 'openapi');
  }
  if (exists(path.join(root, 'schema.graphql')) || exists(path.join(root, 'schema.gql'))) {
    addUnique(modules.apiDocs, 'graphql');
  }

  if (modules.ciCd.includes('github-actions')) return det('github-actions', 'high', '.github/workflows/');
  if (modules.ciCd.includes('gitlab-ci')) return det('gitlab-ci', 'high', '.gitlab-ci.yml');
  if (modules.deploy.includes('coolify')) return det('coolify', 'high', 'coolify config');
  if (modules.deploy.includes('vercel')) return det('vercel', 'high', 'vercel.json');
  if (modules.deploy.includes('docker')) return det('docker', 'medium', 'Dockerfile/docker-compose');
  return det('none', 'low', 'No CI/deploy file found');
}

function detectNodeEcosystem(root, pkg, detected, modules) {
  const deps = allDeps(pkg);
  const src = 'package.json:dependencies';

  const tf = firstMatch(deps, ['vitest', 'jest', 'mocha', 'ava', 'jasmine']);
  detected.test_framework = det(tf, tf ? 'high' : 'low', tf ? src : 'no test package');

  const fmt = firstMatch(deps, ['prettier', '@biomejs/biome']);
  detected.formatter = det(fmt === '@biomejs/biome' ? 'biome' : fmt, fmt ? 'high' : 'low', fmt ? src : 'no formatter package');

  const lint = firstMatch(deps, ['eslint', '@biomejs/biome']);
  detected.linter = det(lint === '@biomejs/biome' ? 'biome' : lint, lint ? 'high' : 'low', lint ? src : 'no linter package');

  const orm = firstMatch(deps, ['prisma', '@prisma/client', 'typeorm', 'sequelize', 'drizzle-orm', 'mongoose']);
  const ormVal = orm ? ({ '@prisma/client': 'prisma', 'drizzle-orm': 'drizzle' }[orm] || orm) : null;
  detected.orm = det(ormVal, orm ? 'high' : 'low', orm ? src : 'no orm package');

  const auth = firstMatch(deps, ['jsonwebtoken', 'passport', 'express-session', 'next-auth', '@auth/core', 'better-auth']);
  const authVal = auth
    ? ({ jsonwebtoken: 'jwt', passport: 'oauth2', 'express-session': 'session', 'next-auth': 'oauth2', '@auth/core': 'oauth2', 'better-auth': 'session' }[auth])
    : 'none';
  detected.auth_method = det(authVal, auth ? 'medium' : 'low', auth ? `${src} (${auth})` : 'no auth package');

  const ds = firstMatch(deps, ['@mui/material', 'antd', 'tailwindcss', '@radix-ui/react-dialog', 'react-native-paper']);
  const dsVal = ds ? ({ '@mui/material': 'mui', antd: 'antd', tailwindcss: 'tailwind', '@radix-ui/react-dialog': 'shadcn', 'react-native-paper': 'rn-paper' }[ds]) : 'none';
  detected.design_system = det(dsVal, ds ? 'medium' : 'low', ds ? `${src} (${ds})` : 'no design system package');

  // Backend modules
  if (deps['@nestjs/core']) addUnique(modules.backend, 'nodejs/nestjs');
  else if (deps['fastify']) addUnique(modules.backend, 'nodejs/fastify');
  else if (deps['express']) addUnique(modules.backend, 'nodejs/express');

  // Mobile & Frontend modules
  if (deps['expo']) {
    addUnique(modules.mobile, 'expo');
  } else if (deps['react-native']) {
    addUnique(modules.mobile, 'react-native');
  }

  if (deps['next']) {
    addUnique(modules.frontend, 'nextjs');
  } else if (deps['nuxt'] || deps['vue']) {
    addUnique(modules.frontend, 'vue');
  } else if (deps['@sveltejs/kit'] || deps['svelte']) {
    addUnique(modules.frontend, 'svelte');
  } else if ((deps['react'] || deps['react-dom']) && !deps['expo'] && !deps['react-native']) {
    addUnique(modules.frontend, 'react');
  } else if (exists(path.join(root, 'index.html'))) {
    addUnique(modules.frontend, 'html');
  }

  // Monitoring & API docs
  if (firstMatch(deps, ['@sentry/node', '@sentry/nextjs', '@sentry/react', '@sentry/browser'])) {
    addUnique(modules.monitoring, 'sentry');
  }
  if (firstMatch(deps, ['dd-trace', '@datadog/browser-rum'])) {
    addUnique(modules.monitoring, 'datadog');
  }
  if (firstMatch(deps, ['swagger-ui-express', '@nestjs/swagger', 'openapi-typescript', '@fastify/swagger'])) {
    addUnique(modules.apiDocs, 'openapi');
  }
  if (firstMatch(deps, ['graphql', '@apollo/server', '@nestjs/graphql', 'graphql-yoga'])) {
    addUnique(modules.apiDocs, 'graphql');
  }
  if (auth || firstMatch(deps, ['helmet', '@fastify/helmet', 'express-rate-limit'])) {
    modules.security = true;
  }

  let database = null;
  if (deps['pg'] || deps['postgres']) database = 'postgres';
  else if (deps['mysql'] || deps['mysql2']) database = 'mysql';
  else if (deps['mongodb'] || deps['mongoose']) database = 'mongodb';
  else if (deps['better-sqlite3'] || deps['sqlite3']) database = 'sqlite';

  const typescript = deps['typescript'] != null || exists(path.join(root, 'tsconfig.json'));
  const runtimeVersion = pkg && pkg.engines && pkg.engines.node ? pkg.engines.node : null;
  return { database, typescript, runtimeVersion };
}

function detectPythonEcosystem(root, detected, modules) {
  const pyproject = readTextSafe(path.join(root, 'pyproject.toml')) || '';
  const reqs = readTextSafe(path.join(root, 'requirements.txt')) || '';
  const combined = `${pyproject}\n${reqs}`.toLowerCase();
  const src = pyproject ? 'pyproject.toml' : 'requirements.txt';
  const hasPkg = (re) => re.test(combined);

  // Test framework
  if (hasPkg(/\bpytest\b/) || exists(path.join(root, 'pytest.ini')) || exists(path.join(root, 'conftest.py'))) {
    detected.test_framework = det('pytest', 'high', src);
  } else {
    detected.test_framework = det(null, 'low', 'no python test framework detected');
  }

  // Formatter & Linter
  const hasRuff = hasPkg(/\bruff\b/) || exists(path.join(root, 'ruff.toml')) || exists(path.join(root, '.ruff.toml'));
  if (hasPkg(/\bblack\b/)) {
    detected.formatter = det('black', 'high', src);
  } else if (hasRuff) {
    detected.formatter = det('ruff', 'medium', src);
  } else {
    detected.formatter = det(null, 'low', 'no python formatter detected');
  }

  if (hasRuff) {
    detected.linter = det('ruff', 'high', src);
  } else if (hasPkg(/\bflake8\b/)) {
    detected.linter = det('flake8', 'high', src);
  } else if (hasPkg(/\bpylint\b/)) {
    detected.linter = det('pylint', 'high', src);
  } else {
    detected.linter = det(null, 'low', 'no python linter detected');
  }

  // Frameworks & ORM
  const hasDjango = hasPkg(/\bdjango\b/) || exists(path.join(root, 'manage.py'));
  const hasFastApi = hasPkg(/\bfastapi\b/);
  if (hasDjango) addUnique(modules.backend, 'python/django');
  else if (hasFastApi) addUnique(modules.backend, 'python/fastapi');

  if (hasDjango) {
    detected.orm = det('django-orm', 'high', src);
  } else if (hasPkg(/\bsqlalchemy\b|\bsqlmodel\b/)) {
    detected.orm = det('sqlalchemy', 'high', src);
  } else if (hasPkg(/\btortoise-orm\b/)) {
    detected.orm = det('tortoise-orm', 'high', src);
  } else {
    detected.orm = det(null, 'low', 'no python orm detected');
  }

  if (hasPkg(/\bpython-jose\b|\bpyjwt\b|\bdjangorestframework-simplejwt\b/)) {
    detected.auth_method = det('jwt', 'medium', src);
    modules.security = true;
  } else if (hasPkg(/\bauthlib\b|\bdjango-allauth\b/)) {
    detected.auth_method = det('oauth2', 'medium', src);
    modules.security = true;
  } else {
    detected.auth_method = det('none', 'low', 'no python auth package');
  }

  detected.design_system = det('none', 'low', 'python backend runtime');

  if (hasFastApi || hasPkg(/\bdrf-spectacular\b|\bapispec\b/)) addUnique(modules.apiDocs, 'openapi');
  if (hasPkg(/\bstrawberry-graphql\b|\bgraphene\b|\bariadne\b/)) addUnique(modules.apiDocs, 'graphql');
  if (hasPkg(/\bsentry-sdk\b/)) addUnique(modules.monitoring, 'sentry');
  if (hasPkg(/\bddtrace\b/)) addUnique(modules.monitoring, 'datadog');

  let database = null;
  if (hasPkg(/\bpsycopg\b|\bpsycopg2\b|\basyncpg\b/)) database = 'postgres';
  else if (hasPkg(/\bpymysql\b|\bmysqlclient\b/)) database = 'mysql';
  else if (hasPkg(/\bpymongo\b|\bmotor\b/)) database = 'mongodb';
  else if (hasPkg(/\baiosqlite\b/)) database = 'sqlite';

  const pyVerMatch = pyproject.match(/requires-python\s*=\s*["']([^"']+)["']/);
  return { database, runtimeVersion: pyVerMatch ? pyVerMatch[1] : null };
}

function detectPhpEcosystem(root, detected, modules) {
  const composer = readJSONSafe(path.join(root, 'composer.json')) || {};
  const deps = { ...(composer.require || {}), ...(composer['require-dev'] || {}) };
  const src = 'composer.json';

  if (deps['pestphp/pest']) detected.test_framework = det('pest', 'high', src);
  else if (deps['phpunit/phpunit']) detected.test_framework = det('phpunit', 'high', src);
  else detected.test_framework = det(null, 'low', 'no php test package');

  if (deps['laravel/pint']) detected.formatter = det('pint', 'high', src);
  else if (deps['friendsofphp/php-cs-fixer']) detected.formatter = det('php-cs-fixer', 'high', src);
  else detected.formatter = det(null, 'low', 'no php formatter package');

  if (deps['phpstan/phpstan'] || deps['larastan/larastan']) detected.linter = det('phpstan', 'high', src);
  else if (deps['squizlabs/php_codesniffer']) detected.linter = det('phpcs', 'high', src);
  else detected.linter = det(null, 'low', 'no php linter package');

  if (deps['laravel/framework'] || exists(path.join(root, 'artisan'))) {
    addUnique(modules.backend, 'php/laravel');
    detected.orm = det('eloquent', 'high', src);
  } else if (deps['codeigniter4/framework'] || exists(path.join(root, 'spark'))) {
    addUnique(modules.backend, 'php/codeigniter4');
    detected.orm = det(null, 'low', 'codeigniter query builder');
  } else if (deps['illuminate/database']) {
    detected.orm = det('eloquent', 'high', src);
  } else if (deps['doctrine/orm']) {
    detected.orm = det('doctrine', 'high', src);
  } else {
    detected.orm = det(null, 'low', 'no php orm package');
  }

  if (deps['laravel/sanctum'] || deps['tymon/jwt-auth'] || deps['firebase/php-jwt']) {
    detected.auth_method = det('jwt', 'medium', src);
    modules.security = true;
  } else if (deps['laravel/passport']) {
    detected.auth_method = det('oauth2', 'medium', src);
    modules.security = true;
  } else {
    detected.auth_method = det('none', 'low', 'no php auth package');
  }

  detected.design_system = det('none', 'low', 'php backend runtime');

  if (deps['sentry/sentry-laravel'] || deps['sentry/sdk']) addUnique(modules.monitoring, 'sentry');
  if (deps['darkaonline/l5-swagger'] || deps['zircote/swagger-php']) addUnique(modules.apiDocs, 'openapi');
  if (deps['nuwave/lighthouse'] || deps['webonyx/graphql-php']) addUnique(modules.apiDocs, 'graphql');

  const runtimeVersion = composer.require && composer.require.php ? String(composer.require.php) : null;
  return { database: null, runtimeVersion };
}

function detectGoEcosystem(root, detected, modules) {
  const goMod = readTextSafe(path.join(root, 'go.mod')) || '';
  const src = 'go.mod';

  detected.test_framework = det('go-test', 'high', src);
  detected.formatter = det('gofmt', 'high', src);
  detected.linter = exists(path.join(root, '.golangci.yml')) || exists(path.join(root, '.golangci.yaml'))
    ? det('golangci-lint', 'high', '.golangci.yml')
    : det('go-vet', 'medium', src);
  detected.orm = /gorm\.io\/gorm/.test(goMod) ? det('gorm', 'high', src) : det(null, 'low', 'no go orm');
  detected.auth_method = /golang-jwt\/jwt/.test(goMod) ? det('jwt', 'medium', src) : det('none', 'low', 'no go auth');
  detected.design_system = det('none', 'low', 'go runtime');

  if (/getsentry\/sentry-go/.test(goMod)) addUnique(modules.monitoring, 'sentry');
  if (/swaggo\/swag/.test(goMod)) addUnique(modules.apiDocs, 'openapi');
  if (/99designs\/gqlgen/.test(goMod)) addUnique(modules.apiDocs, 'graphql');

  let database = null;
  if (/jackc\/pgx|lib\/pq/.test(goMod)) database = 'postgres';
  else if (/go-sql-driver\/mysql/.test(goMod)) database = 'mysql';
  else if (/mongo-driver/.test(goMod)) database = 'mongodb';
  else if (/mattn\/go-sqlite3/.test(goMod)) database = 'sqlite';

  const verMatch = goMod.match(/^go\s+([\d.]+)/m);
  return { database, runtimeVersion: verMatch ? verMatch[1] : null };
}

function detectRustEcosystem(root, detected, modules) {
  const cargo = readTextSafe(path.join(root, 'Cargo.toml')) || '';
  const src = 'Cargo.toml';

  detected.test_framework = det('cargo-test', 'high', src);
  detected.formatter = det('rustfmt', 'high', src);
  detected.linter = det('clippy', 'high', src);
  if (/\bdiesel\b/.test(cargo)) detected.orm = det('diesel', 'high', src);
  else if (/\bsea-orm\b/.test(cargo)) detected.orm = det('sea-orm', 'high', src);
  else detected.orm = det(null, 'low', 'no rust orm');
  detected.auth_method = /\bjsonwebtoken\b/.test(cargo) ? det('jwt', 'medium', src) : det('none', 'low', 'no rust auth');
  detected.design_system = det('none', 'low', 'rust runtime');

  if (/\bsentry\b/.test(cargo)) addUnique(modules.monitoring, 'sentry');
  if (/\butoipa\b/.test(cargo)) addUnique(modules.apiDocs, 'openapi');
  if (/\basync-graphql\b|\bjuniper\b/.test(cargo)) addUnique(modules.apiDocs, 'graphql');

  let database = null;
  if (/postgres|sqlx/.test(cargo)) database = 'postgres';

  const verMatch = cargo.match(/rust-version\s*=\s*["']([^"']+)["']/);
  return { database, runtimeVersion: verMatch ? verMatch[1] : null };
}

function detectJavaEcosystem(root, detected) {
  const pom = readTextSafe(path.join(root, 'pom.xml')) || '';
  const gradle = (readTextSafe(path.join(root, 'build.gradle')) || '') + '\n' + (readTextSafe(path.join(root, 'build.gradle.kts')) || '');
  const combined = `${pom}\n${gradle}`;
  const src = pom ? 'pom.xml' : 'build.gradle';

  detected.test_framework = /junit/i.test(combined) ? det('junit', 'high', src) : det(null, 'low', 'no java test detected');
  detected.formatter = /spotless/i.test(combined) ? det('spotless', 'high', src) : det(null, 'low', 'no java formatter detected');
  detected.linter = /checkstyle|detekt/i.test(combined) ? det('checkstyle', 'medium', src) : det(null, 'low', 'no java linter detected');
  detected.orm = /hibernate|spring-boot-starter-data-jpa/i.test(combined) ? det('hibernate', 'high', src) : det(null, 'low', 'no java orm');
  detected.auth_method = /spring-boot-starter-security/i.test(combined) ? det('session', 'medium', src) : det('none', 'low', 'no java auth');
  detected.design_system = det('none', 'low', 'java/kotlin runtime');

  let database = null;
  if (/postgresql/i.test(combined)) database = 'postgres';
  else if (/mysql/i.test(combined)) database = 'mysql';

  return { database, runtimeVersion: null };
}

function detectDartEcosystem(root, detected, modules) {
  const pubspec = readYAMLSafe(path.join(root, 'pubspec.yaml')) || {};
  const deps = { ...(pubspec.dependencies || {}), ...(pubspec.dev_dependencies || {}) };
  const isFlutter = deps.flutter != null || pubspec.flutter != null;

  if (isFlutter) addUnique(modules.mobile, 'flutter');
  detected.test_framework = isFlutter || deps.flutter_test != null
    ? det('flutter-test', 'high', 'pubspec.yaml')
    : (deps.test != null ? det('dart-test', 'high', 'pubspec.yaml') : det(null, 'low', 'no dart test package'));
  detected.formatter = det('dart-format', 'high', 'pubspec.yaml');
  detected.linter = deps.flutter_lints || deps.lints ? det('dart-analyze', 'high', 'pubspec.yaml') : det(null, 'low', 'no lints package');
  detected.orm = deps.drift ? det('drift', 'medium', 'pubspec.yaml') : det(null, 'low', 'no dart orm');
  detected.auth_method = det('none', 'low', 'mobile/dart runtime');
  detected.design_system = isFlutter ? det('material', 'medium', 'pubspec.yaml') : det('none', 'low', 'dart runtime');

  const sdkVer = pubspec.environment && pubspec.environment.sdk ? String(pubspec.environment.sdk) : null;
  return { database: null, runtimeVersion: sdkVer };
}

/**
 * Main detection function.
 * @param {string} codebasePath - Root directory of the target codebase to scan.
 * @returns {object} DetectionResult
 */
function detect(codebasePath) {
  const root = path.resolve(codebasePath);
  const detected = {};
  const modules = createEmptyModules();

  const { runtime, source: runtimeSource } = detectRuntime(root);
  const packageManager = detectPackageManager(root);
  const pkg = runtime === 'node' ? readJSONSafe(path.join(root, 'package.json')) : null;

  let typescript = false;
  let database = null;
  let runtimeVersion = null;

  if (runtime === 'node') {
    const eco = detectNodeEcosystem(root, pkg, detected, modules);
    typescript = eco.typescript;
    database = eco.database;
    runtimeVersion = eco.runtimeVersion;
  } else if (runtime === 'python') {
    const eco = detectPythonEcosystem(root, detected, modules);
    database = eco.database;
    runtimeVersion = eco.runtimeVersion;
  } else if (runtime === 'php') {
    const eco = detectPhpEcosystem(root, detected, modules);
    database = eco.database;
    runtimeVersion = eco.runtimeVersion;
  } else if (runtime === 'go') {
    const eco = detectGoEcosystem(root, detected, modules);
    database = eco.database;
    runtimeVersion = eco.runtimeVersion;
  } else if (runtime === 'rust') {
    const eco = detectRustEcosystem(root, detected, modules);
    database = eco.database;
    runtimeVersion = eco.runtimeVersion;
  } else if (runtime === 'java') {
    const eco = detectJavaEcosystem(root, detected);
    database = eco.database;
    runtimeVersion = eco.runtimeVersion;
  } else if (runtime === 'dart') {
    const eco = detectDartEcosystem(root, detected, modules);
    database = eco.database;
    runtimeVersion = eco.runtimeVersion;
  } else {
    for (const f of ['test_framework', 'formatter', 'linter', 'orm', 'auth_method', 'design_system']) {
      detected[f] = det(null, 'low', `${runtime || 'unknown'} runtime — outside automatic detection`);
    }
    if (exists(path.join(root, 'index.html'))) {
      addUnique(modules.frontend, 'html');
    }
  }

  detected.migration = det(
    detected.orm && detected.orm.value ? 'orm' : 'none',
    detected.orm && detected.orm.value ? 'medium' : 'low',
    'derived from detected.orm'
  );
  detected.deploy_platform = detectDeployAndInfra(root, modules);
  detected.commit_convention = det('unknown', 'low', 'git log heuristic is outside init (--yes default: free)');

  const { isMonorepo, subprojects } = detectMonorepo(root, pkg);
  const projectType = isMonorepo ? 'monorepo' : 'single';

  const baseExt = EXT_BY_RUNTIME[runtime] || ['.md'];
  const fileExtensions = typescript ? ['.ts', '.tsx', ...baseExt] : baseExt;
  const namingConvention = (runtime === 'python' || runtime === 'rust') ? 'snake_case' : 'camelCase';

  return {
    runtime,
    runtimeSource,
    runtimeVersion,
    packageManager,
    typescript,
    namingConvention,
    fileExtensions: [...new Set(fileExtensions)],
    projectType,
    subprojects,
    database,
    modules,
    detected,
  };
}

module.exports = { detect, EXT_BY_RUNTIME };
