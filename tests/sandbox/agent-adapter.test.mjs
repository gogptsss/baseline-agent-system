import { access, mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { executeAgentPlan, prepareAgentPlan } from '../../sandbox/agent-adapter.mjs';
import { AgentPlanError, InvalidActionError, PathEscapeError, PreconditionError, StateError } from '../../sandbox/errors.mjs';
import { createSandbox } from '../../sandbox/runtime.mjs';
import { sha256 } from '../../sandbox/store.mjs';
import { parseSandboxAuditInput } from '../../src/lib/sandbox-audit.js';

let parent;
let root;

beforeEach(async () => {
  parent = await mkdtemp(path.join(tmpdir(), 'bas-agent-plan-'));
  root = path.join(parent, 'root');
  await mkdir(root);
});

afterEach(async () => {
  await rm(parent, { recursive: true, force: true });
});

function proposal(overrides = {}) {
  return {
    id: 'manual-write',
    description: 'Write one local file after human approval.',
    actions: [
      { type: 'mkdir', path: 'work' },
      { type: 'create', path: 'work/output.txt', content: 'approved\n' },
    ],
    ...overrides,
  };
}

describe('local manual agent adapter', () => {
  it('prepares a deterministic digest and summary without executing actions', async () => {
    const sandbox = await createSandbox({ root });
    const first = await prepareAgentPlan(sandbox, proposal());
    const second = await prepareAgentPlan(sandbox, proposal());

    expect(first).toEqual(second);
    expect(first).toMatchObject({
      version: 1,
      mode: 'local-manual',
      id: 'manual-write',
      root,
      summary: {
        actionCount: 2,
        counts: { mkdir: 1, create: 1, update: 0, delete: 0 },
        paths: ['work', 'work/output.txt'],
      },
    });
    expect(first.digest).toMatch(/^[a-f0-9]{64}$/);
    expect(first.statusSha256).toMatch(/^[a-f0-9]{64}$/);
    await expect(access(path.join(root, 'work'))).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await readdir(root)).toEqual(['.bas']);
  });

  it('round-trips real prepared plans through the read-only audit parser', async () => {
    const sandbox = await createSandbox({ root });
    const initialContent = '基线\n';
    const prepared = await prepareAgentPlan(sandbox, proposal({
      id: '审计跨层回归',
      description: '保留 UTF-8 内容、重复空格与动作顺序。',
      actions: [
        { type: 'mkdir', path: 'work  directory' },
        { type: 'create', path: 'work  directory/输出 文件.txt', content: initialContent },
        {
          type: 'update',
          path: 'work  directory/输出 文件.txt',
          content: '更新后的内容\n',
          expectedSha256: sha256(initialContent),
        },
        { type: 'delete', path: 'work  directory/旧 文件.txt', expectedSha256: sha256('旧内容\n') },
      ],
    }));

    const cliReport = await parseSandboxAuditInput(JSON.stringify({ command: 'plan', result: prepared }));
    const runtimeReport = await parseSandboxAuditInput(JSON.stringify(prepared));

    expect(cliReport).toMatchObject({
      kind: 'plan',
      source: 'cli',
      id: prepared.id,
      description: prepared.description,
      root,
      actions: prepared.actions,
      digest: prepared.digest,
      summary: prepared.summary,
      digestVerified: true,
    });
    expect(runtimeReport).toMatchObject({ kind: 'plan', source: 'runtime', digestVerified: true });
    expect(runtimeReport.actions).toEqual(prepared.actions);
    expect(runtimeReport.summary).toEqual(prepared.summary);
    expect(await readdir(root)).toEqual(['.bas']);
  });

  it('executes only the exact approved plan through the sandbox runtime', async () => {
    const sandbox = await createSandbox({ root });
    const prepared = await prepareAgentPlan(sandbox, proposal());
    const result = await executeAgentPlan(sandbox, prepared, prepared.digest);

    expect(result).toMatchObject({ planId: prepared.id, digest: prepared.digest });
    expect(result.result.status).toBe('COMMITTED');
    expect(await readFile(path.join(root, 'work/output.txt'), 'utf8')).toBe('approved\n');
    expect(await sandbox.status()).toMatchObject({
      state: 'READY',
      transactions: [{ status: 'COMMITTED' }],
    });
  });

  it('requires an explicit exact approval digest', async () => {
    const sandbox = await createSandbox({ root });
    const prepared = await prepareAgentPlan(sandbox, proposal());

    await expect(executeAgentPlan(sandbox, prepared)).rejects.toMatchObject({
      code: 'APPROVAL_REQUIRED',
    });
    await expect(executeAgentPlan(sandbox, prepared, '0'.repeat(64))).rejects.toMatchObject({
      code: 'APPROVAL_REQUIRED',
    });
    expect(await readdir(root)).toEqual(['.bas']);
  });

  it('rejects plan content mutated after approval', async () => {
    const sandbox = await createSandbox({ root });
    const prepared = await prepareAgentPlan(sandbox, proposal());
    prepared.actions[1].content = 'tampered\n';

    await expect(executeAgentPlan(sandbox, prepared, prepared.digest)).rejects.toBeInstanceOf(AgentPlanError);
    await expect(executeAgentPlan(sandbox, prepared, prepared.digest)).rejects.toMatchObject({
      code: 'PLAN_MISMATCH',
    });
    expect(await readdir(root)).toEqual(['.bas']);
  });

  it('rejects tampered review summaries even when the action digest is unchanged', async () => {
    const sandbox = await createSandbox({ root });
    const prepared = await prepareAgentPlan(sandbox, proposal());
    prepared.summary.paths[0] = 'misleading-path';

    await expect(executeAgentPlan(sandbox, prepared, prepared.digest)).rejects.toMatchObject({
      code: 'PLAN_MISMATCH',
    });
    expect(await readdir(root)).toEqual(['.bas']);
  });

  it('rejects sparse action arrays before preparing a plan', async () => {
    const sandbox = await createSandbox({ root });
    const actions = new Array(1);

    await expect(prepareAgentPlan(sandbox, proposal({ actions }))).rejects.toBeInstanceOf(InvalidActionError);
    expect(await sandbox.status()).toMatchObject({ state: 'READY', transactions: [] });
  });

  it('invalidates approval when sandbox status changes after preparation', async () => {
    const sandbox = await createSandbox({ root });
    const prepared = await prepareAgentPlan(sandbox, proposal());
    await sandbox.execute([{ type: 'create', path: 'other.txt', content: 'other\n' }]);

    await expect(executeAgentPlan(sandbox, prepared, prepared.digest)).rejects.toBeInstanceOf(PreconditionError);
    expect(await sandbox.status()).toMatchObject({ state: 'READY' });
    expect(await readFile(path.join(root, 'other.txt'), 'utf8')).toBe('other\n');
    await expect(access(path.join(root, 'work/output.txt'))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('does not allow an approval to be reused in another sandbox', async () => {
    const firstSandbox = await createSandbox({ root });
    const secondRoot = path.join(parent, 'second');
    await mkdir(secondRoot);
    const secondSandbox = await createSandbox({ root: secondRoot });
    const prepared = await prepareAgentPlan(firstSandbox, proposal());

    await expect(executeAgentPlan(secondSandbox, prepared, prepared.digest)).rejects.toBeInstanceOf(PreconditionError);
    expect(await readdir(secondRoot)).toEqual(['.bas']);
  });

  it('reuses authoritative action and proposal validation', async () => {
    const sandbox = await createSandbox({ root });
    await expect(prepareAgentPlan(sandbox, proposal({ extra: true }))).rejects.toMatchObject({
      code: 'AGENT_PLAN_INVALID',
    });
    await expect(prepareAgentPlan(sandbox, proposal({ actions: [] }))).rejects.toBeInstanceOf(InvalidActionError);
    await expect(
      prepareAgentPlan(sandbox, proposal({ actions: [{ type: 'create', path: '../escape', content: 'x' }] })),
    ).rejects.toBeInstanceOf(PathEscapeError);
    expect(await readdir(root)).toEqual(['.bas']);
  });

  it('requires READY before preparing a plan', async () => {
    const sandbox = await createSandbox({ root });
    await sandbox.suspend();
    await expect(prepareAgentPlan(sandbox, proposal())).rejects.toBeInstanceOf(StateError);
  });

  it('preserves runtime precondition failure and suspension behavior', async () => {
    const sandbox = await createSandbox({ root });
    const prepared = await prepareAgentPlan(
      sandbox,
      proposal({
        actions: [
          {
            type: 'update',
            path: 'missing.txt',
            content: 'replacement',
            expectedSha256: sha256('different'),
          },
        ],
      }),
    );

    await expect(executeAgentPlan(sandbox, prepared, prepared.digest)).rejects.toBeInstanceOf(PreconditionError);
    expect(await sandbox.status()).toMatchObject({ state: 'SUSPENDED' });
    await sandbox.returnToBaseline();
    await sandbox.reset();
    expect(await readdir(root)).toEqual(['.bas']);
  });
});
