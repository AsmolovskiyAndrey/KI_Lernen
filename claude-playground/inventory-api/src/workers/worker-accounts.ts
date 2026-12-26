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
  | "deactivated_email"
  | "unknown_worker"
  | "already_deactivated"
  | "not_deactivated";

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
    const existing = findByEmail(db, email);
    if (existing !== undefined && existing.deactivatedAt !== null) {
      throw new WorkerAccountError(
        "deactivated_email",
        `The worker with email ${email} is deactivated. ` +
          'Use "npm run worker:reactivate" to give them access back',
      );
    }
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
  const worker = normalized === null ? undefined : findByEmail(db, normalized);
  if (worker === undefined) {
    await verifyPassword(password, await getDummyHash());
    return null;
  }
  // A deactivated worker still costs one full verification, so the response
  // time does not reveal that the account exists (ADR 0004).
  const matches = await verifyPassword(password, worker.passwordHash);
  if (!matches || worker.deactivatedAt !== null) return null;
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
 * `createWorker`. Works for a deactivated worker and does not give access back.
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
 * Deactivates a worker and deletes all their sessions in one transaction, so
 * they lose access at once (ADR 0004). The record stays. The email is matched
 * case-insensitively and without surrounding spaces.
 */
export function deactivateWorker(db: Db, email: string): Worker {
  const normalized = lookupEmail(email);

  return db.transaction((tx) => {
    const found = findByEmail(tx, normalized);
    if (found === undefined) throw unknownWorker(email);
    if (found.deactivatedAt !== null) {
      throw new WorkerAccountError(
        "already_deactivated",
        `Worker ${found.email} is already deactivated`,
      );
    }
    tx.delete(sessions).where(eq(sessions.workerId, found.id)).run();
    return setDeactivatedAt(tx, found, new Date());
  });
}

/**
 * Gives a deactivated worker access back. Their password stays the same.
 * The email is matched case-insensitively and without surrounding spaces.
 */
export function reactivateWorker(db: Db, email: string): Worker {
  const normalized = lookupEmail(email);

  return db.transaction((tx) => {
    const found = findByEmail(tx, normalized);
    if (found === undefined) throw unknownWorker(email);
    if (found.deactivatedAt === null) {
      throw new WorkerAccountError(
        "not_deactivated",
        `Worker ${found.email} is not deactivated`,
      );
    }
    return setDeactivatedAt(tx, found, null);
  });
}

/** The stored worker with this normalized email, password hash included. */
function findByEmail(db: Pick<Db, "select">, normalized: string) {
  return db.select().from(workers).where(eq(workers.email, normalized)).get();
}

/** Sets the deactivation time of a found worker; `null` makes them active. */
function setDeactivatedAt(
  db: Pick<Db, "update">,
  worker: Worker,
  deactivatedAt: Date | null,
): Worker {
  db.update(workers)
    .set({ deactivatedAt })
    .where(eq(workers.id, worker.id))
    .run();
  return { id: worker.id, email: worker.email, name: worker.name };
}
