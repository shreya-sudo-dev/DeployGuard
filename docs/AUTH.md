# Accounts and sessions

Use fictional accounts for this local demo. The API accepts JSON. Registration and login return a token and a user object with id, name and email.

| Method | Path | Request | Success |
| --- | --- | --- | --- |
| POST | /api/auth/register | name, email, password | 201 |
| POST | /api/auth/login | email, password | 200 |
| GET | /api/auth/me | Bearer token | 200 with user |
| POST | /api/auth/logout | Bearer token | 204 with no body |

Names must contain 1–80 characters after trimming. Email addresses are trimmed and lowercased. Passwords must contain at least 12 characters, include a non-space character and fit in 72 UTF-8 bytes. The server stores a bcrypt hash with cost 12. Invalid input returns 400, duplicate email returns 409 and incorrect credentials return 401.

Send `Authorization: Bearer <token>` for profile, logout, projects, assessments and dashboard requests. Health remains public. Keep the token in memory and clear it on logout or 401. Avoid logging credentials or tokens.

The API signs a one-hour JWT with a random key generated when the app starts. It checks the signature, issuer, audience, expiry, user and session version. Signing out increments the user's session version and invalidates all their sessions. Restarting the server invalidates every token. Accounts and saved data persist.

## Data ownership

The server derives ownerId from the session. Requests for another account's records return 404 for individual lookups and omit those records from lists and summaries. Records created before this change have no owner. They remain in MongoDB and require explicit migration to become visible.

## Verification and limits

Run `npm test` from the server directory. With MongoDB listening on 127.0.0.1 port 27017, run `node scripts/checkAuth.js`. The script creates and removes a temporary database and checks two users against the same API.

This demo assumes a single local server. Public deployment needs HTTPS, login and registration rate limits, managed signing keys and an account recovery process. Open registration reveals whether an email is taken.
