# 02: Worker logs in and gets a session cookie

**What to build:** A worker sends email and password to `POST /auth/login`. On success, the server creates a session in the database and sets the `session` cookie. Wrong credentials and malformed requests get clear errors that do not reveal which emails exist.

This ticket adds the `sessions` table, the sessions module (create), `createApp(db, options)` with `cookieSecure`, the `COOKIE_SECURE` variable and the `cookie-parser` dependency. See the spec (`.scratch/auth/spec.md`) and ADR 0003.

**Blocked by:** 01 (Create a worker from the CLI)

**Status:** ready-for-agent

- [ ] One migration adds the `sessions` table: `id`, `token_hash` (unique), `worker_id` (references `workers.id`, `ON DELETE CASCADE`), `created_at`, `expires_at`.
- [ ] Login with correct credentials returns `200 {id, email, name}`.
- [ ] The response sets the `session` cookie with `HttpOnly`, `SameSite=Strict`, `Path=/`, `Max-Age=604800`.
- [ ] The cookie has `Secure` when `cookieSecure` is true and does not when it is false.
- [ ] The session token is 32 random bytes. The database stores only its SHA-256 hash, never the plain token.
- [ ] `expires_at` is `created_at` + 7 days.
- [ ] Each login creates a new session, also when the request already has a session. A worker can have many sessions.
- [ ] Login email is case-insensitive and ignores surrounding spaces.
- [ ] The login password is NFC-normalized before verification.
- [ ] Unknown email and wrong password both return `401 {"error":"Invalid email or password"}`. For an unknown email the server still runs a hash verification.
- [ ] A missing or non-string `email` or `password`, an empty password, or a password over 128 code points returns `400`. The 15-character minimum is not checked at login.
- [ ] `GET /health` still works without a cookie.
- [ ] `COOKIE_SECURE` (boolean, default `true`) is in the config, `.env.example` and the README; the server passes it to `createApp`.
- [ ] README shows how to log in with curl and keep the cookie.
- [ ] Tests go through `createApp` with supertest (seam 1); workers are created through the worker accounts module.
- [ ] `npm test`, `npm run typecheck`, `npm run lint` and `npm run format:check` pass.
