# 01: Deactivate workers instead of deleting them

Status: ready-for-agent

**Blocked by:** None (can start immediately).

**What to build:** The server operator deactivates a worker instead of deleting them, and can give access back.
A deactivated worker cannot sign in, and every open session of theirs ends at once. Their record stays,
so stock movements (ticket 03) can always show who recorded them. See ADR 0004 and the spec `.scratch/stock/spec.md`.

**Note:** this ticket and ticket 02 both change the schema and add a migration. Do them one after the other, not in parallel branches, or the migration numbers collide.

- [x] `worker:deactivate -- --email <email>` deactivates the worker and deletes all their sessions in one transaction. It prints what it did.
- [x] `worker:deactivate` for an unknown email or an already deactivated worker fails with a reason, changes nothing and exits with a non-zero code.
- [x] `worker:reactivate -- --email <email>` gives a deactivated worker access back. Their password stays the same.
- [x] `worker:reactivate` for an unknown email or an active worker fails with a reason, changes nothing and exits with a non-zero code.
- [x] `worker:delete` and the delete function are removed. Their tests move to deactivation.
- [x] `POST /auth/login` with the correct email and password of a deactivated worker returns `401 {"error":"Invalid email or password"}`, the same as a wrong password, and does not reveal by timing that the account exists.
- [x] A session of a deactivated worker is not valid: a protected request with it returns `401`.
- [x] `worker:create` with the email of a deactivated worker (any letter case) fails and tells the operator to use `worker:reactivate`.
- [x] `worker:reset-password` works for a deactivated worker and does not give access back.
- [x] After `worker:reactivate`, the worker signs in again with their password.
- [x] One new migration adds the deactivation state to workers. Existing workers stay active.
- [x] README describes `worker:deactivate` and `worker:reactivate` instead of `worker:delete`.
- [x] Tests: worker accounts module functions for deactivation, reactivation, create and reset; HTTP for login and session of a deactivated worker.
- [x] `npm test`, `npm run typecheck`, `npm run lint` and `npm run format:check` pass.
