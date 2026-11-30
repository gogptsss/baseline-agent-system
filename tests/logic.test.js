import { describe, expect, it } from 'vitest';
import {
  calculateGovernanceScores,
  calculateZScale,
  canTransitionClaim,
  CLAIM_STATUSES,
  getNextRacState,
  getZScaleLevel,
  RAC_STATES,
} from '../src/lib/logic';

describe('RAC state machine', () => {
  it('preserves SUSPENDED → RETURN → RESET → READY', () => {
    expect(getNextRacState('SUSPENDED')).toBe('RETURN');
    expect(getNextRacState('RETURN')).toBe('RESET');
    expect(getNextRacState('RESET')).toBe('READY');
    expect(getNextRacState('READY')).toBe('SUSPENDED');
  });

  it('cycles through the four protocol states', () => {
    const visited = ['SUSPENDED'];
    for (let index = 0; index < 3; index += 1) {
      visited.push(getNextRacState(visited.at(-1)));
    }
    expect(visited).toEqual([...RAC_STATES]);
  });

  it('rejects unknown states', () => {
    expect(() => getNextRacState('RUNNING')).toThrow(RangeError);
  });
});

describe('Z Scale calculations', () => {
  it('calculates the default 10-item total and average', () => {
    expect(calculateZScale(Array(10).fill(3))).toEqual({
      total: 30,
      average: 3,
      level: 'low',
    });
  });

  it.each([
    [42, 'high'],
    [41, 'mid'],
    [32, 'mid'],
    [31, 'low'],
    [10, 'low'],
    [50, 'high'],
  ])('grades total %i as %s', (total, level) => {
    expect(getZScaleLevel(total)).toBe(level);
  });

  it('rounds the average to two decimal places', () => {
    const result = calculateZScale([1, 2, 3, 4, 5, 1, 2, 3, 4, 5]);
    expect(result.total).toBe(30);
    expect(result.average).toBe(3);
  });

  it.each([
    [Array(9).fill(3)],
    [Array(11).fill(3)],
    [Array(10).fill(0)],
    [Array(10).fill(6)],
    [Array(10).fill(3.5)],
  ])('rejects invalid answer sets', (answers) => {
    expect(() => calculateZScale(answers)).toThrow(RangeError);
  });
});

describe('Claim four-state legality', () => {
  it('exposes exactly Draft, Under Test, Survived, and Falsified', () => {
    expect(CLAIM_STATUSES).toEqual(['Draft', 'Under Test', 'Survived', 'Falsified']);
    CLAIM_STATUSES.forEach((status) => expect(canTransitionClaim(status, status)).toBe(true));
  });

  it.each([
    ['Draft', 'Under Test'],
    ['Under Test', 'Survived'],
    ['Under Test', 'Falsified'],
    ['Under Test', 'Draft'],
    ['Survived', 'Falsified'],
    ['Survived', 'Draft'],
    ['Falsified', 'Draft'],
  ])('allows %s → %s', (from, to) => {
    expect(canTransitionClaim(from, to)).toBe(true);
  });

  it.each([
    ['Draft', 'Survived'],
    ['Draft', 'Falsified'],
    ['Survived', 'Under Test'],
    ['Falsified', 'Survived'],
    ['Unknown', 'Draft'],
  ])('rejects %s → %s', (from, to) => {
    expect(canTransitionClaim(from, to)).toBe(false);
  });
});

describe('Governance display formula', () => {
  it('keeps the original fixed W0–W5 calculation', () => {
    expect(calculateGovernanceScores(78, 82, 71)).toEqual([77, 75, 73, 71, 69, 67]);
  });

  it('rejects out-of-range inputs', () => {
    expect(() => calculateGovernanceScores(-1, 50, 50)).toThrow(RangeError);
  });
});
