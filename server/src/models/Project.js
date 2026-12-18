import mongoose from 'mongoose';
import { repositoryUrlSchema } from '../validators/projectSchema.js';

const projectModelSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    name: { type: String, trim: true, required: true, minlength: 3, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    repositoryUrl: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator: (value) => repositoryUrlSchema.safeParse(value).success,
        message: 'Invalid repository URL',
      },
    },
  },
  { strict: 'throw', timestamps: true },
);

projectModelSchema.index({ ownerId: 1, createdAt: -1, _id: -1 });

export const Project = mongoose.model('Project', projectModelSchema);
