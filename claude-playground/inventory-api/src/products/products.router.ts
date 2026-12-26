import { Router, type ErrorRequestHandler } from "express";
import { currentWorker } from "../auth/require-auth.ts";
import type { Db } from "../db/client.ts";
import {
  createProduct,
  deleteProduct,
  getProduct,
  InsufficientStockError,
  listProducts,
  listStockMovements,
  ProductError,
  recordReceipt,
  recordWriteOff,
  updateProduct,
  type ProductErrorCode,
} from "./products.ts";

const statusByCode: Record<ProductErrorCode, number> = {
  invalid_input: 400,
  not_found: 404,
  duplicate_sku: 409,
  has_stock_movements: 409,
  insufficient_stock: 409,
};

/** Answers a `ProductError` with its status; passes any other error on. */
const productErrorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (!(err instanceof ProductError)) {
    next(err);
    return;
  }
  const body =
    err instanceof InsufficientStockError
      ? { error: err.message, stockLevel: err.stockLevel }
      : { error: err.message };
  res.status(statusByCode[err.code]).json(body);
};

/**
 * Products routes. Maps HTTP to the products module and its errors to
 * status codes. Mount after `requireAuth`.
 */
export function productsRouter(db: Db): Router {
  const router = Router();

  router.post("/products", (req, res) => {
    res.status(201).json(createProduct(db, req.body));
  });

  router.get("/products", (_req, res) => {
    res.status(200).json(listProducts(db));
  });

  router.get("/products/:id", (req, res) => {
    res.status(200).json(getProduct(db, req.params.id));
  });

  router.patch("/products/:id", (req, res) => {
    res.status(200).json(updateProduct(db, req.params.id, req.body));
  });

  router.delete("/products/:id", (req, res) => {
    deleteProduct(db, req.params.id);
    res.status(204).end();
  });

  router.post("/products/:id/receipts", (req, res) => {
    const movement = recordReceipt(
      db,
      req.params.id,
      req.body,
      currentWorker(res),
    );
    res.status(201).json(movement);
  });

  router.post("/products/:id/write-offs", (req, res) => {
    const movement = recordWriteOff(
      db,
      req.params.id,
      req.body,
      currentWorker(res),
    );
    res.status(201).json(movement);
  });

  router.get("/products/:id/movements", (req, res) => {
    res.status(200).json(listStockMovements(db, req.params.id, req.query));
  });

  router.use(productErrorHandler);

  return router;
}
