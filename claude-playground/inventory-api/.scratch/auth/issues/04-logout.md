# 04: Worker signs out

**What to build:** A signed-in worker calls `POST /auth/logout`. The server deletes the session and clears the cookie. The old cookie no longer works. Other sessions of the same worker keep working.

See the spec (`.scratch/auth/spec.md`) and ADR 0003.

**Blocked by:** 03 (Protect all routes by default and show the current worker)

**Status:** ready-for-agent

- [ ] `POST /auth/logout` with a valid session returns `204`.
- [ ] The response clears the `session` cookie (same `Path`, `HttpOnly`, `SameSite=Strict`, and `Secure` as on login).
- [ ] After logout, a request with the old cookie returns `401 {"error":"Unauthorized"}`.
- [ ] Logout deletes only the current session; another session of the same worker still works.
- [ ] `POST /auth/logout` without a valid session returns `401 {"error":"Unauthorized"}`.
- [ ] README mentions logout in the curl example.
- [ ] Tests go through `createApp` with supertest (seam 1).
- [ ] `npm test`, `npm run typecheck`, `npm run lint` and `npm run format:check` pass.
