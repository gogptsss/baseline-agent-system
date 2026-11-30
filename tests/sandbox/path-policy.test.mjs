import { mkdtemp, mkdir, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { InvalidActionError, PathEscapeError } from '../../sandbox/errors.mjs';
import { assertSafePath, isPathInside, validateRelativePath } from '../../sandbox/path-policy.mjs';

const temporaryDirectories = [];

async function temporaryDirectory() {
  const directory = await mkdtemp(path.join(tmpdir(), 'bas-path-'));
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe('sandbox relative paths', () => {
  it.each([
    '../outside.txt',
    'work/../../outside.txt',
    '/absolute.txt',
    '//server/share/file.txt',
    'C:/outside.txt',
    'C:\\outside.txt',
    'work\\file.txt',
    '.bas/state.json',
    '.BAS/state.json',
    'work//file.txt',
    'work/./file.txt',
    'work/\u0000file.txt',
  ])('rejects escaping or ambiguous path %s', (value) => {
    expect(() => validateRelativePath(value)).toThrow(PathEscapeError);
  });

  it.each(['CON', 'nul.txt', 'COM1.log', 'COM¹.txt', 'LPT²', 'lpt9', 'name.', 'name ', 'file.txt:stream', 'bad*name'])(
    'rejects Windows-incompatible component %s',
    (value) => {
      expect(() => validateRelativePath(value)).toThrow(InvalidActionError);
    },
  );

  it('accepts deterministic POSIX relative paths', () => {
    expect(validateRelativePath('work/nested/file.txt')).toEqual(['work', 'nested', 'file.txt']);
  });

  it('rejects prefix collisions', () => {
    expect(isPathInside('/tmp/root', '/tmp/root-other/file.txt')).toBe(false);
    expect(isPathInside('/tmp/root', '/tmp/root/file.txt')).toBe(true);
  });

  it('rejects traversal through a junction or symbolic link', async () => {
    const parent = await temporaryDirectory();
    const root = path.join(parent, 'root');
    const outside = path.join(parent, 'outside');
    await mkdir(root);
    await mkdir(outside);
    await symlink(outside, path.join(root, 'link'), process.platform === 'win32' ? 'junction' : 'dir');

    await expect(assertSafePath(root, 'link/secret.txt')).rejects.toBeInstanceOf(PathEscapeError);
  });
});
