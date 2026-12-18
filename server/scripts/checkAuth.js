import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Project } from '../src/models/Project.js';

const dbName = 'deployguard_auth_test_' + randomUUID().replaceAll('-', '');
const app = createApp({
  clientUrl: 'http://localhost:5173',
  isDatabaseConnected: () => mongoose.connection.readyState === 1,
});
const client = (token) => request.agent(app).set('Authorization', 'Bearer ' + token);
const api = request(app);
const auth = '/api/auth';
const projects = '/api/projects';
const assessments = '/api/assessments';
const dashboard = '/api/dashboard/summary';
const credentials = { email: 'alice@example.test', password: randomUUID() };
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
  await Project.collection.insertOne({ name: 'Legacy record' });
  const alice = { name: 'Alice', ...credentials };
  const first = await api
    .post(auth + '/register')
    .send(alice)
    .expect(201);
  const { token, user } = first.body;
  assert.deepEqual(user, { name: alice.name, email: alice.email, id: user.id });
  const stored = await User.findById(user.id).select('+passwordHash');
  assert.ok(await bcrypt.compare(alice.password, stored.passwordHash));
  await api
    .post(auth + '/register')
    .send({ ...alice, email: ' ALICE@example.test ' })
    .expect(409);
  await api
    .post(auth + '/login')
    .send({ ...credentials, password: randomUUID() })
    .expect(401);
  const login = await api
    .post(auth + '/login')
    .send(credentials)
    .expect(200);
  assert.deepEqual(login.body.user, user);
  const a = client(login.body.token);
  const other = await api
    .post(auth + '/register')
    .send({ name: 'Bob', email: 'bob@example.test', password: randomUUID() })
    .expect(201);
  const b = client(other.body.token);
  await a.get(projects).expect(200, []);
  await a.post(projects).send({ name: 'Checkout', ownerId: other.body.user.id }).expect(400);
  const project = await a.post(projects).send({ name: 'Checkout' }).expect(201);
  const projectId = project.body._id;
  const release = { projectId, version: 'v2.4.0', inputs };
  const original = await a.post(assessments).send(release).expect(201);
  const path = original.headers.location;
  const revised = await a
    .post(path + '/reassess')
    .send({ inputs: { ...inputs, rollbackPlan: true } })
    .expect(201);
  await b.get(projects).expect(200, []);
  await b.get(project.headers.location).expect(404);
  await b.patch(project.headers.location).send({ name: 'Changed' }).expect(404);
  await b.post(assessments).send(release).expect(404);
  await b.get(path).expect(404);
  await b
    .post(path + '/reassess')
    .send({ inputs })
    .expect(404);
  await b.get(revised.headers.location + '/comparison').expect(404);
  for (const filter of [{}, { projectId }]) {
    const history = await b.get(assessments).query(filter).expect(200);
    assert.equal(history.body.total, 0);
    assert.deepEqual(history.body.items, []);
  }
  await b.get(dashboard).query({ projectId }).expect(404);
  const summary = await b.get(dashboard).expect(200);
  assert.equal(summary.body.totalProjects, 0);
  assert.equal(summary.body.totalAssessments, 0);
  assert.deepEqual(summary.body.recentReleases, []);
  assert.equal((await a.get(dashboard).expect(200)).body.totalAssessments, 2);
  await a.post(auth + '/logout').expect(204);
  await client(token)
    .get(auth + '/me')
    .expect(401);
  await a.get(projects).expect(401);
  await b.get(auth + '/me').expect(200);
  console.log(
    'PASS: registration, login, password hashing, account isolation and logout verified.',
  );
} finally {
  try {
    assert.equal(mongoose.connection.name, dbName);
    await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
  }
}
