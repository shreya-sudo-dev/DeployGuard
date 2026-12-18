// Run with node scripts/checkProjects.js against local MongoDB on port 27017.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Project } from '../src/models/Project.js';

const dbName = 'deployguard_project_test_' + randomUUID().replaceAll('-', '');
const path = '/api/projects';
const app = createApp({
  clientUrl: 'http://localhost:5173',
  isDatabaseConnected: () => mongoose.connection.readyState === 1,
});

await mongoose.connect('mongodb://127.0.0.1:27017/' + dbName, { serverSelectionTimeoutMS: 5000 });
try {
  await Project.init();
  const api = request.agent(app);
  const registration = await api
    .post('/api/auth/register')
    .send({ name: 'Tester', email: 'tester@example.test', password: randomUUID() })
    .expect(201);
  api.set('Authorization', 'Bearer ' + registration.body.token);
  await api.get(path).expect(200, []);
  await api.post(path).send({ name: ' ' }).expect(400);
  const created = await api
    .post(path)
    .send({ name: ' Checkout API ', description: 'Payment processing' })
    .expect(201);
  const location = created.headers.location;
  assert.equal(location, path + '/' + created.body._id);
  assert.equal(created.body.name, 'Checkout API');
  await api.get(location).expect(200, created.body);
  await api.patch(location).send({ name: 'Billing API' }).expect(200);
  await api.patch(location).send({ name: 'x' }).expect(400);
  const saved = await Project.findById(created.body._id).lean();
  assert.equal(saved.name, 'Billing API');
  assert.equal(saved.description, 'Payment processing');
  const list = await api.get(path).expect(200);
  assert.deepEqual(
    list.body.map((item) => item.name),
    ['Billing API'],
  );
  await api.get(path + '/invalid').expect(400);
  await api.get(path + '/' + new mongoose.Types.ObjectId()).expect(404);
  console.log(
    'PASS: project creation, listing, lookup, updates and invalid requests verified against MongoDB.',
  );
} finally {
  try {
    assert.equal(mongoose.connection.name, dbName);
    await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
  }
}
