import path from 'node:path';
import { realpath } from 'node:fs/promises';
import { RAC_STATES } from '../src/lib/logic.js';
import { InvalidActionError, PreconditionError, RecoveryError, StateError } from './errors.mjs';
import { SandboxStore, sha256 } from './store.mjs';

async function withLock(store, allowStale, operation) {
  const token = await store.acquire(allowStale);
  try {
    return await operation();
  } finally {
    await store.release(token);
  }
}

async function canonicalRoot(root) {
  if (typeof root !== 'string' || !path.isAbsolute(root)) {
    throw new InvalidActionError('Sandbox root must be an absolute path.');
  }
  try {
    return await realpath(root);
  } catch (error) {
    throw new InvalidActionError('Sandbox root must be an existing directory.', { cause: error });
  }
}

export class SandboxRuntime {
  constructor(store, hooks = {}) {
    this.store = store;
    this.hooks = hooks;
  }

  async execute(actions, options = {}) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      throw new InvalidActionError('Sandbox execution options must be an object.');
    }
    const allowedOptions = new Set(['expectedStatusSha256']);
    if (Object.keys(options).some((key) => !allowedOptions.has(key))) {
      throw new InvalidActionError('Sandbox execution options contain unsupported fields.');
    }
    const { expectedStatusSha256 } = options;
    if (
      expectedStatusSha256 !== undefined &&
      (typeof expectedStatusSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(expectedStatusSha256))
    ) {
      throw new InvalidActionError('expectedStatusSha256 must be a SHA-256 digest.');
    }

    return withLock(this.store, false, async () => {
      const state = await this.store.readState();
      if (state.state !== 'READY') {
        throw new StateError(`Actions can only execute in READY, not ${state.state}.`);
      }
      const transactions = await this.store.listTransactions();
      if (transactions.some((transaction) => ['PREPARED', 'APPLYING', 'ROLLING_BACK'].includes(transaction.status))) {
        throw new RecoveryError('An incomplete transaction requires explicit recovery.');
      }
      if (
        expectedStatusSha256 !== undefined &&
        sha256(JSON.stringify(await this.store.status())) !== expectedStatusSha256
      ) {
        throw new PreconditionError('Sandbox status changed after the local plan was approved.');
      }

      try {
        const transaction = await this.store.createTransaction(actions);
        for (let index = 0; index < transaction.actions.length; index += 1) {
          await this.store.commitAction(transaction, index, this.hooks);
        }
        await this.store.finishTransaction(transaction);
        return {
          id: transaction.id,
          sequence: transaction.sequence,
          status: transaction.status,
          actions: transaction.actions.map(({ type, path }) => ({ type, path })),
        };
      } catch (error) {
        const current = await this.store.readState();
        if (current.state === 'READY') {
          await this.store.writeState({ ...current, state: 'SUSPENDED' });
        }
        throw error;
      }
    });
  }

  async suspend() {
    return withLock(this.store, false, async () => {
      const state = await this.store.readState();
      if (state.state === 'SUSPENDED') return this.store.status();
      if (state.state !== 'READY') {
        throw new StateError(`Cannot suspend from ${state.state}.`);
      }
      await this.store.writeState({ ...state, state: 'SUSPENDED' });
      return this.store.status();
    });
  }

  async returnToBaseline() {
    return withLock(this.store, false, async () => {
      const state = await this.store.readState();
      if (state.state !== 'SUSPENDED') {
        throw new StateError(`Return requires SUSPENDED, not ${state.state}.`);
      }
      await this.store.writeState({ ...state, state: 'RETURN' });
      try {
        await this.store.rollbackAll(this.hooks);
        await this.store.verifyBaseline();
        await this.store.writeState({ ...(await this.store.readState()), state: 'RESET' });
        return this.store.status();
      } catch (error) {
        const current = await this.store.readState();
        if (current.state !== 'RETURN') {
          await this.store.writeState({ ...current, state: 'RETURN' });
        }
        throw error;
      }
    });
  }

  async reset() {
    return withLock(this.store, false, async () => {
      const state = await this.store.readState();
      if (state.state !== 'RESET') {
        throw new StateError(`Reset requires RESET, not ${state.state}.`);
      }
      await this.store.verifyBaseline();
      await this.store.purgeTransactions();
      await this.store.writeState({ ...state, state: 'READY' });
      return this.store.status();
    });
  }

  async recover() {
    return withLock(this.store, true, async () => {
      await this.store.clearTemporaryFiles();
      const state = await this.store.readState();
      if (!RAC_STATES.includes(state.state)) {
        throw new StateError(`Unknown sandbox state: ${String(state.state)}.`);
      }

      if (state.state === 'RETURN') {
        await this.store.rollbackAll(this.hooks);
        await this.store.verifyBaseline();
        await this.store.writeState({ ...(await this.store.readState()), state: 'RESET' });
      } else if (state.state === 'RESET') {
        await this.store.verifyBaseline();
        await this.store.purgeTransactions();
        await this.store.writeState({ ...state, state: 'READY' });
      } else {
        await this.store.rollbackIncomplete(this.hooks);
        await this.store.purgeRolledBackTransactions();
      }
      return this.store.status();
    });
  }

  async status() {
    return withLock(this.store, false, () => this.store.status());
  }
}

export async function createSandbox(options) {
  if (!options || typeof options !== 'object') {
    throw new StateError('createSandbox requires an options object.');
  }
  const store = await new SandboxStore(await canonicalRoot(options.root)).initialize();
  return new SandboxRuntime(store, options.hooks);
}

export async function openSandbox(options) {
  if (!options || typeof options !== 'object') {
    throw new StateError('openSandbox requires an options object.');
  }
  const store = new SandboxStore(await canonicalRoot(options.root));
  await store.validateRoot();
  await store.validateMetadataTree();
  await store.readState();
  return new SandboxRuntime(store, options.hooks);
}
