import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Project } from '../src/models/Project.js';
import { Assessment } from '../src/models/Assessment.js';

const app = createApp({ clientUrl: 'http://localhost:5173', isDatabaseConnected: () => true });
const url = '/api/dashboard/summary';
const projectId = '507f1f77bcf86cd799439011';
const empty = { totals: [], levels: [], decisions: [], recent: [] };
afterEach(() => vi.restoreAllMocks());

describe('Dashboard summary', () => {
  it.each(['projectId=bad', 'projectId=', 'other=1', 'projectId=a&projectId=b'])(
    'rejects invalid query %s',
    async (query) => {
      await request(app)
        .get(url + '?' + query)
        .expect(400);
    },
  );
  it('returns 404 when the project does not exist', async () => {
    vi.spyOn(Project, 'countDocuments').mockResolvedValue(0);
    await request(app).get(url).query({ projectId }).expect(404);
  });
  it('distinguishes no assessments from a zero risk release', async () => {
    vi.spyOn(Project, 'countDocuments').mockResolvedValue(2);
    vi.spyOn(Assessment, 'aggregate').mockResolvedValue([empty]);
    const { body } = await request(app).get(url).expect(200);
    expect(body).toEqual({
      totalProjects: 2,
      totalAssessments: 0,
      totalReassessments: 0,
      totalReleases: 0,
      averageRiskScore: null,
      riskLevels: { LOW: 0, MODERATE: 0, HIGH: 0, CRITICAL: 0 },
      decisions: { PROCEED: 0, REVIEW: 0, VERIFY: 0, HOLD: 0 },
      recentReleases: [],
    });
  });
  it('keeps a real zero when the release is low risk', async () => {
    vi.spyOn(Project, 'countDocuments').mockResolvedValue(1);
    vi.spyOn(Assessment, 'aggregate').mockResolvedValue([
      { ...empty, totals: [{ assessments: 1, reassessments: 0, releases: 1, average: 0 }] },
    ]);
    const { body } = await request(app).get(url).expect(200);
    expect(body.averageRiskScore).toBe(0);
  });
  it('filters using the same project ID for both collections', async () => {
    const projects = vi.spyOn(Project, 'countDocuments').mockResolvedValue(1);
    const aggregate = vi.spyOn(Assessment, 'aggregate').mockResolvedValue([empty]);
    await request(app).get(url).query({ projectId }).expect(200);
    const id = projects.mock.calls[0][0]._id;
    expect(id.toHexString()).toBe(projectId);
    expect(aggregate.mock.calls[0][0][0]).toEqual({ $match: { projectId: id } });
  });
  it('separates the decision from the score band and rounds the average', async () => {
    vi.spyOn(Project, 'countDocuments').mockResolvedValue(1);
    vi.spyOn(Assessment, 'aggregate').mockResolvedValue([
      {
        totals: [{ assessments: 4, reassessments: 1, releases: 3, average: 100 / 3 }],
        levels: [{ _id: 'MODERATE', count: 3 }],
        decisions: [
          { _id: 'HOLD', count: 1 },
          { _id: 'REVIEW', count: 2 },
        ],
        recent: [{ version: 'v2' }],
      },
    ]);
    const { body } = await request(app).get(url).expect(200);
    expect(body).toMatchObject({
      totalAssessments: 4,
      totalReassessments: 1,
      totalReleases: 3,
      averageRiskScore: 33.3,
      decisions: { HOLD: 1, REVIEW: 2 },
      riskLevels: { MODERATE: 3, CRITICAL: 0 },
      recentReleases: [{ version: 'v2' }],
    });
  });
  it('does not leak database errors', async () => {
    vi.spyOn(Project, 'countDocuments').mockResolvedValue(1);
    vi.spyOn(Assessment, 'aggregate').mockRejectedValue(new Error('Database details'));
    await request(app).get(url).expect(500, { error: 'Internal server error' });
  });
});
