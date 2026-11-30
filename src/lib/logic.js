export const RAC_STATES = Object.freeze([
  'SUSPENDED',
  'RETURN',
  'RESET',
  'READY',
]);

/**
 * Advance the local N-1-0 simulation. READY begins a new protocol cycle.
 * This function never performs an external agent action.
 */
export function getNextRacState(currentState) {
  const index = RAC_STATES.indexOf(currentState);
  if (index === -1) {
    throw new RangeError(`Unknown RAC state: ${currentState}`);
  }
  return RAC_STATES[(index + 1) % RAC_STATES.length];
}

export const Z_SCALE_ITEM_COUNT = 10;
export const Z_SCALE_MIN = 1;
export const Z_SCALE_MAX = 5;

export function getZScaleLevel(total) {
  if (!Number.isFinite(total)) {
    throw new TypeError('Z Scale total must be a finite number.');
  }
  if (total >= 42) return 'high';
  if (total >= 32) return 'mid';
  return 'low';
}

/** Calculate the unvalidated 10-item self-assessment demo. */
export function calculateZScale(answers) {
  if (
    !Array.isArray(answers) ||
    answers.length !== Z_SCALE_ITEM_COUNT ||
    answers.some(
      (answer) =>
        !Number.isInteger(answer) ||
        answer < Z_SCALE_MIN ||
        answer > Z_SCALE_MAX,
    )
  ) {
    throw new RangeError('Z Scale requires exactly 10 integer answers from 1 to 5.');
  }

  const total = answers.reduce((sum, answer) => sum + answer, 0);
  const average = Number((total / Z_SCALE_ITEM_COUNT).toFixed(2));
  return { total, average, level: getZScaleLevel(total) };
}

export const CLAIM_STATUSES = Object.freeze([
  'Draft',
  'Under Test',
  'Survived',
  'Falsified',
]);

const allowedClaimTransitions = new Set([
  'Draft->Under Test',
  'Under Test->Draft',
  'Under Test->Survived',
  'Under Test->Falsified',
  'Survived->Draft',
  'Survived->Falsified',
  'Falsified->Draft',
]);

export function isClaimStatus(status) {
  return CLAIM_STATUSES.includes(status);
}

/** Self-transitions are allowed; unsupported or unknown states are rejected. */
export function canTransitionClaim(from, to) {
  if (!isClaimStatus(from) || !isClaimStatus(to)) return false;
  if (from === to) return true;
  return allowedClaimTransitions.has(`${from}->${to}`);
}

export function calculateGovernanceScores(consistency, reversibility, recursion) {
  const values = [consistency, reversibility, recursion];
  if (values.some((value) => !Number.isFinite(value) || value < 0 || value > 100)) {
    throw new RangeError('Governance inputs must be finite values from 0 to 100.');
  }
  const base = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Array.from({ length: 6 }, (_, index) => Math.round(base - index * 2));
}
