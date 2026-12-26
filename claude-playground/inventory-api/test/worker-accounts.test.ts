import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../src/db/client.ts";
import { workers } from "../src/db/schema.ts";
import { verifyPassword } from "../src/workers/password.ts";
import {
  createWorker,
  WorkerAccountError,
} from "../src/workers/worker-accounts.ts";
import { closeTestDb, createTestDb } from "./helpers/test-db.ts";

const validPassword = "correct horse battery";

/** Direct database read, only where the criterion is about stored data. */
function storedWorkers(db: Db) {
  return db.select().from(workers).all();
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
