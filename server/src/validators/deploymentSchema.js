import { z } from 'zod';
import { assessmentSchema } from './assessmentSchema.js';
import { objectIdSchema } from './projectSchema.js';

export const deploymentSchema = z.strictObject({
  projectId: objectIdSchema,
  version: z.string().trim().min(1).max(64),
  inputs: assessmentSchema,
});

// Project, release version and parent come from the stored assessment.
export const reassessmentSchema = z.strictObject({
  inputs: assessmentSchema,
});
