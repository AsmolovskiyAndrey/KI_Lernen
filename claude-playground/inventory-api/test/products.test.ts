import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import type { Db } from "../src/db/client.ts";
import { stockMovements } from "../src/db/schema.ts";
import {
  createWorker,
  deactivateWorker,
} from "../src/workers/worker-accounts.ts";
import { createAnna, loginAs, loginAsAnna } from "./helpers/auth.ts";
import { closeTestDb, createTestDb } from "./helpers/test-db.ts";

describe("products", () => {
  let db: Db;
  let cookie: string;

  beforeEach(async () => {
    db = createTestDb();
    await createAnna(db);
    cookie = await loginAsAnna(db);
  });

  afterEach(() => {
    closeTestDb(db);
  });

  function app() {
    return request(createApp(db, { cookieSecure: true }));
  }

  function postProduct(body: unknown) {
    return app()
      .post("/products")
      .set("Cookie", cookie)
      .send(body as object);
  }

  function getProduct(productId: number | string) {
    return app().get(`/products/${productId}`).set("Cookie", cookie);
  }

  function getProducts() {
    return app().get("/products").set("Cookie", cookie);
  }

  /** Creates the test product Rope, counted in `m`. */
  function postRope() {
    return postProduct({ name: "Rope", sku: "R-1", unit: "m" });
  }

  /** `asCookie` is the session to record with; by default Anna's. */
  function postReceipt(
    productId: number | string,
    body: unknown,
    asCookie = cookie,
  ) {
    return app()
      .post(`/products/${productId}/receipts`)
      .set("Cookie", asCookie)
      .send(body as object);
  }

  /** Records `count` receipts of 1, 2, 3, ... and returns their ids, oldest first. */
  async function postReceipts(
    productId: number,
    count: number,
  ): Promise<number[]> {
    const ids: number[] = [];
    for (let quantity = 1; quantity <= count; quantity += 1) {
      const res = await postReceipt(productId, { quantity });
      ids.push(res.body.id);
    }
    return ids;
  }

  function postWriteOff(productId: number | string, body: unknown) {
    return app()
      .post(`/products/${productId}/write-offs`)
      .set("Cookie", cookie)
      .send(body as object);
  }

  /** `query` is the raw query string, for example `limit=2&before=5`. */
  function getMovements(productId: number | string, query = "") {
    return app()
      .get(`/products/${productId}/movements?${query}`)
      .set("Cookie", cookie);
  }

  /** Creates the test product Basmati rice, counted in `kg`, and returns its id. */
  async function postRice(): Promise<number> {
    const res = await postProduct({
      name: "Basmati rice",
      sku: "RICE-01",
      unit: "kg",
    });
    return res.body.id;
  }

  function patchProduct(productId: number | string, body: unknown) {
    return app()
      .patch(`/products/${productId}`)
      .set("Cookie", cookie)
      .send(body as object);
  }

  function deleteProduct(productId: number | string) {
    return app().delete(`/products/${productId}`).set("Cookie", cookie);
  }

  describe("without a session", () => {
    it.each([
      ["POST", "/products"],
      ["GET", "/products"],
      ["GET", "/products/1"],
      ["GET", "/products/abc"],
      ["POST", "/products/1/receipts"],
      ["POST", "/products/1/write-offs"],
      ["PATCH", "/products/1"],
      ["DELETE", "/products/1"],
      ["GET", "/products/1/movements"],
    ] as const)("%s %s returns 401", async (method, path) => {
      const requestByMethod = {
        POST: () => app().post(path),
        GET: () => app().get(path),
        PATCH: () => app().patch(path),
        DELETE: () => app().delete(path),
      };
      const req = requestByMethod[method]();

      const res = await req.send({ name: "Rope", sku: "R-1", unit: "m" });

      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: "Unauthorized" });
    });

    it("PATCH /products/:id returns 401 and changes nothing", async () => {
      const rope = await postRope();

      const res = await app()
        .patch(`/products/${rope.body.id}`)
        .send({ name: "Blue rope" });

      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: "Unauthorized" });
      const stored = await getProduct(rope.body.id);
      expect(stored.body).toEqual(rope.body);
    });

    it("DELETE /products/:id returns 401 and deletes nothing", async () => {
      const rope = await postRope();

      const res = await app().delete(`/products/${rope.body.id}`);

      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: "Unauthorized" });
      const stored = await getProduct(rope.body.id);
      expect(stored.status).toBe(200);
    });

    it("creates no product", async () => {
      await app()
        .post("/products")
        .send({ name: "Rope", sku: "R-1", unit: "m" });

      const list = await getProducts();

      expect(list.body).toEqual([]);
    });
  });

  describe("POST /products", () => {
    it("creates a product with a stock level of 0", async () => {
      const res = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        id: expect.any(Number),
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
        stockLevel: 0,
      });
    });

    it("trims the name and the SKU", async () => {
      const res = await postProduct({
        name: "  Basmati rice \t",
        sku: "\n RICE-01  ",
        unit: "kg",
      });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ name: "Basmati rice", sku: "RICE-01" });
    });

    it("accepts a name of 200 and a SKU of 64 characters", async () => {
      const name = "n".repeat(199) + "😀";
      const sku = "S".repeat(63) + "Ä";

      const res = await postProduct({ name, sku, unit: "pcs" });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ name, sku });
    });

    it.each([
      [
        "an empty name",
        { name: "", sku: "R-1" },
        "Name must have 1 to 200 characters",
      ],
      [
        "a name of only spaces",
        { name: "   ", sku: "R-1" },
        "Name must have 1 to 200 characters",
      ],
      [
        "a name of 201 characters",
        { name: "n".repeat(201), sku: "R-1" },
        "Name must have 1 to 200 characters",
      ],
      [
        "an empty SKU",
        { name: "Rope", sku: "" },
        "SKU must have 1 to 64 characters",
      ],
      [
        "a SKU of only spaces",
        { name: "Rope", sku: " \t " },
        "SKU must have 1 to 64 characters",
      ],
      [
        "a SKU of 65 characters",
        { name: "Rope", sku: "S".repeat(65) },
        "SKU must have 1 to 64 characters",
      ],
      [
        "a SKU with a tab inside",
        { name: "Rope", sku: "R\t1" },
        "SKU must not contain control characters",
      ],
      [
        "a SKU with a NUL character",
        { name: "Rope", sku: "R\u00001" },
        "SKU must not contain control characters",
      ],
      [
        "a SKU with DEL",
        { name: "Rope", sku: "R\u007f1" },
        "SKU must not contain control characters",
      ],
      [
        "a SKU with a C1 control character",
        { name: "Rope", sku: "R\u00851" },
        "SKU must not contain control characters",
      ],
    ])("returns 400 for %s", async (_, fields, error) => {
      const res = await postProduct({ ...fields, unit: "m" });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error });
    });

    it.each([
      ["the same letter case", "RICE-01"],
      ["another letter case", "rice-01"],
      ["surrounding spaces", "  Rice-01 "],
    ])("returns 409 for a SKU that is already used, in %s", async (_, sku) => {
      await postProduct({ name: "Basmati rice", sku: "RICE-01", unit: "kg" });

      const res = await postProduct({ name: "Other rice", sku, unit: "kg" });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: "A product with this SKU already exists",
      });
    });

    it.each([
      ["a non-ASCII letter in another letter case", "Ä-1", "ä-1"],
      ["a Cyrillic letter in another letter case", "Ж-1", "ж-1"],
      ["a decomposed form of the same letter", "Ä-1", "ä-1"],
    ])("returns 409 for %s", async (_, first, second) => {
      await postProduct({ name: "First", sku: first, unit: "pcs" });

      const res = await postProduct({
        name: "Second",
        sku: second,
        unit: "pcs",
      });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: "A product with this SKU already exists",
      });
    });

    it("keeps the SKU in the letter case as typed", async () => {
      const created = await postProduct({
        name: "Rope",
        sku: "Rope-Blue-10m",
        unit: "m",
      });

      const res = await getProduct(created.body.id);

      expect(res.body.sku).toBe("Rope-Blue-10m");
    });

    it.each(["pcs", "kg", "l", "m"])("accepts the unit %s", async (unit) => {
      const res = await postProduct({ name: "Rope", sku: "R-1", unit });

      expect(res.status).toBe(201);
      expect(res.body.unit).toBe(unit);
    });

    it.each([
      ["an unknown unit", "box"],
      ["a unit in another letter case", "KG"],
      ["a unit with spaces", " kg"],
      ["an empty unit", ""],
      ["a unit that is not a string", 1],
    ])("returns 400 for %s", async (_, unit) => {
      const res = await postProduct({ name: "Rope", sku: "R-1", unit });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: "Unit must be one of pcs, kg, l, m",
      });
    });

    it.each([
      ["an array", [{ name: "Rope", sku: "R-1", unit: "m" }]],
      ["a string", "Rope"],
      ["null", null],
      ["no name", { sku: "R-1", unit: "m" }],
      ["no SKU", { name: "Rope", unit: "m" }],
      ["no unit", { name: "Rope", sku: "R-1" }],
      ["a name that is not a string", { name: 5, sku: "R-1", unit: "m" }],
      ["a SKU that is not a string", { name: "Rope", sku: 5, unit: "m" }],
      ["an unknown field", { name: "Rope", sku: "R-1", unit: "m", id: 7 }],
      [
        "a stockLevel field",
        { name: "Rope", sku: "R-1", unit: "m", stockLevel: 5 },
      ],
    ])("returns 400 for a body with %s", async (_, body) => {
      const res = await app()
        .post("/products")
        .set("Cookie", cookie)
        .set("Content-Type", "application/json")
        .send(JSON.stringify(body));

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: expect.any(String) });
    });

    it("returns 400 without a body", async () => {
      const res = await app().post("/products").set("Cookie", cookie);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: expect.any(String) });
    });

    it("creates nothing for an invalid body", async () => {
      await postProduct({ name: "Rope", sku: "R-1", unit: "box" });

      const list = await getProducts();

      expect(list.body).toEqual([]);
    });
  });

  describe("GET /products", () => {
    it("returns an empty list when there are no products", async () => {
      const res = await getProducts();

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it("returns all products sorted by SKU without regard to letter case, each with its stock level", async () => {
      await postProduct({ name: "Water", sku: "W-10", unit: "l" });
      await postProduct({ name: "Bolts", sku: "b-20", unit: "pcs" });
      await postProduct({ name: "Apples", sku: "A-30", unit: "kg" });

      const res = await getProducts();

      expect(res.status).toBe(200);
      expect(res.body).toEqual([
        {
          id: expect.any(Number),
          name: "Apples",
          sku: "A-30",
          unit: "kg",
          stockLevel: 0,
        },
        {
          id: expect.any(Number),
          name: "Bolts",
          sku: "b-20",
          unit: "pcs",
          stockLevel: 0,
        },
        {
          id: expect.any(Number),
          name: "Water",
          sku: "W-10",
          unit: "l",
          stockLevel: 0,
        },
      ]);
    });

    it("ignores the letter case of non-ASCII letters when it sorts", async () => {
      await postProduct({ name: "Upper", sku: "É-1", unit: "pcs" });
      await postProduct({ name: "Lower", sku: "é-0", unit: "pcs" });

      const res = await getProducts();

      expect(res.body.map((p: { sku: string }) => p.sku)).toEqual([
        "é-0",
        "É-1",
      ]);
    });
  });

  describe("POST /products/:id/receipts", () => {
    it("records a receipt by the signed-in worker at the server time", async () => {
      const product = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });
      const before = Date.now();

      const res = await postReceipt(product.body.id, {
        quantity: 2.5,
        note: "Invoice 4711",
      });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        id: expect.any(Number),
        productId: product.body.id,
        type: "receipt",
        quantity: 2.5,
        note: "Invoice 4711",
        recordedAt: expect.any(String),
        recordedBy: { id: expect.any(Number), name: "Anna Schmidt" },
      });
      const recordedAt = Date.parse(res.body.recordedAt);
      expect(new Date(recordedAt).toISOString()).toBe(res.body.recordedAt);
      expect(recordedAt).toBeGreaterThanOrEqual(before);
      expect(recordedAt).toBeLessThanOrEqual(Date.now());
    });

    it("raises the stock level in GET /products/:id and GET /products", async () => {
      const rice = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });
      await postProduct({ name: "Bolts", sku: "B-20", unit: "pcs" });

      await postReceipt(rice.body.id, { quantity: 2.5 });
      await postReceipt(rice.body.id, { quantity: 10 });

      const one = await getProduct(rice.body.id);
      const list = await getProducts();

      expect(one.body.stockLevel).toBe(12.5);
      expect(
        list.body.map((p: { sku: string; stockLevel: number }) => [
          p.sku,
          p.stockLevel,
        ]),
      ).toEqual([
        ["B-20", 0],
        ["RICE-01", 12.5],
      ]);
    });

    it("sums three receipts of 0.1 kg to exactly 0.3", async () => {
      const rice = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });

      for (let i = 0; i < 3; i++) {
        await postReceipt(rice.body.id, { quantity: 0.1 });
      }

      const res = await getProduct(rice.body.id);
      expect(res.body.stockLevel).toBe(0.3);
    });

    it("stores quantities as integers in thousandths", async () => {
      const rice = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });

      await postReceipt(rice.body.id, { quantity: 2.5 });
      await postReceipt(rice.body.id, { quantity: 0.001 });
      await postReceipt(rice.body.id, { quantity: 1_000_000_000 });

      const stored = db
        .select({ quantity: stockMovements.quantity })
        .from(stockMovements)
        .orderBy(stockMovements.id)
        .all();
      expect(stored).toEqual([
        { quantity: 2500 },
        { quantity: 1 },
        { quantity: 1_000_000_000_000 },
      ]);
    });

    it("records the worker of the session, not another worker", async () => {
      const rice = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });
      const ben = await createWorker(db, {
        email: "ben@example.com",
        name: "Ben Meyer",
        password: "another long password",
      });
      const benCookie = await loginAs(
        db,
        "ben@example.com",
        "another long password",
      );

      const res = await app()
        .post(`/products/${rice.body.id}/receipts`)
        .set("Cookie", benCookie)
        .send({ quantity: 1 });

      expect(res.status).toBe(201);
      expect(res.body.recordedBy).toEqual({ id: ben.id, name: "Ben Meyer" });
    });

    describe("quantity", () => {
      let rope: number;

      beforeEach(async () => {
        const res = await postRope();
        rope = res.body.id;
      });

      it.each([0.001, 0.5, 1.25, 7, 1_000_000_000])(
        "accepts %s",
        async (quantity) => {
          const res = await postReceipt(rope, { quantity });

          expect(res.status).toBe(201);
          expect(res.body.quantity).toBe(quantity);
        },
      );

      it("returns 400 for a quantity over 1 000 000 000 sent as JSON text", async () => {
        const res = await app()
          .post(`/products/${rope}/receipts`)
          .set("Cookie", cookie)
          .set("Content-Type", "application/json")
          .send('{"quantity":1e10}');

        expect(res.status).toBe(400);
      });
    });

    describe("quantity for a product in pcs", () => {
      let bolts: number;

      beforeEach(async () => {
        const res = await postProduct({
          name: "Bolts",
          sku: "B-1",
          unit: "pcs",
        });
        bolts = res.body.id;
      });

      it("accepts a whole number", async () => {
        const res = await postReceipt(bolts, { quantity: 3 });

        expect(res.status).toBe(201);
        expect(res.body.quantity).toBe(3);
      });
    });

    describe("note", () => {
      let rope: number;

      beforeEach(async () => {
        const res = await postRope();
        rope = res.body.id;
      });

      it("trims the note", async () => {
        const res = await postReceipt(rope, {
          quantity: 1,
          note: "  Invoice 4711 \n",
        });

        expect(res.body.note).toBe("Invoice 4711");
      });

      it("accepts a note of 500 characters", async () => {
        const note = "n".repeat(499) + "😀";

        const res = await postReceipt(rope, { quantity: 1, note });

        expect(res.status).toBe(201);
        expect(res.body.note).toBe(note);
      });

      it.each([
        ["a missing note", {}],
        ["an empty note", { note: "" }],
        ["a note of only spaces", { note: "  \t " }],
        ["a null note", { note: null }],
      ])("returns null for %s", async (_, fields) => {
        const res = await postReceipt(rope, { quantity: 1, ...fields });

        expect(res.status).toBe(201);
        expect(res.body.note).toBeNull();
      });
    });

    it.each([
      ["a date", { quantity: 1, recordedAt: "2020-01-01T00:00:00.000Z" }],
      ["a type", { quantity: 1, type: "write-off" }],
      ["a worker", { quantity: 1, recordedBy: 2 }],
      ["no quantity", { note: "Invoice 4711" }],
      ["an array", [{ quantity: 1 }]],
      ["null", null],
    ])("returns 400 for a body with %s", async (_, body) => {
      const rope = await postRope();

      const res = await app()
        .post(`/products/${rope.body.id}/receipts`)
        .set("Cookie", cookie)
        .set("Content-Type", "application/json")
        .send(JSON.stringify(body));

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: expect.any(String) });
    });

    it("names the unknown field", async () => {
      const rope = await postRope();

      const res = await postReceipt(rope.body.id, {
        quantity: 1,
        recordedAt: "2020-01-01T00:00:00.000Z",
      });

      expect(res.body).toEqual({ error: "Unknown field: recordedAt" });
    });

    it("returns 404 for an unknown product", async () => {
      const res = await postReceipt(999, { quantity: 1 });

      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Product not found" });
    });

    it("returns 400 for an invalid product id", async () => {
      const res = await postReceipt("abc", { quantity: 1 });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: "Product id must be a positive integer",
      });
    });
  });

  describe("POST /products/:id/write-offs", () => {
    it("records a write-off by the signed-in worker at the server time", async () => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 10 });
      const before = Date.now();

      const res = await postWriteOff(rice, {
        quantity: 2.5,
        note: "Sale 0815",
      });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        id: expect.any(Number),
        productId: rice,
        type: "write-off",
        quantity: 2.5,
        note: "Sale 0815",
        recordedAt: expect.any(String),
        recordedBy: { id: expect.any(Number), name: "Anna Schmidt" },
      });
      const recordedAt = Date.parse(res.body.recordedAt);
      expect(new Date(recordedAt).toISOString()).toBe(res.body.recordedAt);
      expect(recordedAt).toBeGreaterThanOrEqual(before);
      expect(recordedAt).toBeLessThanOrEqual(Date.now());
    });

    it("lowers the stock level in GET /products/:id and GET /products", async () => {
      const rice = await postRice();
      await postProduct({ name: "Bolts", sku: "B-20", unit: "pcs" });
      await postReceipt(rice, { quantity: 10 });
      await postReceipt(rice, { quantity: 2.5 });

      await postWriteOff(rice, { quantity: 3 });
      await postWriteOff(rice, { quantity: 0.25 });

      const one = await getProduct(rice);
      const list = await getProducts();

      expect(one.body.stockLevel).toBe(9.25);
      expect(
        list.body.map((p: { sku: string; stockLevel: number }) => [
          p.sku,
          p.stockLevel,
        ]),
      ).toEqual([
        ["B-20", 0],
        ["RICE-01", 9.25],
      ]);
    });

    it("writes off exactly the stock level and leaves 0", async () => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 2.5 });

      const res = await postWriteOff(rice, { quantity: 2.5 });

      expect(res.status).toBe(201);
      const product = await getProduct(rice);
      expect(product.body.stockLevel).toBe(0);
    });

    it("returns 409 with the stock level for more than the stock level and records nothing", async () => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 2.5 });

      const res = await postWriteOff(rice, { quantity: 2.501 });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: "Insufficient stock",
        stockLevel: 2.5,
      });
      const product = await getProduct(rice);
      expect(product.body.stockLevel).toBe(2.5);
    });

    it("returns 409 with a stock level of 0 for a product without receipts", async () => {
      const rice = await postRice();

      const res = await postWriteOff(rice, { quantity: 0.001 });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: "Insufficient stock", stockLevel: 0 });
    });

    it("writes off 0.1 kg ten times from 1 kg and refuses the eleventh", async () => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 1 });

      for (let i = 0; i < 10; i++) {
        const res = await postWriteOff(rice, { quantity: 0.1 });
        expect(res.status).toBe(201);
      }
      const eleventh = await postWriteOff(rice, { quantity: 0.1 });

      expect(eleventh.status).toBe(409);
      expect(eleventh.body).toEqual({
        error: "Insufficient stock",
        stockLevel: 0,
      });
    });

    it("returns 409 for one of two write-offs of the whole stock level sent at once", async () => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 1 });

      const results = await Promise.all([
        postWriteOff(rice, { quantity: 1 }),
        postWriteOff(rice, { quantity: 1 }),
      ]);

      expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
      const product = await getProduct(rice);
      expect(product.body.stockLevel).toBe(0);
    });

    it("trims the note and stores an empty note as null", async () => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 10 });

      const trimmed = await postWriteOff(rice, {
        quantity: 1,
        note: "  Sale 0815 \n",
      });
      const empty = await postWriteOff(rice, { quantity: 1, note: "  " });

      expect(trimmed.body.note).toBe("Sale 0815");
      expect(empty.body.note).toBeNull();
    });

    it("returns 404 for an unknown product", async () => {
      const res = await postWriteOff(999, { quantity: 1 });

      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Product not found" });
    });

    it("returns 400 for an invalid product id", async () => {
      const res = await postWriteOff("abc", { quantity: 1 });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: "Product id must be a positive integer",
      });
    });

    it("records nothing without a session", async () => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 10 });

      await app().post(`/products/${rice}/write-offs`).send({ quantity: 1 });

      const product = await getProduct(rice);
      expect(product.body.stockLevel).toBe(10);
    });
  });

  describe.each([
    ["receipts", postReceipt],
    ["write-offs", postWriteOff],
  ])("POST /products/:id/%s with an invalid body", (_, postMovement) => {
    const quantityRange =
      "Quantity must be greater than 0 and at most 1000000000";
    const decimalPlaces = "Quantity must have at most 3 decimal places";
    const notANumber = "Quantity must be a number";

    it.each([
      ["a quantity of 0", { quantity: 0 }, quantityRange],
      ["a negative quantity", { quantity: -1 }, quantityRange],
      [
        "a quantity over 1 000 000 000",
        { quantity: 1_000_000_000.001 },
        quantityRange,
      ],
      ["a quantity with 4 decimal places", { quantity: 1.0005 }, decimalPlaces],
      ["a quantity of 0.0001", { quantity: 0.0001 }, decimalPlaces],
      ["a quantity as a string", { quantity: "5" }, notANumber],
      ["a null quantity", { quantity: null }, notANumber],
      ["no quantity", { note: "Sale 0815" }, notANumber],
      [
        "a note of 501 characters",
        { quantity: 1, note: "n".repeat(501) },
        "Note must have at most 500 characters",
      ],
      ["a note as a number", { quantity: 1, note: 5 }, "Note must be a string"],
      ["an unknown field", { quantity: 1, type: "x" }, "Unknown field: type"],
    ])("returns 400 for %s and records nothing", async (_, body, error) => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 10 });

      const res = await postMovement(rice, body);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error });
      const product = await getProduct(rice);
      expect(product.body.stockLevel).toBe(10);
    });

    it.each([2.5, 0.001])(
      "returns 400 for a quantity of %s for a product in pcs",
      async (quantity) => {
        const bolts = await postProduct({
          name: "Bolts",
          sku: "B-1",
          unit: "pcs",
        });
        await postReceipt(bolts.body.id, { quantity: 10 });

        const res = await postMovement(bolts.body.id, { quantity });

        expect(res.status).toBe(400);
        expect(res.body).toEqual({
          error: "Quantity must be a whole number for a product in pcs",
        });
      },
    );
  });

  describe("GET /products/:id", () => {
    it("returns the product with its stock level", async () => {
      const created = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });

      const res = await getProduct(created.body.id);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: created.body.id,
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
        stockLevel: 0,
      });
    });

    it.each(["999", "9007199254740993"])(
      "returns 404 for the unknown id %s",
      async (id) => {
        const res = await getProduct(id);

        expect(res.status).toBe(404);
        expect(res.body).toEqual({ error: "Product not found" });
      },
    );

    it.each(["0", "-1", "1.5", "abc", "1e3", "01", "%201", "0x10"])(
      "returns 400 for the id %s",
      async (id) => {
        const res = await getProduct(id);

        expect(res.status).toBe(400);
        expect(res.body).toEqual({
          error: "Product id must be a positive integer",
        });
      },
    );
  });

  describe("GET /products/:id/movements", () => {
    it("returns an empty page for a product without movements", async () => {
      const riceId = await postRice();

      const res = await getMovements(riceId);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ movements: [], nextBefore: null });
    });

    it("returns receipts and write-offs newest first, each as POST returned it", async () => {
      const riceId = await postRice();
      const first = await postReceipt(riceId, {
        quantity: 2.5,
        note: "Invoice 4711",
      });
      const second = await postWriteOff(riceId, { quantity: 0.5 });
      const third = await postReceipt(riceId, { quantity: 1 });

      const res = await getMovements(riceId);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        movements: [third.body, second.body, first.body],
        nextBefore: null,
      });
      expect(res.body.movements[2]).toEqual({
        id: first.body.id,
        productId: riceId,
        type: "receipt",
        quantity: 2.5,
        note: "Invoice 4711",
        recordedAt: expect.any(String),
        recordedBy: { id: expect.any(Number), name: "Anna Schmidt" },
      });
    });

    it("returns only the movements of this product", async () => {
      const riceId = await postRice();
      const rope = await postRope();
      const riceReceipt = await postReceipt(riceId, { quantity: 1 });
      await postReceipt(rope.body.id, { quantity: 3 });

      const res = await getMovements(riceId);

      expect(res.body.movements).toEqual([riceReceipt.body]);
    });

    it("still names a worker who was deactivated after recording a movement", async () => {
      const riceId = await postRice();
      const ben = await createWorker(db, {
        email: "ben@example.com",
        name: "Ben Meyer",
        password: "another long password",
      });
      const benCookie = await loginAs(
        db,
        "ben@example.com",
        "another long password",
      );
      await postReceipt(riceId, { quantity: 1 }, benCookie);
      deactivateWorker(db, "ben@example.com");

      const res = await getMovements(riceId);

      expect(res.body.movements[0].recordedBy).toEqual({
        id: ben.id,
        name: "Ben Meyer",
      });
    });

    describe("pages", () => {
      function idsOf(res: request.Response): number[] {
        return res.body.movements.map(
          (movement: { id: number }) => movement.id,
        );
      }

      it("returns 50 movements by default and points to the older ones", async () => {
        const riceId = await postRice();
        const ids = await postReceipts(riceId, 51);
        const newestFirst = ids.toReversed();

        const res = await getMovements(riceId);

        expect(res.status).toBe(200);
        expect(idsOf(res)).toEqual(newestFirst.slice(0, 50));
        expect(res.body.nextBefore).toBe(newestFirst[49]);
      });

      it("returns at most `limit` movements", async () => {
        const riceId = await postRice();
        const ids = await postReceipts(riceId, 3);

        const res = await getMovements(riceId, "limit=2");

        expect(idsOf(res)).toEqual([ids[2], ids[1]]);
        expect(res.body.nextBefore).toBe(ids[1]);
      });

      it("returns nextBefore null when the page holds the oldest movement", async () => {
        const riceId = await postRice();
        const ids = await postReceipts(riceId, 2);

        const res = await getMovements(riceId, "limit=2");

        expect(idsOf(res)).toEqual([ids[1], ids[0]]);
        expect(res.body.nextBefore).toBeNull();
      });

      it("returns only movements older than `before`", async () => {
        const riceId = await postRice();
        const ids = await postReceipts(riceId, 4);

        const res = await getMovements(riceId, `before=${ids[2]}`);

        expect(idsOf(res)).toEqual([ids[1], ids[0]]);
        expect(res.body.nextBefore).toBeNull();
      });

      it("returns an empty page for `before` the oldest movement", async () => {
        const riceId = await postRice();
        const ids = await postReceipts(riceId, 2);

        const res = await getMovements(riceId, `before=${ids[0]}`);

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ movements: [], nextBefore: null });
      });

      it("returns every movement exactly once when walking all pages", async () => {
        const riceId = await postRice();
        const rope = await postRope();
        const ids: number[] = [];
        for (let i = 0; i < 4; i += 1) {
          ids.push(...(await postReceipts(riceId, 2)));
          await postReceipt(rope.body.id, { quantity: 1 });
        }

        const seen: number[] = [];
        let res = await getMovements(riceId, "limit=3");
        seen.push(...idsOf(res));
        while (res.body.nextBefore !== null) {
          res = await getMovements(
            riceId,
            `limit=3&before=${res.body.nextBefore}`,
          );
          seen.push(...idsOf(res));
        }

        expect(seen).toEqual(ids.toReversed());
      });

      it("returns up to 200 movements with limit=200", async () => {
        const riceId = await postRice();
        await postReceipts(riceId, 201);

        const res = await getMovements(riceId, "limit=200");

        expect(res.status).toBe(200);
        expect(res.body.movements).toHaveLength(200);
        expect(res.body.nextBefore).not.toBeNull();
      });

      it("treats `before` as a position, also for a movement of another product", async () => {
        const riceId = await postRice();
        const rope = await postRope();
        const older = await postReceipt(riceId, { quantity: 1 });
        const ropeReceipt = await postReceipt(rope.body.id, { quantity: 1 });
        await postReceipt(riceId, { quantity: 2 });

        const res = await getMovements(riceId, `before=${ropeReceipt.body.id}`);

        expect(res.status).toBe(200);
        expect(idsOf(res)).toEqual([older.body.id]);
      });

      it("returns all movements for a `before` newer than every movement", async () => {
        const riceId = await postRice();
        const ids = await postReceipts(riceId, 2);

        const res = await getMovements(riceId, "before=9007199254740991");

        expect(idsOf(res)).toEqual(ids.toReversed());
      });
    });

    it.each([
      "limit=0",
      "limit=201",
      "limit=-1",
      "limit=1.5",
      "limit=abc",
      "limit=",
      "limit=01",
      "limit=1&limit=2",
    ])("returns 400 for %s", async (query) => {
      const riceId = await postRice();

      const res = await getMovements(riceId, query);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: "limit must be an integer from 1 to 200",
      });
    });

    it.each([
      "before=0",
      "before=-1",
      "before=abc",
      "before=",
      "before=9007199254740993",
      "before=1&before=2",
    ])("returns 400 for %s", async (query) => {
      const riceId = await postRice();

      const res = await getMovements(riceId, query);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "before must be a movement id" });
    });

    it("returns 400 for an unknown query parameter", async () => {
      const riceId = await postRice();

      const res = await getMovements(riceId, "limit=2&offset=10");

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "Unknown query parameter: offset" });
    });

    it.each(["999", "9007199254740993"])(
      "returns 404 for the unknown product id %s",
      async (id) => {
        const res = await getMovements(id);

        expect(res.status).toBe(404);
        expect(res.body).toEqual({ error: "Product not found" });
      },
    );

    it("returns 400 for an invalid product id", async () => {
      const res = await getMovements("abc");

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: "Product id must be a positive integer",
      });
    });
  });

  describe("PATCH /products/:id", () => {
    it("renames a product and returns it with its stock level", async () => {
      const rope = await postRope();
      await postReceipt(rope.body.id, { quantity: 2.5 });

      const res = await patchProduct(rope.body.id, { name: "Blue rope" });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: rope.body.id,
        name: "Blue rope",
        sku: "R-1",
        unit: "m",
        stockLevel: 2.5,
      });
      const stored = await getProduct(rope.body.id);
      expect(stored.body).toEqual(res.body);
    });

    it("changes the SKU, trimmed, and keeps the product unique by its new SKU", async () => {
      const rope = await postRope();

      const res = await patchProduct(rope.body.id, { sku: "  Rope-Blue " });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ name: "Rope", sku: "Rope-Blue" });
      const taken = await postProduct({
        name: "Other rope",
        sku: "ROPE-BLUE",
        unit: "m",
      });
      expect(taken.status).toBe(409);
      const freed = await postProduct({
        name: "Other rope",
        sku: "r-1",
        unit: "m",
      });
      expect(freed.status).toBe(201);
    });

    it.each([
      ["the same letter case", "Ä-20"],
      ["another letter case", "ä-20"],
      ["a decomposed form of the same letter", "Ä-20"],
    ])(
      "returns 409 and changes nothing for a SKU of another product, in %s",
      async (_, sku) => {
        const rope = await postRope();
        await postProduct({ name: "Bolts", sku: "Ä-20", unit: "pcs" });

        const res = await patchProduct(rope.body.id, { name: "Bolt", sku });

        expect(res.status).toBe(409);
        expect(res.body).toEqual({
          error: "A product with this SKU already exists",
        });
        const stored = await getProduct(rope.body.id);
        expect(stored.body).toEqual(rope.body);
      },
    );

    it("changes only the letter case of the product's own SKU", async () => {
      const rope = await postRope();

      const res = await patchProduct(rope.body.id, { sku: "r-1" });

      expect(res.status).toBe(200);
      expect(res.body.sku).toBe("r-1");
    });

    it("changes the unit of a product without stock movements", async () => {
      const rope = await postRope();

      const res = await patchProduct(rope.body.id, { unit: "kg" });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ unit: "kg", stockLevel: 0 });
    });

    it("returns 409 and changes nothing for a unit change of a product with stock movements", async () => {
      const rope = await postRope();
      await postReceipt(rope.body.id, { quantity: 10 });

      const res = await patchProduct(rope.body.id, {
        name: "Blue rope",
        unit: "kg",
      });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: "The unit of a product with stock movements cannot change",
      });
      const stored = await getProduct(rope.body.id);
      expect(stored.body).toMatchObject({ name: "Rope", unit: "m" });
    });

    it("accepts the same unit for a product with stock movements", async () => {
      const rope = await postRope();
      await postReceipt(rope.body.id, { quantity: 10 });

      const res = await patchProduct(rope.body.id, {
        name: "Blue rope",
        unit: "m",
      });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        name: "Blue rope",
        unit: "m",
        stockLevel: 10,
      });
    });

    it.each([
      ["an empty name", { name: "  " }, "Name must have 1 to 200 characters"],
      [
        "a name of 201 characters",
        { name: "n".repeat(201) },
        "Name must have 1 to 200 characters",
      ],
      ["an empty SKU", { sku: " \t " }, "SKU must have 1 to 64 characters"],
      [
        "a SKU of 65 characters",
        { sku: "S".repeat(65) },
        "SKU must have 1 to 64 characters",
      ],
      [
        "a SKU with a control character",
        { sku: "R\t1" },
        "SKU must not contain control characters",
      ],
      ["an unknown unit", { unit: "box" }, "Unit must be one of pcs, kg, l, m"],
      ["a name that is not a string", { name: 5 }, "Name must be a string"],
      ["a null SKU", { sku: null }, "SKU must be a string"],
      ["an unknown field", { stockLevel: 5 }, "Unknown field: stockLevel"],
    ])("returns 400 and changes nothing for %s", async (_, fields, error) => {
      const rope = await postRope();

      const res = await patchProduct(rope.body.id, {
        name: "Blue rope",
        ...fields,
      });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error });
      const stored = await getProduct(rope.body.id);
      expect(stored.body).toEqual(rope.body);
    });

    it("returns 400 for an empty body", async () => {
      const rope = await postRope();

      const res = await patchProduct(rope.body.id, {});

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: "Request body must have at least one of name, sku, unit",
      });
    });

    it.each([
      ["an array", [{ name: "Rope" }]],
      ["a string", "Rope"],
      ["null", null],
    ])("returns 400 for a body that is %s", async (_, body) => {
      const rope = await postRope();

      const res = await app()
        .patch(`/products/${rope.body.id}`)
        .set("Cookie", cookie)
        .set("Content-Type", "application/json")
        .send(JSON.stringify(body));

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: expect.any(String) });
    });

    it("returns 400 without a body", async () => {
      const rope = await postRope();

      const res = await app()
        .patch(`/products/${rope.body.id}`)
        .set("Cookie", cookie);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: expect.any(String) });
    });

    it("returns 404 for an unknown product", async () => {
      const res = await patchProduct(999, { name: "Rope" });

      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Product not found" });
    });

    it("returns 400 for an invalid product id", async () => {
      const res = await patchProduct("abc", { name: "Rope" });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: "Product id must be a positive integer",
      });
    });
  });

  describe("DELETE /products/:id", () => {
    it("deletes a product without stock movements", async () => {
      const rope = await postRope();

      const res = await deleteProduct(rope.body.id);

      expect(res.status).toBe(204);
      expect(res.body).toEqual({});
      const stored = await getProduct(rope.body.id);
      expect(stored.status).toBe(404);
      const list = await getProducts();
      expect(list.body).toEqual([]);
    });

    it("frees the SKU of the deleted product", async () => {
      const rope = await postRope();
      await deleteProduct(rope.body.id);

      const res = await postRope();

      expect(res.status).toBe(201);
    });

    it("returns 409 and deletes nothing for a product with stock movements", async () => {
      const rope = await postRope();
      await postReceipt(rope.body.id, { quantity: 10 });

      const res = await deleteProduct(rope.body.id);

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: "A product with stock movements cannot be deleted",
      });
      const stored = await getProduct(rope.body.id);
      expect(stored.body).toEqual({ ...rope.body, stockLevel: 10 });
    });

    describe("for a product whose stock level went back to 0", () => {
      let rope: { id: number };

      beforeEach(async () => {
        const created = await postRope();
        rope = created.body;
        await postReceipt(rope.id, { quantity: 10 });
        await postWriteOff(rope.id, { quantity: 10 });
      });

      it("returns 409 and deletes nothing", async () => {
        const res = await deleteProduct(rope.id);

        expect(res.status).toBe(409);
        expect(res.body).toEqual({
          error: "A product with stock movements cannot be deleted",
        });
        const stored = await getProduct(rope.id);
        expect(stored.body).toEqual({ ...rope, stockLevel: 0 });
      });

      it("returns 409 for a unit change and changes nothing", async () => {
        const res = await patchProduct(rope.id, { unit: "kg" });

        expect(res.status).toBe(409);
        expect(res.body).toEqual({
          error: "The unit of a product with stock movements cannot change",
        });
        const stored = await getProduct(rope.id);
        expect(stored.body).toEqual({ ...rope, stockLevel: 0 });
      });
    });

    it("returns 404 for an unknown product", async () => {
      const res = await deleteProduct(999);

      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Product not found" });
    });

    it("returns 404 for a product that was already deleted", async () => {
      const rope = await postRope();
      await deleteProduct(rope.body.id);

      const res = await deleteProduct(rope.body.id);

      expect(res.status).toBe(404);
    });

    it("returns 400 for an invalid product id", async () => {
      const res = await deleteProduct("abc");

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: "Product id must be a positive integer",
      });
    });
  });
});
