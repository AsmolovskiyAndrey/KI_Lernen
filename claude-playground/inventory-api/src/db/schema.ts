import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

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

/** The units a product is counted in (see GLOSSARY.md, "Unit"). */
export const productUnits = ["pcs", "kg", "l", "m"] as const;
export type ProductUnit = (typeof productUnits)[number];

export const products = sqliteTable(
  "products",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** Trimmed, 1 to 200 characters. */
    name: text("name").notNull(),
    /** Trimmed and kept in the letter case as typed. */
    sku: text("sku").notNull(),
    /**
     * The SKU in NFC and lowercased, computed in code (see `skuKey` in
     * src/products/products.ts). Unique, so a SKU is unique without regard to
     * letter case, for all letters.
     */
    skuKey: text("sku_key").notNull().unique(),
    unit: text("unit", { enum: productUnits }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    check(
      "products_unit_check",
      // The units are fixed literals, so they are safe to inline in the DDL.
      sql`${table.unit} IN (${sql.raw(productUnits.map((unit) => `'${unit}'`).join(", "))})`,
    ),
  ],
);
