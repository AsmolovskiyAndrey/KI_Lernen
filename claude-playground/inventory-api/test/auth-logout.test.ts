import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import type { Db } from "../src/db/client.ts";
import { createAnna, loginAsAnna, sessionCookie } from "./helpers/auth.ts";
import { closeTestDb, createTestDb } from "./helpers/test-db.ts";

describe("POST /auth/logout", () => {
  let db: Db;

  beforeEach(async () => {
    db = createTestDb();
    await createAnna(db);
  });

  afterEach(() => {
    closeTestDb(db);
  });

  function app(cookieSecure = true) {
    return request(createApp(db, { cookieSecure }));
  }

  it("returns 204 for a valid session, and the old cookie no longer works", async () => {
    const cookie = await loginAsAnna(db);

    const res = await app().post("/auth/logout").set("Cookie", cookie);
    const me = await app().get("/auth/me").set("Cookie", cookie);

    expect(res.status).toBe(204);
    expect(me.status).toBe(401);
    expect(me.body).toEqual({ error: "Unauthorized" });
  });

  it("deletes only the current session; another session of the worker still works", async () => {
    const phone = await loginAsAnna(db);
    const desktop = await loginAsAnna(db);

    await app().post("/auth/logout").set("Cookie", phone);
    const me = await app().get("/auth/me").set("Cookie", desktop);

    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ email: "anna@example.com" });
  });

  it.each([
    ["no cookie", undefined],
    ["an unknown token", "session=bm90LWEtcmVhbC1zZXNzaW9uLXRva2VuLWF0LWFsbA"],
    ["an empty session cookie", "session="],
  ])("returns 401 for %s", async (_, cookie) => {
    const req = app().post("/auth/logout");
    if (cookie !== undefined) req.set("Cookie", cookie);

    const res = await req;

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });

  it("returns 401 for a second logout with the same cookie", async () => {
    const cookie = await loginAsAnna(db);
    await app().post("/auth/logout").set("Cookie", cookie);

    const res = await app().post("/auth/logout").set("Cookie", cookie);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });

  it.each([
    [true, true],
    [false, false],
  ])(
    "with cookieSecure %s, clears the session cookie with the login attributes (Secure: %s)",
    async (cookieSecure, hasSecure) => {
      const cookie = await loginAsAnna(db);

      const res = await app(cookieSecure)
        .post("/auth/logout")
        .set("Cookie", cookie);

      const cleared = sessionCookie(res);
      expect(cleared.value).toBe("");
      expect(cleared.attributes).toEqual(
        expect.arrayContaining([
          "Path=/",
          "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
          "HttpOnly",
          "SameSite=Strict",
        ]),
      );
      expect(cleared.attributes.includes("Secure")).toBe(hasSecure);
    },
  );
});
