const STATES = new Set(['READY', 'SUSPENDED', 'RETURN', 'RESET']);
const TRANSACTION_STATUSES = new Set([
  'PREPARED',
  'APPLYING',
  'COMMITTED',
  'ROLLING_BACK',
  'ROLLED_BACK',
]);
const ACTION_TYPES = new Set(['mkdir', 'create', 'update', 'delete']);
const ACTION_STAGES = new Set(['pending', 'prepared', 'applied']);
const ROLLBACK_STAGES = new Set(['prepared', 'done']);
const HASH_PATTERN = /^[a-f0-9]{64}$/;
const CONTROL_CHARACTER = /[\u0000-\u001f\u007f]/;
const WINDOWS_RESERVED = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i;
const WINDOWS_DRIVE = /^[a-z]:/i;
const WINDOWS_ABSOLUTE_ROOT = /^(?:[a-z]:[\\/]|\\\\[^\\]+\\[^\\]+)/i;
const WINDOWS_INVALID_COMPONENT = /[<>:"|?*]/;
export const SANDBOX_AUDIT_MAX_INPUT_LENGTH = 200_000;

export class SandboxAuditError extends Error {
  constructor(code) {
    super(code);
    this.name = 'SandboxAuditError';
    this.code = code;
  }
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value, maxLength = 4096) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength;
}

function isValidPlanPath(value) {
  if (typeof value !== 'string' || value.length === 0) return false;
  if (CONTROL_CHARACTER.test(value) || value.includes('\\') || WINDOWS_DRIVE.test(value) || value.startsWith('/')) {
    return false;
  }
  return value.split('/').every((component) => (
    component.length > 0 &&
    component !== '.' &&
    component !== '..' &&
    component.toLowerCase() !== '.bas' &&
    !WINDOWS_RESERVED.test(component) &&
    !WINDOWS_INVALID_COMPONENT.test(component) &&
    !component.endsWith('.') &&
    !component.endsWith(' ')
  ));
}

function isAbsolutePlanRoot(value) {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    (value.startsWith('/') || WINDOWS_ABSOLUTE_ROOT.test(value))
  );
}

function normalizePlanAction(action) {
  if (!isRecord(action) || !ACTION_TYPES.has(action.type) || !isValidPlanPath(action.path)) {
    throw new SandboxAuditError('INVALID_PLAN_ACTION');
  }
  const allowedKeys = new Set(['type', 'path', 'content', 'expectedSha256']);
  if (Object.keys(action).some((key) => !allowedKeys.has(key))) {
    throw new SandboxAuditError('INVALID_PLAN_ACTION');
  }
  if (action.type === 'create' || action.type === 'update') {
    if (typeof action.content !== 'string') throw new SandboxAuditError('INVALID_PLAN_ACTION');
  } else if ('content' in action) {
    throw new SandboxAuditError('INVALID_PLAN_ACTION');
  }
  if (action.type === 'update' || action.type === 'delete') {
    if (typeof action.expectedSha256 !== 'string' || !HASH_PATTERN.test(action.expectedSha256)) {
      throw new SandboxAuditError('INVALID_PLAN_ACTION');
    }
  } else if ('expectedSha256' in action) {
    throw new SandboxAuditError('INVALID_PLAN_ACTION');
  }
  return {
    type: action.type,
    path: action.path,
    ...(action.type === 'create' || action.type === 'update' ? { content: action.content } : {}),
    ...(action.type === 'update' || action.type === 'delete'
      ? { expectedSha256: action.expectedSha256 }
      : {}),
  };
}

function summarize(actions) {
  const counts = { mkdir: 0, create: 0, update: 0, delete: 0 };
  for (const action of actions) counts[action.type] += 1;
  return { actionCount: actions.length, counts, paths: actions.map((action) => action.path) };
}

function summaryMatches(value, expected) {
  return (
    isRecord(value) &&
    Object.keys(value).length === 3 &&
    value.actionCount === expected.actionCount &&
    isRecord(value.counts) &&
    Object.keys(value.counts).length === 4 &&
    Object.entries(expected.counts).every(([type, count]) => value.counts[type] === count) &&
    Array.isArray(value.paths) &&
    value.paths.length === expected.paths.length &&
    value.paths.every((entry, index) => entry === expected.paths[index])
  );
}

async function sha256Text(value) {
  if (!globalThis.crypto?.subtle || typeof TextEncoder === 'undefined') {
    throw new SandboxAuditError('DIGEST_UNAVAILABLE');
  }
  const bytes = new TextEncoder().encode(value);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function parsePlan(value, source) {
  if (!isRecord(value)) throw new SandboxAuditError('INVALID_PLAN');
  const allowedKeys = new Set([
    'version',
    'mode',
    'id',
    'description',
    'root',
    'statusSha256',
    'actions',
    'digest',
    'summary',
  ]);
  if (
    Object.keys(value).some((key) => !allowedKeys.has(key)) ||
    value.version !== 1 ||
    value.mode !== 'local-manual' ||
    !isNonEmptyString(value.id, 256) ||
    typeof value.description !== 'string' ||
    value.description.length > 4096 ||
    !isAbsolutePlanRoot(value.root) ||
    typeof value.statusSha256 !== 'string' ||
    !HASH_PATTERN.test(value.statusSha256) ||
    !Array.isArray(value.actions) ||
    value.actions.length === 0 ||
    typeof value.digest !== 'string' ||
    !HASH_PATTERN.test(value.digest)
  ) {
    throw new SandboxAuditError('INVALID_PLAN');
  }

  const actions = Array.from(value.actions, normalizePlanAction);
  const plan = {
    version: 1,
    mode: 'local-manual',
    id: value.id,
    description: value.description,
    root: value.root,
    statusSha256: value.statusSha256,
    actions,
  };
  if ((await sha256Text(JSON.stringify(plan))) !== value.digest) {
    throw new SandboxAuditError('PLAN_DIGEST_MISMATCH');
  }
  const summary = summarize(actions);
  if (!summaryMatches(value.summary, summary)) {
    throw new SandboxAuditError('PLAN_SUMMARY_MISMATCH');
  }
  return { kind: 'plan', source, ...plan, digest: value.digest, summary, digestVerified: true };
}

function parseStatus(value, source) {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value.root) ||
    !STATES.has(value.state) ||
    !Array.isArray(value.transactions)
  ) {
    throw new SandboxAuditError('INVALID_STATUS');
  }

  const sequences = new Set();
  const ids = new Set();
  const transactions = value.transactions.map((transaction) => {
    if (
      !isRecord(transaction) ||
      !isNonEmptyString(transaction.id, 256) ||
      !Number.isInteger(transaction.sequence) ||
      transaction.sequence < 1 ||
      !TRANSACTION_STATUSES.has(transaction.status) ||
      !Array.isArray(transaction.actions) ||
      transaction.actions.length === 0
    ) {
      throw new SandboxAuditError('INVALID_TRANSACTION');
    }
    if (sequences.has(transaction.sequence)) throw new SandboxAuditError('DUPLICATE_SEQUENCE');
    if (ids.has(transaction.id)) throw new SandboxAuditError('DUPLICATE_ID');
    sequences.add(transaction.sequence);
    ids.add(transaction.id);

    const actions = transaction.actions.map((action) => {
      if (
        !isRecord(action) ||
        !ACTION_TYPES.has(action.type) ||
        !isNonEmptyString(action.path) ||
        !ACTION_STAGES.has(action.stage) ||
        (action.rollbackStage !== undefined && !ROLLBACK_STAGES.has(action.rollbackStage))
      ) {
        throw new SandboxAuditError('INVALID_ACTION');
      }
      return {
        type: action.type,
        path: action.path,
        stage: action.stage,
        ...(action.rollbackStage ? { rollbackStage: action.rollbackStage } : {}),
      };
    });
    return { id: transaction.id, sequence: transaction.sequence, status: transaction.status, actions };
  });

  transactions.sort((left, right) => left.sequence - right.sequence);
  return { kind: 'status', source, root: value.root, state: value.state, transactions };
}

export async function parseSandboxAuditInput(input) {
  if (typeof input !== 'string' || input.trim().length === 0) {
    throw new SandboxAuditError('EMPTY_INPUT');
  }
  if (input.length > SANDBOX_AUDIT_MAX_INPUT_LENGTH) {
    throw new SandboxAuditError('INPUT_TOO_LARGE');
  }

  let payload;
  try {
    payload = JSON.parse(input);
  } catch {
    throw new SandboxAuditError('INVALID_JSON');
  }

  if (isRecord(payload) && Object.prototype.hasOwnProperty.call(payload, 'result')) {
    if (payload.command === 'status') return parseStatus(payload.result, 'cli');
    if (payload.command === 'plan') return parsePlan(payload.result, 'cli');
    throw new SandboxAuditError('INVALID_STATUS');
  }
  if (isRecord(payload) && (payload.mode === 'local-manual' || ('digest' in payload && 'actions' in payload))) {
    return parsePlan(payload, 'runtime');
  }
  return parseStatus(payload, 'runtime');
}
