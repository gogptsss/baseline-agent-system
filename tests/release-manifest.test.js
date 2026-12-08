import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateManifest, mapStatus } from '../scripts/generate-release-manifest.mjs';
import { checkReadmeVersion } from '../scripts/check-readme-version.mjs';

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

function sha256Text(text) {
  const canonical = Buffer.from(text.replace(/\r\n/g, '\n').replace(/\r/g, '\n'), 'utf8');
  return createHash('sha256').update(canonical).digest('hex');
}

function runGenerator(dir, extraArgs = []) {
  const env = { ...process.env, GITHUB_RUN_ID: '' };
  delete env.GITHUB_RUN_ID;
  return execFileSync(
    'node',
    [
      generateScript,
      '--root',
      dir,
      '--ref',
      'local',
      '--commit',
      fakeSha,
      '--unit-tests',
      'pending',
      '--integration-tests',
      'pending',
      '--e2e-tests',
      'pending',
      '--deployment-check',
      'pending',
      ...extraArgs,
    ],
    { cwd: dir, encoding: 'utf8', env },
  );
}

function baseArgs(dir) {
  return {
    root: dir,
    ref: 'local',
    commit: fakeSha,
    unitTests: 'passed',
    integrationTests: 'passed',
    e2eTests: 'pending',
    deploymentCheck: 'pending',
  };
}

describe('release manifest generation (Issue #4)', () => {
  it('reads the version only from VERSION.yaml and records explicit ref, commit, build and hashes', () => {
    const dir = fixtureDir();
    try {
      runGenerator(dir, ['--ref', 'refs/heads/main']);
      const manifest = JSON.parse(readFileSync(path.join(dir, 'release-manifest.json'), 'utf8'));
      expect(manifest.release.version).toBe('9.9.9');
      expect(manifest.ref).toBe('refs/heads/main');
      expect(manifest.release.commit).toBe(fakeSha);
      expect(manifest.release.build_id).toBe('local-aaaaaaa');
      expect(manifest.release.environment).toBe('production');
      expect(manifest).not.toHaveProperty('generated_at');
      expect(manifest.artifacts).toEqual({
        readme: '9.9.9',
        whitepaper: '1.0',
        demo: '9.9.9',
        mcp_config: '1.0',
      });
      expect(manifest.artifacts_sha256.readme).toBe(
        sha256Text(readFileSync(path.join(dir, 'README.md'), 'utf8')),
      );
      expect(manifest.artifacts_sha256.whitepaper).toBe(
        createHash('sha256').update(readFileSync(path.join(dir, 'book', 'Baseline_Whitepaper.pdf'))).digest('hex'),
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('is byte-identical when regenerated at the same commit', () => {
    const dir = fixtureDir();
    try {
      runGenerator(dir, ['--output', 'first.json', '--ref', 'refs/heads/main']);
      runGenerator(dir, ['--output', 'second.json', '--ref', 'refs/heads/main']);
      const first = readFileSync(path.join(dir, 'first.json'), 'utf8');
      const second = readFileSync(path.join(dir, 'second.json'), 'utf8');
      expect(first).toBe(second);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('hashes text artifacts after CRLF/CR -> LF canonicalization', () => {
    const dir = fixtureDir();
    try {
      const readme = readFileSync(path.join(dir, 'README.md'), 'utf8').replace(/\n/g, '\r\n');
      const demo = readFileSync(path.join(dir, 'index.html'), 'utf8').replace(/\n/g, '\r\n');
      const mcp = readFileSync(path.join(dir, '.mcp.json'), 'utf8').replace(/\n/g, '\r\n');
      writeFileSync(path.join(dir, 'README.md'), readme);
      writeFileSync(path.join(dir, 'index.html'), demo);
      writeFileSync(path.join(dir, '.mcp.json'), mcp);

      runGenerator(dir);
      const manifest = JSON.parse(readFileSync(path.join(dir, 'release-manifest.json'), 'utf8'));
      expect(manifest.artifacts_sha256.readme).toBe(sha256Text(readme));
      expect(manifest.artifacts_sha256.demo).toBe(sha256Text(demo));
      expect(manifest.artifacts_sha256.mcp_config).toBe(sha256Text(mcp));
      expect(manifest.artifacts_sha256.readme).toBe(
        sha256Text(readFileSync(path.join(dir, 'README.md'), 'utf8')),
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('a text artifact mislabeled as binary hashes the same as when labeled text (Issue #6)', () => {
    const dir = fixtureDir();
    try {
      // whitepaper is the artifact labeled `binary` in HASHED_ARTIFACTS.
      // Give it CRLF text content: mislabeling must NOT change its hash.
      const crlfText = '%PDF-fake\r\nline two\r\n';
      writeFileSync(path.join(dir, 'book', 'Baseline_Whitepaper.pdf'), crlfText);
      runGenerator(dir);
      const manifest = JSON.parse(readFileSync(path.join(dir, 'release-manifest.json'), 'utf8'));
      // Equals the LF-normalized hash, not the raw hash of the CRLF bytes.
      expect(manifest.artifacts_sha256.whitepaper).toBe(sha256Text(crlfText));
      expect(manifest.artifacts_sha256.whitepaper).not.toBe(
        createHash('sha256').update(Buffer.from(crlfText, 'utf8')).digest('hex'),
      );
      // And equals the hash of the same content with LF line endings.
      writeFileSync(path.join(dir, 'book', 'Baseline_Whitepaper.pdf'), '%PDF-fake\nline two\n');
      runGenerator(dir);
      const lfManifest = JSON.parse(readFileSync(path.join(dir, 'release-manifest.json'), 'utf8'));
      expect(lfManifest.artifacts_sha256.whitepaper).toBe(manifest.artifacts_sha256.whitepaper);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('a true binary artifact (not valid UTF-8) hashes raw, unchanged (Issue #6)', () => {
    const dir = fixtureDir();
    try {
      // Non-UTF-8 bytes, including CRLF sequences that are part of the
      // binary content (as in the real whitepaper PDF): hash must be the
      // raw sha256 of the file, so it still matches `sha256sum` of the file.
      const binary = Buffer.from([
        0x25, 0x50, 0x44, 0x46, 0x93, 0x0d, 0x0a, 0x00, 0xff, 0x0d, 0x0a, 0xfe,
      ]);
      writeFileSync(path.join(dir, 'book', 'Baseline_Whitepaper.pdf'), binary);
      runGenerator(dir);
      const manifest = JSON.parse(readFileSync(path.join(dir, 'release-manifest.json'), 'utf8'));
      expect(manifest.artifacts_sha256.whitepaper).toBe(
        createHash('sha256').update(binary).digest('hex'),
      );
      // The real whitepaper PDF is also not valid UTF-8, so Issue #6 must
      // leave its hash unchanged: the generator's hash for the real repo
      // still equals the raw sha256 of the file (d2ccda42… in the PR #5 /
      // main Manifests), not a canonicalized hash.
      const realPdf = readFileSync(path.join(root, 'book', 'Baseline_Whitepaper.pdf'));
      expect(() => new TextDecoder('utf-8', { fatal: true }).decode(realPdf)).toThrow();
      expect(generateManifest(baseArgs(root)).artifacts_sha256.whitepaper).toBe(
        createHash('sha256').update(realPdf).digest('hex'),
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('maps only passed/failed/pending and rejects raw or empty step outcomes', () => {
    expect(mapStatus('passed')).toBe('passed');
    expect(mapStatus('failed')).toBe('failed');
    expect(mapStatus('pending')).toBe('pending');
    for (const bad of ['success', 'failure', 'skipped', 'cancelled', '', 'pending ']) {
      expect(() => mapStatus(bad)).toThrow(/Invalid verification status/);
    }

    const dir = fixtureDir();
    try {
      const manifest = generateManifest(baseArgs(dir));
      expect(manifest.verification).toEqual({
        unit_tests: 'passed',
        integration_tests: 'passed',
        e2e_tests: 'pending',
        deployment_check: 'pending',
      });
      expect(() => generateManifest({ ...baseArgs(dir), unitTests: 'success' })).toThrow(
        /Invalid verification status/,
      );
      expect(() => generateManifest({ ...baseArgs(dir), integrationTests: '' })).toThrow(
        /Invalid verification status/,
      );
      expect(() => runGenerator(dir, ['--unit-tests', 'success'])).toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('requires an explicit --ref instead of silently falling back to local', () => {
    const dir = fixtureDir();
    try {
      expect(() => generateManifest({ ...baseArgs(dir), ref: undefined })).toThrow(
        /Missing required --ref/,
      );
      expect(() => runGenerator(dir, ['--ref', ''])).toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('README version check (Issue #4)', () => {
  it('passes when the BAS version matches and ignores other version lines', () => {
    const dir = fixtureDir('9.9.9');
    try {
      expect(() => runCheck(dir)).not.toThrow();
      expect(checkReadmeVersion(dir).found).toEqual(['9.9.9']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails when the BAS version disagrees with VERSION.yaml', () => {
    const dir = fixtureDir('9.9.8');
    try {
      expect(() => runCheck(dir)).toThrow(/FAIL: README\.md states BAS version 9\.9\.8/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('documents exact coverage: catches "BAS version: X" and "BAS vX", not other forms', () => {
    const dir = fixtureDir();
    try {
      writeFileSync(
        path.join(dir, 'README.md'),
        [
          '- BAS version: 9.9.9',
          '- BAS v9.9.9',
          '- BAS 9.9.8',
          '- BAS version is 9.9.8',
          '- bas version: 9.9.8',
          '## 3 Layers - From Meaning Intelligence v0.2.0',
          'White Paper v1.0, Canon V7.0, Stack v2.0',
          '',
        ].join('\n'),
      );
      const { found, mismatches } = checkReadmeVersion(dir);
      expect(found).toEqual(['9.9.9', '9.9.9']);
      expect(found).not.toContain('9.9.8');
      expect(mismatches).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

function runCheck(dir) {
  return execFileSync('node', [checkScript, '--root', dir], { cwd: dir, encoding: 'utf8' });
}
