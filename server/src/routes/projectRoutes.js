import { Router } from 'express';
import {
  createProject,
  getProject,
  listProjects,
  updateProject,
} from '../controllers/projectController.js';
import { objectIdSchema } from '../validators/projectSchema.js';

export const projectRouter = Router();

projectRouter.param('id', (req, res, next, id) => {
  if (!objectIdSchema.safeParse(id).success) {
    return res.status(400).json({ error: 'Invalid project ID' });
  }
  next();
});

projectRouter.route('/').get(listProjects).post(createProject);
projectRouter.route('/:id').get(getProject).patch(updateProject);
