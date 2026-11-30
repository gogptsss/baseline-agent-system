import path from 'node:path';
import { AgentPlanError, RecoveryError, StateError } from './errors.mjs';
import { normalizeActionPlan, sha256 } from './store.mjs';

export const AGENT_PLAN_VERSION = 1;
export const LOCAL_AGENT_MODE = 'local-manual';
const HASH_PATTERN = /^[a-f0-9]{64}$/;
const INCOMPLETE_STATUSES = new Set(['PREPARED', 'APPLYING', 'ROLLING_BACK']);

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength;
}

function publicActions(actions) {
  return normalizeActionPlan(actions).map(({ stage, ...action }) => action);
}

function normalizeProposal(proposal) {
  if (!isRecord(proposal)) {
    throw new AgentPlanError('AGENT_PLAN_INVALID', 'A local agent plan must be an object.');
  }
  const allowedKeys = new Set(['id', 'description', 'actions']);
  if (Object.keys(proposal).some((key) => !allowedKeys.has(key))) {
    throw new AgentPlanError('AGENT_PLAN_INVALID', 'Local agent plans contain unsupported fields.');
  }
  if (!isNonEmptyString(proposal.id, 256)) {
    throw new AgentPlanError('AGENT_PLAN_INVALID', 'A local agent plan requires an id.');
  }
  if (
    proposal.description !== undefined &&
    (typeof proposal.description !== 'string' || proposal.description.length > 4096)
  ) {
    throw new AgentPlanError('AGENT_PLAN_INVALID', 'Plan description must be a short string.');
  }
  return {
    id: proposal.id,
    description: proposal.description ?? '',
    actions: publicActions(proposal.actions),
  };
}

function planCore(plan) {
  return {
    version: AGENT_PLAN_VERSION,
    mode: LOCAL_AGENT_MODE,
    id: plan.id,
    description: plan.description,
    root: plan.root,
    statusSha256: plan.statusSha256,
    actions: plan.actions,
  };
}

function digestPlan(plan) {
  return sha256(JSON.stringify(planCore(plan)));
}

function summarize(actions) {
  const counts = { mkdir: 0, create: 0, update: 0, delete: 0 };
  for (const action of actions) counts[action.type] += 1;
  return {
    actionCount: actions.length,
    counts,
    paths: actions.map((action) => action.path),
  };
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

function normalizePreparedPlan(prepared) {
  if (!isRecord(prepared)) {
    throw new AgentPlanError('AGENT_PLAN_INVALID', 'A prepared local agent plan must be an object.');
  }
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
  if (Object.keys(prepared).some((key) => !allowedKeys.has(key))) {
    throw new AgentPlanError('AGENT_PLAN_INVALID', 'Prepared local agent plans contain unsupported fields.');
  }
  if (prepared.version !== AGENT_PLAN_VERSION || prepared.mode !== LOCAL_AGENT_MODE) {
    throw new AgentPlanError('AGENT_PLAN_INVALID', 'Prepared local agent plan version or mode is invalid.');
  }
  if (!isNonEmptyString(prepared.id, 256)) {
    throw new AgentPlanError('AGENT_PLAN_INVALID', 'Prepared local agent plan id is invalid.');
  }
  if (
    typeof prepared.description !== 'string' ||
    prepared.description.length > 4096 ||
    typeof prepared.root !== 'string' ||
    !path.isAbsolute(prepared.root) ||
    typeof prepared.statusSha256 !== 'string' ||
    !HASH_PATTERN.test(prepared.statusSha256) ||
    (prepared.summary !== undefined && !isRecord(prepared.summary))
  ) {
    throw new AgentPlanError('AGENT_PLAN_INVALID', 'Prepared local agent plan fields are invalid.');
  }

  const plan = {
    version: AGENT_PLAN_VERSION,
    mode: LOCAL_AGENT_MODE,
    id: prepared.id,
    description: prepared.description,
    root: prepared.root,
    statusSha256: prepared.statusSha256,
    actions: publicActions(prepared.actions),
  };
  const digest = digestPlan(plan);
  if (typeof prepared.digest !== 'string' || !HASH_PATTERN.test(prepared.digest)) {
    throw new AgentPlanError('AGENT_PLAN_INVALID', 'Prepared local agent plan digest is invalid.');
  }
  if (prepared.digest !== digest) {
    throw new AgentPlanError('PLAN_MISMATCH', 'Prepared local agent plan content does not match its digest.');
  }
  if (prepared.summary !== undefined && !summaryMatches(prepared.summary, summarize(plan.actions))) {
    throw new AgentPlanError('PLAN_MISMATCH', 'Prepared local agent plan summary does not match its actions.');
  }
  return { ...plan, digest };
}

export async function prepareAgentPlan(sandbox, proposal) {
  if (!sandbox || typeof sandbox.status !== 'function' || typeof sandbox.execute !== 'function') {
    throw new AgentPlanError('AGENT_PLAN_INVALID', 'A sandbox runtime is required.');
  }
  const normalized = normalizeProposal(proposal);
  const status = await sandbox.status();
  if (status.state !== 'READY') {
    throw new StateError(`Local agent plans can only be prepared in READY, not ${status.state}.`);
  }
  if (status.transactions.some((transaction) => INCOMPLETE_STATUSES.has(transaction.status))) {
    throw new RecoveryError('An incomplete transaction requires explicit recovery.');
  }

  const plan = {
    version: AGENT_PLAN_VERSION,
    mode: LOCAL_AGENT_MODE,
    id: normalized.id,
    description: normalized.description,
    root: status.root,
    statusSha256: sha256(JSON.stringify(status)),
    actions: normalized.actions,
  };
  return {
    ...plan,
    digest: digestPlan(plan),
    summary: summarize(plan.actions),
  };
}

export async function executeAgentPlan(sandbox, prepared, approval) {
  if (typeof approval !== 'string' || !HASH_PATTERN.test(approval)) {
    throw new AgentPlanError('APPROVAL_REQUIRED', 'Explicit approval requires the exact plan SHA-256 digest.');
  }
  const plan = normalizePreparedPlan(prepared);
  if (approval !== plan.digest) {
    throw new AgentPlanError('APPROVAL_REQUIRED', 'Approval does not match the current local agent plan digest.');
  }
  const result = await sandbox.execute(plan.actions, { expectedStatusSha256: plan.statusSha256 });
  return { planId: plan.id, digest: plan.digest, result };
}
