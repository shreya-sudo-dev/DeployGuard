# DeployGuard database design

## Why two collections?

A project groups releases. An assessment is a snapshot of one evaluation. Keeping assessments separately lets the dashboard page through history without loading a growing array inside every project. One project can have many releases and one release can have multiple assessments.

## Projects

| Field                | Meaning                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------ |
| _id                  | MongoDB ObjectId generated at creation                                                                       |
| name                 | Required, trimmed, 3–100 characters                                                                          |
| description          | Optional, trimmed, up to 500 characters                                                                      |
| repositoryUrl        | Optional HTTP or HTTPS link, up to 2048 characters, without embedded credentials. An empty string clears it. |
| createdAt, updatedAt | Mongoose timestamps                                                                                          |

Use `projectSchema.parse(body)` before creating a project. Use `projectUpdateSchema.parse(body)` for a nonempty partial edit, with update validators enabled. Treat the URL as a display link. Never put tokens in it. Display names may repeat, so use IDs for references.

## Assessments

| Field                | Meaning                                                                      |
| -------------------- | ---------------------------------------------------------------------------- |
| projectId            | Required reference to the owning project                                     |
| version              | Trimmed release label, 1–64 characters, e.g. v2.4.0                          |
| inputs               | The seven validated fields in the existing risk engine                       |
| result               | riskScore, riskLevel, decision, holdReasons, riskFactors and recommendations |
| policyVersion        | Server-controlled scoring policy identifier, initially 1.0                   |
| previousAssessmentId | Null on a first assessment. Reassessment points to the preceding record.     |
| createdAt            | Creation time of the snapshot                                                |

The model stores the computed result so a future policy change will not silently reclassify old releases. Change the policy version when scoring rules change. The two version fields refer to the application release and the scoring policy respectively.

## Write contract for the API

1. Call `Assessment.record(body)` with the project ID as a 24-character hexadecimal string, a release version and all seven inputs. The method validates the request before Mongoose can convert input types, then checks the project exists.
2. A new document calculates its result through `assessDeployment` during validation. Clients cannot supply a score, decision, policy version or parent ID.
3. Call `Assessment.reassess(parentId, { inputs })` with the previous ID as a string and a complete replacement set of inputs. It copies the stored version and project ID, links the parent and inserts a fresh snapshot. Multiple revisions can reference the same original.
4. Both methods return the saved document or null for a missing reference. The API should map these to 201 or 404 and handle Zod input errors as 400. Unexpected errors should go to centralized error handling.

### First assessment request

```json
{
  "projectId": "507f1f77bcf86cd799439011",
  "version": "v2.4.0",
  "inputs": {
    "environment": "production",
    "filesChanged": 45,
    "testStatus": "passed",
    "rollbackPlan": false,
    "databaseMigration": true,
    "codeReview": false,
    "configurationChanges": true
  }
}
```

Use a real project ID when integrating the routes. The example scores 85 with HOLD. Reassessing with rollbackPlan and codeReview both true gives 45 with REVIEW. Preserve the original record to explain the 40-point difference.

## Indexes and limits

- Project lists sort by createdAt and _id descending. Assessment history uses projectId followed by createdAt and _id descending. A separate previousAssessmentId index supports finding revisions.
- Existing document edits through save are rejected. Direct query updates, bulk writes and database access can bypass document validation. Keep HTTP assessment routes append-only and use the two model methods above.
- MongoDB references do not enforce foreign keys. Do not add project deletion without defining what happens to history.
- This phase assumes one local workspace. Before multi-user access, add an owner reference, migrate sample data and check ownership on every project and assessment operation. Derive identity from authentication. Clients cannot supply ownerId.
- These files define data contracts. HTTP endpoints and authentication are separate work.

## Verification

Run from the server folder.

```powershell
npm test -- tests/models.test.js
node scripts/checkAssessment.js
```

The Vitest suite runs without MongoDB. The second command uses a local MongoDB instance on 127.0.0.1 port 27017. It creates a randomly named deployguard_test_ database, checks missing references, saves both records, reads them back and drops only that temporary database. It never loads .env. The check needs permission to create and remove that temporary database.
