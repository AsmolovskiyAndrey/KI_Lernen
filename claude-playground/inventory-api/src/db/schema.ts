import { sql, type SQL } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

/**
 * A CHECK expression: `column` is one of `values`. Only for the fixed
 * literal lists of this file: they are inlined in the DDL.
 */
function isOneOf(column: AnySQLiteColumn, values: readonly string[]): SQL {
  return sql`${column} IN (${sql.raw(values.map((value) => `'${value}'`).join(", "))})`;
}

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
  (table) => [check("products_unit_check", isOneOf(table.unit, productUnits))],
);

/** The types of a stock movement (see GLOSSARY.md, "Stock movement"). */
export const stockMovementTypes = ["receipt", "write-off"] as const;
export type StockMovementType = (typeof stockMovementTypes)[number];

/**
 * Stock movements (ADR 0005). A row is never changed or deleted. The
 * references to the product and the worker do not cascade, so neither can be
 * deleted while it has movements.
 */
export const stockMovements = sqliteTable(
  "stock_movements",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    type: text("type", { enum: stockMovementTypes }).notNull(),
    /** In thousandths of the product's unit: 2.5 kg is stored as 2500. */
    quantity: integer("quantity").notNull(),
    /** Trimmed, 1 to 500 characters, or `null` for no note. */
    note: text("note"),
    workerId: integer("worker_id")
      .notNull()
      .references(() => workers.id),
    /** Set by the server; clients cannot choose it. */
    recordedAt: integer("recorded_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    check(
      "stock_movements_type_check",
      isOneOf(table.type, stockMovementTypes),
    ),
    check("stock_movements_quantity_check", sql`${table.quantity} > 0`),
    index("stock_movements_product_id_idx").on(table.productId),
  ],
);
