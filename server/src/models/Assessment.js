import mongoose from 'mongoose';
import { Project } from './Project.js';
import { assessDeployment } from '../services/riskEngine.js';
import { assessmentSchema } from '../validators/assessmentSchema.js';
import { objectIdSchema } from '../validators/projectSchema.js';
import { deploymentSchema, reassessmentSchema } from '../validators/deploymentSchema.js';

const { Schema } = mongoose;
const POLICY_VERSION = '1.0';
const embedded = { _id: false, strict: 'throw' };

const inputsSchema = new Schema(
  {
    environment: { type: String, enum: assessmentSchema.shape.environment.options, required: true },
    filesChanged: { type: Number, min: 0, validate: Number.isSafeInteger, required: true },
    testStatus: { type: String, enum: assessmentSchema.shape.testStatus.options, required: true },
    rollbackPlan: { type: Boolean, required: true },
    databaseMigration: { type: Boolean, required: true },
    codeReview: { type: Boolean, required: true },
    configurationChanges: { type: Boolean, required: true },
  },
  embedded,
);

const resultSchema = new Schema(
  {
    riskScore: { type: Number, min: 0, max: 100, required: true },
    riskLevel: { type: String, enum: ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'], required: true },
    decision: { type: String, enum: ['PROCEED', 'REVIEW', 'VERIFY', 'HOLD'], required: true },
    holdReasons: [String],
    riskFactors: [String],
    recommendations: [String],
  },
  embedded,
);

const assessmentModelSchema = new Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    previousAssessmentId: { type: Schema.Types.ObjectId, ref: 'Assessment', default: null },
    version: { type: String, trim: true, required: true, maxlength: 64 },
    inputs: { type: inputsSchema, required: true },
    result: { type: resultSchema, required: true },
    policyVersion: { type: String, required: true, default: POLICY_VERSION },
  },
  { strict: 'throw', timestamps: { createdAt: true, updatedAt: false } },
);

assessmentModelSchema.index({ ownerId: 1, projectId: 1, createdAt: -1, _id: -1 });
assessmentModelSchema.index({ previousAssessmentId: 1 });

// Generate the snapshot once. Reading historical records never re-runs the engine.
assessmentModelSchema.pre('validate', function () {
  if (!this.isNew) {
    if (this.isModified()) throw new Error('Create a reassessment to change a saved release');
    return;
  }
  if (this.inputs) {
    this.result = assessDeployment(this.inputs.toObject());
    this.policyVersion = POLICY_VERSION;
  }
});

// A null return means a referenced record was missing. Validation errors are thrown.
assessmentModelSchema.statics.record = async function (body, ownerId) {
  const data = deploymentSchema.parse(body);
  if (!(await Project.exists({ ownerId, _id: data.projectId }))) return null;
  return this.create({ ...data, ownerId });
};

assessmentModelSchema.statics.reassess = async function (parentId, body, ownerId) {
  const id = objectIdSchema.parse(parentId);
  const { inputs } = reassessmentSchema.parse(body);
  const parent = await this.findOne({ _id: id, ownerId }).select('projectId version').lean();
  if (!parent || !(await Project.exists({ ownerId, _id: parent.projectId }))) return null;

  return this.create({
    ownerId,
    projectId: parent.projectId,
    previousAssessmentId: parent._id,
    version: parent.version,
    inputs,
  });
};

export const Assessment = mongoose.model('Assessment', assessmentModelSchema);
