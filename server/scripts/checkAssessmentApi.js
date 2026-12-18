import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Project } from '../src/models/Project.js';
import { Assessment } from '../src/models/Assessment.js';

const dbName = 'deployguard_api_test_' + randomUUID().replaceAll('-', '');
const api = request.agent(
  createApp({
    clientUrl: 'http://localhost:5173',
    isDatabaseConnected: () => mongoose.connection.readyState === 1,
  }),
);
const path = '/api/assessments';
const inputs = {
  environment: 'production',
  filesChanged: 45,
  testStatus: 'passed',
  rollbackPlan: false,
  databaseMigration: true,
  codeReview: false,
  configurationChanges: true,
};

await mongoose.connect('mongodb://127.0.0.1:27017/' + dbName, { serverSelectionTimeoutMS: 5000 });
try {
  await Promise.all([Project.init(), Assessment.init()]);
  const registration = await api
    .post('/api/auth/register')
    .send({ name: 'Tester', email: 'tester@example.test', password: randomUUID() })
    .expect(201);
  api.set('Authorization', 'Bearer ' + registration.body.token);
  const project = await api.post('/api/projects').send({ name: 'Checkout' }).expect(201);
  const projectId = project.body._id;
  const release = { projectId, version: 'v2.4.0', inputs };
  await api
    .post(path)
    .send({ ...release, result: { riskScore: 0 } })
    .expect(400);
  const created = await api.post(path).send(release).expect(201);
  const original = created.headers.location;
  assert.equal(created.body.result.riskScore, 85);
  assert.equal(created.body.result.decision, 'HOLD');
  await api.get(original + '/comparison').expect(409);
  await api
    .post(original + '/reassess')
    .send({ inputs, version: 'forged' })
    .expect(400);
  const revision = await api
    .post(original + '/reassess')
    .send({ inputs: { ...inputs, rollbackPlan: true, codeReview: true } })
    .expect(201);
  const { body: comparison } = await api.get(revision.headers.location + '/comparison').expect(200);
  assert.equal(comparison.previous._id, created.body._id);
  assert.equal(comparison.current.result.riskScore, 45);
  assert.equal(comparison.current.result.decision, 'REVIEW');
  assert.equal(comparison.scoreReduction, 40);
  assert.equal(comparison.resolvedHolds.length, 2);
  assert.deepEqual(comparison.addedHolds, []);
  await api.get(original).expect(200, created.body);
  const other = await api.post('/api/projects').send({ name: 'Other' }).expect(201);
  await api
    .post(path)
    .send({ ...release, projectId: other.body._id })
    .expect(201);
  const all = await api.get(path).expect(200);
  assert.equal(all.body.total, 3);
  assert.equal(all.body.limit, 20);
  for (const [page, expected] of [
    [1, revision.body],
    [2, created.body],
  ]) {
    const history = await api.get(path).query({ projectId, limit: 1, page }).expect(200);
    assert.equal(history.body.total, 2);
    assert.deepEqual(history.body.items, [expected]);
  }
  console.log(
    'PASS: 85 HOLD -> 45 REVIEW. Original preserved, two holds cleared, invalid writes rejected and history paginated by project.',
  );
} finally {
  try {
    assert.equal(mongoose.connection.name, dbName);
    await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
  }
}
