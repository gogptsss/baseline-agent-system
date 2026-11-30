import { TaskError } from './errors.mjs';
import { sha256 } from './store.mjs';

const INPUT = 'baseline\n';
const UPDATED_INPUT = 'baseline + one reversible step\n';
const OUTPUT = 'BAS local toy agent\ninput: baseline + one reversible step\n';

export const TOY_TASK_IDS = Object.freeze(['roundtrip']);

export function getToyTask(id = 'roundtrip') {
  if (id !== 'roundtrip') {
    throw new TaskError(`Unknown toy task: ${String(id)}.`);
  }
  return {
    id,
    description: 'Create, update, export, and remove one file inside the sandbox.',
    actions: [
      { type: 'mkdir', path: 'work' },
      { type: 'create', path: 'work/input.txt', content: INPUT },
      {
        type: 'update',
        path: 'work/input.txt',
        content: UPDATED_INPUT,
        expectedSha256: sha256(INPUT),
      },
      { type: 'create', path: 'work/output.txt', content: OUTPUT },
      {
        type: 'delete',
        path: 'work/input.txt',
        expectedSha256: sha256(UPDATED_INPUT),
      },
    ],
  };
}

export async function runToyTask(sandbox, id = 'roundtrip') {
  const task = getToyTask(id);
  return sandbox.execute(task.actions);
}
