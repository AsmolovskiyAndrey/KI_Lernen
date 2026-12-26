import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import type { Db } from "../src/db/client.ts";
import { createAnna, loginAsAnna } from "./helpers/auth.ts";
import { closeTestDb, createTestDb } from "./helpers/test-db.ts";

describe("unknown route", () => {
  let db: Db;

  beforeEach(() => {
    db = createTestDb();
  });

  afterEach(() => {
    closeTestDb(db);
  });

  function app() {
    return request(createApp(db, { cookieSecure: true }));
  }

  it("returns 401 without a session, so it does not reveal which routes exist", async () => {
    const res = await app().get("/does-not-exist");

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });

  it("returns 404 with a JSON error for a signed-in worker", async () => {
    await createAnna(db);
    const cookie = await loginAsAnna(db);

    const res = await app().get("/does-not-exist").set("Cookie", cookie);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found" });
  });
});
