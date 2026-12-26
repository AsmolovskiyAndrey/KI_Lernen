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
});
