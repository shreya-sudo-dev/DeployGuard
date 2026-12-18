import { afterEach, describe, expect, it, vi } from 'vitest';
import { ownerId, signedClient } from './signedClient.js';
import { Project } from '../src/models/Project.js';

const api = signedClient();
const path = '/api/projects';
const id = '507f1f77bcf86cd799439011';
const project = { _id: id, name: 'Checkout' };

afterEach(() => vi.restoreAllMocks());

describe('Project endpoints', () => {
  it('creates a trimmed project and returns its location', async () => {
    const create = vi.spyOn(Project, 'create').mockResolvedValue(project);
    const result = await api.post(path).send({ name: '  Checkout  ' }).expect(201);
    expect(create).toHaveBeenCalledWith({ ownerId, name: 'Checkout' });
    expect(result.headers.location).toBe(path + '/' + id);
    expect(result.body).toEqual(project);
  });

  it.each([
    { name: 'a' },
    { name: 'Checkout', ownerId: id },
    { name: 'Checkout', repositoryUrl: 'bad' },
  ])('rejects invalid creation before writing %#', async (body) => {
    const create = vi.spyOn(Project, 'create').mockResolvedValue(project);
    const result = await api.post(path).send(body).expect(400);
    expect(result.body.issues.length).toBeGreaterThan(0);
    expect(create).not.toHaveBeenCalled();
  });

  it('lists projects newest first with a stable tie breaker', async () => {
    const sort = vi.fn(() => ({ lean: async () => [project] }));
    vi.spyOn(Project, 'find').mockReturnValue({ sort });
    await api.get(path).expect(200, [project]);
    expect(sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
  });

  it('returns a project by ID', async () => {
    const find = vi.spyOn(Project, 'findOne').mockResolvedValue(project);
    await api.get(path + '/' + id).expect(200, project);
    expect(find).toHaveBeenCalledWith({ _id: id, ownerId });
  });

  it('distinguishes invalid IDs from missing projects', async () => {
    const find = vi.spyOn(Project, 'findOne').mockResolvedValue(null);
    await api.get(path + '/bad').expect(400);
    expect(find).not.toHaveBeenCalled();
    await api.get(path + '/' + id).expect(404);
  });

  it('updates only validated fields and returns the revised document', async () => {
    const edited = { ...project, description: 'Payments' };
    const update = vi.spyOn(Project, 'findOneAndUpdate').mockResolvedValue(edited);
    await api
      .patch(path + '/' + id)
      .send({ description: ' Payments ' })
      .expect(200, edited);
    expect(update).toHaveBeenCalledWith(
      { _id: id, ownerId },
      { $set: { description: 'Payments' } },
      { returnDocument: 'after', runValidators: true },
    );
  });

  it('rejects empty edits and client-supplied update operators', async () => {
    const update = vi.spyOn(Project, 'findOneAndUpdate').mockResolvedValue(project);
    await api
      .patch(path + '/' + id)
      .send({})
      .expect(400);
    await api
      .patch(path + '/' + id)
      .send({ $set: { name: 'Bad' } })
      .expect(400);
    expect(update).not.toHaveBeenCalled();
  });

  it('returns 404 when the edit target is missing', async () => {
    vi.spyOn(Project, 'findOneAndUpdate').mockResolvedValue(null);
    await api
      .patch(path + '/' + id)
      .send({ name: 'Updated' })
      .expect(404);
  });

  it('keeps unexpected database errors out of the response', async () => {
    vi.spyOn(Project, 'create').mockRejectedValue(new Error('Database details'));
    await api.post(path).send({ name: 'Checkout' }).expect(500, { error: 'Internal server error' });
  });
});
