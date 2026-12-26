import { Router, type ErrorRequestHandler } from "express";
import type { Db } from "../db/client.ts";
import {
  createProduct,
  getProduct,
  listProducts,
  ProductError,
  type ProductErrorCode,
} from "./products.ts";

const statusByCode: Record<ProductErrorCode, number> = {
  invalid_input: 400,
  not_found: 404,
  duplicate_sku: 409,
};

/** Answers a `ProductError` with its status; passes any other error on. */
const productErrorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (!(err instanceof ProductError)) {
    next(err);
    return;
  }
  res.status(statusByCode[err.code]).json({ error: err.message });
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

  router.use(productErrorHandler);

  return router;
}
