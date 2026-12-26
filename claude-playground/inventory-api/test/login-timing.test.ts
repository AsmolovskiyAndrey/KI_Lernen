// Login must take the same time for an unknown email and a wrong password
// (ADR 0003). Response times are too noisy to assert, so this file counts
// scrypt computations, which dominate the login time.

import { scrypt } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Db } from "../src/db/client.ts";
import {
  deactivateWorker,
  verifyCredentials,
  warmUpLogin,
} from "../src/workers/worker-accounts.ts";
import { annaPassword, createAnna } from "./helpers/auth.ts";
import { closeTestDb, createTestDb } from "./helpers/test-db.ts";

vi.mock("node:crypto", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:crypto")>();
  return { ...original, scrypt: vi.fn(original.scrypt) };
});

let db: Db;

beforeEach(() => {
  db = createTestDb();
});

afterEach(() => {
  closeTestDb(db);
});

async function scryptCallsOf(login: () => Promise<unknown>): Promise<number> {
  vi.mocked(scrypt).mockClear();
  await login();
  return vi.mocked(scrypt).mock.calls.length;
}

// This file has its own module instance, so the first login with an unknown
// email here is the first one since startup.
it("after warm-up, the first login with an unknown email costs as much as one with a wrong password", async () => {
  await createAnna(db);
  await warmUpLogin();

  const unknownEmail = await scryptCallsOf(() =>
    verifyCredentials(db, "nobody@example.com", "wrong password here"),
  );
  const wrongPassword = await scryptCallsOf(() =>
    verifyCredentials(db, "anna@example.com", "wrong password here"),
  );

  expect(wrongPassword).toBe(1);
  expect(unknownEmail).toBe(wrongPassword);
});

it("a login of a deactivated worker costs as much as one with a wrong password", async () => {
  await createAnna(db);
  await warmUpLogin();

  const wrongPassword = await scryptCallsOf(() =>
    verifyCredentials(db, "anna@example.com", "wrong password here"),
  );
  deactivateWorker(db, "anna@example.com");
  const deactivatedCorrect = await scryptCallsOf(() =>
    verifyCredentials(db, "anna@example.com", annaPassword),
  );
  const deactivatedWrong = await scryptCallsOf(() =>
    verifyCredentials(db, "anna@example.com", "wrong password here"),
  );

  expect(wrongPassword).toBe(1);
  expect(deactivatedCorrect).toBe(wrongPassword);
  expect(deactivatedWrong).toBe(wrongPassword);
});
