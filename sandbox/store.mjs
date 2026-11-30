import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import {
  link,
  lstat,
  mkdir,
  open,
  readFile,
  readdir,
  realpath,
  rename,
  rmdir,
  unlink,
} from 'node:fs/promises';
import { RAC_STATES } from '../src/lib/logic.js';
import {
  InvalidActionError,
  JournalError,
  LockError,
  PreconditionError,
  RecoveryError,
  StateError,
} from './errors.mjs';
import { assertSafePath, INTERNAL_DIRECTORY, isPathInside, validateRelativePath } from './path-policy.mjs';

const STORE_VERSION = 1;
const ACTION_TYPES = new Set(['mkdir', 'create', 'update', 'delete']);
const HASH_PATTERN = /^[a-f0-9]{64}$/;
const INCOMPLETE_STATUSES = new Set(['PREPARED', 'APPLYING', 'ROLLING_BACK']);

export function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function isMissing(error) {
  return error?.code === 'ENOENT';
}

async function syncDirectory(directory) {
  let handle;
  try {
    handle = await open(directory, 'r');
    await handle.sync();
  } catch (error) {
    if (!['EINVAL', 'EISDIR', 'EPERM', 'EACCES', 'ENOTSUP'].includes(error?.code)) {
      throw error;
    }
  } finally {
    await handle?.close().catch(() => {});
  }
}

async function writeAtomicFile(target, content, overwrite, temporaryRoot) {
  const temporary = path.join(temporaryRoot, `.bas-tmp-${process.pid}-${randomUUID()}`);
  let handle;
  try {
    handle = await open(temporary, 'wx');
    await handle.writeFile(content);
    await handle.sync();
    await handle.close();
    handle = undefined;
    if (overwrite) {
      await rename(temporary, target);
    } else {
      await link(temporary, target);
      await unlink(temporary);
    }
    await syncDirectory(path.dirname(target));
  } catch (error) {
    if (!overwrite && error?.code === 'EEXIST') {
      throw new PreconditionError('A create action cannot overwrite an existing path.', { cause: error });
    }
    throw error;
  } finally {
    await handle?.close().catch(() => {});
    await unlink(temporary).catch((error) => {
      if (!isMissing(error)) throw error;
    });
  }
}

async function writeJsonAtomic(target, value, temporaryRoot) {
  await writeAtomicFile(target, `${JSON.stringify(value, null, 2)}\n`, true, temporaryRoot);
}

export function normalizeActionPlan(actions) {
  if (!Array.isArray(actions) || actions.length === 0) {
    throw new InvalidActionError('A transaction requires at least one action.');
  }

  return Array.from(actions, (action) => {
    if (!action || typeof action !== 'object' || Array.isArray(action)) {
      throw new InvalidActionError('Each sandbox action must be an object.');
    }
    const allowedKeys = new Set(['type', 'path', 'content', 'expectedSha256']);
    if (Object.keys(action).some((key) => !allowedKeys.has(key))) {
      throw new InvalidActionError('Sandbox actions contain unsupported fields.');
    }
    if (!ACTION_TYPES.has(action.type)) {
      throw new InvalidActionError(`Unsupported sandbox action type: ${String(action.type)}.`);
    }
    validateRelativePath(action.path);

    if (action.type === 'create' || action.type === 'update') {
      if (typeof action.content !== 'string') {
        throw new InvalidActionError(`${action.type} actions require string content.`);
      }
    } else if ('content' in action) {
      throw new InvalidActionError(`${action.type} actions cannot include content.`);
    }

    if (action.type === 'update' || action.type === 'delete') {
      if (typeof action.expectedSha256 !== 'string' || !HASH_PATTERN.test(action.expectedSha256)) {
        throw new InvalidActionError(`${action.type} actions require an expected SHA-256 hash.`);
      }
    } else if ('expectedSha256' in action) {
      throw new InvalidActionError(`${action.type} actions cannot include an expected hash.`);
    }

    return {
      type: action.type,
      path: action.path,
      ...(action.type === 'create' || action.type === 'update'
        ? { content: action.content }
        : {}),
      ...(action.type === 'update' || action.type === 'delete'
        ? { expectedSha256: action.expectedSha256 }
        : {}),
      stage: 'pending',
    };
  });
}

function freezeHookSnapshot(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeHookSnapshot(child);
    Object.freeze(value);
  }
  return value;
}

function hookSnapshot(transaction, index) {
  const snapshot = structuredClone(transaction);
  return freezeHookSnapshot({ transaction: snapshot, action: snapshot.actions[index], index });
}

function sameSnapshot(current, expected) {
  if (!current || current.kind !== expected.kind) return false;
  if (expected.kind === 'file') return current.sha256 === expected.sha256;
  return true;
}

function processIsAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

export class SandboxStore {
  constructor(root) {
    if (typeof root !== 'string' || !path.isAbsolute(root)) {
      throw new InvalidActionError('Sandbox root must be an absolute path.');
    }
    this.root = root;
    this.internalRoot = path.join(root, INTERNAL_DIRECTORY);
    this.temporaryRoot = path.join(this.internalRoot, 'tmp');
    this.journalRoot = path.join(this.internalRoot, 'journal');
    this.claimsRoot = path.join(this.internalRoot, 'lock-claims');
    this.stateFile = path.join(this.internalRoot, 'state.json');
    this.lockFile = path.join(this.internalRoot, 'lock');
  }

  async validateRoot() {
    const rootStat = await lstat(this.root);
    if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) {
      throw new InvalidActionError('Sandbox root must be a real directory.');
    }
  }

  async pathExists(file) {
    try {
      await lstat(file);
      return true;
    } catch (error) {
      if (isMissing(error)) return false;
      throw error;
    }
  }

  async validateMetadataDirectory(directory, expectedRelative) {
    let stat;
    try {
      stat = await lstat(directory);
    } catch (error) {
      if (isMissing(error)) {
        throw new JournalError(`Sandbox metadata directory is missing: ${expectedRelative}.`, { cause: error });
      }
      throw error;
    }
    if (!stat.isDirectory() || stat.isSymbolicLink()) {
      throw new JournalError(`Sandbox metadata must be a real directory: ${expectedRelative}.`);
    }
    const realRoot = await realpath(this.root);
    const realDirectory = await realpath(directory);
    const relative = path.relative(realRoot, realDirectory).split(path.sep).join('/');
    if (relative.toLowerCase() !== expectedRelative.toLowerCase()) {
      throw new JournalError(`Sandbox metadata resolves outside its expected location: ${expectedRelative}.`);
    }
  }

  async validateMetadataFile(file, label) {
    let stat;
    try {
      stat = await lstat(file);
    } catch (error) {
      if (isMissing(error)) return;
      throw error;
    }
    if (!stat.isFile() || stat.isSymbolicLink()) {
      throw new JournalError(`Sandbox ${label} must be a regular file.`);
    }
  }

  async validateMetadataTree() {
    await this.validateRoot();
    await this.validateMetadataDirectory(this.internalRoot, INTERNAL_DIRECTORY);
    await this.validateMetadataDirectory(this.temporaryRoot, `${INTERNAL_DIRECTORY}/tmp`);
    await this.validateMetadataDirectory(this.journalRoot, `${INTERNAL_DIRECTORY}/journal`);
    await this.validateMetadataDirectory(this.claimsRoot, `${INTERNAL_DIRECTORY}/lock-claims`);
    await this.validateMetadataFile(this.stateFile, 'state');
    await this.validateMetadataFile(this.lockFile, 'lock');
    let entries;
    try {
      entries = await readdir(this.journalRoot);
    } catch (error) {
      throw new JournalError('Sandbox journal directory cannot be inspected.', { cause: error });
    }
    for (const entry of entries) {
      await this.validateMetadataFile(path.join(this.journalRoot, entry), 'journal entry');
    }
  }

  async ensureMetadataDirectory(directory, expectedRelative) {
    try {
      await mkdir(directory);
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
    }
    await this.validateMetadataDirectory(directory, expectedRelative);
  }

  async initialize() {
    await this.validateRoot();

    let internalStat;
    try {
      internalStat = await lstat(this.internalRoot);
    } catch (error) {
      if (!isMissing(error)) throw error;
    }

    if (!internalStat) {
      const entries = await readdir(this.root);
      if (entries.length !== 0) {
        throw new InvalidActionError('A new sandbox root must be empty.');
      }
      await mkdir(this.internalRoot);
    }
    await this.validateMetadataDirectory(this.internalRoot, INTERNAL_DIRECTORY);

    const hasState = await this.pathExists(this.stateFile);
    if (hasState) {
      await this.ensureMetadataDirectory(this.claimsRoot, `${INTERNAL_DIRECTORY}/lock-claims`);
      await this.validateMetadataTree();
      await this.readState();
      return this;
    }

    const rootEntries = await readdir(this.root);
    if (
      rootEntries.length !== 1 ||
      rootEntries[0].toLowerCase() !== INTERNAL_DIRECTORY ||
      (await readdir(this.journalRoot).catch(() => [])).length !== 0
    ) {
      throw new JournalError('Sandbox initialization is incomplete and the root is no longer pristine.');
    }

    await this.ensureMetadataDirectory(this.temporaryRoot, `${INTERNAL_DIRECTORY}/tmp`);
    await this.ensureMetadataDirectory(this.journalRoot, `${INTERNAL_DIRECTORY}/journal`);
    await this.ensureMetadataDirectory(this.claimsRoot, `${INTERNAL_DIRECTORY}/lock-claims`);
    await this.validateMetadataTree();
    await this.clearTemporaryFiles();
    await this.writeState({
      version: STORE_VERSION,
      state: 'READY',
      baseline: { files: {}, directories: [] },
    });
    return this;
  }

  async readState() {
    let value;
    try {
      value = JSON.parse(await readFile(this.stateFile, 'utf8'));
    } catch (error) {
      throw new JournalError('Sandbox state cannot be read.', { cause: error });
    }
    if (
      value?.version !== STORE_VERSION ||
      !RAC_STATES.includes(value.state) ||
      !value.baseline ||
      typeof value.baseline.files !== 'object' ||
      !Array.isArray(value.baseline.directories)
    ) {
      throw new JournalError('Sandbox state has an unsupported or invalid shape.');
    }
    return value;
  }

  async writeState(value) {
    if (!RAC_STATES.includes(value.state)) {
      throw new StateError(`Unknown sandbox state: ${String(value.state)}.`);
    }
    await writeJsonAtomic(this.stateFile, value, this.temporaryRoot);
  }

  async readLock() {
    let text;
    try {
      text = await readFile(this.lockFile, 'utf8');
    } catch (error) {
      if (isMissing(error)) return null;
      return { malformed: true };
    }
    try {
      const lock = JSON.parse(text);
      if (typeof lock.token !== 'string' || !Number.isInteger(lock.pid)) {
        return { malformed: true };
      }
      return lock;
    } catch {
      return { malformed: true };
    }
  }

  async createRecoveryClaim() {
    const token = randomUUID();
    const claim = { pid: process.pid, token, createdAt: new Date().toISOString() };
    await writeAtomicFile(
      path.join(this.claimsRoot, `${token}.json`),
      `${JSON.stringify(claim)}\n`,
      false,
      this.temporaryRoot,
    );
    return token;
  }

  async listRecoveryClaims() {
    let names;
    try {
      names = await readdir(this.claimsRoot);
    } catch (error) {
      throw new LockError('Sandbox recovery claims cannot be read.', { cause: error });
    }
    const claims = [];
    for (const name of names.filter((entry) => entry.endsWith('.json'))) {
      const claimPath = path.join(this.claimsRoot, name);
      await this.validateMetadataFile(claimPath, 'recovery claim');
      try {
        const claim = JSON.parse(await readFile(path.join(this.claimsRoot, name), 'utf8'));
        if (typeof claim.token !== 'string' || !Number.isInteger(claim.pid)) {
          throw new Error('Invalid claim shape.');
        }
        claims.push(claim);
      } catch (error) {
        throw new LockError('Sandbox recovery claim is invalid.', { cause: error });
      }
    }
    return claims;
  }

  async removeRecoveryClaim(token) {
    await unlink(path.join(this.claimsRoot, `${token}.json`)).catch((error) => {
      if (!isMissing(error)) throw error;
    });
  }

  async acquire(allowStale = false) {
    await this.validateMetadataTree();
    let claimToken;
    let staleToken;
    try {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const token = randomUUID();
        const lock = { pid: process.pid, token, createdAt: new Date().toISOString() };
        try {
          await writeAtomicFile(this.lockFile, `${JSON.stringify(lock)}\n`, false, this.temporaryRoot);
          return token;
        } catch (error) {
          if (error?.cause?.code !== 'EEXIST') throw error;
        }

        const current = await this.readLock();
        if (!allowStale) {
          throw new LockError('Sandbox is locked by another process.');
        }
        if (current && !current.malformed && processIsAlive(current.pid)) {
          throw new LockError('Sandbox is locked by another process.');
        }
        if (!claimToken) {
          claimToken = await this.createRecoveryClaim();
        }

        const claims = await this.listRecoveryClaims();
        if (claims.some((claim) => claim.token !== claimToken && processIsAlive(claim.pid))) {
          throw new LockError('Another process is already recovering this sandbox.');
        }

        const verified = await this.readLock();
        if (!verified) continue;
        if (!verified.malformed && processIsAlive(verified.pid)) {
          throw new LockError('Sandbox lock changed to a live owner.');
        }
        const verifiedToken = verified.malformed ? 'malformed' : verified.token;
        if (staleToken && verifiedToken !== staleToken) {
          staleToken = verifiedToken;
          continue;
        }
        staleToken = verifiedToken;
        await unlink(this.lockFile);
      }
      throw new LockError('Sandbox lock could not be acquired.');
    } finally {
      if (claimToken) await this.removeRecoveryClaim(claimToken);
    }
  }

  async release(token) {
    const lock = await this.readLock();
    if (!lock) return;
    if (lock.malformed || lock.token !== token) {
      throw new LockError('Sandbox lock belongs to another process.');
    }
    await unlink(this.lockFile);
  }

  async inspect(relativePath) {
    const absolute = await assertSafePath(this.root, relativePath);
    let stat;
    try {
      stat = await lstat(absolute);
    } catch (error) {
      if (isMissing(error)) return { kind: 'missing' };
      throw error;
    }
    if (stat.isSymbolicLink()) {
      throw new RecoveryError('Sandbox content changed to a symbolic link.');
    }
    if (stat.isDirectory()) return { kind: 'directory' };
    if (!stat.isFile()) {
      throw new RecoveryError('Sandbox content is not a regular file or directory.');
    }
    const content = await readFile(absolute);
    return {
      kind: 'file',
      sha256: sha256(content),
      content: content.toString('base64'),
    };
  }

  async assertPrecondition(action, before) {
    if (action.type === 'mkdir' || action.type === 'create') {
      if (before.kind !== 'missing') {
        throw new PreconditionError(`${action.type} requires a missing target: ${action.path}.`);
      }
      return;
    }
    if (before.kind !== 'file') {
      throw new PreconditionError(`${action.type} requires a regular file: ${action.path}.`);
    }
    if (before.sha256 !== action.expectedSha256) {
      throw new PreconditionError(`SHA-256 precondition failed for ${action.path}.`);
    }
  }

  afterSnapshot(action) {
    if (action.type === 'mkdir') return { kind: 'directory' };
    if (action.type === 'delete') return { kind: 'missing' };
    return { kind: 'file', sha256: sha256(action.content) };
  }

  async applyAction(action) {
    const absolute = await assertSafePath(this.root, action.path);
    if (action.type === 'mkdir') {
      await mkdir(absolute);
      return;
    }
    if (action.type === 'create' || action.type === 'update') {
      await writeAtomicFile(absolute, Buffer.from(action.content, 'utf8'), action.type === 'update', this.temporaryRoot);
      return;
    }
    await unlink(absolute);
  }

  async restoreSnapshot(relativePath, snapshot) {
    const absolute = await assertSafePath(this.root, relativePath);
    const current = await this.inspect(relativePath);
    if (sameSnapshot(current, snapshot)) return;

    if (snapshot.kind === 'missing') {
      if (current.kind === 'file') {
        await unlink(absolute);
      } else if (current.kind === 'directory') {
        try {
          await rmdir(absolute);
        } catch (error) {
          throw new RecoveryError(`Cannot remove non-empty directory during rollback: ${relativePath}.`, {
            cause: error,
          });
        }
      }
      return;
    }

    if (snapshot.kind === 'directory') {
      if (current.kind === 'missing') {
        await mkdir(absolute);
      } else if (current.kind !== 'directory') {
        throw new RecoveryError(`Cannot restore directory over a file: ${relativePath}.`);
      }
      return;
    }

    if (current.kind === 'directory') {
      throw new RecoveryError(`Cannot restore file over a directory: ${relativePath}.`);
    }
    await writeAtomicFile(absolute, Buffer.from(snapshot.content, 'base64'), true, this.temporaryRoot);
  }

  async listTransactions() {
    let names;
    try {
      names = await readdir(this.journalRoot);
    } catch (error) {
      throw new JournalError('Sandbox journal directory cannot be read.', { cause: error });
    }
    const transactions = [];
    for (const name of names.filter((entry) => entry.endsWith('.json')).sort()) {
      let envelope;
      try {
        envelope = JSON.parse(await readFile(path.join(this.journalRoot, name), 'utf8'));
      } catch (error) {
        throw new JournalError(`Sandbox journal entry is invalid: ${name}.`, { cause: error });
      }
      const transaction = envelope?.transaction;
      if (
        envelope?.version !== STORE_VERSION ||
        typeof envelope.checksum !== 'string' ||
        envelope.checksum !== sha256(JSON.stringify(transaction))
      ) {
        throw new JournalError(`Sandbox journal checksum failed: ${name}.`);
      }
      if (
        transaction?.version !== STORE_VERSION ||
        typeof transaction.id !== 'string' ||
        !Number.isInteger(transaction.sequence) ||
        !Array.isArray(transaction.actions) ||
        !['PREPARED', 'APPLYING', 'COMMITTED', 'ROLLING_BACK', 'ROLLED_BACK'].includes(
          transaction.status,
        )
      ) {
        throw new JournalError(`Sandbox journal entry has an invalid shape: ${name}.`);
      }
      transactions.push(transaction);
    }
    return transactions.sort((left, right) => left.sequence - right.sequence);
  }

  async readTransaction(id) {
    if (typeof id !== 'string' || !/^[a-z0-9-]+$/i.test(id)) {
      throw new JournalError('Sandbox transaction id is invalid.');
    }
    const transactions = await this.listTransactions();
    const transaction = transactions.find((entry) => entry.id === id);
    if (!transaction) throw new JournalError(`Sandbox transaction not found: ${id}.`);
    return transaction;
  }

  async writeTransaction(transaction) {
    if (!/^[a-z0-9-]+$/i.test(transaction.id)) {
      throw new JournalError('Sandbox transaction id is invalid.');
    }
    await writeJsonAtomic(
      path.join(this.journalRoot, `${transaction.id}.json`),
      { version: STORE_VERSION, checksum: sha256(JSON.stringify(transaction)), transaction },
      this.temporaryRoot,
    );
  }

  async nextSequence(transactions) {
    return transactions.reduce((maximum, transaction) => Math.max(maximum, transaction.sequence), 0) + 1;
  }

  async createTransaction(actions) {
    const transactions = await this.listTransactions();
    const id = `${Date.now().toString(36)}-${randomUUID()}`;
    const transaction = {
      version: STORE_VERSION,
      id,
      sequence: await this.nextSequence(transactions),
      status: 'PREPARED',
      actions: normalizeActionPlan(actions),
    };
    await this.writeTransaction(transaction);
    return transaction;
  }

  async commitAction(transaction, index, hooks) {
    const action = transaction.actions[index];
    const before = await this.inspect(action.path);
    await this.assertPrecondition(action, before);
    action.before = before;
    action.after = this.afterSnapshot(action);
    action.stage = 'prepared';
    transaction.status = 'APPLYING';
    await this.writeTransaction(transaction);
    await hooks?.onStage?.('action:prepared', hookSnapshot(transaction, index));

    await this.applyAction(action);
    action.stage = 'applied';
    await this.writeTransaction(transaction);
    await hooks?.onStage?.('action:applied', hookSnapshot(transaction, index));
  }

  async finishTransaction(transaction) {
    transaction.status = 'COMMITTED';
    await this.writeTransaction(transaction);
  }

  async rollbackTransaction(transaction, hooks) {
    if (transaction.status === 'ROLLED_BACK') return transaction;
    transaction.status = 'ROLLING_BACK';
    await this.writeTransaction(transaction);

    for (let index = transaction.actions.length - 1; index >= 0; index -= 1) {
      const action = transaction.actions[index];
      if (action.stage === 'pending' || action.rollbackStage === 'done') continue;
      action.rollbackStage = 'prepared';
      await this.writeTransaction(transaction);
      await hooks?.onStage?.('rollback:prepared', hookSnapshot(transaction, index));

      const current = await this.inspect(action.path);
      if (!sameSnapshot(current, action.before) && !sameSnapshot(current, action.after)) {
        throw new RecoveryError(`Sandbox content matches neither before nor after state: ${action.path}.`);
      }
      await this.restoreSnapshot(action.path, action.before);
      action.rollbackStage = 'done';
      await this.writeTransaction(transaction);
      await hooks?.onStage?.('rollback:applied', hookSnapshot(transaction, index));
    }

    transaction.status = 'ROLLED_BACK';
    await this.writeTransaction(transaction);
    return transaction;
  }

  async rollbackIncomplete(hooks) {
    const transactions = await this.listTransactions();
    for (let index = transactions.length - 1; index >= 0; index -= 1) {
      const transaction = transactions[index];
      if (INCOMPLETE_STATUSES.has(transaction.status)) {
        await this.rollbackTransaction(transaction, hooks);
      }
    }
    return transactions;
  }

  async rollbackAll(hooks) {
    const transactions = await this.listTransactions();
    for (let index = transactions.length - 1; index >= 0; index -= 1) {
      const transaction = transactions[index];
      if (transaction.status !== 'ROLLED_BACK') {
        await this.rollbackTransaction(transaction, hooks);
      }
    }
    return transactions;
  }

  async purgeRolledBackTransactions() {
    const transactions = await this.listTransactions();
    for (const transaction of transactions) {
      if (transaction.status === 'ROLLED_BACK') {
        await unlink(path.join(this.journalRoot, `${transaction.id}.json`));
      }
    }
    await this.clearTemporaryFiles();
  }

  async purgeTransactions() {
    const transactions = await this.listTransactions();
    if (transactions.some((transaction) => transaction.status !== 'ROLLED_BACK')) {
      throw new RecoveryError('Only fully rolled-back transactions can be purged.');
    }
    await this.purgeRolledBackTransactions();
  }

  async clearTemporaryFiles() {
    await this.validateMetadataTree();
    let entries;
    try {
      entries = await readdir(this.temporaryRoot);
    } catch (error) {
      if (isMissing(error)) return;
      throw error;
    }
    for (const entry of entries) {
      const target = path.join(this.temporaryRoot, entry);
      const stat = await lstat(target);
      if (stat.isDirectory()) {
        throw new RecoveryError('Unexpected directory in sandbox temporary storage.');
      }
      await unlink(target);
    }
  }

  async scanWorkspace() {
    await this.validateMetadataTree();
    const realRoot = await realpath(this.root);
    const realInternal = await realpath(this.internalRoot);
    const files = {};
    const directories = [];

    async function walk(directory) {
      const entries = await readdir(directory, { withFileTypes: true });
      for (const entry of entries) {
        const absolute = path.join(directory, entry.name);
        if (directory === realRoot && entry.name.toLowerCase() === INTERNAL_DIRECTORY) {
          if ((await realpath(absolute)) !== realInternal) {
            throw new RecoveryError('Sandbox workspace contains a reserved metadata alias.');
          }
          continue;
        }
        const stat = await lstat(absolute);
        if (stat.isSymbolicLink()) {
          throw new RecoveryError('Sandbox workspace cannot contain symbolic links.');
        }
        const relative = path.relative(realRoot, absolute).split(path.sep).join('/');
        if (
          !isPathInside(realRoot, absolute) ||
          relative.split('/')[0].toLowerCase() === INTERNAL_DIRECTORY
        ) {
          throw new RecoveryError('Sandbox workspace contains an invalid path.');
        }
        if (stat.isDirectory()) {
          directories.push(relative);
          await walk(absolute);
        } else if (stat.isFile()) {
          files[relative] = sha256(await readFile(absolute));
        } else {
          throw new RecoveryError('Sandbox workspace contains a special file.');
        }
      }
    }

    await walk(realRoot);
    directories.sort();
    return { files, directories };
  }

  async verifyBaseline() {
    const state = await this.readState();
    const current = await this.scanWorkspace();
    const expectedFiles = Object.keys(state.baseline.files).sort();
    const currentFiles = Object.keys(current.files).sort();
    const filesMatch =
      expectedFiles.length === currentFiles.length &&
      expectedFiles.every(
        (file, index) => file === currentFiles[index] && state.baseline.files[file] === current.files[file],
      );
    const expectedDirectories = [...state.baseline.directories].sort();
    const directoriesMatch =
      expectedDirectories.length === current.directories.length &&
      expectedDirectories.every((directory, index) => directory === current.directories[index]);
    if (!filesMatch || !directoriesMatch) {
      throw new RecoveryError('Sandbox workspace does not match its baseline.');
    }
    return current;
  }

  async status() {
    const state = await this.readState();
    const transactions = await this.listTransactions();
    return {
      root: this.root,
      state: state.state,
      transactions: transactions.map(({ id, sequence, status, actions }) => ({
        id,
        sequence,
        status,
        actions: actions.map(({ type, path, stage, rollbackStage }) => ({
          type,
          path,
          stage,
          ...(rollbackStage ? { rollbackStage } : {}),
        })),
      })),
    };
  }
}
