import { Router } from "express";
import type { AppOptions } from "../app.ts";
import type { Db } from "../db/client.ts";
import { deleteSession } from "../sessions/sessions.ts";
import {
  currentWorker,
  SESSION_COOKIE,
  sessionCookieOptions,
  sessionToken,
} from "./require-auth.ts";

/**
 * Auth routes that need a session: `POST /auth/logout` and `GET /auth/me`.
 * Mount after `requireAuth`.
 */
export function sessionRouter(
  db: Db,
  options: Pick<AppOptions, "cookieSecure">,
): Router {
  const router = Router();

  router.post("/auth/logout", (req, res) => {
    const token = sessionToken(req);
    if (token !== null) deleteSession(db, token);
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions(options.cookieSecure));
    res.status(204).end();
  });

  router.get("/auth/me", (_req, res) => {
    res.status(200).json(currentWorker(res));
  });

  return router;
}
