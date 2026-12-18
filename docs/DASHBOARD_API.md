# Dashboard summary

GET /api/dashboard/summary returns an all-time summary. Add ?projectId=<id> for one project. Invalid filters return 400. An unknown project ID returns 404.

| Field              | Meaning                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------ |
| totalProjects      | Projects in scope, including projects without assessments                                                          |
| totalAssessments   | Every submitted assessment including revisions                                                                     |
| totalReassessments | Records linked to a previous assessment                                                                            |
| totalReleases      | Distinct pairs of project ID and release version                                                                   |
| averageRiskScore   | Mean latest score per release, rounded to one decimal. Null when there are no releases.                            |
| riskLevels         | Counts for LOW, MODERATE, HIGH and CRITICAL                                                                        |
| decisions          | Counts for PROCEED, REVIEW, VERIFY and HOLD                                                                        |
| recentReleases     | Five most recently assessed distinct releases with IDs, environment, version, timestamp, score, level and decision |

Risk levels and decisions use the latest assessment by createdAt, with descending _id breaking ties. A 40-point assessment can be MODERATE and HOLD at the same time because of a mandatory rule. Use decisions.HOLD for the hold count.

A release that goes from 85 HOLD to 45 REVIEW contributes two assessments, one reassessment, one release, one REVIEW and zero current holds. Both records remain available through the assessments API.

This design treats a version label within a project as one release, including multiple submissions or environment changes. Distinct labels are case sensitive. Use different version labels if deployments must count separately. The summary includes all historical versions, not just the newest version of each project. The app currently assumes one local workspace. Scope both queries by authenticated ownership before supporting multiple users.

Run npm test and node scripts/checkDashboard.js from the server folder. The latter uses and removes a unique test database on 127.0.0.1 port 27017.
