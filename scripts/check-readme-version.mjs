#!/usr/bin/env node
/**
 * Fail CI if README.md states a BAS version that disagrees with
 * VERSION.yaml (Issue #4).
 *
 * Exact coverage is deliberately narrow and case-sensitive. It matches only:
 *   - "BAS version: X.Y.Z" (colon immediately after "version")
 *   - "BAS vX.Y.Z" (capital BAS, single space, lowercase v)
 * both with exactly three numeric segments.
 * It does NOT catch "BAS version is X.Y.Z", "BAS X.Y.Z", a lowercase
 * "bas version: X.Y.Z", or two-segment versions. Other version numbers in
 * README are deliberately ignored: White Paper v1.0, Meaning Intelligence
 * v0.2.0 / Canon V7.0 / Stack v2.0 are different version lines, not the
 * BAS version, and VERSION.yaml says so explicitly. Widening these patterns
 * would turn those lines into false positives, so the coverage stays exact.
 * If README states no matching BAS version, the check fails.
 *
 * Usage:
 *   node scripts/check-readme-version.mjs [--root <repo-root>]
 * Exits 0 when every BAS version in README matches VERSION.yaml,
 * exits 1 otherwise (including when README states no BAS version at all).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

function parseArgs(argv) {
  const args = {
    root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--root') {
      args.root = path.resolve(argv[i + 1]);
      i += 1;
    } else if (argv[i].startsWith('--')) {
      throw new Error(`Unknown flag: ${argv[i]}`);
    }
  }
  return args;
}

export function checkReadmeVersion(root) {
  const versionDoc = parseYaml(readFileSync(path.join(root, 'VERSION.yaml'), 'utf8'));
  const expected = String(versionDoc.version).trim();
  const readme = readFileSync(path.join(root, 'README.md'), 'utf8');
  const found = [
    ...readme.matchAll(/BAS version:\s*(\d+\.\d+\.\d+)/g),
    ...readme.matchAll(/BAS v(\d+\.\d+\.\d+)/g),
  ].map((match) => match[1]);
  const mismatches = found.filter((version) => version !== expected);
  return { expected, found, mismatches };
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  const { root } = parseArgs(process.argv.slice(2));
  const { expected, found, mismatches } = checkReadmeVersion(root);
  if (found.length === 0) {
    console.error('FAIL: README.md states no BAS version (expected BAS version: ' + expected + ' from VERSION.yaml)');
    process.exit(1);
  }
  if (mismatches.length > 0) {
    for (const version of mismatches) {
      console.error(`FAIL: README.md states BAS version ${version}, but VERSION.yaml says ${expected}`);
    }
    process.exit(1);
  }
  console.log(`OK: README.md BAS version matches VERSION.yaml (${expected})`);
}
