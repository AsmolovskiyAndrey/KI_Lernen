import express, { type ErrorRequestHandler, type Express } from "express";
import type { Db } from "./db/client.ts";
import { healthRouter } from "./health/health.router.ts";

const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
};

export function createApp(db: Db): Express {
  const app = express();

  app.use(healthRouter(db));

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  app.use(errorHandler);

  return app;
}
