# 01: Create a worker from the CLI

**What to build:** The server operator runs `npm run worker:create`, gives an email and a name, and types the password in a hidden prompt. A new worker is stored in the database. Invalid input gives a clear error and stores nothing.

This ticket adds the `workers` table, the password module, email normalization, and the `createWorker` operation of the worker accounts module. The CLI is a thin wrapper over `createWorker`. See the spec (`.scratch/auth/spec.md`) and ADR 0003.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] One migration adds the `workers` table: `id`, `email` (unique), `name`, `password_hash`, `created_at`.
- [ ] `createWorker` stores the email trimmed and lowercased.
- [ ] `createWorker` rejects an invalid email and a non-ASCII email (`z.email()`).
- [ ] `createWorker` rejects a duplicate email (also with different case or surrounding spaces) with an explicit error.
- [ ] The password is normalized to NFC before the length check and before hashing.
- [ ] Length is counted in Unicode code points: 15 to 128. 14 code points are rejected; 15 with umlauts or Cyrillic are accepted; an emoji counts as one.
- [ ] Passwords with control characters (`\p{Cc}`) are rejected. Spaces are kept; no trimming, no case change, no truncation.
- [ ] The stored hash is `scrypt` with a random salt; the database holds no plain password. Two workers with the same password get different hashes.
- [ ] `verifyPassword` accepts a password typed as `ü` (U+00FC) when the worker was created with `u` + U+0308, and the reverse.
- [ ] `npm run worker:create` reads the password from a hidden interactive prompt, never from arguments, and prints a clear success or error message.
- [ ] README explains how to create the first worker.
- [ ] Tests go through the worker accounts module (seam 2), with in-memory SQLite.
- [ ] `npm test`, `npm run typecheck`, `npm run lint` and `npm run format:check` pass.
