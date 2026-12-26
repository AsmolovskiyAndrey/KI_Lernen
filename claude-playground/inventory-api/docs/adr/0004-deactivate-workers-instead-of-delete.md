# 4. Deactivate workers instead of deleting them

Date: 2026-12-26

## Status

Accepted. Supersedes the worker deletion part of ADR 0003.

## Context

ADR 0003 added `worker:delete`, which deletes a worker and their sessions.
Stock movements (ADR 0005) must show which worker recorded them, and they are never deleted.
If a worker is deleted, their movements lose the information who recorded them.

Options:

- Refuse to delete a worker who has movements. The operator then can only reset the password to lock them out, and the account stays usable.
- Keep a copy of the worker's name in each movement and clear the worker reference on delete.
  The history keeps a name, but no longer points to a worker.
- Deactivate the worker: keep the record and close access.

## Decision

- Workers are never deleted. `worker:delete` is replaced by `worker:deactivate`.
- `worker:deactivate` marks the worker as deactivated and deletes all their sessions in one transaction.
  It fails and changes nothing if the worker is already deactivated.
- The same rule applies to workers without movements. There is one rule for all workers.
- Login of a deactivated worker returns the same `401 {"error":"Invalid email or password"}` as a wrong password,
  so the response does not reveal that the account exists.
- `worker:reactivate` gives access back. The password stays; the operator can reset it.
- `worker:create` fails for the email of a deactivated worker and tells the operator to use `worker:reactivate`.
  The email stays unique among all workers, deactivated ones included.
- `worker:reset-password` also works for a deactivated worker. It does not give access back.

## Consequences

- Every stock movement keeps a valid reference to the worker who recorded it.
- The `workers` table only grows. For one small shop this does not matter.
- A former worker's email cannot be used for a new worker. Reactivation is the only way back.
- Every place that signs a worker in must check that the worker is not deactivated.
