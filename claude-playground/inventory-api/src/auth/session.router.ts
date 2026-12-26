import { Router } from "express";
import { currentWorker } from "./require-auth.ts";

/** Auth routes that need a session: `GET /auth/me`. Mount after `requireAuth`. */
export function sessionRouter(): Router {
  const router = Router();

  router.get("/auth/me", (_req, res) => {
    res.status(200).json(currentWorker(res));
  });

  return router;
}
