# How DeployGuard assesses a release

The assessment answers two questions. How many risk factors are present, and does a mandatory rule require a hold? A failed test can block a release even at a moderate score.

## Inputs and weights

Call `assessDeployment(input)` with exactly the seven fields below. The schema rejects missing fields, unknown values, extra keys and implicit conversions such as the string "false". A validation failure throws a ZodError. The caller should report invalid fields before saving an assessment.

| Field | Accepted input | Points added |
| --- | --- | --- |
| testStatus | passed, failed or incomplete | 30 for failed or incomplete |
| rollbackPlan | Boolean | 25 when false |
| databaseMigration | Boolean | 20 when true |
| codeReview | Boolean | 15 when false |
| environment | development, staging or production | 10 for production |
| configurationChanges | Boolean | 10 when true |
| filesChanged | Nonnegative integer | 5 above 30 |

Each rule contributes once. The maximum raw total is 115. The displayed score is capped at 100. All matched reasons and recommendations remain visible even when the cap applies.

## Decision policy

| Score | Level | Default decision |
| --- | --- | --- |
| 0–24 | LOW | PROCEED |
| 25–49 | MODERATE | REVIEW |
| 50–74 | HIGH | VERIFY |
| 75–100 | CRITICAL | HOLD |

The following conditions force HOLD while preserving the score and level.

- Automated tests failed in any environment.
- A production release has no rollback plan.
- A production database migration lacks code review.

An incomplete suite adds 30 points. Only a confirmed failure triggers the test-related mandatory hold. A critical score alone can produce HOLD with an empty holdReasons list. The release team makes the final decision. The engine does not execute deployments.

## Worked example

```json
{
  "environment": "production",
  "filesChanged": 45,
  "testStatus": "passed",
  "rollbackPlan": false,
  "databaseMigration": true,
  "codeReview": false,
  "configurationChanges": true
}
```

The score is 25 + 20 + 15 + 10 + 10 + 5 = **85**. The level is CRITICAL and the decision is HOLD. Both the missing rollback plan and the unreviewed migration independently trigger a hold.

After preparing a rollback plan and completing review, reassessing the same release gives **45, MODERATE, REVIEW**. Both mandatory holds clear. The migration, production environment, configuration changes and file count still contribute points.

## Integration and limits

The pure function in `server/src/services/riskEngine.js` returns riskScore, riskLevel, decision, holdReasons, riskFactors and recommendations. Each risk factor corresponds to the recommendation at the same index. Call it again with updated inputs for reassessment. It has no database or network dependency.

The weights are a proposed policy based on judgment. They give more weight to failed checks and difficult recovery than to change size. They have not been calibrated against production failures. A score of 85 does not mean an 85% chance of failure. Inputs are self-reported. A future version could verify test results against a CI system.

Run `npm test -- tests/riskEngine.test.js` from the server directory. Tests cover boundaries, multiple simultaneous holds, the score cap and invalid inputs.

---

## Activity 4 — Risk Assessment Algorithm Review

**Date:** 18 December 2026  
**Tool:** CodeZero VS Code Extension  
**AI Provider:** GitHub Copilot

### Objective

Review the deployment risk assessment algorithm for
logical inconsistencies, missing edge cases and
misleading recommendations.

### How Code0 helped

The initial risk engine was developed with ChatGPT
assistance. I used Code0 to independently review its
implementation, scoring rules, validation schemas,
documentation and automated tests.

Code0 identified a minor issue where the recommendation
for incomplete automated tests implied that failures
had already occurred.

### Independent verification

I reviewed the reported issue and confirmed that an
incomplete test suite does not necessarily indicate
failed tests.

I updated the recommendation wording and added a
regression test covering the incomplete-test scenario.

### Outcome

- Improved recommendation accuracy.
- Preserved existing risk weights and decision rules.
- Increased risk engine tests from 24 to 25.
- Successfully passed all 32 backend tests.

### Key learning

I learned that a technically correct algorithm can
still produce misleading guidance. Reviewing the
meaning of recommendations is as important as
verifying numerical calculations.