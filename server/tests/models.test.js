import { describe, expect, it } from 'vitest';
import { Project } from '../src/models/Project.js';
import { Assessment } from '../src/models/Assessment.js';
import { projectSchema, projectUpdateSchema } from '../src/validators/projectSchema.js';
import { deploymentSchema, reassessmentSchema } from '../src/validators/deploymentSchema.js';

const inputs = {
  environment: 'production',
  filesChanged: 45,
  testStatus: 'passed',
  rollbackPlan: false,
  databaseMigration: true,
  codeReview: false,
  configurationChanges: true,
};
const release = { projectId: '507f1f77bcf86cd799439011', version: 'v2.4.0', inputs };

describe('Project data', () => {
  it('trims names and fills optional fields', async () => {
    const project = new Project({
      ownerId: release.projectId,
      ...projectSchema.parse({ name: '  Checkout  ' }),
    });
    await project.validate();
    expect(project.toObject()).toMatchObject({
      name: 'Checkout',
      description: '',
      repositoryUrl: '',
    });
  });

  it.each([
    { name: ' X ' },
    { name: 'x'.repeat(101) },
    { description: 'a'.repeat(501) },
    { repositoryUrl: 'ftp://example.org' },
    { repositoryUrl: 'https://user:secret@example.org' },
    { ownerId: release.projectId },
  ])('rejects an invalid project %#', (fields) => {
    expect(projectSchema.safeParse({ name: 'Checkout', ...fields }).success).toBe(false);
  });

  it('accepts a web URL and allows clearing it', () => {
    expect(
      projectUpdateSchema.safeParse({ repositoryUrl: 'https://github.com/demo/app' }).success,
    ).toBe(true);
    expect(projectUpdateSchema.parse({ repositoryUrl: '' })).toEqual({ repositoryUrl: '' });
  });

  it('rejects empty edits', () => {
    expect(projectUpdateSchema.safeParse({}).success).toBe(false);
  });
});

describe('Assessment data', () => {
  it.each([
    { projectId: 'bad' },
    { version: ' ' },
    { inputs: { ...inputs, filesChanged: -1 } },
    { inputs: { ...inputs, rollbackPlan: 'false' } },
    { inputs: { ...inputs, riskScore: 0 } },
    { result: { riskScore: 0 } },
    { policyVersion: 'fake' },
    { previousAssessmentId: release.projectId },
  ])('rejects an invalid or client-controlled field %#', (fields) => {
    expect(deploymentSchema.safeParse({ ...release, ...fields }).success).toBe(false);
  });

  it('only accepts replacement inputs when reassessing', () => {
    expect(reassessmentSchema.parse({ inputs })).toEqual({ inputs });
    expect(reassessmentSchema.safeParse(release).success).toBe(false);
  });

  it('computes the full result during validation even when given a forged score', async () => {
    const snapshot = new Assessment({
      ownerId: release.projectId,
      ...release,
      result: { riskScore: 0 },
      policyVersion: 'wrong',
    });
    await snapshot.validate();
    expect(snapshot.policyVersion).toBe('1.0');
    expect(snapshot.previousAssessmentId).toBeNull();
    expect(snapshot.result.toObject()).toMatchObject({
      riskScore: 85,
      riskLevel: 'CRITICAL',
      decision: 'HOLD',
    });
    expect(snapshot.result.holdReasons).toHaveLength(2);
    expect(snapshot.result.riskFactors).toHaveLength(6);
    expect(snapshot.result.recommendations).toHaveLength(6);
  });

  it('rejects edits to an existing snapshot', async () => {
    const snapshot = Assessment.hydrate(release);
    snapshot.version = 'overwritten';
    await expect(snapshot.validate()).rejects.toThrow('Create a reassessment');
  });
});
