import { mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TaskError } from '../../sandbox/errors.mjs';
import { createSandbox } from '../../sandbox/runtime.mjs';
import { getToyTask, runToyTask, TOY_TASK_IDS } from '../../sandbox/toy-agent.mjs';

let parent;
let root;

beforeEach(async () => {
  parent = await mkdtemp(path.join(tmpdir(), 'bas-toy-'));
  root = path.join(parent, 'root');
  await mkdir(root);
});

afterEach(async () => {
  await rm(parent, { recursive: true, force: true });
});

describe('deterministic toy agent', () => {
  it('exposes one fixed task with stable actions and hashes', () => {
    expect(TOY_TASK_IDS).toEqual(['roundtrip']);
    expect(getToyTask()).toEqual(getToyTask('roundtrip'));
    expect(getToyTask().actions.map(({ type, path }) => ({ type, path }))).toEqual([
      { type: 'mkdir', path: 'work' },
      { type: 'create', path: 'work/input.txt' },
      { type: 'update', path: 'work/input.txt' },
      { type: 'create', path: 'work/output.txt' },
      { type: 'delete', path: 'work/input.txt' },
    ]);
  });

  it('produces identical bytes in independent sandboxes', async () => {
    const secondRoot = path.join(parent, 'second');
    await mkdir(secondRoot);
    const firstSandbox = await createSandbox({ root });
    const secondSandbox = await createSandbox({ root: secondRoot });

    const firstResult = await runToyTask(firstSandbox);
    const secondResult = await runToyTask(secondSandbox);
    const firstOutput = await readFile(path.join(root, 'work/output.txt'));
    const secondOutput = await readFile(path.join(secondRoot, 'work/output.txt'));

    expect(firstResult.status).toBe('COMMITTED');
    expect(secondResult.status).toBe('COMMITTED');
    expect(firstOutput.equals(secondOutput)).toBe(true);
    expect(firstOutput.toString('utf8')).toBe(
      'BAS local toy agent\ninput: baseline + one reversible step\n',
    );
    expect(await readdir(path.join(root, 'work'))).toEqual(['output.txt']);
  });

  it('removes all toy task effects on return and reset', async () => {
    const sandbox = await createSandbox({ root });
    await runToyTask(sandbox);
    await sandbox.suspend();
    await sandbox.returnToBaseline();
    await sandbox.reset();
    expect(await readdir(root)).toEqual(['.bas']);
  });

  it('rejects unknown tasks', async () => {
    expect(() => getToyTask('network-agent')).toThrow(TaskError);
  });
});
