// Each applicable rule contributes once. Keep its explanation beside its weight.
export const riskRules = [
  {
    matches: input => input.testStatus !== 'passed',
    points: 30,
    reason: 'Automated tests failed or incomplete',
    action: 'Complete the full test suite and resolve any failures',
  },
  {
    matches: input => !input.rollbackPlan,
    points: 25,
    reason: 'Missing rollback plan',
    action: 'Prepare and verify a rollback plan',
  },
  {
    matches: input => input.databaseMigration,
    points: 20,
    reason: 'Database migration required',
    action: 'Validate migration scripts in staging',
  },
  {
    matches: input => !input.codeReview,
    points: 15,
    reason: 'Code review incomplete',
    action: 'Complete code review',
  },
  {
    matches: input => input.environment === 'production',
    points: 10,
    reason: 'Production environment',
    action: 'Verify production readiness and monitoring',
  },
  {
    matches: input => input.configurationChanges,
    points: 10,
    reason: 'Configuration changes detected',
    action: 'Verify configuration changes against the target environment',
  },
  {
    matches: input => input.filesChanged > 30,
    points: 5,
    reason: 'Large change scope',
    action: 'Review whether the release can be split into smaller changes',
  },
];

// Ordered from highest to lowest. The first matching minimum wins.
export const riskBands = [
  { min: 75, level: 'CRITICAL', decision: 'HOLD' },
  { min: 50, level: 'HIGH', decision: 'VERIFY' },
  { min: 25, level: 'MODERATE', decision: 'REVIEW' },
  { min: 0, level: 'LOW', decision: 'PROCEED' },
];

export const holdRules = [
  {
    matches: input => input.testStatus === 'failed',
    reason: 'Automated tests failed',
  },
  {
    matches: input => input.environment === 'production' && !input.rollbackPlan,
    reason: 'Production release lacks a rollback plan',
  },
  {
    matches: input =>
      input.environment === 'production' && input.databaseMigration && !input.codeReview,
    reason: 'Production migration lacks code review',
  },
];
