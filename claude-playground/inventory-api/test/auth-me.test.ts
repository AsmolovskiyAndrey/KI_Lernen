import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import type { Db } from "../src/db/client.ts";
import { sessions } from "../src/db/schema.ts";
import { createSession } from "../src/sessions/sessions.ts";
import {
  deactivateWorker,
  type Worker,
} from "../src/workers/worker-accounts.ts";
import { createAnna, loginAsAnna } from "./helpers/auth.ts";
import { closeTestDb, createTestDb } from "./helpers/test-db.ts";

const dayMs = 24 * 60 * 60 * 1000;

describe("GET /auth/me", () => {
  let db: Db;
  let anna: Worker;

  beforeEach(async () => {
    db = createTestDb();
    anna = await createAnna(db);
  });

  afterEach(() => {
    closeTestDb(db);
  });

  function app() {
    return request(createApp(db, { cookieSecure: true }));
  }

  it("returns the current worker for a valid session", async () => {
    const cookie = await loginAsAnna(db);

    const res = await app().get("/auth/me").set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: anna.id,
      email: "anna@example.com",
      name: "Anna Schmidt",
    });
  });

  it.each([
    ["no cookie", undefined],
    ["an unknown token", "session=bm90LWEtcmVhbC1zZXNzaW9uLXRva2VuLWF0LWFsbA"],
    ["an empty session cookie", "session="],
    ["a malformed percent-encoding", "session=%E0%A4%A"],
    ["a JSON cookie value", 'session=j:{"id":1}'],
  ])("returns 401 for %s", async (_, cookie) => {
    const req = app().get("/auth/me");
    if (cookie !== undefined) req.set("Cookie", cookie);

    const res = await req;

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });

  it("returns 401 once the session is deleted from the database", async () => {
    const cookie = await loginAsAnna(db);
    db.delete(sessions).run();

    const res = await app().get("/auth/me").set("Cookie", cookie);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });

  it("returns 401 once the worker is deactivated", async () => {
    const cookie = await loginAsAnna(db);
    deactivateWorker(db, "anna@example.com");

    const res = await app().get("/auth/me").set("Cookie", cookie);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });

  it("returns 401 for a session that a deactivated worker still has", async () => {
    deactivateWorker(db, "anna@example.com");
    // For example created by a login that raced with the deactivation.
    const token = createSession(db, anna.id);

    const res = await app().get("/auth/me").set("Cookie", `session=${token}`);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });

  describe("session lifetime", () => {
    const loginTime = new Date("2026-12-26T10:00:00.000Z").getTime();

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(loginTime);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("keeps the session valid until 1 ms before 7 days, without extension", async () => {
      const cookie = await loginAsAnna(db);

      vi.setSystemTime(loginTime + 6 * dayMs);
      const sixDays = await app().get("/auth/me").set("Cookie", cookie);
      vi.setSystemTime(loginTime + 7 * dayMs - 1);
      const justBefore = await app().get("/auth/me").set("Cookie", cookie);
      vi.setSystemTime(loginTime + 7 * dayMs);
      const sevenDays = await app().get("/auth/me").set("Cookie", cookie);

      expect(sixDays.status).toBe(200);
      expect(justBefore.status).toBe(200);
      expect(sevenDays.status).toBe(401);
      expect(sevenDays.body).toEqual({ error: "Unauthorized" });
    });

    it("deletes an expired session from the database when it is presented", async () => {
      const cookie = await loginAsAnna(db);
      vi.setSystemTime(loginTime + 8 * dayMs);

      const res = await app().get("/auth/me").set("Cookie", cookie);

      expect(res.status).toBe(401);
      expect(db.select().from(sessions).all()).toEqual([]);
    });
  });
});
