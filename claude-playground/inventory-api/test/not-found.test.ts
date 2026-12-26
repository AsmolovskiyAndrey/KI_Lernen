import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import type { Db } from "../src/db/client.ts";
import { closeTestDb, createTestDb } from "./helpers/test-db.ts";

describe("unknown route", () => {
  let db: Db;

  beforeEach(() => {
    db = createTestDb();
  });

  afterEach(() => {
    closeTestDb(db);
  });

  it("returns 404 with a JSON error", async () => {
    const res = await request(createApp(db, { cookieSecure: true })).get(
      "/does-not-exist",
    );

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found" });
  });
});
