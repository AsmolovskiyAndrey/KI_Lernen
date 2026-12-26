import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { sessions, workers } from "../db/schema.ts";
import { normalizeEmail } from "./email.ts";
import {
  hashPassword,
  validateNewPassword,
  verifyPassword,
} from "./password.ts";

export type NewWorker = { email: string; name: string; password: string };
export type Worker = { id: number; email: string; name: string };

export type WorkerAccountErrorCode =
  | "invalid_email"
  | "invalid_name"
  | "invalid_password"
  | "duplicate_email"
  | "unknown_worker";

/** An expected failure of a worker accounts operation. Nothing was changed. */
export class WorkerAccountError extends Error {
  override name = "WorkerAccountError";
  readonly code: WorkerAccountErrorCode;

  constructor(code: WorkerAccountErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** The columns of a worker that operations return: never the password hash. */
const workerColumns = {
  id: workers.id,
  email: workers.email,
  name: workers.name,
};

export async function createWorker(db: Db, input: NewWorker): Promise<Worker> {
  const email = normalizeEmail(input.email);
  if (email === null) {
    throw new WorkerAccountError("invalid_email", "Invalid email address");
  }

  const name = input.name.trim();
  if (name === "") {
    throw new WorkerAccountError("invalid_name", "Name must not be empty");
  }

  const password = validateNewPassword(input.password);
  if (!password.ok) {
    throw new WorkerAccountError("invalid_password", password.error);
  }

  const passwordHash = await hashPassword(password.password);

  const [worker] = db
    .insert(workers)
    .values({ email, name, passwordHash })
    .onConflictDoNothing({ target: workers.email })
    .returning(workerColumns)
    .all();
  if (worker === undefined) {
    throw new WorkerAccountError(
      "duplicate_email",
      `A worker with email ${email} already exists`,
    );
  }
  return worker;
}

let dummyHash: Promise<string> | undefined;

/**
 * A hash of a random password, computed once. Login verifies against it
 * when the email is unknown, so the response time does not reveal
 * whether the email exists.
 */
function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword(randomBytes(32).toString("base64url"));
  return dummyHash;
}

/**
 * Computes the dummy hash now. Call it once at startup, so that the first
 * login with an unknown email is not slower than the later ones.
 */
export async function warmUpLogin(): Promise<void> {
  await getDummyHash();
}

/**
 * Checks a login. Returns the worker when the email and password match,
 * otherwise `null`. Runs a hash verification also for an unknown email.
 */
export async function verifyCredentials(
  db: Db,
  email: string,
  password: string,
): Promise<Worker | null> {
  const normalized = normalizeEmail(email);
  const worker =
    normalized === null
      ? undefined
      : db.select().from(workers).where(eq(workers.email, normalized)).get();
  if (worker === undefined) {
    await verifyPassword(password, await getDummyHash());
    return null;
  }
  if (!(await verifyPassword(password, worker.passwordHash))) return null;
  return { id: worker.id, email: worker.email, name: worker.name };
}

function unknownWorker(email: string): WorkerAccountError {
  return new WorkerAccountError(
    "unknown_worker",
    `No worker with email ${email.trim()}`,
  );
}

/**
 * Normalizes an email to look up an existing worker. An invalid email
 * cannot belong to a worker, so it is an unknown worker.
 */
function lookupEmail(email: string): string {
  const normalized = normalizeEmail(email);
  if (normalized === null) throw unknownWorker(email);
  return normalized;
}

/**
 * Gives a worker a new password and deletes all their sessions, so every
 * device must log in again. The email is matched case-insensitively and
 * without surrounding spaces. The new password follows the same rules as in
 * `createWorker`.
 */
export async function resetPassword(
  db: Db,
  email: string,
  newPassword: string,
): Promise<Worker> {
  const normalized = lookupEmail(email);

  const password = validateNewPassword(newPassword);
  if (!password.ok) {
    throw new WorkerAccountError("invalid_password", password.error);
  }

  const passwordHash = await hashPassword(password.password);

  return db.transaction((tx) => {
    const [worker] = tx
      .update(workers)
      .set({ passwordHash })
      .where(eq(workers.email, normalized))
      .returning(workerColumns)
      .all();
    if (worker === undefined) throw unknownWorker(email);
    tx.delete(sessions).where(eq(sessions.workerId, worker.id)).run();
    return worker;
  });
}

/**
 * Deletes a worker. All their sessions go with them (`ON DELETE CASCADE`).
 * The email is matched case-insensitively and without surrounding spaces.
 */
export function deleteWorker(db: Db, email: string): Worker {
  const normalized = lookupEmail(email);

  const [worker] = db
    .delete(workers)
    .where(eq(workers.email, normalized))
    .returning(workerColumns)
    .all();
  if (worker === undefined) throw unknownWorker(email);
  return worker;
}
