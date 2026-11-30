import { mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const cliPath = fileURLToPath(new URL('../../sandbox/cli.mjs', import.meta.url));
const repositoryRoot = path.resolve(path.dirname(cliPath), '..');
let parent;
let root;

beforeEach(async () => {
  parent = await mkdtemp(path.join(tmpdir(), 'bas cli '));
  root = path.join(parent, 'sandbox root');
  await mkdir(root);
});

afterEach(async () => {
  await rm(parent, { recursive: true, force: true });
});

function runCli(...args) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    encoding: 'utf8',
    timeout: 10000,
    windowsHide: true,
  });
}

function expectSuccess(result) {
  expect(result.error).toBeUndefined();
  expect(result.status).toBe(0);
  return JSON.parse(result.stdout);
}

describe('sandbox CLI', () => {
  it('runs init, run, suspend, return, reset, and status', async () => {
    expect(expectSuccess(runCli('init', '--root', root)).result.state).toBe('READY');
    const run = expectSuccess(runCli('run', '--root', root, '--task', 'roundtrip'));
    expect(run.result.status).toBe('COMMITTED');
    expect(await readFile(path.join(root, 'work/output.txt'), 'utf8')).toBe(
      'BAS local toy agent\ninput: baseline + one reversible step\n',
    );

    expect(expectSuccess(runCli('suspend', '--root', root)).result.state).toBe('SUSPENDED');
    expect(expectSuccess(runCli('return', '--root', root)).result.state).toBe('RESET');
    expect(expectSuccess(runCli('reset', '--root', root)).result).toMatchObject({
      state: 'READY',
      transactions: [],
    });
    expect(await readdir(root)).toEqual(['.bas']);
  });

  it('rejects a sandbox root inside the repository', () => {
    const result = runCli('init', '--root', repositoryRoot);
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stderr).error.code).toBe('INVALID_ACTION');
  });

  it('rejects a sandbox root that contains the repository', () => {
    const ancestor = path.resolve(repositoryRoot, '..');
    const result = runCli('init', '--root', ancestor);
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stderr).error).toMatchObject({
      code: 'INVALID_ACTION',
      message: 'Sandbox root cannot contain the BAS repository.',
    });
  });

  it('rejects a junction whose real target is inside the repository', async () => {
    const link = path.join(parent, 'repository-link');
    await symlink(repositoryRoot, link, process.platform === 'win32' ? 'junction' : 'dir');
    const result = runCli('init', '--root', link);
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stderr).error).toMatchObject({
      code: 'INVALID_ACTION',
      message: 'Sandbox root cannot be inside the BAS repository.',
    });
  });

  it('binds plan approval to the canonical root instead of a retargetable alias', async () => {
    const firstRoot = path.join(parent, 'first');
    const secondRoot = path.join(parent, 'second');
    const alias = path.join(parent, 'root-link');
    await mkdir(firstRoot);
    await mkdir(secondRoot);
    await symlink(firstRoot, alias, process.platform === 'win32' ? 'junction' : 'dir');

    const initialized = expectSuccess(runCli('init', '--root', alias));
    expect(initialized.result.root).toBe(await realpath(firstRoot));
    expectSuccess(runCli('init', '--root', secondRoot));
    const planFile = path.join(parent, 'plan.json');
    await writeFile(
      planFile,
      JSON.stringify({
        id: 'root-binding',
        actions: [{ type: 'create', path: 'approved.txt', content: 'first root only\n' }],
      }),
    );
    const preview = expectSuccess(runCli('plan', '--root', alias, '--file', planFile));

    await rm(alias, { recursive: true, force: true });
    await symlink(secondRoot, alias, process.platform === 'win32' ? 'junction' : 'dir');
    const result = runCli(
      'run-plan',
      '--root',
      alias,
      '--file',
      planFile,
      '--approve',
      preview.result.digest,
    );

    expect(result.status).toBe(1);
    expect(JSON.parse(result.stderr).error.code).toBe('APPROVAL_REQUIRED');
    expect(await readdir(firstRoot)).toEqual(['.bas']);
    expect(await readdir(secondRoot)).toEqual(['.bas']);
  });

  it('does not silently initialize an unknown sandbox on status', async () => {
    const result = runCli('status', '--root', root);
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stderr).error.code).toBe('JOURNAL_INVALID');
    expect(await readdir(root)).toEqual([]);
  });

  it('returns a stable error code for invalid commands and relative roots', () => {
    const invalidCommand = runCli('execute', '--root', root);
    expect(invalidCommand.status).toBe(1);
    expect(JSON.parse(invalidCommand.stderr).error.code).toBe('INVALID_ACTION');

    const relativeRoot = runCli('init', '--root', 'relative-root');
    expect(relativeRoot.status).toBe(1);
    expect(JSON.parse(relativeRoot.stderr).error.code).toBe('INVALID_ACTION');
  });

  it('previews a local plan without execution and requires exact approval to run it', async () => {
    expectSuccess(runCli('init', '--root', root));
    const planFile = path.join(parent, 'plan.json');
    await writeFile(
      planFile,
      JSON.stringify({
        id: 'cli-approved-write',
        description: 'Create one file through the local manual adapter.',
        actions: [
          { type: 'mkdir', path: 'work' },
          { type: 'create', path: 'work/output.txt', content: 'approved by CLI\n' },
        ],
      }),
    );

    const preview = expectSuccess(runCli('plan', '--root', root, '--file', planFile));
    expect(preview.result).toMatchObject({ mode: 'local-manual', id: 'cli-approved-write' });
    expect(preview.result.digest).toMatch(/^[a-f0-9]{64}$/);
    expect(await readdir(root)).toEqual(['.bas']);

    const missingApproval = runCli('run-plan', '--root', root, '--file', planFile);
    expect(missingApproval.status).toBe(1);
    expect(JSON.parse(missingApproval.stderr).error.code).toBe('APPROVAL_REQUIRED');

    const wrongApproval = runCli(
      'run-plan',
      '--root',
      root,
      '--file',
      planFile,
      '--approve',
      '0'.repeat(64),
    );
    expect(wrongApproval.status).toBe(1);
    expect(JSON.parse(wrongApproval.stderr).error.code).toBe('APPROVAL_REQUIRED');
    expect(await readdir(root)).toEqual(['.bas']);

    const executed = expectSuccess(
      runCli('run-plan', '--root', root, '--file', planFile, '--approve', preview.result.digest),
    );
    expect(executed.result).toMatchObject({
      planId: 'cli-approved-write',
      digest: preview.result.digest,
      result: { status: 'COMMITTED' },
    });
    expect(await readFile(path.join(root, 'work/output.txt'), 'utf8')).toBe('approved by CLI\n');
  });

  it('rejects a plan file changed after its digest was issued', async () => {
    expectSuccess(runCli('init', '--root', root));
    const planFile = path.join(parent, 'plan.json');
    const plan = {
      id: 'tamper-check',
      actions: [{ type: 'create', path: 'output.txt', content: 'original\n' }],
    };
    await writeFile(planFile, JSON.stringify(plan));
    const preview = expectSuccess(runCli('plan', '--root', root, '--file', planFile));
    plan.actions[0].content = 'tampered\n';
    await writeFile(planFile, JSON.stringify(plan));

    const result = runCli(
      'run-plan',
      '--root',
      root,
      '--file',
      planFile,
      '--approve',
      preview.result.digest,
    );
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stderr).error.code).toBe('APPROVAL_REQUIRED');
    expect(await readdir(root)).toEqual(['.bas']);
  });

  it('rejects malformed and oversized plan files with stable errors', async () => {
    expectSuccess(runCli('init', '--root', root));
    const planFile = path.join(parent, 'plan.json');

    const directory = runCli('plan', '--root', root, '--file', parent);
    expect(directory.status).toBe(1);
    expect(JSON.parse(directory.stderr).error.code).toBe('INVALID_ACTION');
    const missing = runCli('plan', '--root', root, '--file', path.join(parent, 'missing.json'));
    expect(missing.status).toBe(1);
    expect(JSON.parse(missing.stderr).error.code).toBe('INVALID_ACTION');

    await writeFile(planFile, '{not json');
    const malformed = runCli('plan', '--root', root, '--file', planFile);
    expect(malformed.status).toBe(1);
    expect(JSON.parse(malformed.stderr).error.code).toBe('AGENT_PLAN_INVALID');

    await writeFile(planFile, 'x'.repeat(1_000_001));
    const oversized = runCli('plan', '--root', root, '--file', planFile);
    expect(oversized.status).toBe(1);
    expect(JSON.parse(oversized.stderr).error.code).toBe('INVALID_ACTION');
  });

  it.runIf(process.platform !== 'win32')('rejects non-regular plan input without blocking', async () => {
    expectSuccess(runCli('init', '--root', root));
    const planFile = path.join(parent, 'plan.fifo');
    const created = spawnSync('mkfifo', [planFile], { encoding: 'utf8', timeout: 10000 });
    expect(created.status).toBe(0);

    const result = runCli('plan', '--root', root, '--file', planFile);
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stderr).error.code).toBe('INVALID_ACTION');
  });

  it('rejects plan flags used with unrelated commands', () => {
    const missingFile = runCli('plan', '--root', root);
    expect(missingFile.status).toBe(1);
    expect(JSON.parse(missingFile.stderr).error.code).toBe('INVALID_ACTION');

    const approvalOnStatus = runCli('status', '--root', root, '--approve', '0'.repeat(64));
    expect(approvalOnStatus.status).toBe(1);
    expect(JSON.parse(approvalOnStatus.stderr).error.code).toBe('INVALID_ACTION');
  });
});
