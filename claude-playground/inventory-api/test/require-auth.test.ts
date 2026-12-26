import cookieParser from "cookie-parser";
import express, { Router } from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { currentWorker, requireAuth } from "../src/auth/require-auth.ts";
import type { Db } from "../src/db/client.ts";
import { createAnna, loginAsAnna } from "./helpers/auth.ts";
import { closeTestDb, createTestDb } from "./helpers/test-db.ts";

/**
 * A router with no auth check of its own, mounted after `requireAuth` the
 * way `createApp` mounts every protected router. `createApp` takes no extra
 * routers, so the test builds the same order around the real middleware.
 */
function appWithThrowawayRoute(db: Db) {
  const throwaway = Router();
  throwaway.get("/throwaway", (_req, res) => {
    res.status(200).json({ greeting: `Hello ${currentWorker(res).name}` });
  });

  const app = express();
  app.use(cookieParser());
  app.use(requireAuth(db));
  app.use(throwaway);
  return app;
}

describe("a router mounted after requireAuth", () => {
  let db: Db;

  beforeEach(async () => {
    db = createTestDb();
    await createAnna(db);
  });

  afterEach(() => {
    closeTestDb(db);
  });

  it("returns 401 without a session", async () => {
    const res = await request(appWithThrowawayRoute(db)).get("/throwaway");

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });

  it("serves the signed-in worker with a session", async () => {
    const cookie = await loginAsAnna(db);

    const res = await request(appWithThrowawayRoute(db))
      .get("/throwaway")
      .set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ greeting: "Hello Anna Schmidt" });
  });
});
