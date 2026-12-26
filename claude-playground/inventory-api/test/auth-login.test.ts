import { createHash } from "node:crypto";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import type { Db } from "../src/db/client.ts";
import { sessions } from "../src/db/schema.ts";
import {
  createWorker,
  deactivateWorker,
  reactivateWorker,
  type Worker,
} from "../src/workers/worker-accounts.ts";
import {
  annaPassword as password,
  createAnna,
  sessionCookie,
} from "./helpers/auth.ts";
import { closeTestDb, createTestDb } from "./helpers/test-db.ts";

const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

/** Direct database read, only where the criterion is about stored data. */
function storedSessions(db: Db) {
  return db.select().from(sessions).all();
}

describe("POST /auth/login", () => {
  let db: Db;
  let anna: Worker;

  beforeEach(async () => {
    db = createTestDb();
    anna = await createAnna(db);
  });

  afterEach(() => {
    closeTestDb(db);
  });

  function app(cookieSecure = true) {
    return request(createApp(db, { cookieSecure }));
  }

  function login(body: unknown, cookieSecure = true) {
    return app(cookieSecure)
      .post("/auth/login")
      .send(body as object);
  }

  it("returns the worker for correct credentials", async () => {
    const res = await login({ email: "anna@example.com", password });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: anna.id,
      email: "anna@example.com",
      name: "Anna Schmidt",
    });
  });

  it("sets an HttpOnly, SameSite=Strict session cookie for 7 days", async () => {
    const res = await login({ email: "anna@example.com", password });

    const cookie = sessionCookie(res);
    expect(cookie.value).not.toBe("");
    expect(cookie.attributes).toEqual(
      expect.arrayContaining([
        "HttpOnly",
        "SameSite=Strict",
        "Path=/",
        "Max-Age=604800",
      ]),
    );
  });

  it.each([
    [true, true],
    [false, false],
  ])(
    "with cookieSecure %s, the cookie has Secure: %s",
    async (cookieSecure, hasSecure) => {
      const res = await login(
        { email: "anna@example.com", password },
        cookieSecure,
      );

      expect(sessionCookie(res).attributes.includes("Secure")).toBe(hasSecure);
    },
  );

  it("stores only the SHA-256 hash of a 32-byte random token", async () => {
    const res = await login({ email: "anna@example.com", password });

    const token = sessionCookie(res).value;
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    const sha256 = createHash("sha256").update(token).digest("hex");
    const stored = storedSessions(db);
    expect(stored).toEqual([
      expect.objectContaining({ tokenHash: sha256, workerId: anna.id }),
    ]);
    expect(JSON.stringify(stored)).not.toContain(token);
  });

  it("creates a new session on each login, also when the request has one", async () => {
    const first = await login({ email: "anna@example.com", password });
    const firstToken = sessionCookie(first).value;

    const second = await app()
      .post("/auth/login")
      .set("Cookie", `session=${firstToken}`)
      .send({ email: "anna@example.com", password });

    expect(second.status).toBe(200);
    expect(sessionCookie(second).value).not.toBe(firstToken);
    expect(storedSessions(db)).toHaveLength(2);
  });

  it("accepts the email in another letter case and with surrounding spaces", async () => {
    const res = await login({ email: "  Anna@Example.COM\t", password });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: anna.id });
  });

  it("accepts a decomposed ü for a password created with a precomposed ü", async () => {
    await createWorker(db, {
      email: "ben@example.com",
      name: "Ben",
      password: "Grüße aus Köln!",
    });

    const res = await login({
      email: "ben@example.com",
      password: "Grüße aus Köln!",
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ email: "ben@example.com" });
  });

  it.each([
    ["an unknown email", { email: "ben@example.com", password }],
    [
      "a wrong password",
      { email: "anna@example.com", password: password + "!" },
    ],
    [
      "the password in another case",
      { email: "anna@example.com", password: password.toUpperCase() },
    ],
    ["an invalid email", { email: "not an email", password }],
  ])("returns the same 401 for %s and sets no cookie", async (_, body) => {
    const res = await login(body);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Invalid email or password" });
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(storedSessions(db)).toHaveLength(0);
  });

  it("returns the same 401 for a deactivated worker with the correct password", async () => {
    deactivateWorker(db, "anna@example.com");

    const res = await login({ email: "anna@example.com", password });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Invalid email or password" });
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(storedSessions(db)).toHaveLength(0);
  });

  it("signs a worker in again after reactivation", async () => {
    deactivateWorker(db, "anna@example.com");
    reactivateWorker(db, "anna@example.com");

    const res = await login({ email: "anna@example.com", password });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: anna.id });
  });

  it.each([
    ["no body", undefined],
    ["a missing email", { password }],
    ["a missing password", { email: "anna@example.com" }],
    ["a non-string email", { email: 42, password }],
    ["a non-string password", { email: "anna@example.com", password: ["x"] }],
    ["a null password", { email: "anna@example.com", password: null }],
    ["an empty password", { email: "anna@example.com", password: "" }],
    [
      "a password of 129 characters",
      { email: "anna@example.com", password: "a".repeat(129) },
    ],
  ])("returns 400 for %s", async (_, body) => {
    const res = await login(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: expect.any(String) });
    expect(storedSessions(db)).toHaveLength(0);
  });

  it("returns 400 for a malformed JSON body", async () => {
    const res = await app()
      .post("/auth/login")
      .set("Content-Type", "application/json")
      .send('{"email": ');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: expect.any(String) });
  });

  it("returns 413 with a fixed error for a body over the size limit", async () => {
    const res = await login({
      email: "anna@example.com",
      password: "a".repeat(200_000),
    });

    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: "Request body too large" });
  });

  it("does not count the 15-character minimum at login", async () => {
    const res = await login({ email: "anna@example.com", password: "short" });

    expect(res.status).toBe(401);
  });

  it("accepts a 128-character password at the length check", async () => {
    const res = await login({
      email: "anna@example.com",
      password: "\u{1F600}".repeat(128),
    });

    expect(res.status).toBe(401);
  });

  describe("with a fixed clock", () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("sets expires_at to created_at + 7 days", async () => {
      const now = new Date("2026-12-26T10:00:00.000Z");
      vi.setSystemTime(now);

      await login({ email: "anna@example.com", password });

      expect(storedSessions(db)).toEqual([
        expect.objectContaining({
          createdAt: now,
          expiresAt: new Date(now.getTime() + sevenDaysMs),
        }),
      ]);
    });
  });
});
