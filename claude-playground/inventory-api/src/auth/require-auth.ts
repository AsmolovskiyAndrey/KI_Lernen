import type { CookieOptions, Request, RequestHandler, Response } from "express";
import type { Db } from "../db/client.ts";
import { findValidSession } from "../sessions/sessions.ts";
import type { Worker } from "../workers/worker-accounts.ts";

/** Name of the cookie that holds the session token. */
export const SESSION_COOKIE = "session";

/**
 * Attributes of the session cookie (ADR 0003), without its lifetime. Login
 * sets the cookie and logout clears it with the same attributes: a browser
 * replaces a cookie only when the name, domain and `Path` match.
 */
export function sessionCookieOptions(cookieSecure: boolean): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    secure: cookieSecure,
  };
}

/** The session token from the request's cookie, or `null` when there is none. */
export function sessionToken(req: Request): string | null {
  const cookies = req.cookies as Record<string, unknown>;
  const token = cookies[SESSION_COOKIE];
  return typeof token === "string" && token !== "" ? token : null;
}

/**
 * Lets a request through only with a valid session (ADR 0003). It stores the
 * signed-in worker for later handlers (read it with `currentWorker`);
 * otherwise it answers `401`. `createApp` mounts it once, so every router
 * after it is protected without its own check.
 */
export function requireAuth(db: Db): RequestHandler {
  return (req, res, next) => {
    const token = sessionToken(req);
    const worker = token === null ? null : findValidSession(db, token);
    if (worker === null) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    res.locals.worker = worker;
    next();
  };
}

/** The signed-in worker of a request that passed `requireAuth`. */
export function currentWorker(res: Response): Worker {
  const worker = res.locals.worker as Worker | undefined;
  if (worker === undefined) {
    throw new Error("currentWorker() used on a route before requireAuth");
  }
  return worker;
}
