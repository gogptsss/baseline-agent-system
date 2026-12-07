#!/usr/bin/env node
/**
 * Generate release-manifest.json (Issue #4).
 *
 * The release version is read ONLY from VERSION.yaml (the single version
 * source). Nothing in this script hardcodes a BAS version.
 *
 * Usage:
 *   npm ci
 *   node scripts/generate-release-manifest.mjs --output release-manifest.json \
 *     [--unit-tests passed|failed|pending] \
 *     [--integration-tests passed|failed|pending] \
 *     [--e2e-tests passed|failed|pending] \
 *     [--deployment-check passed|failed|pending] \
 *     [--root <repo-root>]
 *
 * In CI, --unit-tests / --integration-tests are fed from the outcome of the
 * test steps; e2e_tests and deployment_check stay "pending" because this
 * repo has no e2e suite and deployment is a separate workflow
 * (deploy-pages.yml). The generated file is uploaded as a CI artifact and
 * is NOT committed back to the repo (see .gitignore).
 */
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const VALID_STATUSES = new Set(['passed', 'failed', 'pending']);

function parseArgs(argv) {
  const args = {
    output: 'release-manifest.json',
    unitTests: 'pending',
    integrationTests: 'pending',
    e2eTests: 'pending',
    deploymentCheck: 'pending',
    root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  };
  for (let i = 0; i < argv.length; i += 1) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (flag === '--output') args.output = value;
    else if (flag === '--unit-tests') args.unitTests = value;
    else if (flag === '--integration-tests') args.integrationTests = value;
    else if (flag === '--e2e-tests') args.e2eTests = value;
    else if (flag === '--deployment-check') args.deploymentCheck = value;
    else if (flag === '--root') args.root = path.resolve(value);
    else if (flag.startsWith('--')) {
      throw new Error(`Unknown flag: ${flag}`);
    }
    if (flag.startsWith('--') && flag !== '--help') i += 1;
  }
  return args;
}

/** Map a GitHub step outcome (success/failure/...) to a manifest status. */
function mapStatus(value) {
  if (value === 'success' || value === 'passed') return 'passed';
  if (value === 'failure' || value === 'failed') return 'failed';
  if (value === 'pending') return 'pending';
  // cancelled / skipped / anything else: do not claim a result.
  return 'pending';
}

function sha256(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function gitCommit(root) {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try {
    return execSync('git rev-parse HEAD', { cwd: root, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

function gitRef() {
  return process.env.GITHUB_REF || process.env.GITHUB_REF_NAME || 'local';
}

export function generateManifest(args) {
  const root = args.root;
  const versionDoc = parseYaml(readFileSync(path.join(root, 'VERSION.yaml'), 'utf8'));
  const version = String(versionDoc.version).trim();
  const date = String(versionDoc.date ?? '').trim();
  const components = versionDoc.components ?? {};
  const whitepaperVersion = String(components.whitepaper ?? '').trim();
  const mcpVersion = String(components.mcp_config ?? '').trim();
  const demoVersion = String(components.site ?? '').trim();
  if (!version) throw new Error('VERSION.yaml has no version');

  const commit = gitCommit(root);
  const buildId = process.env.GITHUB_RUN_ID
    ? `github-run-${process.env.GITHUB_RUN_ID}`
    : `local-${commit === 'unknown' ? 'unknown' : commit.slice(0, 7)}`;

  const hashes = {
    readme: sha256(path.join(root, 'README.md')),
    whitepaper: sha256(path.join(root, 'book', 'Baseline_Whitepaper.pdf')),
    demo: sha256(path.join(root, 'index.html')),
    mcp_config: sha256(path.join(root, '.mcp.json')),
  };

  const manifest = {
    generated_at: new Date().toISOString(),
    repository: 'gogptsss/baseline-agent-system',
    ref: gitRef(),
    release: {
      version,
      date,
      commit,
      build_id: buildId,
      environment: 'production',
    },
    artifacts: {
      readme: hashes.readme,
      whitepaper: whitepaperVersion,
      demo: demoVersion,
      mcp_config: mcpVersion,
    },
    artifacts_sha256: hashes,
    verification: {
      unit_tests: mapStatus(args.unitTests),
      integration_tests: mapStatus(args.integrationTests),
      e2e_tests: mapStatus(args.e2eTests),
      deployment_check: mapStatus(args.deploymentCheck),
    },
  };
  return manifest;
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  for (const status of [args.unitTests, args.integrationTests, args.e2eTests, args.deploymentCheck]) {
    if (!VALID_STATUSES.has(status) && status !== 'success' && status !== 'failure' && status !== 'cancelled' && status !== 'skipped') {
      throw new Error(`Invalid verification status: ${status}`);
    }
  }
  const manifest = generateManifest(args);
  const outputPath = path.resolve(args.root, args.output);
  writeFileSync(outputPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${outputPath}`);
  console.log(JSON.stringify(manifest, null, 2));
}
