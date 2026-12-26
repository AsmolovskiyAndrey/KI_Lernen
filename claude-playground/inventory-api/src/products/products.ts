import { and, desc, eq, lt, ne, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client.ts";
import {
  productUnits,
  products,
  stockMovements,
  workers,
  type ProductUnit,
  type StockMovementType,
} from "../db/schema.ts";
import type { Worker } from "../workers/worker-accounts.ts";
import { fromThousandths, toThousandths } from "./quantity.ts";

/** A product as the API shows it. `stockLevel` is in the product's unit. */
export type Product = {
  id: number;
  name: string;
  sku: string;
  unit: ProductUnit;
  stockLevel: number;
};

/** A stock movement as the API shows it. `quantity` is in the product's unit. */
export type StockMovement = {
  id: number;
  productId: number;
  type: StockMovementType;
  quantity: number;
  note: string | null;
  /** ISO 8601. */
  recordedAt: string;
  recordedBy: { id: number; name: string };
};

/** The worker who records a stock movement. */
type Recorder = Pick<Worker, "id" | "name">;

export type ProductErrorCode =
  | "invalid_input"
  | "not_found"
  | "duplicate_sku"
  | "has_stock_movements"
  | "insufficient_stock";

/** An expected failure of a products operation. Nothing was changed. */
export class ProductError extends Error {
  override name = "ProductError";
  readonly code: ProductErrorCode;

  constructor(code: ProductErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** A write-off of more than the stock level. Nothing was recorded. */
export class InsufficientStockError extends ProductError {
  override name = "InsufficientStockError";
  /** The current stock level, in the product's unit. */
  readonly stockLevel: number;

  constructor(stockLevel: number) {
    super("insufficient_stock", "Insufficient stock");
    this.stockLevel = stockLevel;
  }
}

const NAME_MAX = 200;
const SKU_MAX = 64;
const NOTE_MAX = 500;
const QUANTITY_MAX = 1_000_000_000;

const unitSchema = z.enum(productUnits, {
  error: `Unit must be one of ${productUnits.join(", ")}`,
});

/** The fields a client may send for a product, before the content checks. */
const productFields = {
  name: z.string({ error: "Name must be a string" }),
  sku: z.string({ error: "SKU must be a string" }),
  unit: unitSchema,
};

/**
 * An error map for a strict object: an unknown key gets `${unknownPrefix}:`
 * and the keys, any other issue gets `otherMessage`.
 */
function strictObjectError(
  unknownPrefix: string,
  otherMessage: string,
): z.core.$ZodErrorMap {
  return (issue) =>
    issue.code === "unrecognized_keys"
      ? `${unknownPrefix}: ${issue.keys.join(", ")}`
      : otherMessage;
}

/** The message for a request body that is not a JSON object or has an unknown field. */
const bodyShapeError = strictObjectError(
  "Unknown field",
  "Request body must be a JSON object",
);

const newProductSchema = z.strictObject(productFields, {
  error: bodyShapeError,
});

/** The body of a product change: any non-empty subset of the product fields. */
const productChangesSchema = newProductSchema
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, {
    error: `Request body must have at least one of ${Object.keys(productFields).join(", ")}`,
  });

/** The body of a receipt or a write-off, before the content checks. */
const movementSchema = z.strictObject(
  {
    quantity: z.number({ error: "Quantity must be a number" }),
    note: z.string({ error: "Note must be a string" }).nullish(),
  },
  { error: bodyShapeError },
);

function invalid(message: string): ProductError {
  return new ProductError("invalid_input", message);
}

/** Parses `input` with `schema` or throws the first issue as `invalid_input`. */
function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const [issue] = result.error.issues;
  throw invalid(issue?.message ?? "Invalid request body");
}

/** Length in Unicode code points, so an emoji counts as one character. */
function codePointLength(value: string): number {
  return [...value].length;
}

function checkName(raw: string): string {
  const name = raw.trim();
  if (codePointLength(name) < 1 || codePointLength(name) > NAME_MAX) {
    throw invalid(`Name must have 1 to ${NAME_MAX} characters`);
  }
  return name;
}

function checkSku(raw: string): string {
  const sku = raw.trim();
  if (codePointLength(sku) < 1 || codePointLength(sku) > SKU_MAX) {
    throw invalid(`SKU must have 1 to ${SKU_MAX} characters`);
  }
  if (/\p{Cc}/u.test(sku)) {
    throw invalid("SKU must not contain control characters");
  }
  return sku;
}

/**
 * Checks a quantity from a request and returns it in thousandths. The unit
 * is checked separately (`checkQuantityForUnit`), once the product is known.
 */
function parseQuantity(quantity: number): number {
  if (!(quantity > 0 && quantity <= QUANTITY_MAX)) {
    throw invalid(
      `Quantity must be greater than 0 and at most ${QUANTITY_MAX}`,
    );
  }
  const thousandths = toThousandths(quantity);
  if (thousandths === null) {
    throw invalid("Quantity must have at most 3 decimal places");
  }
  return thousandths;
}

/** A quantity in `pcs` must be whole: nobody records half a piece. */
function checkQuantityForUnit(thousandths: number, unit: ProductUnit): void {
  if (unit === "pcs" && !Number.isInteger(fromThousandths(thousandths))) {
    throw invalid("Quantity must be a whole number for a product in pcs");
  }
}

/** Trims a note. An empty or missing note is `null`. */
function checkNote(raw: string | null | undefined): string | null {
  const note = raw?.trim() ?? "";
  if (codePointLength(note) > NOTE_MAX) {
    throw invalid(`Note must have at most ${NOTE_MAX} characters`);
  }
  return note === "" ? null : note;
}

/**
 * The key that makes a SKU unique without regard to letter case, for all
 * letters: NFC, so a letter has one form, then lowercased.
 */
function skuKey(sku: string): string {
  return sku.normalize("NFC").toLowerCase();
}

/**
 * Parses a product id from a URL path segment. Only a positive integer in
 * canonical form (digits, no leading zero) is valid. A valid id too large to
 * be stored cannot belong to a product, so it is `not_found`.
 */
function parseProductId(raw: string): number {
  const id = parseCanonicalPositiveInteger(raw);
  if (id === "not_canonical") {
    throw invalid("Product id must be a positive integer");
  }
  if (id === "unsafe") throw productNotFound();
  return id;
}

/**
 * Parses a positive integer in canonical form (digits, no leading zero).
 * `unsafe` is a canonical integer too large to be an exact JS number, so it
 * cannot be a stored id.
 */
function parseCanonicalPositiveInteger(
  raw: string,
): number | "not_canonical" | "unsafe" {
  if (!/^[1-9][0-9]*$/.test(raw)) return "not_canonical";
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : "unsafe";
}

function productNotFound(): ProductError {
  return new ProductError("not_found", "Product not found");
}

function duplicateSku(): ProductError {
  return new ProductError(
    "duplicate_sku",
    "A product with this SKU already exists",
  );
}

function unitChangeRefused(): ProductError {
  return new ProductError(
    "has_stock_movements",
    "The unit of a product with stock movements cannot change",
  );
}

function deletionRefused(): ProductError {
  return new ProductError(
    "has_stock_movements",
    "A product with stock movements cannot be deleted",
  );
}

/** Whether the product has at least one stock movement. */
function hasStockMovements(tx: Tx, productId: number): boolean {
  const movement = tx
    .select({ id: stockMovements.id })
    .from(stockMovements)
    .where(eq(stockMovements.productId, productId))
    .limit(1)
    .get();
  return movement !== undefined;
}

/** The columns of a product that operations read. */
const productColumns = {
  id: products.id,
  name: products.name,
  sku: products.sku,
  unit: products.unit,
};

/** A database transaction, as `db.transaction` passes it to its callback. */
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Products that match `where` (all without it), each with its stock level
 * in thousandths: all its receipts minus all its write-offs (ADR 0005).
 */
function selectProductsWithStock(db: Db | Tx, where?: SQL) {
  const stockLevelThousandths = sql<number>`coalesce(sum(
    case when ${stockMovements.type} = ${"receipt" satisfies StockMovementType}
      then ${stockMovements.quantity} else -${stockMovements.quantity} end
  ), 0)`;
  return db
    .select({ ...productColumns, stockLevelThousandths })
    .from(products)
    .leftJoin(stockMovements, eq(stockMovements.productId, products.id))
    .where(where)
    .groupBy(products.id);
}

type ProductWithStockRow = Omit<Product, "stockLevel"> & {
  stockLevelThousandths: number;
};

/** Throws `not_found` unless a product with `id` exists. */
function assertProductExists(db: Db | Tx, id: number): void {
  const product = db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.id, id))
    .get();
  if (product === undefined) throw productNotFound();
}

/** The product with `id` and its stock level in thousandths, or `not_found`. */
function findProduct(db: Db | Tx, id: number): ProductWithStockRow {
  const product = selectProductsWithStock(db, eq(products.id, id)).get();
  if (product === undefined) throw productNotFound();
  return product;
}

/** Whether a product other than `productId` has the SKU key `key`. */
function isSkuKeyTakenByAnotherProduct(
  tx: Tx,
  key: string,
  productId: number,
): boolean {
  const other = tx
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.skuKey, key), ne(products.id, productId)))
    .get();
  return other !== undefined;
}

function toProduct({
  stockLevelThousandths,
  ...row
}: ProductWithStockRow): Product {
  return { ...row, stockLevel: fromThousandths(stockLevelThousandths) };
}

/** The columns of a stock movement that operations read. */
const stockMovementColumns = {
  id: stockMovements.id,
  productId: stockMovements.productId,
  type: stockMovements.type,
  quantity: stockMovements.quantity,
  note: stockMovements.note,
  recordedAt: stockMovements.recordedAt,
};

/** The columns of the worker who recorded a stock movement, as `recordedBy`. */
const recordedByColumns = { id: workers.id, name: workers.name };

/** A stored stock movement with the worker who recorded it. */
type StockMovementRow = Omit<StockMovement, "quantity" | "recordedAt"> & {
  /** In thousandths. */
  quantity: number;
  recordedAt: Date;
};

function toStockMovement(row: StockMovementRow): StockMovement {
  return {
    ...row,
    quantity: fromThousandths(row.quantity),
    recordedAt: row.recordedAt.toISOString(),
  };
}

/**
 * Inserts a stock movement recorded now by `recordedBy`. `quantity` is in
 * thousandths and already checked.
 */
function insertStockMovement(
  tx: Tx,
  movement: {
    productId: number;
    type: StockMovementType;
    quantity: number;
    note: string | null;
  },
  recordedBy: Recorder,
): StockMovement {
  const row = tx
    .insert(stockMovements)
    .values({ ...movement, workerId: recordedBy.id, recordedAt: new Date() })
    .returning(stockMovementColumns)
    .get();
  return toStockMovement({
    ...row,
    recordedBy: { id: recordedBy.id, name: recordedBy.name },
  });
}

/**
 * Creates a product. `input` is the request body as the client sent it:
 * `{ name, sku, unit }`. A new product has a stock level of 0.
 */
export function createProduct(db: Db, input: unknown): Product {
  const fields = parse(newProductSchema, input);
  const sku = checkSku(fields.sku);
  const values = {
    name: checkName(fields.name),
    sku,
    skuKey: skuKey(sku),
    unit: fields.unit,
  };
  const [row] = db
    .insert(products)
    .values(values)
    .onConflictDoNothing({ target: products.skuKey })
    .returning(productColumns)
    .all();
  if (row === undefined) throw duplicateSku();
  // A new product has no stock movements yet.
  return { ...row, stockLevel: 0 };
}

/**
 * All products with their stock levels, sorted by SKU without regard to
 * letter case.
 */
export function listProducts(db: Db): Product[] {
  return selectProductsWithStock(db)
    .orderBy(products.skuKey, products.sku)
    .all()
    .map(toProduct);
}

/** The product with the id from a URL path segment, with its stock level. */
export function getProduct(db: Db, rawId: string): Product {
  const id = parseProductId(rawId);
  return toProduct(findProduct(db, id));
}

/**
 * Changes the product with the id from a URL path segment. `input` is the
 * request body as the client sent it: any subset of `{ name, sku, unit }`.
 * Returns the changed product with its stock level.
 */
export function updateProduct(db: Db, rawId: string, input: unknown): Product {
  const id = parseProductId(rawId);
  const fields = parse(productChangesSchema, input);
  const sku = fields.sku === undefined ? undefined : checkSku(fields.sku);
  const changes = {
    ...(fields.name !== undefined && { name: checkName(fields.name) }),
    ...(sku !== undefined && { sku, skuKey: skuKey(sku) }),
    ...(fields.unit !== undefined && { unit: fields.unit }),
  };

  // The checks and the update run in one `immediate` transaction, so no other
  // writer can add a movement or take the SKU between them. The unique index
  // on `sku_key` stays as the last line of defence.
  return db.transaction(
    (tx) => {
      const product = findProduct(tx, id);
      if (
        changes.unit !== undefined &&
        changes.unit !== product.unit &&
        hasStockMovements(tx, id)
      ) {
        throw unitChangeRefused();
      }
      if (
        changes.skuKey !== undefined &&
        isSkuKeyTakenByAnotherProduct(tx, changes.skuKey, id)
      ) {
        throw duplicateSku();
      }

      tx.update(products).set(changes).where(eq(products.id, id)).run();
      return toProduct(findProduct(tx, id));
    },
    { behavior: "immediate" },
  );
}

/**
 * Deletes the product with the id from a URL path segment. A product with
 * stock movements is never deleted, so its history stays (ADR 0005).
 */
export function deleteProduct(db: Db, rawId: string): void {
  const id = parseProductId(rawId);

  db.transaction(
    (tx) => {
      if (hasStockMovements(tx, id)) throw deletionRefused();
      const deleted = tx
        .delete(products)
        .where(eq(products.id, id))
        .returning({ id: products.id })
        .get();
      if (deleted === undefined) throw productNotFound();
    },
    { behavior: "immediate" },
  );
}

/**
 * Records a stock movement of `type` for the product with the id from a URL
 * path segment. `input` is the request body as the client sent it:
 * `{ quantity, note? }`. The server sets the time; `recordedBy` is the
 * signed-in worker. A write-off of more than the stock level is refused.
 */
function recordStockMovement(
  db: Db,
  type: StockMovementType,
  rawProductId: string,
  input: unknown,
  recordedBy: Recorder,
): StockMovement {
  const productId = parseProductId(rawProductId);
  const fields = parse(movementSchema, input);
  const quantity = parseQuantity(fields.quantity);
  const note = checkNote(fields.note);

  // The stock check and the insert run in one synchronous transaction, so no
  // other write-off can change the stock level between them (ADR 0005).
  // `immediate` takes the write lock at BEGIN: a writer in another process
  // waits for it and then sees the new stock level, instead of failing with
  // SQLITE_BUSY when it upgrades a read lock.
  return db.transaction(
    (tx) => {
      const product = findProduct(tx, productId);
      checkQuantityForUnit(quantity, product.unit);
      if (type === "write-off" && quantity > product.stockLevelThousandths) {
        throw new InsufficientStockError(
          fromThousandths(product.stockLevelThousandths),
        );
      }

      return insertStockMovement(
        tx,
        { productId, type, quantity, note },
        recordedBy,
      );
    },
    { behavior: "immediate" },
  );
}

/**
 * Records a receipt of the product with the id from a URL path segment.
 * `input` is the request body as the client sent it: `{ quantity, note? }`.
 * The server sets the time; `recordedBy` is the signed-in worker.
 */
export function recordReceipt(
  db: Db,
  rawProductId: string,
  input: unknown,
  recordedBy: Recorder,
): StockMovement {
  return recordStockMovement(db, "receipt", rawProductId, input, recordedBy);
}

/**
 * Records a write-off of the product with the id from a URL path segment.
 * `input` is the request body as the client sent it: `{ quantity, note? }`.
 * A write-off of more than the stock level throws `InsufficientStockError`.
 */
export function recordWriteOff(
  db: Db,
  rawProductId: string,
  input: unknown,
  recordedBy: Recorder,
): StockMovement {
  return recordStockMovement(db, "write-off", rawProductId, input, recordedBy);
}

const HISTORY_LIMIT_DEFAULT = 50;
const HISTORY_LIMIT_MAX = 200;
const historyLimitError = `limit must be an integer from 1 to ${HISTORY_LIMIT_MAX}`;
const historyBeforeError = "before must be a movement id";

/**
 * A query parameter that holds a positive safe integer in canonical form
 * (see `parseCanonicalPositiveInteger`), as a number. A repeated parameter
 * is an array: invalid.
 */
function positiveIntegerParam(message: string) {
  return z
    .string({ error: message })
    .refine((raw) => typeof parseCanonicalPositiveInteger(raw) === "number", {
      error: message,
    })
    .transform(Number);
}

/** The query of `GET /products/:id/movements`. */
const movementHistoryQuerySchema = z.strictObject(
  {
    limit: positiveIntegerParam(historyLimitError)
      .refine((limit) => limit <= HISTORY_LIMIT_MAX, {
        error: historyLimitError,
      })
      .default(HISTORY_LIMIT_DEFAULT),
    before: positiveIntegerParam(historyBeforeError).optional(),
  },
  { error: strictObjectError("Unknown query parameter", "Invalid query") },
);

/** A page of the movement history of a product, newest first. */
export type MovementHistoryPage = {
  movements: StockMovement[];
  /** The `before` for the next, older page, or `null` when there is none. */
  nextBefore: number | null;
};

/**
 * The movement history of the product with the id from a URL path segment,
 * newest first. `query` is the query string as Express parsed it.
 */
export function listStockMovements(
  db: Db,
  rawProductId: string,
  query: unknown,
): MovementHistoryPage {
  const productId = parseProductId(rawProductId);
  const { limit, before } = parse(movementHistoryQuerySchema, query);
  assertProductExists(db, productId);

  // Ids grow with time and never tie, unlike `recordedAt`, so the id orders
  // the history and marks a page boundary. One row more than `limit` tells
  // whether older movements exist.
  const rows = db
    .select({ ...stockMovementColumns, recordedBy: recordedByColumns })
    .from(stockMovements)
    .innerJoin(workers, eq(workers.id, stockMovements.workerId))
    .where(
      and(
        eq(stockMovements.productId, productId),
        before === undefined ? undefined : lt(stockMovements.id, before),
      ),
    )
    .orderBy(desc(stockMovements.id))
    .limit(limit + 1)
    .all();
  const movements = rows.slice(0, limit).map(toStockMovement);
  const oldestOnPage = movements.at(-1);
  const hasOlder = rows.length > limit && oldestOnPage !== undefined;
  return { movements, nextBefore: hasOlder ? oldestOnPage.id : null };
}
