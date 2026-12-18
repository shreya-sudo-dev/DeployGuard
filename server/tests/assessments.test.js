import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Assessment } from '../src/models/Assessment.js';

const app = createApp({ clientUrl: 'http://localhost:5173', isDatabaseConnected: () => true });
const path = '/api/assessments';
const id = '507f1f77bcf86cd799439011';
const projectId = '507f1f77bcf86cd799439012';
const inputs = {
  environment: 'production',
  filesChanged: 45,
  testStatus: 'passed',
  rollbackPlan: false,
  databaseMigration: true,
  codeReview: false,
  configurationChanges: true,
};
const release = { projectId, version: 'v2.4.0', inputs };
const original = {
  ...release,
  _id: id,
  previousAssessmentId: null,
  policyVersion: '1.0',
  result: { riskScore: 85, holdReasons: ['No rollback', 'Missing review'] },
};
const revised = {
  ...original,
  _id: '507f1f77bcf86cd799439013',
  previousAssessmentId: id,
  inputs: { ...inputs, rollbackPlan: true, codeReview: true },
  result: { riskScore: 45, holdReasons: [] },
};
afterEach(() => vi.restoreAllMocks());

describe('Assessment API', () => {
  it('returns 201 and the location of the snapshot', async () => {
    const record = vi.spyOn(Assessment, 'record').mockResolvedValue(original);
    const res = await request(app).post(path).send(release).expect(201);
    expect(res.headers.location).toBe(path + '/' + id);
    expect(res.body).toEqual(original);
    expect(record).toHaveBeenCalledWith(release);
  });
  it.each([
    { result: { riskScore: 0 } },
    { projectId: 'invalid' },
    { inputs: { ...inputs, testStatus: 'ok' } },
  ])('rejects invalid input before accessing the database %#', async (change) => {
    const res = await request(app)
      .post(path)
      .send({ ...release, ...change })
      .expect(400);
    expect(res.body.issues.length).toBeGreaterThan(0);
  });
  it('rejects a missing project', async () => {
    vi.spyOn(Assessment, 'record').mockResolvedValue(null);
    await request(app).post(path).send(release).expect(404);
  });
  it.each(['page=0', 'limit=101', 'projectId=bad', 'page=1.2'])('rejects %s', async (query) => {
    await request(app)
      .get(path + '?' + query)
      .expect(400);
  });
  it('rejects malformed IDs', async () => {
    await request(app)
      .get(path + '/invalid')
      .expect(400);
  });
  it('returns a single assessment', async () => {
    vi.spyOn(Assessment, 'findById').mockResolvedValue(original);
    await request(app)
      .get(path + '/' + id)
      .expect(200, original);
  });
  it('responds with 404 for a missing assessment', async () => {
    vi.spyOn(Assessment, 'findById').mockResolvedValue(null);
    await request(app)
      .get(path + '/' + id)
      .expect(404);
  });
  it('saves a new revision with a different ID', async () => {
    const save = vi.spyOn(Assessment, 'reassess').mockResolvedValue(revised);
    const body = { inputs: revised.inputs };
    const res = await request(app)
      .post(path + '/' + id + '/reassess')
      .send(body)
      .expect(201);
    expect(save).toHaveBeenCalledWith(id, body);
    expect(res.headers.location).toBe(path + '/' + revised._id);
  });
  it('rejects replacing the project during reassessment', async () => {
    await request(app)
      .post(path + '/' + id + '/reassess')
      .send({ inputs, projectId })
      .expect(400);
  });
  it('returns 409 for a comparison without a parent', async () => {
    vi.spyOn(Assessment, 'findById').mockResolvedValue(original);
    await request(app)
      .get(path + '/' + id + '/comparison')
      .expect(409);
  });
  it('compares only with the correct parent, project and release', async () => {
    vi.spyOn(Assessment, 'findById').mockResolvedValue(revised);
    const find = vi.spyOn(Assessment, 'findOne').mockResolvedValue(original);
    const res = await request(app)
      .get(path + '/' + revised._id + '/comparison')
      .expect(200);
    expect(find).toHaveBeenCalledWith({ _id: id, projectId, version: release.version });
    expect(res.body).toMatchObject({
      scoreReduction: 40,
      samePolicy: true,
      resolvedHolds: original.result.holdReasons,
      addedHolds: [],
    });
  });
  it('shows worsening scores, new holds and changed policy', async () => {
    vi.spyOn(Assessment, 'findById').mockResolvedValue({
      ...revised,
      policyVersion: '2.0',
      result: { riskScore: 95, holdReasons: ['No rollback', 'Tests failed'] },
    });
    vi.spyOn(Assessment, 'findOne').mockResolvedValue(original);
    const res = await request(app)
      .get(path + '/' + revised._id + '/comparison')
      .expect(200);
    expect(res.body).toMatchObject({
      scoreReduction: -10,
      samePolicy: false,
      resolvedHolds: ['Missing review'],
      addedHolds: ['Tests failed'],
    });
  });
  it('does not expose database errors', async () => {
    vi.spyOn(Assessment, 'record').mockRejectedValue(new Error('Private details'));
    await request(app).post(path).send(release).expect(500, { error: 'Internal server error' });
  });
});
