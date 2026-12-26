import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const workers = sqliteTable("workers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** Stored normalized: trimmed and lowercased. */
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  /** scrypt hash with salt and parameters, see src/workers/password.ts. */
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  /**
   * When the worker was deactivated (ADR 0004), or `null` for an active
   * worker. A deactivated worker cannot sign in; the record stays.
   */
  deactivatedAt: integer("deactivated_at", { mode: "timestamp_ms" }),
});

export const sessions = sqliteTable("sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** SHA-256 of the session token, hex. The plain token is never stored. */
  tokenHash: text("token_hash").notNull().unique(),
  workerId: integer("worker_id")
    .notNull()
    .references(() => workers.id, { onDelete: "cascade" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  /** `created_at` + 7 days. Never extended. */
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});
