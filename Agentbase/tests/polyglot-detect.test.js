'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { detect } = require('../bin/lib/detect');
const { assemble } = require('../bin/lib/assemble');
const { collectDefaults } = require('../bin/lib/interview');
const { QUESTIONS } = require('../templates/interview/questions');
const { validateManifest } = require('../templates/manifest.schema');

function tmpProject(t, files = {}, dirs = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'polyglot-test-'));
  for (const d of dirs) fs.mkdirSync(path.join(root, d), { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    const fp = path.join(root, rel);
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    fs.writeFileSync(fp, typeof content === 'string' ? content : JSON.stringify(content));
  }
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

describe('polyglot codebase detection & module derivation', () => {
  it('detects Python FastAPI + SQLAlchemy + pytest + ruff + uv and activates modules', t => {
    const root = tmpProject(t, {
      'pyproject.toml': [
        '[project]',
        'name = "py-service"',
        'requires-python = ">=3.12"',
        'dependencies = ["fastapi", "sqlalchemy", "asyncpg", "pyjwt", "sentry-sdk"]',
        '[tool.ruff]',
        'line-length = 100',
      ].join('\n'),
      'pytest.ini': '[pytest]\n',
      'uv.lock': 'version = 1\n',
      'Dockerfile': 'FROM python:3.12-slim\n',
    });

    const d = detect(root);
    assert.equal(d.runtime, 'python');
    assert.equal(d.runtimeVersion, '>=3.12');
    assert.equal(d.packageManager, 'uv');
    assert.equal(d.database, 'postgres');
    assert.equal(d.detected.test_framework.value, 'pytest');
    assert.equal(d.detected.linter.value, 'ruff');
    assert.equal(d.detected.orm.value, 'sqlalchemy');
    assert.equal(d.detected.auth_method.value, 'jwt');
    assert.ok(d.modules.backend.includes('python/fastapi'));
    assert.ok(d.modules.apiDocs.includes('openapi'));
    assert.ok(d.modules.monitoring.includes('sentry'));
    assert.ok(d.modules.deploy.includes('docker'));

    const manifest = assemble(d, collectDefaults(QUESTIONS, d, {}), { projectName: 'py-service' });
    assert.equal(validateManifest(manifest).valid, true);
    assert.equal(manifest.modules.active.backend, 'python/fastapi');
    assert.equal(manifest.modules.active.monitoring, 'sentry');
    assert.equal(manifest.modules.active['api-docs'], 'openapi');
    assert.equal(manifest.modules.active.deploy, 'docker');
    assert.equal(manifest.conventions.naming, 'snake_case');
  });

  it('detects PHP Laravel + Eloquent + Pest + Pint + Sanctum', t => {
    const root = tmpProject(t, {
      'composer.json': {
        require: {
          php: '^8.3',
          'laravel/framework': '^11.0',
          'laravel/sanctum': '^4.0',
        },
        'require-dev': {
          'pestphp/pest': '^3.0',
          'laravel/pint': '^1.18',
          'phpstan/phpstan': '^1.12',
        },
      },
      'composer.lock': '{}',
      'artisan': '#!/usr/bin/env php',
    });

    const d = detect(root);
    assert.equal(d.runtime, 'php');
    assert.equal(d.packageManager, 'composer');
    assert.equal(d.detected.orm.value, 'eloquent');
    assert.equal(d.detected.test_framework.value, 'pest');
    assert.equal(d.detected.formatter.value, 'pint');
    assert.equal(d.detected.linter.value, 'phpstan');
    assert.ok(d.modules.backend.includes('php/laravel'));

    const manifest = assemble(d, collectDefaults(QUESTIONS, d, {}), { projectName: 'laravel-app' });
    assert.equal(validateManifest(manifest).valid, true);
    assert.equal(manifest.modules.active.backend, 'php/laravel');
    assert.equal(manifest.modules.active.orm, 'eloquent');
    assert.ok(manifest.modules.standalone.includes('security'));
  });

  it('detects Go, Rust workspace, Kotlin Gradle, and Flutter projects cleanly', t => {
    const goRoot = tmpProject(t, {
      'go.mod': 'module example.com/app\n\ngo 1.23\n\nrequire (\n\tgorm.io/gorm v1.25.0\n\tgithub.com/jackc/pgx/v5 v5.6.0\n)\n',
      '.golangci.yml': 'linters: {}\n',
    });
    const goDet = detect(goRoot);
    assert.equal(goDet.runtime, 'go');
    assert.equal(goDet.runtimeVersion, '1.23');
    assert.equal(goDet.database, 'postgres');
    assert.equal(goDet.detected.linter.value, 'golangci-lint');

    const rustRoot = tmpProject(
      t,
      {
        'Cargo.toml': '[workspace]\nmembers = ["crates/*"]\n[workspace.package]\nrust-version = "1.82"\n[dependencies]\ndiesel = "2.2"\n',
        'Cargo.lock': '',
      },
      ['crates/core', 'crates/api']
    );
    const rustDet = detect(rustRoot);
    assert.equal(rustDet.runtime, 'rust');
    assert.equal(rustDet.projectType, 'monorepo');
    assert.equal(rustDet.subprojects.length, 2);
    assert.equal(rustDet.detected.orm.value, 'diesel');

    const ktRoot = tmpProject(t, {
      'build.gradle.kts': 'dependencies { implementation("org.springframework.boot:spring-boot-starter-data-jpa"); testImplementation("junit:junit") }',
      'gradlew': '#!/bin/sh',
    });
    const ktDet = detect(ktRoot);
    assert.equal(ktDet.runtime, 'java');
    assert.equal(ktDet.packageManager, 'gradle');
    assert.equal(ktDet.detected.orm.value, 'hibernate');
    assert.ok(ktDet.fileExtensions.includes('.kt'));

    const flutterRoot = tmpProject(t, {
      'pubspec.yaml': 'name: demo_mobile\nenvironment:\n  sdk: ">=3.4.0 <4.0.0"\ndependencies:\n  flutter:\n    sdk: flutter\ndev_dependencies:\n  flutter_test:\n    sdk: flutter\n  flutter_lints: ^4.0.0\n',
      'pubspec.lock': '',
    });
    const flDet = detect(flutterRoot);
    assert.equal(flDet.runtime, 'dart');
    assert.ok(flDet.modules.mobile.includes('flutter'));
    const flManifest = assemble(flDet, collectDefaults(QUESTIONS, flDet, {}), { projectName: 'demo-mobile' });
    assert.equal(validateManifest(flManifest).valid, true);
    assert.equal(flManifest.modules.active.mobile, 'flutter');
  });

  it('parses pnpm-workspace.yaml globs and activates Node full-stack modules', t => {
    const root = tmpProject(
      t,
      {
        'package.json': {
          dependencies: { next: '15.0.0', react: '19.0.0', '@nestjs/core': '10.0.0', graphql: '16.0.0' },
          devDependencies: { typescript: '5.6.0', vitest: '2.0.0' },
        },
        'pnpm-workspace.yaml': 'packages:\n  - "frontends/*"\n  - "backends/*"\n',
        'pnpm-lock.yaml': 'lockfileVersion: 9.0\n',
        'vercel.json': '{}',
        '.github/workflows/ci.yml': 'name: CI\n',
      },
      ['frontends/web', 'backends/gateway']
    );

    const d = detect(root);
    assert.equal(d.packageManager, 'pnpm');
    assert.equal(d.projectType, 'monorepo');
    assert.deepEqual(d.subprojects.map(s => s.path).sort(), ['backends/gateway', 'frontends/web']);

    const manifest = assemble(d, collectDefaults(QUESTIONS, d, {}), {
      projectName: 'full-mono',
      targets: ['claude', 'cursor', 'copilot'],
    });
    assert.equal(validateManifest(manifest).valid, true);
    assert.equal(manifest.modules.active.backend, 'nodejs/nestjs');
    assert.equal(manifest.modules.active.frontend, 'nextjs');
    assert.equal(manifest.modules.active.deploy, 'vercel');
    assert.equal(manifest.modules.active['ci-cd'], 'github-actions');
    assert.equal(manifest.modules.active['api-docs'], 'graphql');
  });
});
