import { Project } from '../models/Project.js';
import { projectSchema, projectUpdateSchema } from '../validators/projectSchema.js';

function invalidBody(res, error) {
  const issues = error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
  return res.status(400).json({ error: 'Invalid project data', issues });
}

function sendProject(res, project) {
  if (!project) return res.status(404).json({ error: 'Project not found' });
  return res.json(project);
}

export async function createProject(req, res) {
  const parsed = projectSchema.safeParse(req.body);
  if (!parsed.success) return invalidBody(res, parsed.error);

  const project = await Project.create({ ...parsed.data, ownerId: req.user._id });
  res
    .location('/api/projects/' + project._id)
    .status(201)
    .json(project);
}

export async function listProjects(req, res) {
  const projects = await Project.find({ ownerId: req.user._id })
    .sort({ createdAt: -1, _id: -1 })
    .lean();
  res.json(projects);
}

export async function getProject(req, res) {
  const project = await Project.findOne({ _id: req.params.id, ownerId: req.user._id });
  return sendProject(res, project);
}

export async function updateProject(req, res) {
  const parsed = projectUpdateSchema.safeParse(req.body);
  if (!parsed.success) return invalidBody(res, parsed.error);

  const project = await Project.findOneAndUpdate(
    { _id: req.params.id, ownerId: req.user._id },
    { $set: parsed.data },
    { returnDocument: 'after', runValidators: true },
  );
  return sendProject(res, project);
}
