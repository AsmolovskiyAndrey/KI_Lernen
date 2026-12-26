import { Router } from "express";
import { z } from "zod";
import type { AppOptions } from "../app.ts";
import type { Db } from "../db/client.ts";
import { createSession, SESSION_TTL_MS } from "../sessions/sessions.ts";
import { validateLoginPassword } from "../workers/password.ts";
import { verifyCredentials } from "../workers/worker-accounts.ts";
import { SESSION_COOKIE } from "./require-auth.ts";

const loginBodySchema = z.object({ email: z.string(), password: z.string() });

/** Public auth routes: `POST /auth/login`. */
export function authRouter(
  db: Db,
  options: Pick<AppOptions, "cookieSecure">,
): Router {
  const router = Router();

  router.post("/auth/login", async (req, res) => {
    const body = loginBodySchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "Email and password must be strings" });
      return;
    }
    const checked = validateLoginPassword(body.data.password);
    if (!checked.ok) {
      res.status(400).json({ error: checked.error });
      return;
    }

    const worker = await verifyCredentials(
      db,
      body.data.email,
      checked.password,
    );
    if (worker === null) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    const token = createSession(db, worker.id);
    res.cookie(SESSION_COOKIE, token, {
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
