import { Router } from 'express';
import { ZodError } from 'zod';
import { objectIdSchema } from '../validators/projectSchema.js';
import {
  createAssessment,
  listAssessments,
  getAssessment,
  reassess,
  compareAssessment,
} from '../controllers/assessmentController.js';

export const assessmentRouter = Router();

assessmentRouter.param('id', (req, res, next, id) => {
  if (!objectIdSchema.safeParse(id).success) {
    return res.status(400).json({ error: 'Invalid assessment ID' });
  }
  next();
});

assessmentRouter.route('/').post(createAssessment).get(listAssessments);
assessmentRouter.get('/:id', getAssessment);
assessmentRouter.post('/:id/reassess', reassess);
assessmentRouter.get('/:id/comparison', compareAssessment);

assessmentRouter.use((error, req, res, next) => {
  if (!(error instanceof ZodError)) return next(error);
  const issues = error.issues.map((issue) => ({
    field: issue.path.join('.') || 'request',
    message: issue.message,
  }));
  res.status(400).json({ error: 'Invalid assessment data', issues });
});
