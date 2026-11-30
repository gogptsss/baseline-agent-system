import { access, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  InvalidActionError,
  PathEscapeError,
  PreconditionError,
  RecoveryError,
  StateError,
} from '../../sandbox/errors.mjs';
import { createSandbox, openSandbox } from '../../sandbox/runtime.mjs';
import { sha256 } from '../../sandbox/store.mjs';

let parent;
let root;

beforeEach(async () => {
  parent = await mkdtemp(path.join(tmpdir(), 'bas-runtime-'));
  root = path.join(parent, 'root');
  await mkdir(root);
});

afterEach(async () => {
  await rm(parent, { recursive: true, force: true });
});

describe('reversible sandbox runtime', () => {
  it('executes all action types and restores the exact baseline in reverse order', async () => {
    const sandbox = await createSandbox({ root });
    await sandbox.execute([
      { type: 'mkdir', path: 'work' },
      { type: 'create', path: 'work/a.txt', content: 'one\n' },
      { type: 'create', path: 'work/delete.txt', content: 'remove me\n' },
    ]);
    await sandbox.execute([
      {
        type: 'update',
        path: 'work/a.txt',
        content: 'two · 中文\n',
        expectedSha256: sha256('one\n'),
      },
      {
        type: 'delete',
        path: 'work/delete.txt',
        expectedSha256: sha256('remove me\n'),
      },
      { type: 'create', path: 'work/c.txt', content: 'new\n' },
    ]);

    expect(await readFile(path.join(root, 'work/a.txt'), 'utf8')).toBe('two · 中文\n');
    await expect(access(path.join(root, 'work/delete.txt'))).rejects.toMatchObject({ code: 'ENOENT' });

    await sandbox.suspend();
    const returned = await sandbox.returnToBaseline();
    expect(returned.state).toBe('RESET');
    expect(returned.transactions.every((transaction) => transaction.status === 'ROLLED_BACK')).toBe(true);
    expect(await readdir(root)).toEqual(['.bas']);

    const reset = await sandbox.reset();
    expect(reset.state).toBe('READY');
    expect(reset.transactions).toEqual([]);
  });

  it('canonicalizes root aliases in create and open factories', async () => {
    const alias = path.join(parent, 'root-link');
    await symlink(root, alias, process.platform === 'win32' ? 'junction' : 'dir');
    const canonical = await realpath(root);

    const created = await createSandbox({ root: alias });
    expect(await created.status()).toMatchObject({ root: canonical, state: 'READY' });
    const opened = await openSandbox({ root: alias });
    expect(await opened.status()).toMatchObject({ root: canonical, state: 'READY' });
  });

  it('keeps canonical actions private from mutating stage hooks', async () => {
    let snapshotWasFrozen = false;
    const sandbox = await createSandbox({
      root,
      hooks: {
        onStage(stage, payload) {
          if (stage !== 'action:prepared') return;
          snapshotWasFrozen =
            Object.isFrozen(payload.action) &&
            Object.isFrozen(payload.transaction) &&
            Object.isFrozen(payload.transaction.actions);
          try {
            payload.action.content = 'tampered\n';
          } catch {}
          try {
            payload.transaction.actions[1].path = 'wrong.txt';
          } catch {}
        },
      },
    });

    await sandbox.execute([
      { type: 'create', path: 'a.txt', content: 'approved\n' },
      { type: 'create', path: 'b.txt', content: 'second\n' },
    ]);
    expect(snapshotWasFrozen).toBe(true);
    expect(await readFile(path.join(root, 'a.txt'), 'utf8')).toBe('approved\n');
    expect(await readFile(path.join(root, 'b.txt'), 'utf8')).toBe('second\n');
    await expect(access(path.join(root, 'wrong.txt'))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('enforces the four-state transition contract', async () => {
    const sandbox = await createSandbox({ root });
    await expect(sandbox.returnToBaseline()).rejects.toBeInstanceOf(StateError);
    await expect(sandbox.reset()).rejects.toBeInstanceOf(StateError);

    await sandbox.suspend();
    await expect(sandbox.execute([{ type: 'create', path: 'x.txt', content: 'x' }])).rejects.toBeInstanceOf(
      StateError,
    );
    await expect(sandbox.suspend()).resolves.toMatchObject({ state: 'SUSPENDED' });
  });

  it('suspends on a failed hash precondition without changing the existing file', async () => {
    const sandbox = await createSandbox({ root });
    await sandbox.execute([{ type: 'create', path: 'a.txt', content: 'original' }]);

    await expect(
      sandbox.execute([
        {
          type: 'update',
          path: 'a.txt',
          content: 'replacement',
          expectedSha256: sha256('different'),
        },
      ]),
    ).rejects.toBeInstanceOf(PreconditionError);

    expect(await sandbox.status()).toMatchObject({ state: 'SUSPENDED' });
    expect(await readFile(path.join(root, 'a.txt'), 'utf8')).toBe('original');
    expect(await sandbox.recover()).toMatchObject({ state: 'SUSPENDED' });
    await sandbox.returnToBaseline();
    await sandbox.reset();
    expect(await readdir(root)).toEqual(['.bas']);
  });

  it('rejects path escape before writing outside the sandbox', async () => {
    const sandbox = await createSandbox({ root });
    await expect(
      sandbox.execute([{ type: 'create', path: '../outside.txt', content: 'escape' }]),
    ).rejects.toBeInstanceOf(PathEscapeError);

    await expect(access(path.join(parent, 'outside.txt'))).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await sandbox.status()).toMatchObject({ state: 'SUSPENDED' });
  });

  it('does not overwrite an existing target with create', async () => {
    const sandbox = await createSandbox({ root });
    await sandbox.execute([{ type: 'create', path: 'a.txt', content: 'first' }]);
    await expect(
      sandbox.execute([{ type: 'create', path: 'a.txt', content: 'second' }]),
    ).rejects.toBeInstanceOf(PreconditionError);
    expect(await readFile(path.join(root, 'a.txt'), 'utf8')).toBe('first');
  });

  it('rejects unsupported action fields and empty transactions', async () => {
    const sandbox = await createSandbox({ root });
    await expect(sandbox.execute([])).rejects.toBeInstanceOf(InvalidActionError);
    await sandbox.returnToBaseline();
    await sandbox.reset();

    await expect(
      sandbox.execute([{ type: 'create', path: 'a.txt', content: 'x', shell: true }]),
    ).rejects.toBeInstanceOf(InvalidActionError);
  });

  it('rolls back earlier actions when a later action in the same transaction fails', async () => {
    const sandbox = await createSandbox({ root });
    await sandbox.execute([{ type: 'create', path: 'a.txt', content: 'original' }]);

    await expect(
      sandbox.execute([
        { type: 'create', path: 'partial.txt', content: 'temporary' },
        {
          type: 'update',
          path: 'a.txt',
          content: 'replacement',
          expectedSha256: sha256('wrong'),
        },
      ]),
    ).rejects.toBeInstanceOf(PreconditionError);

    expect(await sandbox.status()).toMatchObject({ state: 'SUSPENDED' });
    expect(await readFile(path.join(root, 'a.txt'), 'utf8')).toBe('original');
    expect(await sandbox.recover()).toMatchObject({ state: 'SUSPENDED' });
    await expect(access(path.join(root, 'partial.txt'))).rejects.toMatchObject({ code: 'ENOENT' });
    await sandbox.returnToBaseline();
    await sandbox.reset();
  });

  it('validates optional execution status guards', async () => {
    const sandbox = await createSandbox({ root });
    const actions = [{ type: 'create', path: 'a.txt', content: 'x' }];
    await expect(sandbox.execute(actions, { unexpected: true })).rejects.toBeInstanceOf(InvalidActionError);
    await expect(sandbox.execute(actions, { expectedStatusSha256: 'bad' })).rejects.toBeInstanceOf(
      InvalidActionError,
    );

    const status = await sandbox.status();
    await expect(
      sandbox.execute(actions, { expectedStatusSha256: sha256(JSON.stringify(status)) }),
    ).resolves.toMatchObject({ status: 'COMMITTED' });
  });

  it('requires explicit recovery when an incomplete journal exists', async () => {
    const sandbox = await createSandbox({ root });
    await sandbox.execute([{ type: 'create', path: 'a.txt', content: 'x' }]);
    const journalDirectory = path.join(root, '.bas', 'journal');
    const [journalName] = await readdir(journalDirectory);
    const journalPath = path.join(journalDirectory, journalName);
    const envelope = JSON.parse(await readFile(journalPath, 'utf8'));
    envelope.transaction.status = 'APPLYING';
    envelope.checksum = sha256(JSON.stringify(envelope.transaction));
    await writeFile(journalPath, JSON.stringify(envelope));

    await expect(sandbox.execute([{ type: 'create', path: 'b.txt', content: 'y' }])).rejects.toBeInstanceOf(
      RecoveryError,
    );
  });
});
