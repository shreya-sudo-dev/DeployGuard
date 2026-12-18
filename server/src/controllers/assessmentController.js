import { z } from 'zod';
import { Assessment } from '../models/Assessment.js';
import { objectIdSchema } from '../validators/projectSchema.js';

const positiveInt = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number);
const historyQuery = z.strictObject({
  projectId: objectIdSchema.optional(),
  page: positiveInt.pipe(z.number().int().max(10000)).default(1),
  limit: positiveInt.pipe(z.number().int().max(100)).default(20),
});

function created(res, record) {
  return res
    .location('/api/assessments/' + record._id)
    .status(201)
    .json(record);
}

export async function createAssessment(req, res) {
  const record = await Assessment.record(req.body, req.user._id);
  if (!record) return res.status(404).json({ error: 'Project not found' });
  return created(res, record);
}

export async function listAssessments(req, res) {
  const { projectId, page, limit } = historyQuery.parse(req.query);
  const filter = { ownerId: req.user._id };
  if (projectId) filter.projectId = projectId;
  const [items, total] = await Promise.all([
    Assessment.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Assessment.countDocuments(filter),
  ]);
  res.json({ items, total, page, limit });
}

export async function getAssessment(req, res) {
  const record = await Assessment.findOne({ _id: req.params.id, ownerId: req.user._id });
  if (!record) return res.status(404).json({ error: 'Assessment not found' });
  res.json(record);
}

export async function reassess(req, res) {
  const record = await Assessment.reassess(req.params.id, req.body, req.user._id);
  if (!record) return res.status(404).json({ error: 'Assessment or project not found' });
  return created(res, record);
}

// Compare only with the recorded parent. A positive reduction means the score fell.
export async function compareAssessment(req, res) {
  const current = await Assessment.findOne({ _id: req.params.id, ownerId: req.user._id });
  if (!current) return res.status(404).json({ error: 'Assessment not found' });
  if (!current.previousAssessmentId) {
    return res.status(409).json({ error: 'This assessment has no previous assessment' });
  }
  const previous = await Assessment.findOne({
    ownerId: req.user._id,
    _id: current.previousAssessmentId,
    projectId: current.projectId,
    version: current.version,
  });
  if (!previous) return res.status(404).json({ error: 'Previous assessment not found' });

  const before = previous.result;
  const after = current.result;
  res.json({
    previous,
    current,
    samePolicy: previous.policyVersion === current.policyVersion,
    scoreReduction: before.riskScore - after.riskScore,
    resolvedHolds: before.holdReasons.filter((reason) => !after.holdReasons.includes(reason)),
    addedHolds: after.holdReasons.filter((reason) => !before.holdReasons.includes(reason)),
  });
}
