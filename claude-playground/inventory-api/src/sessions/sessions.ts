// Session tokens and their storage (ADR 0003).

import { createHash, randomBytes } from "node:crypto";
import type { Db } from "../db/client.ts";
import { sessions } from "../db/schema.ts";

/** A session lives 7 days from login and is never extended. */
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const TOKEN_BYTES = 32;

export type NewSession = {
  /** The plain token for the cookie. Only its hash is stored. */
  token: string;
  expiresAt: Date;
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Creates a new session for a worker. Existing sessions stay valid. */
export function createSession(db: Db, workerId: number): NewSession {
  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + SESSION_TTL_MS);
  db.insert(sessions)
    .values({ tokenHash: hashToken(token), workerId, createdAt, expiresAt })
    .run();
  return { token, expiresAt };
}
