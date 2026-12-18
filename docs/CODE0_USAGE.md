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