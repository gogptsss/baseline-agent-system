import { mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JournalError, LockError, RecoveryError } from '../../sandbox/errors.mjs';
import { createSandbox, openSandbox } from '../../sandbox/runtime.mjs';
import { SandboxStore, sha256 } from '../../sandbox/store.mjs';

const runtimeUrl = new URL('../../sandbox/runtime.mjs', import.meta.url).href;
const storeUrl = new URL('../../sandbox/store.mjs', import.meta.url).href;
let parent;
let root;

beforeEach(async () => {
  parent = await mkdtemp(path.join(tmpdir(), 'bas-recovery-'));
  root = path.join(parent, 'root');
  await mkdir(root);
});

afterEach(async () => {
  await rm(parent, { recursive: true, force: true });
});

function crashAt(point, mode) {
  const source = `
    import { createSandbox } from ${JSON.stringify(runtimeUrl)};
    import { sha256 } from ${JSON.stringify(storeUrl)};
    const root = process.argv[1];
    const point = process.argv[2];
    const mode = process.argv[3];
    const hooks = { onStage(stage) { if (stage === point) process.exit(23); } };
    const sandbox = await createSandbox({ root, hooks });
    if (mode === 'execute') {
      await sandbox.execute([{ type: 'update', path: 'a.txt', content: 'changed', expectedSha256: sha256('original') }]);
    } else {
      await sandbox.suspend();
      await sandbox.returnToBaseline();
    }
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', source, root, point, mode], {
    encoding: 'utf8',
    timeout: 10000,
  });
  expect(result.error).toBeUndefined();
  expect(result.status).toBe(23);
  return result;
}

describe('sandbox crash recovery', () => {
  it.each(['action:prepared', 'action:applied'])(
    'rolls back an incomplete transaction after a crash at %s',
    async (point) => {
      const initialSandbox = await createSandbox({ root });
      await initialSandbox.execute([{ type: 'create', path: 'a.txt', content: 'original' }]);
      crashAt(point, 'execute');

      const sandbox = await openSandbox({ root });
      const recovered = await sandbox.recover();
      expect(recovered.state).toBe('READY');
      expect(recovered.transactions).toHaveLength(1);
      expect(recovered.transactions[0].status).toBe('COMMITTED');
      expect(await readFile(path.join(root, 'a.txt'), 'utf8')).toBe('original');
    },
  );

  it.each(['rollback:prepared', 'rollback:applied'])(
    'resumes an interrupted rollback after a crash at %s',
    async (point) => {
      const sandbox = await createSandbox({ root });
      await sandbox.execute([
        { type: 'mkdir', path: 'work' },
        { type: 'create', path: 'work/a.txt', content: 'original' },
      ]);
      await sandbox.suspend();
      crashAt(point, 'return');

      const recoveredSandbox = await openSandbox({ root });
      const recovered = await recoveredSandbox.recover();
      expect(recovered.state).toBe('RESET');
      expect(recovered.transactions[0].status).toBe('ROLLED_BACK');
      expect(await readdir(root)).toEqual(['.bas']);
      expect(await recoveredSandbox.reset()).toMatchObject({ state: 'READY', transactions: [] });
    },
  );

  it('rejects a journal whose checksum no longer matches', async () => {
    const sandbox = await createSandbox({ root });
    await sandbox.execute([{ type: 'create', path: 'a.txt', content: 'original' }]);
    const journalDirectory = path.join(root, '.bas', 'journal');
    const [journalName] = await readdir(journalDirectory);
    const journalPath = path.join(journalDirectory, journalName);
    const envelope = JSON.parse(await readFile(journalPath, 'utf8'));
    envelope.transaction.actions[0].path = 'tampered.txt';
    await writeFile(journalPath, JSON.stringify(envelope));

    await expect(sandbox.status()).rejects.toBeInstanceOf(JournalError);
    await expect(sandbox.recover()).rejects.toBeInstanceOf(JournalError);
  });

  it('refuses to guess when content matches neither before nor after state', async () => {
    const sandbox = await createSandbox({ root });
    await sandbox.execute([{ type: 'create', path: 'a.txt', content: 'original' }]);
    await sandbox.suspend();
    await writeFile(path.join(root, 'a.txt'), 'external tampering');

    await expect(sandbox.returnToBaseline()).rejects.toBeInstanceOf(RecoveryError);
    expect(await sandbox.status()).toMatchObject({ state: 'RETURN' });

    await writeFile(path.join(root, 'a.txt'), 'original');
    const recovered = await sandbox.recover();
    expect(recovered.state).toBe('RESET');
    expect(await readdir(root)).toEqual(['.bas']);
  });

  it('recovers an empty lock left by an interrupted lock write', async () => {
    const sandbox = await createSandbox({ root });
    await writeFile(path.join(root, '.bas', 'lock'), '');
    await expect(sandbox.status()).rejects.toBeInstanceOf(LockError);
    expect(await sandbox.recover()).toMatchObject({ state: 'READY' });
  });

  it('allows at most one concurrent stale-lock takeover', async () => {
    const store = await new SandboxStore(root).initialize();
    const exited = spawnSync(process.execPath, ['-e', ''], { encoding: 'utf8' });
    await writeFile(
      path.join(root, '.bas', 'lock'),
      JSON.stringify({ pid: exited.pid, token: 'stale', createdAt: new Date(0).toISOString() }),
    );

    const results = await Promise.allSettled([store.acquire(true), store.acquire(true)]);
    const acquired = results.filter((result) => result.status === 'fulfilled');
    expect(acquired.length).toBeLessThanOrEqual(1);
    if (acquired.length === 1) await store.release(acquired[0].value);

    const retry = await store.acquire(true);
    await store.release(retry);
  });

  it.each(['tmp', 'journal'])('rejects a metadata %s directory replaced by a junction', async (name) => {
    const sandbox = await createSandbox({ root });
    const outside = path.join(parent, 'outside');
    await mkdir(outside);
    await writeFile(path.join(outside, 'keep.txt'), 'outside');
    const metadata = path.join(root, '.bas', name);
    const backup = path.join(root, '.bas', `${name}-backup`);
    await rename(metadata, backup);
    await symlink(outside, metadata, process.platform === 'win32' ? 'junction' : 'dir');

    await expect(openSandbox({ root })).rejects.toBeInstanceOf(JournalError);
    await expect(sandbox.recover()).rejects.toBeInstanceOf(JournalError);
    expect(await readFile(path.join(outside, 'keep.txt'), 'utf8')).toBe('outside');
  });

  it('resumes a pristine root after initialization stopped before state publication', async () => {
    await mkdir(path.join(root, '.bas'));
    await mkdir(path.join(root, '.bas', 'tmp'));
    const sandbox = await createSandbox({ root });
    expect(await sandbox.status()).toMatchObject({ state: 'READY', transactions: [] });
  });

  it('takes over a stale lock but refuses a live lock', async () => {
    const sandbox = await createSandbox({ root });
    const lockPath = path.join(root, '.bas', 'lock');
    const exited = spawnSync(process.execPath, ['-e', ''], { encoding: 'utf8' });
    await writeFile(
      lockPath,
      JSON.stringify({ pid: exited.pid, token: 'stale', createdAt: new Date(0).toISOString() }),
    );

    await expect(sandbox.status()).rejects.toBeInstanceOf(LockError);
    expect(await sandbox.recover()).toMatchObject({ state: 'READY' });

    await writeFile(
      lockPath,
      JSON.stringify({ pid: process.pid, token: 'live', createdAt: new Date(0).toISOString() }),
    );
    await expect(sandbox.recover()).rejects.toBeInstanceOf(LockError);
    await unlink(lockPath);
  });
});
