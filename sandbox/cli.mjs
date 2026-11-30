import path from 'node:path';
import { constants } from 'node:fs';
import { open, realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { AgentPlanError, BasError, InvalidActionError } from './errors.mjs';
import { executeAgentPlan, prepareAgentPlan } from './agent-adapter.mjs';
import { isPathInside } from './path-policy.mjs';
import { createSandbox, openSandbox } from './runtime.mjs';
import { runToyTask } from './toy-agent.mjs';

const COMMANDS = new Set(['init', 'run', 'plan', 'run-plan', 'status', 'suspend', 'return', 'reset', 'recover']);
const MAX_PLAN_FILE_BYTES = 1_000_000;
const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArguments(argv) {
  let command;
  let root;
  let task = 'roundtrip';
  let file;
  let approval;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (['--root', '--task', '--file', '--approve'].includes(argument)) {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) {
        throw new InvalidActionError(`${argument} requires a value.`);
      }
      if (argument === '--root') root = value;
      else if (argument === '--task') task = value;
      else if (argument === '--file') file = value;
      else approval = value;
      index += 1;
      continue;
    }
    if (!command && !argument.startsWith('--')) {
      command = argument;
      continue;
    }
    throw new InvalidActionError(`Unknown argument: ${argument}.`);
  }

  if (!COMMANDS.has(command)) {
    throw new InvalidActionError('A valid sandbox command is required.');
  }
  if (!root || !path.isAbsolute(root)) {
    throw new InvalidActionError('--root must be an absolute path.');
  }
  if (task !== 'roundtrip') {
    throw new InvalidActionError(`Unknown toy task: ${task}.`);
  }
  if (command !== 'run' && argv.includes('--task')) {
    throw new InvalidActionError('--task is only valid with run.');
  }
  if (command !== 'plan' && command !== 'run-plan' && argv.includes('--file')) {
    throw new InvalidActionError('--file is only valid with plan or run-plan.');
  }
  if ((command === 'plan' || command === 'run-plan') && !file) {
    throw new InvalidActionError('--file is required for plan or run-plan.');
  }
  if (command !== 'run-plan' && argv.includes('--approve')) {
    throw new InvalidActionError('--approve is only valid with run-plan.');
  }
  if (command === 'run-plan' && !approval) {
    throw new AgentPlanError('APPROVAL_REQUIRED', 'run-plan requires --approve with the exact plan digest.');
  }
  return { command, root, task, file, approval };
}

async function assertAllowedRoot(root) {
  let resolved;
  let repository;
  try {
    resolved = await realpath(path.resolve(root));
    repository = await realpath(REPOSITORY_ROOT);
  } catch (error) {
    throw new InvalidActionError('Sandbox root must be an existing directory.', { cause: error });
  }
  if (isPathInside(repository, resolved)) {
    throw new InvalidActionError('Sandbox root cannot be inside the BAS repository.');
  }
  if (isPathInside(resolved, repository)) {
    throw new InvalidActionError('Sandbox root cannot contain the BAS repository.');
  }
  return resolved;
}

async function readPlanFile(file) {
  let handle;
  try {
    handle = await open(file, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  } catch (error) {
    throw new InvalidActionError('Plan file must exist and be readable.', { cause: error });
  }

  let source;
  try {
    const fileStat = await handle.stat();
    if (!fileStat.isFile() || fileStat.size > MAX_PLAN_FILE_BYTES) {
      throw new InvalidActionError('Plan file must be a regular file no larger than 1,000,000 bytes.');
    }
    const buffer = Buffer.alloc(MAX_PLAN_FILE_BYTES + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset);
      if (bytesRead === 0) break;
      offset += bytesRead;
    }
    if (offset > MAX_PLAN_FILE_BYTES) {
      throw new InvalidActionError('Plan file must be no larger than 1,000,000 bytes.');
    }
    source = buffer.subarray(0, offset).toString('utf8');
  } catch (error) {
    if (error instanceof InvalidActionError) throw error;
    throw new InvalidActionError('Plan file must exist and be readable.', { cause: error });
  } finally {
    await handle.close().catch(() => {});
  }

  try {
    return JSON.parse(source);
  } catch (error) {
    throw new AgentPlanError('AGENT_PLAN_INVALID', 'Plan file must contain valid JSON.', { cause: error });
  }
}

export async function main(argv = process.argv.slice(2)) {
  const parsed = parseArguments(argv);
  const { command, task, file, approval } = parsed;
  const root = await assertAllowedRoot(parsed.root);

  if (command === 'init') {
    const sandbox = await createSandbox({ root });
    return { command, result: await sandbox.status() };
  }

  const sandbox = await openSandbox({ root });
  if (command === 'run') {
    return { command, task, result: await runToyTask(sandbox, task) };
  }
  if (command === 'plan' || command === 'run-plan') {
    const proposal = await readPlanFile(file);
    const prepared = await prepareAgentPlan(sandbox, proposal);
    if (command === 'plan') return { command, result: prepared };
    return { command, result: await executeAgentPlan(sandbox, prepared, approval) };
  }
  if (command === 'status') return { command, result: await sandbox.status() };
  if (command === 'suspend') return { command, result: await sandbox.suspend() };
  if (command === 'return') return { command, result: await sandbox.returnToBaseline() };
  if (command === 'reset') return { command, result: await sandbox.reset() };
  return { command, result: await sandbox.recover() };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
    .then((result) => {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    })
    .catch((error) => {
      const payload = {
        error: {
          code: error instanceof BasError ? error.code : 'INTERNAL',
          message: error instanceof BasError ? error.message : 'Unexpected sandbox failure.',
        },
      };
      process.stderr.write(`${JSON.stringify(payload, null, 2)}\n`);
      process.exitCode = 1;
    });
}
