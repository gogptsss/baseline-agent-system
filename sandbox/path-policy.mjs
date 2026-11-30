import path from 'node:path';
import { lstat, realpath } from 'node:fs/promises';
import { InvalidActionError, PathEscapeError } from './errors.mjs';

export const INTERNAL_DIRECTORY = '.bas';
const WINDOWS_RESERVED = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i;
const CONTROL_CHARACTER = /[\u0000-\u001f\u007f]/;
const WINDOWS_DRIVE = /^[a-z]:/i;
const WINDOWS_INVALID_COMPONENT = /[<>:"|?*]/;

export function validateRelativePath(value) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new InvalidActionError('Sandbox paths must be non-empty strings.');
  }
  if (CONTROL_CHARACTER.test(value) || value.includes('\\')) {
    throw new PathEscapeError('Sandbox paths must use POSIX separators and contain no control characters.');
  }
  if (WINDOWS_DRIVE.test(value) || path.posix.isAbsolute(value) || value.startsWith('//')) {
    throw new PathEscapeError('Absolute and drive-qualified sandbox paths are not allowed.');
  }

  const components = value.split('/');
  if (
    components.some(
      (component) =>
        component.length === 0 ||
        component === '.' ||
        component === '..' ||
        component.toLowerCase() === INTERNAL_DIRECTORY,
    )
  ) {
    throw new PathEscapeError('Sandbox paths cannot contain empty, dot, parent, or internal components.');
  }
  if (
    components.some(
      (component) =>
        WINDOWS_RESERVED.test(component) ||
        WINDOWS_INVALID_COMPONENT.test(component) ||
        component.endsWith('.') ||
        component.endsWith(' '),
    )
  ) {
    throw new InvalidActionError('Sandbox paths cannot contain Windows reserved names or trailing dots/spaces.');
  }

  return components;
}

export function isPathInside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

export async function assertSafePath(root, relativePath) {
  validateRelativePath(relativePath);
  if (typeof root !== 'string' || !path.isAbsolute(root)) {
    throw new PathEscapeError('Sandbox root must be an absolute path.');
  }

  const rootStat = await lstat(root);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) {
    throw new PathEscapeError('Sandbox root must be a real directory, not a symbolic link.');
  }

  const realRoot = await realpath(root);
  const components = relativePath.split('/');
  const candidate = path.join(realRoot, ...components);
  if (!isPathInside(realRoot, candidate)) {
    throw new PathEscapeError('Sandbox path resolves outside the allowed root.');
  }

  let current = realRoot;
  for (let index = 0; index < components.length; index += 1) {
    current = path.join(current, components[index]);
    let stat;
    try {
      stat = await lstat(current);
    } catch (error) {
      if (error?.code === 'ENOENT') break;
      throw error;
    }
    if (stat.isSymbolicLink()) {
      throw new PathEscapeError('Sandbox paths cannot traverse symbolic links or junctions.');
    }
    if (index < components.length - 1 && !stat.isDirectory()) {
      throw new InvalidActionError('A sandbox path parent is not a directory.');
    }
  }

  return candidate;
}
