# 3. Session cookie authentication for workers

Date: 2026-12-26

## Status

Accepted. The worker deletion part is superseded by ADR 0004.

## Context

Only warehouse workers may use the API. The API needs authentication.
Requirements from the owner:

- Without authentication, only `GET /health` and login are available.
- New endpoints require authentication by default.
- After login, the server creates a session in the database and puts its token in a cookie.
- A session lives 7 days and is never extended.
- Deleting the session from the database must be enough to invalidate the token.

The API serves one small shop. Clients are a browser frontend on the same site and curl for debugging.

## Decision

### Accounts

- There is no public registration. The server operator manages workers with CLI commands:
  `worker:create`, `worker:reset-password`, `worker:delete`.
- The CLI reads passwords from a hidden interactive prompt, never from arguments.
- `worker:reset-password` deletes all sessions of the worker.
- `worker:delete` deletes the worker. Its sessions go with it (`ON DELETE CASCADE`;
  `better-sqlite3` enables foreign keys by default).
- There are no roles. All workers have the same rights.

### Credentials

- A worker signs in with email and password.
- Email: trimmed and lowercased before it is stored or looked up. Validated with `z.email()`.
  Addresses with non-ASCII characters are not supported (`z.email()` rejects them).
- Password rules follow NIST SP 800-63B Rev. 4, §3.1.1.2:
  - Normalize to Unicode NFC before length checks and before hashing.
  - Count length in Unicode code points after normalization.
  - Length: 15 to 128 code points. 15 is the Rev. 4 minimum for a single-factor password.
  - Reject control characters (`\p{Cc}`). Accept everything else, including spaces.
  - No composition rules. No trimming. No truncation. No case change.
- Password hash: `scrypt` from `node:crypto` with a random salt per password.
  Compare with `timingSafeEqual`. No new dependency.

### Sessions

- Session token: 32 random bytes from `node:crypto`.
- The `sessions` table stores only the SHA-256 hash of the token, so a database leak gives no usable cookies.
- `expires_at` = `created_at` + 7 days. Requests never extend it.
- An expired session is treated as missing and deleted when a request presents it. There is no background cleanup.
- A worker can have many sessions.

### Cookie

- Name `session`. Attributes: `HttpOnly`, `SameSite=Strict`, `Path=/`, `Max-Age` 7 days.
- `Secure` is controlled by `COOKIE_SECURE` (default `true`; set `false` in `.env` for local HTTP).
- Cookies are read with the `cookie-parser` middleware (new dependency).

### Endpoints

| Endpoint            | Public | Success                                   |
| ------------------- | ------ | ----------------------------------------- |
| `GET /health`       | yes    | unchanged                                 |
| `POST /auth/login`  | yes    | `200 {id, email, name}` and sets cookie   |
| `POST /auth/logout` | no     | `204`, deletes the session and the cookie |
| `GET /auth/me`      | no     | `200 {id, email, name}`                   |

- Login body without a string `email` or `password` → `400`.
- Unknown email or wrong password → `401 {"error":"Invalid email or password"}`, the same for both.
  For an unknown email the server still computes a hash, so response time does not reveal whether the email exists.
- Login checks only that the password is non-empty and at most 128 code points. The 15-character minimum applies on create and reset.
- Missing, unknown or expired session → `401 {"error":"Unauthorized"}`.

### Protected by default

`createApp` mounts the public routers first, then a global `requireAuth` middleware, then every other router.
Any router mounted after `requireAuth` needs a session. An unknown route without a session returns `401`, not `404`.
This does not reveal which routes exist.

## Consequences

- Revoking access is one `DELETE` in the database.
- No new dependency except `cookie-parser`.
- `SameSite=Strict` blocks cross-site requests with the cookie. A frontend on another site would need a new decision.
- **Known risk:** there is no rate limiting on login. Password guessing is limited only by scrypt cost. Add rate limiting in a later ticket.
- Changing the password normalization later would break existing hashes. NFC is fixed now.
- Expired sessions stay in the database until they are presented or the worker is deleted.
