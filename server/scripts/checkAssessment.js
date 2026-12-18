// Local integration check. Each run uses a fresh database and only removes its own records.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { Project } from '../src/models/Project.js';
import { Assessment } from '../src/models/Assessment.js';
import { projectSchema } from '../src/validators/projectSchema.js';

const dbName = 'deployguard_test_' + randomUUID().replaceAll('-', '');
const uri = 'mongodb://127.0.0.1:27017/' + dbName;
const inputs = {
  environment: 'production',
  filesChanged: 45,
  testStatus: 'passed',
  rollbackPlan: false,
  databaseMigration: true,
  codeReview: false,
  configurationChanges: true,
};

await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
try {
  await Promise.all([Project.init(), Assessment.init()]);
  const ownerId = new mongoose.Types.ObjectId();
  const project = await Project.create({
    ownerId,
    ...projectSchema.parse({ name: 'Checkout API' }),
  });
  const release = { projectId: project.id, version: 'v2.4.0', inputs };
  const unknown = new mongoose.Types.ObjectId().toString();
  assert.equal(await Assessment.record({ ...release, projectId: unknown }, ownerId), null);
  assert.equal(await Assessment.reassess(unknown, { inputs }, ownerId), null);
  const original = await Assessment.record(release, ownerId);
  const revised = await Assessment.reassess(
    original.id,
    {
      inputs: { ...inputs, rollbackPlan: true, codeReview: true },
    },
    ownerId,
  );
  const before = await Assessment.findById(original.id).lean();
  const after = await Assessment.findById(revised.id).lean();
  assert.equal(await Assessment.countDocuments({ projectId: project.id }), 2);
  assert.equal(before.previousAssessmentId, null);
  assert.equal(before.inputs.rollbackPlan, false);
  assert.equal(after.previousAssessmentId.toString(), original.id);
  assert.equal(after.projectId.toString(), project.id);
  assert.equal(after.version, before.version);
  assert.equal(after.policyVersion, '1.0');
  assert.ok(before.createdAt instanceof Date && after.createdAt instanceof Date);
  assert.deepEqual([before.result.riskScore, before.result.decision], [85, 'HOLD']);
  assert.deepEqual([after.result.riskScore, after.result.decision], [45, 'REVIEW']);
  console.log('PASS: 85 HOLD -> 45 REVIEW. Two linked assessments persisted. Original preserved.');
} finally {
  try {
    assert.equal(mongoose.connection.name, dbName);
    await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
  }
}
