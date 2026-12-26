import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../src/db/client.ts";
import { sessions, workers } from "../src/db/schema.ts";
import { createSession } from "../src/sessions/sessions.ts";
import { verifyPassword } from "../src/workers/password.ts";
import {
  createWorker,
  deactivateWorker,
  reactivateWorker,
  resetPassword,
  verifyCredentials,
  WorkerAccountError,
} from "../src/workers/worker-accounts.ts";
import { closeTestDb, createTestDb } from "./helpers/test-db.ts";

const validPassword = "correct horse battery";

/** Direct database read, only where the criterion is about stored data. */
function storedWorkers(db: Db) {
  return db.select().from(workers).all();
}

/** Worker ids of the stored sessions, one entry per session. */
function storedSessionOwners(db: Db) {
  return db
    .select({ workerId: sessions.workerId })
    .from(sessions)
    .all()
    .map((s) => s.workerId);
}

/** Creates the workers Anna (two sessions) and Ben (one session). */
async function createAnnaAndBen(db: Db) {
  const anna = await createWorker(db, {
    email: "anna@example.com",
    name: "Anna",
    password: validPassword,
  });
  const ben = await createWorker(db, {
    email: "ben@example.com",
    name: "Ben",
    password: validPassword,
  });
  createSession(db, anna.id);
  createSession(db, anna.id);
  createSession(db, ben.id);
  return { anna, ben };
}

describe("createWorker", () => {
  let db: Db;

  beforeEach(() => {
    db = createTestDb();
  });

  afterEach(() => {
    closeTestDb(db);
  });

  it("stores the email trimmed and lowercased", async () => {
    const worker = await createWorker(db, {
      email: "  Anna.Schmidt@Example.COM ",
      name: "Anna Schmidt",
      password: validPassword,
    });

    expect(worker).toEqual({
      id: expect.any(Number),
      email: "anna.schmidt@example.com",
      name: "Anna Schmidt",
    });
  });

  it.each([
    ["not an email", "anna.example.com"],
    ["blank", "   "],
    ["missing domain", "anna@"],
    ["non-ASCII local part", "änna@example.com"],
    ["non-ASCII domain", "anna@exämple.com"],
    ["Cyrillic", "анна@example.com"],
  ])("rejects an invalid email (%s) and stores nothing", async (_, email) => {
    const result = createWorker(db, {
      email,
      name: "Anna",
      password: validPassword,
    });

    await expect(result).rejects.toBeInstanceOf(WorkerAccountError);
    await expect(result).rejects.toMatchObject({
      code: "invalid_email",
      message: "Invalid email address",
    });
    expect(storedWorkers(db)).toHaveLength(0);
  });

  it("stores the name trimmed", async () => {
    const worker = await createWorker(db, {
      email: "anna@example.com",
      name: "  Anna Schmidt ",
      password: validPassword,
    });

    expect(worker.name).toBe("Anna Schmidt");
  });

  it.each([
    ["empty", ""],
    ["blank", "  \t "],
  ])("rejects a name that is %s and stores nothing", async (_, name) => {
    const result = createWorker(db, {
      email: "anna@example.com",
      name,
      password: validPassword,
    });

    await expect(result).rejects.toBeInstanceOf(WorkerAccountError);
    await expect(result).rejects.toMatchObject({
      code: "invalid_name",
      message: "Name must not be empty",
    });
    expect(storedWorkers(db)).toHaveLength(0);
  });

  it.each([
    ["the same email", "anna@example.com"],
    ["another letter case", "ANNA@Example.com"],
    ["surrounding spaces", "  anna@example.com\t"],
  ])("rejects a duplicate email (%s)", async (_, duplicate) => {
    await createWorker(db, {
      email: "anna@example.com",
      name: "Anna",
      password: validPassword,
    });

    const result = createWorker(db, {
      email: duplicate,
      name: "Another Anna",
      password: validPassword,
    });

    await expect(result).rejects.toBeInstanceOf(WorkerAccountError);
    await expect(result).rejects.toMatchObject({
      code: "duplicate_email",
      message: "A worker with email anna@example.com already exists",
    });
    expect(storedWorkers(db).map((w) => w.name)).toEqual(["Anna"]);
  });

  it.each([
    ["the same email", "anna@example.com"],
    ["another letter case", "ANNA@Example.com"],
  ])(
    "rejects the email of a deactivated worker (%s) and points to worker:reactivate",
    async (_, email) => {
      await createWorker(db, {
        email: "anna@example.com",
        name: "Anna",
        password: validPassword,
      });
      deactivateWorker(db, "anna@example.com");
      const before = storedWorkers(db);

      const result = createWorker(db, {
        email,
        name: "Another Anna",
        password: validPassword,
      });

      await expect(result).rejects.toBeInstanceOf(WorkerAccountError);
      await expect(result).rejects.toMatchObject({
        code: "deactivated_email",
        message:
          "The worker with email anna@example.com is deactivated. " +
          'Use "npm run worker:reactivate" to give them access back',
      });
      expect(storedWorkers(db)).toEqual(before);
    },
  );
});

describe("createWorker password rules", () => {
  let db: Db;

  beforeEach(() => {
    db = createTestDb();
  });

  afterEach(() => {
    closeTestDb(db);
  });

  const decomposedU = "ü"; // "ü" as u + COMBINING DIAERESIS
  const emoji = "\u{1F600}"; // one code point, two UTF-16 units

  function create(password: string) {
    return createWorker(db, {
      email: "anna@example.com",
      name: "Anna",
      password,
    });
  }

  it.each([
    ["15 ASCII characters", "a".repeat(15)],
    ["15 characters with umlauts", "Grüße aus Köln!"],
    ["15 Cyrillic characters", "пароль-на-русск"],
    ["14 ASCII characters and an emoji", "a".repeat(14) + emoji],
    [
      "15 decomposed umlauts (30 code points before NFC)",
      decomposedU.repeat(15),
    ],
    ["128 characters", "a".repeat(128)],
    [
      "128 decomposed umlauts (256 code points before NFC)",
      decomposedU.repeat(128),
    ],
  ])("accepts a password of %s", async (_, password) => {
    await expect(create(password)).resolves.toMatchObject({
      email: "anna@example.com",
    });
  });

  it.each([
    ["14 ASCII characters", "a".repeat(14)],
    ["13 ASCII characters and an emoji", "a".repeat(13) + emoji],
    [
      "14 decomposed umlauts (28 code points before NFC)",
      decomposedU.repeat(14),
    ],
  ])("rejects a password of %s as too short", async (_, password) => {
    await expect(create(password)).rejects.toMatchObject({
      name: "WorkerAccountError",
      code: "invalid_password",
      message: "Password must be at least 15 characters",
    });
    expect(storedWorkers(db)).toHaveLength(0);
  });

  it.each([
    ["a tab", "correct\thorse battery"],
    ["a newline", "correct horse battery\n"],
    ["a NUL character", "correct horse\u0000battery"],
    ["DEL", "correct horse battery\u007f"],
    ["a C1 control character (NEL)", "correct horse\u0085battery"],
  ])("rejects a password with %s", async (_, password) => {
    await expect(create(password)).rejects.toMatchObject({
      name: "WorkerAccountError",
      code: "invalid_password",
      message: "Password must not contain control characters",
    });
    expect(storedWorkers(db)).toHaveLength(0);
  });

  it("rejects a password of 129 characters as too long", async () => {
    await expect(create("a".repeat(129))).rejects.toMatchObject({
      name: "WorkerAccountError",
      code: "invalid_password",
      message: "Password must be at most 128 characters",
    });
    expect(storedWorkers(db)).toHaveLength(0);
  });
});

describe("createWorker password storage", () => {
  let db: Db;

  beforeEach(() => {
    db = createTestDb();
  });

  afterEach(() => {
    closeTestDb(db);
  });

  async function storedHashFor(email: string, password: string) {
    const { id } = await createWorker(db, { email, name: "Anna", password });
    return storedWorkers(db).find((w) => w.id === id)!.passwordHash;
  }

  it("stores an scrypt hash, not the plain password", async () => {
    const hash = await storedHashFor("anna@example.com", validPassword);

    expect(hash).toMatch(/^scrypt\$/);
    expect(hash).not.toContain(validPassword);
  });

  it("gives two workers with the same password different hashes", async () => {
    const first = await storedHashFor("anna@example.com", validPassword);
    const second = await storedHashFor("ben@example.com", validPassword);

    expect(first).not.toBe(second);
  });

  // Each case hashes twice; scrypt is slow on purpose, so keep cases separate.
  it.each([
    ["the exact password", "  Correct Horse Battery  ", true],
    ["the password without its spaces", "Correct Horse Battery", false],
    ["the password in another case", "  correct horse battery  ", false],
    ["a different password", "  Correct Horse Battery! ", false],
  ])("verifies %s as %s", async (_, typed, expected) => {
    const hash = await storedHashFor(
      "anna@example.com",
      "  Correct Horse Battery  ",
    );

    expect(await verifyPassword(typed, hash)).toBe(expected);
  });

  it("accepts a precomposed ü when the worker was created with u + U+0308", async () => {
    const hash = await storedHashFor(
      "anna@example.com",
      "Gru\u0308ße aus Ko\u0308ln!",
    );

    expect(await verifyPassword("Gr\u00fcße aus K\u00f6ln!", hash)).toBe(true);
  });

  it("accepts u + U+0308 when the worker was created with a precomposed ü", async () => {
    const hash = await storedHashFor(
      "anna@example.com",
      "Gr\u00fcße aus K\u00f6ln!",
    );

    expect(await verifyPassword("Gru\u0308ße aus Ko\u0308ln!", hash)).toBe(
      true,
    );
  });
});

describe("resetPassword", () => {
  let db: Db;

  beforeEach(() => {
    db = createTestDb();
  });

  afterEach(() => {
    closeTestDb(db);
  });

  const newPassword = "a brand new passphrase";

  it("makes the new password verify and the old one fail", async () => {
    await createWorker(db, {
      email: "anna@example.com",
      name: "Anna",
      password: validPassword,
    });

    await resetPassword(db, "anna@example.com", newPassword);

    expect(
      await verifyCredentials(db, "anna@example.com", newPassword),
    ).toMatchObject({ email: "anna@example.com" });
    expect(
      await verifyCredentials(db, "anna@example.com", validPassword),
    ).toBeNull();
  });

  it("works for a deactivated worker and does not give access back", async () => {
    const anna = await createWorker(db, {
      email: "anna@example.com",
      name: "Anna",
      password: validPassword,
    });
    deactivateWorker(db, "anna@example.com");

    expect(await resetPassword(db, "anna@example.com", newPassword)).toEqual(
      anna,
    );

    expect(
      await verifyCredentials(db, "anna@example.com", newPassword),
    ).toBeNull();
    reactivateWorker(db, "anna@example.com");
    expect(
      await verifyCredentials(db, "anna@example.com", newPassword),
    ).toEqual(anna);
    expect(
      await verifyCredentials(db, "anna@example.com", validPassword),
    ).toBeNull();
  });

  it("deletes all sessions of the worker and keeps those of others", async () => {
    const { ben } = await createAnnaAndBen(db);

    await resetPassword(db, "anna@example.com", newPassword);

    expect(storedSessionOwners(db)).toEqual([ben.id]);
  });

  it.each([
    ["an unknown email", "ben@example.com"],
    ["an invalid email", "not an email"],
  ])("rejects %s and changes nothing", async (_, email) => {
    const anna = await createWorker(db, {
      email: "anna@example.com",
      name: "Anna",
      password: validPassword,
    });
    createSession(db, anna.id);
    const before = storedWorkers(db);

    const result = resetPassword(db, email, newPassword);

    await expect(result).rejects.toBeInstanceOf(WorkerAccountError);
    await expect(result).rejects.toMatchObject({
      code: "unknown_worker",
      message: `No worker with email ${email}`,
    });
    expect(storedWorkers(db)).toEqual(before);
    expect(storedSessionOwners(db)).toEqual([anna.id]);
  });

  it.each([
    [
      "14 characters",
      "a".repeat(14),
      "Password must be at least 15 characters",
    ],
    [
      "129 characters",
      "a".repeat(129),
      "Password must be at most 128 characters",
    ],
    [
      "a control character",
      "a brand new\tpassphrase",
      "Password must not contain control characters",
    ],
  ])(
    "rejects a new password of %s and changes nothing",
    async (_, password, message) => {
      const anna = await createWorker(db, {
        email: "anna@example.com",
        name: "Anna",
        password: validPassword,
      });
      createSession(db, anna.id);
      const before = storedWorkers(db);

      const result = resetPassword(db, "anna@example.com", password);

      await expect(result).rejects.toMatchObject({
        name: "WorkerAccountError",
        code: "invalid_password",
        message,
      });
      expect(storedWorkers(db)).toEqual(before);
      expect(storedSessionOwners(db)).toEqual([anna.id]);
    },
  );

  it("counts 15 decomposed umlauts as 15 characters and accepts the precomposed form at login", async () => {
    await createWorker(db, {
      email: "anna@example.com",
      name: "Anna",
      password: validPassword,
    });

    await resetPassword(db, "anna@example.com", "u\u0308".repeat(15));

    expect(
      await verifyCredentials(db, "anna@example.com", "\u00fc".repeat(15)),
    ).toMatchObject({ email: "anna@example.com" });
  });

  it("finds the worker by email in any letter case and with surrounding spaces", async () => {
    await createWorker(db, {
      email: "anna@example.com",
      name: "Anna",
      password: validPassword,
    });

    const worker = await resetPassword(db, "  ANNA@Example.com\t", newPassword);

    expect(worker).toMatchObject({ email: "anna@example.com", name: "Anna" });
    expect(
      await verifyCredentials(db, "anna@example.com", newPassword),
    ).not.toBeNull();
  });
});

describe("deactivateWorker", () => {
  let db: Db;

  beforeEach(() => {
    db = createTestDb();
  });

  afterEach(() => {
    closeTestDb(db);
  });

  it("deactivates the worker and deletes all their sessions, keeping the record and other workers", async () => {
    const { anna, ben } = await createAnnaAndBen(db);

    const deactivated = deactivateWorker(db, "anna@example.com");

    expect(deactivated).toEqual(anna);
    expect(storedSessionOwners(db)).toEqual([ben.id]);
    expect(storedWorkers(db).map((w) => w.email)).toEqual([
      "anna@example.com",
      "ben@example.com",
    ]);
    expect(
      await verifyCredentials(db, "anna@example.com", validPassword),
    ).toBeNull();
    expect(
      await verifyCredentials(db, "ben@example.com", validPassword),
    ).toEqual(ben);
  });

  it.each([
    ["an unknown email", "carla@example.com"],
    ["an invalid email", "not an email"],
  ])("rejects %s and changes nothing", async (_, email) => {
    await createAnnaAndBen(db);
    const workersBefore = storedWorkers(db);
    const sessionsBefore = storedSessionOwners(db);

    expect(() => deactivateWorker(db, email)).toThrow(
      expect.objectContaining({
        name: "WorkerAccountError",
        code: "unknown_worker",
        message: `No worker with email ${email}`,
      }),
    );
    expect(storedWorkers(db)).toEqual(workersBefore);
    expect(storedSessionOwners(db)).toEqual(sessionsBefore);
  });

  it("finds the worker by email in any letter case and with surrounding spaces", async () => {
    const { anna, ben } = await createAnnaAndBen(db);

    expect(deactivateWorker(db, "  ANNA@Example.com\t")).toEqual(anna);
    expect(storedSessionOwners(db)).toEqual([ben.id]);
  });

  it("rejects an already deactivated worker and changes nothing", async () => {
    const { anna } = await createAnnaAndBen(db);
    deactivateWorker(db, "anna@example.com");
    // A session that exists anyway, for example from a concurrent login.
    createSession(db, anna.id);
    const workersBefore = storedWorkers(db);
    const sessionsBefore = storedSessionOwners(db);

    expect(() => deactivateWorker(db, "ANNA@example.com")).toThrow(
      expect.objectContaining({
        name: "WorkerAccountError",
        code: "already_deactivated",
        message: "Worker anna@example.com is already deactivated",
      }),
    );
    expect(storedWorkers(db)).toEqual(workersBefore);
    expect(storedSessionOwners(db)).toEqual(sessionsBefore);
  });
});

describe("reactivateWorker", () => {
  let db: Db;

  beforeEach(() => {
    db = createTestDb();
  });

  afterEach(() => {
    closeTestDb(db);
  });

  it("gives a deactivated worker access back with the same password", async () => {
    const { anna } = await createAnnaAndBen(db);
    deactivateWorker(db, "anna@example.com");

    const reactivated = reactivateWorker(db, "  ANNA@Example.com\t");

    expect(reactivated).toEqual(anna);
    expect(
      await verifyCredentials(db, "anna@example.com", validPassword),
    ).toEqual(anna);
  });

  it.each([
    ["an unknown email", "carla@example.com"],
    ["an invalid email", "not an email"],
  ])("rejects %s and changes nothing", async (_, email) => {
    await createAnnaAndBen(db);
    deactivateWorker(db, "anna@example.com");
    const before = storedWorkers(db);

    expect(() => reactivateWorker(db, email)).toThrow(
      expect.objectContaining({
        name: "WorkerAccountError",
        code: "unknown_worker",
        message: `No worker with email ${email}`,
      }),
    );
    expect(storedWorkers(db)).toEqual(before);
  });

  it("rejects an active worker and changes nothing", async () => {
    await createAnnaAndBen(db);
    const workersBefore = storedWorkers(db);
    const sessionsBefore = storedSessionOwners(db);

    expect(() => reactivateWorker(db, "anna@example.com")).toThrow(
      expect.objectContaining({
        name: "WorkerAccountError",
        code: "not_deactivated",
        message: "Worker anna@example.com is not deactivated",
      }),
    );
    expect(storedWorkers(db)).toEqual(workersBefore);
    expect(storedSessionOwners(db)).toEqual(sessionsBefore);
  });
});
