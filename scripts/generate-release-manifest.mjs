#!/usr/bin/env node
/**
 * Generate release-manifest.json (Issue #4).
 *
 * The release version is read ONLY from VERSION.yaml (the single version
 * source). Nothing in this script hardcodes a BAS version.
 *
 * Determinism: the manifest has no wall-clock timestamp, so regenerating it
 * at the same commit with the same inputs produces byte-identical output.
 * `ref` has no silent default: --ref is required. In CI the workflow passes
 * GITHUB_REF; an intentional local run must pass `--ref local` explicitly.
 * On pull_request the workflow passes the reviewed head SHA via --commit and
 * the ref is the PR merge ref (refs/pull/<n>/merge); on push/tag --commit is
 * GITHUB_SHA and --ref stays GITHUB_REF.
 *
 * Content hashes are stable across machines. Hashing is driven by the
 * CONTENT of each artifact, not by its `type` label (Issue #6): if the
 * bytes decode as strict UTF-8 they are text, so CRLF/CR -> LF
 * canonicalization is applied before hashing, whatever the label says;
 * a text file mislabeled as `binary` therefore hashes exactly the same
 * as when it is labeled `text`. If the bytes are not valid UTF-8 they
 * are true binary and are hashed raw, unchanged — so a binary artifact's
 * manifest hash still equals the sha256 of the file itself. This matters
 * for the whitepaper PDF: it contains CRLF bytes but is not valid UTF-8,
 * so its hash is unchanged by Issue #6 (still d2ccda42… in the CI
 * Manifest); byte-wise LF-normalizing it would have changed its hash
 * and broken continuity with the PR #5 / main Manifests.
 *
 * The `type` field in HASHED_ARTIFACTS is therefore descriptive only
 * (and still validated — an unknown type is an error); it no longer
 * selects a hashing branch, so there is no LF-canonicalization allow-list
 * to forget to update when a new artifact is added.
 *
 * Usage:
 *   npm ci
 *   node scripts/generate-release-manifest.mjs --output release-manifest.json \
 *     --ref refs/heads/main --commit <git-sha> \
 *     --unit-tests passed|failed|pending \
 *     --integration-tests passed|failed|pending \
 *     --e2e-tests passed|failed|pending \
 *     --deployment-check passed|failed|pending \
 *     [--root <repo-root>]
 *
 * All four verification flags are required. Accepted values are exactly
 * passed|failed|pending; anything else (including an empty string) is an
 * error, so an unfinished or skipped run can never be recorded as pending by
 * accident. In the workflow, unit/integration step outcomes map to
 * success -> passed and failure -> failed, and skipped/cancelled outcomes fail
 * the job instead of writing pending. e2e_tests and deployment_check stay
 * pending because this repo has no e2e suite and deployment is a separate
 * workflow (deploy-pages.yml). The generated file is uploaded as a CI
 * artifact and is NOT committed back to the repo (see .gitignore).
 */
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const VALID_STATUSES = new Set(['passed', 'failed', 'pending']);

// Descriptive only (Issue #6): the `type` label does NOT select a hashing
// branch. Hashing is driven by content — see canonicalizeForHash() — so a
// text file mislabeled as `binary` (or vice versa) hashes identically.
const HASHED_ARTIFACTS = {
  readme: { path: 'README.md', type: 'text' },
  whitepaper: { path: 'book/Baseline_Whitepaper.pdf', type: 'binary' },
  demo: { path: 'index.html', type: 'text' },
  mcp_config: { path: '.mcp.json', type: 'text' },
};

function parseArgs(argv) {
  const args = {
    output: 'release-manifest.json',
    ref: undefined,
    commit: undefined,
    unitTests: undefined,
    integrationTests: undefined,
    e2eTests: undefined,
    deploymentCheck: undefined,
    root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  };
  const valueFlags = {
    '--output': 'output',
    '--ref': 'ref',
    '--commit': 'commit',
    '--unit-tests': 'unitTests',
    '--integration-tests': 'integrationTests',
    '--e2e-tests': 'e2eTests',
    '--deployment-check': 'deploymentCheck',
    '--root': 'root',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--help') {
      args.help = true;
      continue;
    }
    const key = valueFlags[flag];
    if (!key) {
      throw new Error(`Unknown flag: ${flag}`);
    }
    const value = argv[i + 1];
    if (value === undefined || value === '' || value.startsWith('--')) {
      throw new Error(`Missing value for ${flag}`);
    }
    args[key] = flag === '--root' ? path.resolve(value) : value;
    i += 1;
  }
  return args;
}

/** Accept exactly passed|failed|pending; reject anything else, including ''. */
export function mapStatus(value) {
  if (!VALID_STATUSES.has(value)) {
    throw new Error(
      `Invalid verification status ${JSON.stringify(value)}; expected one of passed, failed, pending`,
    );
  }
  return value;
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Canonicalize artifact bytes for hashing (Issue #6).
 *
 * - Valid strict UTF-8 => text: normalize CRLF/CR to LF, hash the
 *   canonical UTF-8 bytes. The artifact's `type` label is ignored, so
 *   mislabeling a text file as `binary` cannot change its hash.
 * - Not valid UTF-8 => true binary: hash the raw bytes unchanged, so the
 *   manifest hash still equals the sha256 of the file itself.
 */
function canonicalizeForHash(bytes) {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const canonical = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    return Buffer.from(canonical, 'utf8');
  } catch {
    return bytes;
  }
}

function hashArtifact(root, name, spec) {
  if (spec.type !== 'text' && spec.type !== 'binary') {
    throw new Error(`Unknown artifact type ${JSON.stringify(spec.type)} for ${name}`);
  }
  const bytes = readFileSync(path.join(root, spec.path));
  return sha256(canonicalizeForHash(bytes));
}

function gitCommit(root) {
  return execSync('git rev-parse HEAD', { cwd: root, encoding: 'utf8' }).trim();
}

function sortKeys(value) {
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortKeys(value[key])]),
    );
  }
  return value;
}

export function generateManifest(args) {
  const root = args.root;
  const ref = args.ref;
  if (!ref) {
    throw new Error('Missing required --ref (use --ref local for an intentional local run)');
  }
  const versionDoc = parseYaml(readFileSync(path.join(root, 'VERSION.yaml'), 'utf8'));
  const version = String(versionDoc.version).trim();
  const date = String(versionDoc.date ?? '').trim();
  const components = versionDoc.components ?? {};
  const whitepaperVersion = String(components.whitepaper ?? '').trim();
  const mcpVersion = String(components.mcp_config ?? '').trim();
  const demoVersion = String(components.site ?? '').trim();
  if (!version) throw new Error('VERSION.yaml has no version');

  const commit = args.commit ? String(args.commit).trim() : gitCommit(root);
  const shortCommit = commit === 'unknown' ? 'unknown' : commit.slice(0, 7);
  const buildId = process.env.GITHUB_RUN_ID
    ? `github-run-${process.env.GITHUB_RUN_ID}`
    : `local-${shortCommit}`;

  const artifactVersions = {
    readme: version,
    whitepaper: whitepaperVersion,
    demo: demoVersion,
    mcp_config: mcpVersion,
  };
  const hashes = {};
  for (const [name, spec] of Object.entries(HASHED_ARTIFACTS)) {
    hashes[name] = hashArtifact(root, name, spec);
  }

  return {
    repository: 'gogptsss/baseline-agent-system',
    ref,
    release: {
      version,
      date,
      commit,
      build_id: buildId,
      environment: 'production',
    },
    artifacts: artifactVersions,
    artifacts_sha256: hashes,
    verification: {
      unit_tests: mapStatus(args.unitTests),
      integration_tests: mapStatus(args.integrationTests),
      e2e_tests: mapStatus(args.e2eTests),
      deployment_check: mapStatus(args.deploymentCheck),
    },
  };
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('See the header of scripts/generate-release-manifest.mjs for usage.');
    process.exit(0);
  }
  const manifest = generateManifest(args);
  const outputPath = path.resolve(args.root, args.output);
  writeFileSync(outputPath, `${JSON.stringify(sortKeys(manifest), null, 2)}\n`, 'utf8');
  console.log(`Wrote ${outputPath}`);
  console.log(JSON.stringify(sortKeys(manifest), null, 2));
}
