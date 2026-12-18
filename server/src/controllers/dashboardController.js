import { Types } from 'mongoose';
import { z } from 'zod';
import { Project } from '../models/Project.js';
import { Assessment } from '../models/Assessment.js';
import { objectIdSchema } from '../validators/projectSchema.js';

const querySchema = z.strictObject({ projectId: objectIdSchema.optional() });

function summaryPipeline(filter) {
  // Keep all attempts in the volume metrics, but only the latest result per release.
  return [
    { $match: filter },
    { $sort: { createdAt: -1, _id: -1 } },
    {
      $group: {
        _id: { projectId: '$projectId', version: '$version' },
        attempts: { $sum: 1 },
        revisions: { $sum: { $cond: [{ $ne: ['$previousAssessmentId', null] }, 1, 0] } },
        latest: {
          $first: {
            _id: '$_id',
            projectId: '$projectId',
            version: '$version',
            environment: '$inputs.environment',
            createdAt: '$createdAt',
            riskScore: '$result.riskScore',
            riskLevel: '$result.riskLevel',
            decision: '$result.decision',
          },
        },
      },
    },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              assessments: { $sum: '$attempts' },
              reassessments: { $sum: '$revisions' },
              releases: { $sum: 1 },
              average: { $avg: '$latest.riskScore' },
            },
          },
        ],
        levels: [{ $group: { _id: '$latest.riskLevel', count: { $sum: 1 } } }],
        decisions: [{ $group: { _id: '$latest.decision', count: { $sum: 1 } } }],
        recent: [{ $replaceWith: '$latest' }, { $sort: { createdAt: -1, _id: -1 } }, { $limit: 5 }],
      },
    },
  ];
}

function counts(keys, rows) {
  return Object.fromEntries(
    keys.map((key) => [key, rows.find((row) => row._id === key)?.count ?? 0]),
  );
}

export async function getDashboardSummary(req, res) {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid dashboard query' });

  // Mongoose does not cast aggregation filters automatically.
  const id = parsed.data.projectId ? new Types.ObjectId(parsed.data.projectId) : null;
  const ownerId = req.user._id;
  const totalProjects = await Project.countDocuments(id ? { ownerId, _id: id } : { ownerId });
  if (id && !totalProjects) return res.status(404).json({ error: 'Project not found' });

  const [summary] = await Assessment.aggregate(
    summaryPipeline(id ? { ownerId, projectId: id } : { ownerId }),
  );
  const totals = summary.totals[0];
  res.json({
    totalProjects,
    totalAssessments: totals?.assessments ?? 0,
    totalReassessments: totals?.reassessments ?? 0,
    totalReleases: totals?.releases ?? 0,
    averageRiskScore: totals ? Math.round(totals.average * 10) / 10 : null,
    riskLevels: counts(['LOW', 'MODERATE', 'HIGH', 'CRITICAL'], summary.levels),
    decisions: counts(['PROCEED', 'REVIEW', 'VERIFY', 'HOLD'], summary.decisions),
    recentReleases: summary.recent,
  });
}
