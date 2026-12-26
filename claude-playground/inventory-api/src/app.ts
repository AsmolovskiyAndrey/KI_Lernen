import cookieParser from "cookie-parser";
import express, { type ErrorRequestHandler, type Express } from "express";
import { authRouter } from "./auth/auth.router.ts";
import { requireAuth } from "./auth/require-auth.ts";
import { sessionRouter } from "./auth/session.router.ts";
import type { Db } from "./db/client.ts";
import { healthRouter } from "./health/health.router.ts";
import { productsRouter } from "./products/products.router.ts";

export type AppOptions = {
  /** Adds the `Secure` flag to the session cookie. Off only for local HTTP. */
  cookieSecure: boolean;
};

/** Fixed texts for body parser errors, so the client never sees internal messages. */
const bodyErrorMessages: Record<string, string> = {
  "entity.parse.failed": "Malformed JSON body",
  "entity.too.large": "Request body too large",
};

/**
 * A client error from body parsing (malformed JSON, a body that is too
 * large, ...), or `null` for any other error.
 */
function requestBodyError(
  err: unknown,
): { status: number; message: string } | null {
  if (typeof err !== "object" || err === null) return null;
  const { status, type } = err as { status?: unknown; type?: unknown };
  if (typeof status !== "number" || status < 400 || status > 499) return null;
  const message =
    (typeof type === "string" ? bodyErrorMessages[type] : undefined) ??
    "Invalid request body";
  return { status, message };
}

const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const bodyError = requestBodyError(err);
  if (bodyError !== null) {
    res.status(bodyError.status).json({ error: bodyError.message });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
};

export function createApp(db: Db, options: AppOptions): Express {
  const app = express();

  app.use(cookieParser());
  app.use(express.json());

  // Public routers. Only these work without a session (ADR 0003).
  app.use(healthRouter(db));
  app.use(authRouter(db, options));

  // Everything below needs a session, including the 404 handler.
  app.use(requireAuth(db));

  app.use(sessionRouter(db, options));
  app.use(productsRouter(db));

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  app.use(errorHandler);

  return app;
}
