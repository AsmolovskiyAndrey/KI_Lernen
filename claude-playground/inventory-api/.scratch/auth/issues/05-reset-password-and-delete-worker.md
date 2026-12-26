# 05: Operator resets a password or deletes a worker

**What to build:** The server operator runs `npm run worker:reset-password` to give a worker a new password, or `npm run worker:delete` to remove a worker who leaves. Both end all sessions of that worker at once.

This ticket adds `resetPassword` and `deleteWorker` to the worker accounts module and two thin CLI wrappers. See the spec (`.scratch/auth/spec.md`) and ADR 0003.

**Blocked by:** 02 (Worker logs in and gets a session cookie)

**Status:** ready-for-agent

- [ ] `resetPassword` applies the same password rules as `createWorker` (NFC, 15–128 code points, no `\p{Cc}`).
- [ ] After `resetPassword`, the new password verifies and the old one does not.
- [ ] `resetPassword` deletes all sessions of the worker; sessions of other workers stay.
- [ ] `deleteWorker` deletes the worker and all their sessions (`ON DELETE CASCADE`); other workers and their sessions stay.
- [ ] Both operations find the worker by email, case-insensitive and ignoring surrounding spaces.
- [ ] Both operations return an explicit error for an unknown email and change nothing.
- [ ] `npm run worker:reset-password` reads the new password from a hidden interactive prompt, never from arguments.
- [ ] Both CLI commands print a clear success or error message.
- [ ] README documents both commands.
- [ ] Tests go through the worker accounts module (seam 2); session removal is checked in the database.
- [ ] `npm test`, `npm run typecheck`, `npm run lint` and `npm run format:check` pass.
