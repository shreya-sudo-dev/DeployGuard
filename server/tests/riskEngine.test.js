import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { assessDeployment } from '../src/services/riskEngine.js';

const baseline = Object.freeze({
  environment: 'staging',
  filesChanged: 3,
  testStatus: 'passed',
  rollbackPlan: true,
  databaseMigration: false,
  codeReview: true,
  configurationChanges: false,
});

const assess = changes => assessDeployment({ ...baseline, ...changes });

describe('risk scoring and classification', () => {
  it('returns an empty explanation for a clean staging release', () => {
    expect(assessDeployment(baseline)).toEqual({
      riskScore: 0, riskLevel: 'LOW', decision: 'PROCEED',
      holdReasons: [], riskFactors: [], recommendations: [],
    });
  });

  it.each([
    [30, 0],
    [31, 5],
  ])('scores %i changed files as %i points', (filesChanged, score) => {
    expect(assess({ filesChanged }).riskScore).toBe(score);
  });

  // All weights are multiples of five, so 20, 45 and 70 are the nearest lower scores.
  it.each([
    [20, 'LOW', 'PROCEED', { databaseMigration: true }],
    [25, 'MODERATE', 'REVIEW', { rollbackPlan: false }],
    [45, 'MODERATE', 'REVIEW', { rollbackPlan: false, databaseMigration: true }],
    [50, 'HIGH', 'VERIFY', { testStatus: 'incomplete', databaseMigration: true }],
    [70, 'HIGH', 'VERIFY', { testStatus: 'incomplete', rollbackPlan: false, codeReview: false }],
    [75, 'CRITICAL', 'HOLD', { testStatus: 'incomplete', rollbackPlan: false, databaseMigration: true }],
  ])('maps %i to %s and %s', (riskScore, riskLevel, decision, input) => {
    expect(assess(input)).toMatchObject({ riskScore, riskLevel, decision, holdReasons: [] });
  });

  it('explains the production example and reports both mandatory holds', () => {
    const result = assess({
      environment: 'production', filesChanged: 45, rollbackPlan: false,
      databaseMigration: true, codeReview: false, configurationChanges: true,
    });
    expect(result).toMatchObject({ riskScore: 85, riskLevel: 'CRITICAL', decision: 'HOLD' });
    expect(result.holdReasons).toHaveLength(2);
    expect(result.riskFactors).toHaveLength(6);
    expect(result.recommendations).toHaveLength(6);
    expect(result.recommendations).toContain('Complete code review');
  });

  it('caps 115 raw points at 100 and retains all reasons', () => {
    const result = assess({
      environment: 'production', filesChanged: 31, testStatus: 'failed',
      rollbackPlan: false, databaseMigration: true, codeReview: false, configurationChanges: true,
    });
    expect(result.riskScore).toBe(100);
    expect(result.holdReasons).toHaveLength(3);
    expect(result.riskFactors).toHaveLength(7);
  });
});

describe('mandatory holds', () => {
  it.each([
    [30, { testStatus: 'failed' }],
    [35, { environment: 'production', rollbackPlan: false }],
    [45, { environment: 'production', databaseMigration: true, codeReview: false }],
  ])('overrides the decision at %i points without changing the band', (riskScore, changes) => {
    const result = assess(changes);
    expect(result).toMatchObject({ riskScore, riskLevel: 'MODERATE', decision: 'HOLD' });
    expect(result.holdReasons).toHaveLength(1);
  });

  it('distinguishes an incomplete suite from a failed suite at equal scores', () => {
    const input = { environment: 'production' };
    expect(assess({ ...input, testStatus: 'incomplete' })).toMatchObject({
      riskScore: 40, decision: 'REVIEW',
    });
    expect(assess({ ...input, testStatus: 'failed' })).toMatchObject({
      riskScore: 40, decision: 'HOLD', holdReasons: ['Automated tests failed'],
    });
  });
});

describe('input validation', () => {
  it.each([
    { environment: 'unknown' }, { testStatus: 'skipped' }, { filesChanged: -1 },
    { filesChanged: 1.5 }, { filesChanged: '31' }, { codeReview: 'false' },
    { rollbackPlan: undefined }, { riskScore: 0 }, { decision: 'PROCEED' },
  ])('rejects invalid fields %j', changes => {
    expect(() => assess(changes)).toThrow(ZodError);
  });
});

describe('recommendation accuracy', () => {
  it('provides an accurate recommendation for incomplete tests', () => {
    const result = assess({
      testStatus: 'incomplete',
    });

    expect(result.riskScore).toBe(30);
    expect(result.riskLevel).toBe('MODERATE');
    expect(result.decision).toBe('REVIEW');

    expect(result.recommendations).toContain(
      'Complete the full test suite and resolve any failures'
    );
  });
});