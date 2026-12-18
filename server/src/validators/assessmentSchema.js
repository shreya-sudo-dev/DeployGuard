import { z } from 'zod';

// Only the server calculates scores and decisions. Reject extra fields.
export const assessmentSchema = z.strictObject({
  environment: z.enum(['development', 'staging', 'production']),
  filesChanged: z.number().int().nonnegative(),
  testStatus: z.enum(['passed', 'failed', 'incomplete']),
  rollbackPlan: z.boolean(),
  databaseMigration: z.boolean(),
  codeReview: z.boolean(),
  configurationChanges: z.boolean(),
});
