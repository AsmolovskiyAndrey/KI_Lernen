import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client.ts";
import { productUnits, products, type ProductUnit } from "../db/schema.ts";

/** A product as the API shows it. `stockLevel` is in the product's unit. */
export type Product = {
  id: number;
  name: string;
  sku: string;
  unit: ProductUnit;
  stockLevel: number;
};

export type ProductErrorCode = "invalid_input" | "not_found" | "duplicate_sku";

/** An expected failure of a products operation. Nothing was changed. */
export class ProductError extends Error {
  override name = "ProductError";
  readonly code: ProductErrorCode;

  constructor(code: ProductErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

const NAME_MAX = 200;
const SKU_MAX = 64;

const unitSchema = z.enum(productUnits, {
  error: `Unit must be one of ${productUnits.join(", ")}`,
});

/** The fields a client may send for a product, before the content checks. */
const productFields = {
  name: z.string({ error: "Name must be a string" }),
  sku: z.string({ error: "SKU must be a string" }),
  unit: unitSchema,
};

const newProductSchema = z.strictObject(productFields, {
  error: (issue) =>
    issue.code === "unrecognized_keys"
      ? `Unknown field: ${issue.keys.join(", ")}`
      : "Request body must be a JSON object",
});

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
  if (!/^[1-9][0-9]*$/.test(raw)) {
    throw invalid("Product id must be a positive integer");
  }
  const id = Number(raw);
  if (!Number.isSafeInteger(id)) throw productNotFound();
  return id;
}

function productNotFound(): ProductError {
  return new ProductError("not_found", "Product not found");
}

/** The columns of a product that operations read. */
const productColumns = {
  id: products.id,
  name: products.name,
  sku: products.sku,
  unit: products.unit,
};

type ProductRow = Omit<Product, "stockLevel">;

/**
 * Adds the stock level to a stored product. There are no stock movements
 * yet, so every stock level is 0.
 */
function withStockLevel(row: ProductRow): Product {
  return { ...row, stockLevel: 0 };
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
  if (row === undefined) {
    throw new ProductError(
      "duplicate_sku",
      "A product with this SKU already exists",
    );
  }
  return withStockLevel(row);
}

/**
 * All products with their stock levels, sorted by SKU without regard to
 * letter case.
 */
export function listProducts(db: Db): Product[] {
  return db
    .select(productColumns)
    .from(products)
    .orderBy(products.skuKey, products.sku)
    .all()
    .map(withStockLevel);
}

/** The product with the id from a URL path segment, with its stock level. */
export function getProduct(db: Db, rawId: string): Product {
  const id = parseProductId(rawId);
  const row = db
    .select(productColumns)
    .from(products)
    .where(eq(products.id, id))
    .get();
  if (row === undefined) throw productNotFound();
  return withStockLevel(row);
}
