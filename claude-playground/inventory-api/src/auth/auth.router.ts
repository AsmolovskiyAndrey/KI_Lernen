import { Router } from "express";
import type { Db } from "../db/client.ts";
import { createSession, SESSION_TTL_MS } from "../sessions/sessions.ts";
import { validateLoginPassword } from "../workers/password.ts";
import { verifyCredentials } from "../workers/worker-accounts.ts";

export const SESSION_COOKIE = "session";

export type AuthRouterOptions = { cookieSecure: boolean };

/** Public auth routes: `POST /auth/login`. */
export function authRouter(db: Db, options: AuthRouterOptions): Router {
  const router = Router();

  router.post("/auth/login", async (req, res) => {
    const body: unknown = req.body;
    const { email, password } =
      typeof body === "object" && body !== null
        ? (body as Record<string, unknown>)
        : {};
    if (typeof email !== "string" || typeof password !== "string") {
      res.status(400).json({ error: "Email and password must be strings" });
      return;
    }
    const checked = validateLoginPassword(password);
    if (!checked.ok) {
      res.status(400).json({ error: checked.error });
      return;
    }

    const worker = await verifyCredentials(db, email, checked.password);
    if (worker === null) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    const session = createSession(db, worker.id);
    res.cookie(SESSION_COOKIE, session.token, {
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      maxAge: SESSION_TTL_MS,
      secure: options.cookieSecure,
    });
    res.status(200).json(worker);
  });

  return router;
}
