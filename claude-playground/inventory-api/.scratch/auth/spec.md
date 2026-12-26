# Worker authentication

Status: archived

## Problem Statement

The inventory API has no authentication. Anyone who can reach the server can call every endpoint.
The shop wants only its warehouse workers to use the API. The owner must be able to revoke access
at once, for example when a worker leaves or a device is lost. New endpoints must not become public
by mistake when a developer forgets to protect them.

## Solution

Workers sign in with an email and a password. On login, the server creates a session in the database
and sends the session token in an `HttpOnly` cookie. The session lives 7 days from login and is never
extended. Deleting the session from the database signs the worker out at once.

Only `GET /health` and `POST /auth/login` work without a session. Every other route, including every
route added later, requires a session by default.

There is no public registration endpoint. Registration is the `worker:create` CLI command of the server operator,
not an HTTP request. So without a session only `GET /health` and `POST /auth/login` are available.

Decisions and reasons: ADR 0003 (session cookie authentication). Terms: Worker, Session,
Session token, Public endpoint (see the glossary).

## User Stories

1. As a worker, I want to sign in with my email and password, so that I can use the inventory API.
2. As a worker, I want my email to be accepted in any letter case and with surrounding spaces, so that small typing differences do not block me.
3. As a worker, I want my password with umlauts, Cyrillic or other non-ASCII letters to work, so that I can use a password in my own language.
4. As a worker, I want the same password to work from any device or keyboard, so that a different Unicode encoding of `ü` does not lock me out.
5. As a worker, I want spaces in my password to be kept as typed, so that a passphrase works exactly as I chose it.
6. As a worker, I want to stay signed in for 7 days after login, so that I do not sign in for every request.
7. As a worker, I want to be signed in on several devices at the same time, so that I can use a scanner and a desktop browser in parallel.
8. As a worker, I want to sign out, so that nobody can use my session on a shared device.
9. As a worker, I want to see who I am signed in as, so that the frontend can show my name.
10. As a worker, I want a clear `401` when my session is missing or expired, so that the frontend can send me to the login screen.
11. As a worker, I want the same error for an unknown email and a wrong password, so that an attacker cannot learn which emails have accounts.
12. As a worker, I want a `400` when the login request is malformed, so that the frontend can tell a bug from wrong credentials.
13. As a shop owner, I want only workers to reach business endpoints, so that the inventory data stays private.
14. As a shop owner, I want sessions to end after 7 days without extension, so that a forgotten session does not stay valid forever.
15. As a shop owner, I want to revoke a session by deleting it from the database, so that I can cut access at once.
16. As a shop owner, I want the database to hold no plain session tokens and no plain passwords, so that a database leak does not give access.
17. As a shop owner, I want passwords to be at least 15 characters, so that single-factor login follows NIST SP 800-63B Rev. 4.
18. As a shop owner, I want no composition rules (digits, symbols), so that workers can choose long, memorable passphrases.
19. As a server operator, I want to create a worker with a CLI command, so that only I decide who gets an account.
20. As a server operator, I want to type the password in a hidden prompt, so that it does not appear on screen or in the shell history.
21. As a server operator, I want to reset a worker's password with a CLI command, so that a worker who forgot it can sign in again.
22. As a server operator, I want a password reset to end all sessions of that worker, so that an attacker who knew the old password loses access.
23. As a server operator, I want to delete a worker with a CLI command, so that a worker who leaves loses access at once.
24. As a server operator, I want deleting a worker to delete all their sessions, so that no session outlives its worker.
25. As a server operator, I want a clear error when I create a worker with an email that already exists, so that I do not create duplicates.
26. As a server operator, I want a clear error when a password is too short, too long or has control characters, so that I can choose a valid one.
27. As a server operator, I want a clear error for an invalid or non-ASCII email, so that I know the address is not supported.
28. As a server operator, I want to turn off the `Secure` cookie flag for local HTTP, so that login works on my development machine.
29. As a developer, I want every new router to require a session by default, so that I cannot publish an endpoint by forgetting a check.
30. As a developer, I want an unknown route without a session to return `401`, so that the API does not reveal which routes exist.
31. As a developer, I want an unknown route with a session to still return `404`, so that I can tell a typo from an auth problem.
32. As a developer, I want the README to show how to create the first worker and log in with curl, so that I can try the API quickly.

## Implementation Decisions

### Schema

One new migration with two tables:

- `workers`: `id`, `email` (unique, stored normalized), `name`, `password_hash`, `created_at`.
- `sessions`: `id`, `token_hash` (unique), `worker_id` (references `workers.id`, `ON DELETE CASCADE`), `created_at`, `expires_at`.

`better-sqlite3` enables foreign keys by default, so the cascade works without extra setup.

### Modules

- **Password module** (deep module, pure functions):
  - `validateNewPassword(raw)` — normalize to NFC, count Unicode code points, require 15–128, reject `\p{Cc}`. Returns the normalized password or a validation error.
  - `hashPassword(password)` / `verifyPassword(password, hash)` — `scrypt` from `node:crypto`, random salt per password, `timingSafeEqual`. The stored hash encodes salt and parameters.
  - No trimming, no case change, no truncation, no composition rules.
- **Email normalization** — trim, lowercase, validate with `z.email()`. Non-ASCII addresses are rejected (verified: zod 4.6.7 rejects them).
- **Worker accounts module** — `createWorker(db, {email, name, password})`, `resetPassword(db, email, password)`, `deleteWorker(db, email)`. Uses the password module and email normalization. `resetPassword` deletes all sessions of the worker. Duplicate email and unknown worker are explicit errors.
- **Sessions module** — create a session (32 random bytes, store the SHA-256 hash, `expires_at` = now + 7 days), find a valid session by token (an expired session is deleted and treated as missing), delete a session by token.
- **Auth router** — `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`.
- **`requireAuth` middleware** — reads the `session` cookie, finds a valid session, attaches the current worker to the request, else `401`.
- **CLI** — three npm scripts `worker:create`, `worker:reset-password`, `worker:delete`. Thin wrappers over the worker accounts module: parse arguments, read the password from a hidden interactive prompt, print the result.

### App wiring

- `createApp(db, options)` gets an options object with `cookieSecure`. The server passes the value from config.
- Order in `createApp`: cookie parsing, JSON body parsing, public routers (health, login), `requireAuth`, protected routers (logout, me, all future routers), 404 handler, error handler.
- Consequence: the 404 handler sits behind `requireAuth`. An unknown route returns `401` without a session and `404` with one.

### Configuration

- New variable `COOKIE_SECURE` (boolean, default `true`). Documented in `.env.example` and the README with `false` for local HTTP.
- New dependency: `cookie-parser` (and its types), to read the cookie.

### API contract

| Endpoint            | Session | Success                                        |
| ------------------- | ------- | ---------------------------------------------- |
| `GET /health`       | no      | unchanged                                      |
| `POST /auth/login`  | no      | `200 {id, email, name}`, sets `session` cookie |
| `POST /auth/logout` | yes     | `204`, deletes the session, clears the cookie  |
| `GET /auth/me`      | yes     | `200 {id, email, name}`                        |

- Login body: `{email, password}`. Missing or non-string field → `400`. Password at login: non-empty, at most 128 code points, NFC-normalized before verify; the 15-character minimum is not checked at login.
- Unknown email or wrong password → `401 {"error":"Invalid email or password"}`. For an unknown email the server still runs a hash verification, so timing does not reveal whether the email exists.
- No valid session → `401 {"error":"Unauthorized"}`.
- Cookie `session`: `HttpOnly`, `SameSite=Strict`, `Path=/`, `Max-Age=604800`, `Secure` when `cookieSecure` is true.
- A new login always creates a new session, even if the request already has one.

## Testing Decisions

- Good tests check external behavior only: HTTP status, body and cookies, or the result of a worker accounts operation. They do not check internal function calls or module structure.
- **Seam 1 — HTTP through `createApp` with supertest.** Main seam. Covers login, logout, `/auth/me`, `requireAuth`, cookie attributes, error codes, and `cookieSecure` both on and off.
- **Seam 2 — worker accounts module.** HTTP tests create workers through it. It also covers password rules (15–128 code points, NFC equivalence of `ü` as U+00FC and `u` + U+0308, emoji as one code point, control characters), email normalization and rejection, duplicate email, and that reset and delete remove sessions.
- The CLI wrappers have no automated tests. They are checked by hand with the README steps.
- Session expiry: use `vi.useFakeTimers({ toFake: ["Date"] })` and `vi.setSystemTime`. Only `Date` is faked, so supertest timers keep working. Confirm this on the first expiry test.
- Direct database access in tests only where the criterion is about the database: "a session deleted from the database is rejected at once" and "the database holds no plain token or password".
- Each test uses its own in-memory SQLite with all migrations (ADR 0002, `createTestDb` / `closeTestDb`).
- Prior art: the existing health and unknown-route tests (supertest against `createApp` with an in-memory database).
- The existing unknown-route test expects `404`. Update it: without a session → `401 {"error":"Unauthorized"}`; with a session → `404 {"error":"Not found"}`. This is a requested behavior change.
- All of `npm test`, `npm run typecheck`, `npm run lint` and `npm run format:check` must pass.

## Out of Scope

- Rate limiting on login. It is a known risk in ADR 0003 and belongs to a later ticket.
- Roles and permissions.
- Public registration and any account management over HTTP.
- "Sign out on all devices" endpoint.
- Session extension or refresh.
- Background cleanup of expired sessions.
- Non-ASCII email addresses.
- Cross-site frontends (`SameSite=Strict` blocks them; they need a new decision).

## Further Notes

- Password normalization (NFC) is fixed now. Changing it later breaks all existing password hashes.
- Password rules follow NIST SP 800-63B Rev. 4, §3.1.1.2. Rev. 4 recommends NFC; the older Rev. 3 recommended NFKC or NFKD.
- Expired sessions stay in the database until a request presents them or the worker is deleted.
