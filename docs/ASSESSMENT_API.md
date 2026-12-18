# Assessments and revisions

These endpoints use one local workspace. Authentication and ownership checks are still pending. Use fictional data and keep access local.

| Method | Path                            | Successful response                                                      |
| ------ | ------------------------------- | ------------------------------------------------------------------------ |
| POST   | /api/assessments                | 201 with the saved assessment and a Location header                      |
| GET    | /api/assessments                | 200 with items, total, page and limit                                    |
| GET    | /api/assessments/:id            | 200 with one snapshot                                                    |
| POST   | /api/assessments/:id/reassess   | 201 with a new linked snapshot                                           |
| GET    | /api/assessments/:id/comparison | 200 with the revision and its parent, score difference and changed holds |

Send JSON with Content-Type application/json. To create the first assessment use the example in [database design](DATABASE_DESIGN.md) with an existing project ID. Send only the inputs object inside the reassessment body, including all seven input fields. The server inherits the original version and project. The scoring function supplies every result.

## Reassessment body

```json
{
  "inputs": {
    "environment": "production",
    "filesChanged": 45,
    "testStatus": "passed",
    "rollbackPlan": true,
    "databaseMigration": true,
    "codeReview": true,
    "configurationChanges": true
  }
}
```

Use the ID of the **new** assessment for comparison. The response includes previous, current, scoreReduction, samePolicy, resolvedHolds and addedHolds. A change from 85 to 45 gives a positive 40-point reduction. Negative values mean a higher score. If samePolicy is false, policy changes may explain part of the difference.

## History and errors

Optional list parameters are projectId, page (1–10000) and limit (1–100). Pages default to 20 records starting at page 1, newest first. For example, GET /api/assessments?page=1&limit=5 returns up to five assessments. Add projectId to restrict results to one project.

Invalid IDs, body fields and query parameters return 400. Missing resources return 404. Comparing an original record with no previous assessment returns 409.

Run `npm test` and then `node scripts/checkAssessmentApi.js` in the server directory. The second command creates and removes a randomly named test database on local MongoDB port 27017.
