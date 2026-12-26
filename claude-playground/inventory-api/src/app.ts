import cookieParser from "cookie-parser";
import express, { type ErrorRequestHandler, type Express } from "express";
import { authRouter } from "./auth/auth.router.ts";
import type { Db } from "./db/client.ts";
import { healthRouter } from "./health/health.router.ts";

export type AppOptions = {
  /** Adds the `Secure` flag to the session cookie. Off only for local HTTP. */
  cookieSecure: boolean;
};

/** A client error from body parsing, such as malformed JSON or a body that is too large. */
function clientError(err: unknown): { status: number; message: string } | null {
  if (typeof err !== "object" || err === null) return null;
  const { status, type, message } = err as {
    status?: unknown;
    type?: unknown;
    message?: unknown;
  };
  if (typeof status !== "number" || status < 400 || status > 499) return null;
  if (type === "entity.parse.failed") {
    return { status, message: "Malformed JSON body" };
  }
  return {
    status,
    message: typeof message === "string" ? message : "Bad request",
  };
}

const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const client = clientError(err);
  if (client !== null) {
    res.status(client.status).json({ error: client.message });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
};

export function createApp(db: Db, options: AppOptions): Express {
  const app = express();

  app.use(cookieParser());
  app.use(express.json());

  app.use(healthRouter(db));
  app.use(authRouter(db, { cookieSecure: options.cookieSecure }));

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  app.use(errorHandler);

  return app;
}
