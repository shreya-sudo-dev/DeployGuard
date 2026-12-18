# AI-Assisted Development — Code0

## Activity 1 — Backend Architecture Review

**Date:** 18 December 2026
**Tool:** CodeZero VS Code Extension
**AI Provider:** GitHub Copilot

### Objective

Review the initial backend structure and identify
improvements before implementing application logic.

### How Code0 helped

I used Code0 to inspect the existing repository,
installed dependencies and backend structure.

It recommended:

- Separating Express application creation from server startup.
- Centralizing environment configuration and validation.
- Managing MongoDB connection and disconnection explicitly.
- Separating routes, controllers and business logic.
- Using Vitest and Supertest for automated testing.
- Centralizing error handling.

### Independent verification

I compared Code0's findings against the actual project
directory, package.json and Git commit history.

The reported dependencies and backend files matched
the existing repository.

I also reviewed how separating app.js and server.js
would allow API testing without starting the main
application server.

### Outcome

Adopted a modular backend architecture with separate
application setup, database configuration, server
startup and business logic.

Implementation and testing will follow in subsequent
development activities.

---

## Activity 2 — Backend Foundation and MongoDB Integration

**Date:** 18 December 2026  
**Tool:** CodeZero VS Code Extension  
**AI Provider:** GitHub Copilot

### Objective

Build a modular backend foundation with database
connectivity, configuration validation, centralized
error handling and a health-check endpoint.

### How Code0 helped

I used Code0 to implement the initial Express application,
MongoDB connection lifecycle and environment validation.

It also assisted in implementing graceful shutdown
handlers and automated API tests using Vitest and
Supertest.

### Independent verification

I reviewed the generated implementation and verified
the following:

- MongoDB connectivity using the MongoDB ping command.
- Successful Express server startup on port 5000.
- Live health endpoint response with connected status.
- Initial automated test suite with 9 passing tests.

During review, I identified duplicate test coverage,
an unnecessary Express application instance and
a dependency on local environment configuration
during testing.

### Outcome

Established a functional backend foundation and
identified opportunities to improve maintainability
and test isolation.

---

## Activity 3 — Debugging, Refactoring and Test Isolation

**Date:** 18 December 2026  
**Tool:** CodeZero VS Code Extension  
**AI Provider:** GitHub Copilot

### Objective

Remove redundant code, eliminate duplicate tests
and improve application testability.

### How Code0 helped

Based on the issues identified during review, I used
Code0 to refactor the Express application factory,
introduce dependency injection and consolidate
overlapping test cases.

Code0 also assisted in adding CORS tests and improving
JSON error response assertions.

### Independent verification

I reviewed the refactored implementation and executed
the automated test suite.

| Verification | Result |
|---|---|
| Connected database response | Passed |
| Disconnected database response | Passed |
| Allowed CORS origin | Passed |
| Untrusted CORS origin | Passed |
| Unknown route handling | Passed |
| Malformed JSON handling | Passed |
| Oversized request handling | Passed |
| Server startup | Passed |
| Graceful shutdown using Node.js | Passed |

### Outcome

- Consolidated two test files into one.
- Removed redundant Express application initialization.
- Increased distinct test scenarios from five to seven.
- Removed direct environment and database dependencies
  from the Express application factory.
- Successfully passed all seven automated tests.

### Key learning

I learned how dependency injection allows application
components to be tested independently of external
services. I also learned that passing tests alone
does not guarantee maintainable code or adequate
test coverage.