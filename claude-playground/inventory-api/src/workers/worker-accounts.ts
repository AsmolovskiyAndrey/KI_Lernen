import type { Db } from "../db/client.ts";
import { workers } from "../db/schema.ts";
import { normalizeEmail } from "./email.ts";
import { hashPassword, validateNewPassword } from "./password.ts";

export type NewWorker = { email: string; name: string; password: string };
export type Worker = { id: number; email: string; name: string };

export type WorkerAccountErrorCode =
  "invalid_email" | "invalid_name" | "invalid_password" | "duplicate_email";

/** An expected failure of a worker accounts operation. Nothing was changed. */
export class WorkerAccountError extends Error {
  override name = "WorkerAccountError";
  readonly code: WorkerAccountErrorCode;

  constructor(code: WorkerAccountErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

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
    .returning({ id: workers.id, email: workers.email, name: workers.name })
    .all();
  if (worker === undefined) {
    throw new WorkerAccountError(
      "duplicate_email",
      `A worker with email ${email} already exists`,
    );
  }
  return worker;
}
