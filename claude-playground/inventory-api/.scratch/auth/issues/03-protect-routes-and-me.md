# 03: Protect all routes by default and show the current worker

**What to build:** Every route except `GET /health` and `POST /auth/login` requires a valid session, including every route added later. A signed-in worker can call `GET /auth/me` to see who they are. A session older than 7 days or deleted from the database no longer works.

This ticket adds the `requireAuth` middleware, the "find valid session" operation of the sessions module, and the router order in `createApp`: public routers, then `requireAuth`, then protected routers and the 404 handler. See the spec (`.scratch/auth/spec.md`) and ADR 0003.

**Blocked by:** 02 (Worker logs in and gets a session cookie)

**Status:** ready-for-agent

- [ ] `GET /auth/me` with a valid session returns `200 {id, email, name}` of the current worker.
- [ ] `GET /auth/me` without a cookie, with an unknown token, or with a malformed cookie returns `401 {"error":"Unauthorized"}`.
- [ ] An unknown route without a session returns `401 {"error":"Unauthorized"}`.
- [ ] An unknown route with a valid session returns `404 {"error":"Not found"}`.
- [ ] The existing unknown-route test is updated to the two cases above (requested behavior change).
- [ ] `GET /health` and `POST /auth/login` still work without a cookie.
- [ ] A session is valid until exactly 7 days after login and is not extended by requests.
- [ ] A session older than 7 days returns `401` and is deleted from the database.
- [ ] A session deleted from the database returns `401` on the next request.
- [ ] Expiry tests fake only `Date` (`vi.useFakeTimers({ toFake: ["Date"] })`, `vi.setSystemTime`), so supertest keeps working.
- [ ] A router mounted after `requireAuth` needs no own auth check to be protected; a test with a throwaway route proves it.
- [ ] Tests go through `createApp` with supertest (seam 1). Direct database access only for the "deleted from the database" and "expired session is deleted" checks.
- [ ] `npm test`, `npm run typecheck`, `npm run lint` and `npm run format:check` pass.
