import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import type { Db } from "../src/db/client.ts";
import { closeTestDb, createTestDb } from "./helpers/test-db.ts";

describe("GET /health", () => {
  let db: Db;

  beforeEach(() => {
    db = createTestDb();
  });

  afterEach(() => {
    closeTestDb(db);
  });

  it("returns 200 when the database answers", async () => {
    const res = await request(createApp(db, { cookieSecure: true })).get(
      "/health",
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", db: "up" });
  });

  it("returns 503 when the database is down", async () => {
    const app = createApp(db, { cookieSecure: true });
    db.$client.close();

    const res = await request(app).get("/health");

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: "error", db: "down" });
  });
});
