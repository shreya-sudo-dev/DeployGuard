import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Project } from '../src/models/Project.js';
import { Assessment } from '../src/models/Assessment.js';

const dbName = 'deployguard_dashboard_test_' + randomUUID().replaceAll('-', '');
const api = request.agent(
  createApp({
    clientUrl: 'http://localhost:5173',
    isDatabaseConnected: () => mongoose.connection.readyState === 1,
  }),
);
const url = '/api/dashboard/summary';
const inputs = {
  environment: 'production',
  filesChanged: 45,
  testStatus: 'passed',
  rollbackPlan: false,
  databaseMigration: true,
  codeReview: false,
  configurationChanges: true,
};
async function createProject(name) {
  const { body } = await api.post('/api/projects').send({ name }).expect(201);
  return body._id;
}
async function summary(projectId) {
  const { body } = await api
    .get(url)
    .query(projectId ? { projectId } : {})
    .expect(200);
  return body;
}

await mongoose.connect('mongodb://127.0.0.1:27017/' + dbName, { serverSelectionTimeoutMS: 5000 });
try {
  await Promise.all([Project.init(), Assessment.init()]);
  const registration = await api
    .post('/api/auth/register')
    .send({ name: 'Tester', email: 'tester@example.test', password: randomUUID() })
    .expect(201);
  api.set('Authorization', 'Bearer ' + registration.body.token);
  assert.equal((await summary()).averageRiskScore, null);
  const first = await createProject('Checkout');
  const second = await createProject('Payments');
  const original = await api
    .post('/api/assessments')
    .send({ projectId: first, version: 'v1', inputs })
    .expect(201);
  assert.equal((await summary()).decisions.HOLD, 1);
  const revision = await api
    .post(original.headers.location + '/reassess')
    .send({ inputs: { ...inputs, rollbackPlan: true, codeReview: true } })
    .expect(201);
  const after = await summary(first);
  assert.equal(after.totalAssessments, 2);
  assert.equal(after.totalReassessments, 1);
  assert.equal(after.totalReleases, 1);
  assert.equal(after.averageRiskScore, 45);
  assert.equal(after.recentReleases[0]._id, revision.body._id);
  assert.equal(after.decisions.HOLD, 0);
  assert.equal(after.decisions.REVIEW, 1);
  assert.equal(after.riskLevels.CRITICAL, 0);
  assert.equal((await summary(second)).totalReleases, 0);

  const failed = {
    ...inputs,
    filesChanged: 1,
    databaseMigration: false,
    configurationChanges: false,
    rollbackPlan: true,
    codeReview: true,
    testStatus: 'failed',
  };
  await api
    .post('/api/assessments')
    .send({ projectId: second, version: 'v1', inputs: failed })
    .expect(201);
  const both = await summary();
  assert.equal(both.totalProjects, 2);
  assert.equal(both.totalReleases, 2);
  assert.equal(both.totalAssessments, 3);
  assert.equal(both.riskLevels.MODERATE, 2);
  assert.equal(both.decisions.HOLD, 1);
  assert.equal(both.averageRiskScore, 42.5);
  for (let i = 2; i <= 6; i++) {
    await api
      .post('/api/assessments')
      .send({ projectId: second, version: 'v' + i, inputs: failed })
      .expect(201);
  }
  assert.deepEqual(
    (await summary(second)).recentReleases.map((item) => item.version),
    ['v6', 'v5', 'v4', 'v3', 'v2'],
  );
  assert.deepEqual(await summary(first), after);
  console.log(
    'PASS: history preserved, current scores counted once, project isolation, holds and recent releases verified.',
  );
} finally {
  try {
    assert.equal(mongoose.connection.name, dbName);
    await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
  }
}
