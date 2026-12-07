import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const generateScript = path.join(root, 'scripts', 'generate-release-manifest.mjs');
const checkScript = path.join(root, 'scripts', 'check-readme-version.mjs');
const fakeSha = 'a'.repeat(40);

function fixtureDir(readmeVersion = '9.9.9') {
  const dir = mkdtempSync(path.join(tmpdir(), 'bas-manifest-'));
  mkdirSync(path.join(dir, 'book'), { recursive: true });
  writeFileSync(
    path.join(dir, 'VERSION.yaml'),
    'version: 9.9.9\ndate: 2026-12-07\ncomponents:\n  whitepaper: "1.0"\n  mcp_config: "1.0"\n  site: 9.9.9\n',
  );
  writeFileSync(
    path.join(dir, 'README.md'),
    `# Test\n\n- BAS version: ${readmeVersion}, see VERSION.yaml (the single version source). White Paper v1.0 (matches book/Baseline_Whitepaper.pdf).\n- 3 Layers - From Meaning Intelligence v0.2.0\n`,
  );
  writeFileSync(path.join(dir, 'index.html'), '<html>demo</html>\n');
  writeFileSync(path.join(dir, 'book', 'Baseline_Whitepaper.pdf'), '%PDF-fake\n');
  writeFileSync(path.join(dir, '.mcp.json'), '{"mcpServers": {}}\n');
  return dir;
}

function runScript(script, dir, extraEnv = {}) {
  return execFileSync('node', [script, '--root', dir], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, GITHUB_SHA: fakeSha, GITHUB_RUN_ID: '123', ...extraEnv },
  });
}

describe('release manifest generation (Issue #4)', () => {
  it('reads the version only from VERSION.yaml and records real commit, build and hashes', () => {
    const dir = fixtureDir();
    try {
      runScript(generateScript, dir, {});
      const manifest = JSON.parse(readFileSync(path.join(dir, 'release-manifest.json'), 'utf8'));
      expect(manifest.release.version).toBe('9.9.9');
      expect(manifest.release.commit).toBe(fakeSha);
      expect(manifest.release.build_id).toBe('github-run-123');
      expect(manifest.release.environment).toBe('production');
      expect(manifest.artifacts.whitepaper).toBe('1.0');
      expect(manifest.artifacts.demo).toBe('9.9.9');
      expect(manifest.artifacts.mcp_config).toBe('1.0');
      expect(manifest.artifacts.readme).toBe(
        createHash('sha256').update(readFileSync(path.join(dir, 'README.md'))).digest('hex'),
      );
      expect(manifest.artifacts_sha256.whitepaper).toBe(
        createHash('sha256').update(readFileSync(path.join(dir, 'book', 'Baseline_Whitepaper.pdf'))).digest('hex'),
      );
      expect(manifest.verification).toEqual({
        unit_tests: 'pending',
        integration_tests: 'pending',
        e2e_tests: 'pending',
        deployment_check: 'pending',
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('records passed test outcomes in the manifest', () => {
    const dir = fixtureDir();
    try {
      execFileSync(
        'node',
        [generateScript, '--root', dir, '--output', 'release-manifest.json', '--unit-tests', 'passed', '--integration-tests', 'success'],
        { cwd: dir, encoding: 'utf8', env: { ...process.env, GITHUB_SHA: fakeSha } },
      );
      const manifest = JSON.parse(readFileSync(path.join(dir, 'release-manifest.json'), 'utf8'));
      expect(manifest.verification.unit_tests).toBe('passed');
      expect(manifest.verification.integration_tests).toBe('passed');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('README version check (Issue #4)', () => {
  it('passes when the BAS version matches and ignores other version lines', () => {
    const dir = fixtureDir('9.9.9');
    try {
      expect(() => runScript(checkScript, dir)).not.toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails when the BAS version disagrees with VERSION.yaml', () => {
    const dir = fixtureDir('9.9.8');
    try {
      expect(() => runScript(checkScript, dir)).toThrow(/FAIL: README\.md states BAS version 9\.9\.8/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
