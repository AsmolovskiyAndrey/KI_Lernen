# 04: Worker signs out

**What to build:** A signed-in worker calls `POST /auth/logout`. The server deletes the session and clears the cookie. The old cookie no longer works. Other sessions of the same worker keep working.

See the spec (`.scratch/auth/spec.md`) and ADR 0003.

**Blocked by:** 03 (Protect all routes by default and show the current worker)

Status: done

- [x] `POST /auth/logout` with a valid session returns `204`.
- [x] The response clears the `session` cookie (same `Path`, `HttpOnly`, `SameSite=Strict`, and `Secure` as on login).
- [x] After logout, a request with the old cookie returns `401 {"error":"Unauthorized"}`.
- [x] Logout deletes only the current session; another session of the same worker still works.
- [x] `POST /auth/logout` without a valid session returns `401 {"error":"Unauthorized"}`.
- [x] README mentions logout in the curl example.
- [x] Tests go through `createApp` with supertest (seam 1).
- [x] `npm test`, `npm run typecheck`, `npm run lint` and `npm run format:check` pass.
