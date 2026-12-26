// Session tokens and their storage (ADR 0003).

import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "../db/client.ts";
import { sessions, workers } from "../db/schema.ts";
import type { Worker } from "../workers/worker-accounts.ts";

/** A session lives 7 days from login and is never extended. */
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const TOKEN_BYTES = 32;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Creates a new session for a worker and returns its plain token for the
 * cookie. Only the hash of the token is stored. Existing sessions stay valid.
 */
export function createSession(db: Db, workerId: number): string {
  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + SESSION_TTL_MS);
  db.insert(sessions)
    .values({ tokenHash: hashToken(token), workerId, createdAt, expiresAt })
    .run();
  return token;
}

/**
 * Finds the worker of a valid session by its plain token, or `null` when
 * there is none. A session is valid until `expires_at` (exclusive). An expired
 * session is deleted and treated as missing. A session of a deactivated worker
 * is treated as missing too (ADR 0004). Finding never extends a session.
 */
export function findValidSession(db: Db, token: string): Worker | null {
  const tokenHash = hashToken(token);
  const found = db
    .select({
      expiresAt: sessions.expiresAt,
      id: workers.id,
      email: workers.email,
      name: workers.name,
    })
    .from(sessions)
    .innerJoin(workers, eq(sessions.workerId, workers.id))
    .where(
      and(eq(sessions.tokenHash, tokenHash), isNull(workers.deactivatedAt)),
    )
    .get();
  if (found === undefined) return null;

  const { expiresAt, ...worker } = found;
  if (Date.now() >= expiresAt.getTime()) {
    db.delete(sessions).where(eq(sessions.tokenHash, tokenHash)).run();
    return null;
  }
  return worker;
}

/** Deletes the session with this plain token. Other sessions stay valid. */
export function deleteSession(db: Db, token: string): void {
  db.delete(sessions)
    .where(eq(sessions.tokenHash, hashToken(token)))
    .run();
}
